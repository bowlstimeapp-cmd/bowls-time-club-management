import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

/**
 * Secure backend function for removing a club membership.
 *
 * Replaces the `updateClubData({ entity: 'ClubMembership', action: 'delete' })`
 * call that relied on open-entity RLS. The frontend calls this with only the
 * membershipId — the club is derived from the membership record itself (source of
 * truth), so a caller cannot supply an arbitrary clubId to act on a different club.
 *
 * Flow:
 *   1. Verify the caller is authenticated.
 *   2. Fetch the target membership by id.
 *   3. Derive club_id from the membership record.
 *   4. Verify the caller is an approved administrator of THAT club (or a
 *      platform admin).
 *   5. Prevent removing the final remaining administrator.
 *   6. Remove the membership.
 *
 * When `deleteAccount: true` is passed, the member's account and every record
 * held about them are removed as well (membership(s), bookings, availability,
 * fixture interest, payments, competition entries, accolade assignments, score
 * predictions, notifications, unavailability, squad references and the app user
 * account itself).
 */
function isPlatformAdmin(user) {
  return user?.role === 'admin';
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const membershipId = body.membershipId;
    const deleteAccount = body.deleteAccount === true;
    if (!membershipId) {
      return Response.json({ error: 'Missing required field: membershipId' }, { status: 400 });
    }

    // 2. Fetch the target membership. Wrap in try/catch because an invalid id
    //    format causes the filter to throw rather than return an empty array.
    let membership;
    try {
      const memberships = await base44.asServiceRole.entities.ClubMembership.filter({ id: membershipId });
      membership = memberships[0];
    } catch {
      return Response.json({ error: 'Membership not found' }, { status: 404 });
    }
    if (!membership) {
      return Response.json({ error: 'Membership not found' }, { status: 404 });
    }

    const clubId = membership.club_id;
    const memberEmail = membership.user_email;

    // 4. Verify the caller is an approved admin of the membership's club.
    if (!isPlatformAdmin(user)) {
      const callerMemberships = await base44.asServiceRole.entities.ClubMembership.filter({
        club_id: clubId,
        user_email: user.email,
        status: 'approved',
      });
      const callerMembership = callerMemberships[0];
      if (!callerMembership || callerMembership.role !== 'admin') {
        return Response.json({ error: 'Forbidden: must be a club admin for this club' }, { status: 403 });
      }
    }

    if (deleteAccount && memberEmail && memberEmail.toLowerCase() === (user.email || '').toLowerCase()) {
      return Response.json({ error: 'You cannot delete your own account' }, { status: 400 });
    }

    // 5. Prevent removing the final remaining administrator. Only an active admin
    //    (approved, not left) counts toward the admin head-count; the target is
    //    included in that count, so <= 1 means the target is the last one.
    const targetIsActiveAdmin = membership.role === 'admin'
      && membership.status === 'approved'
      && membership.member_status !== 'left';
    if (targetIsActiveAdmin) {
      const allAdmins = await base44.asServiceRole.entities.ClubMembership.filter({
        club_id: clubId,
        role: 'admin',
        status: 'approved',
      });
      const activeAdminCount = allAdmins.filter(m => m.member_status !== 'left').length;
      if (activeAdminCount <= 1) {
        return Response.json({ error: 'Cannot remove the last remaining administrator' }, { status: 409 });
      }
    }

    if (!deleteAccount) {
      // 6. Remove the membership only.
      await base44.asServiceRole.entities.ClubMembership.delete(membershipId);
      return Response.json({ success: true, membershipId });
    }

    // ── Delete the account and everything stored about the member ──────────
    const sr = base44.asServiceRole;
    const cleared = {};

    // Records held about the member: club-scoped where the entity carries a club,
    // personal elsewhere.
    const cascade = [
      ['Booking', { club_id: clubId, booker_email: memberEmail }],
      ['MemberAvailability', { club_id: clubId, user_email: memberEmail }],
      ['FixtureInterest', { club_id: clubId, user_email: memberEmail }],
      ['MembershipPayment', { club_id: clubId, user_email: memberEmail }],
      ['CompetitionEntry', { club_id: clubId, user_email: memberEmail }],
      ['CompetitionInterest', { club_id: clubId, user_email: memberEmail }],
      ['ClubAccoladeAssignment', { club_id: clubId, user_email: memberEmail }],
      ['ScorePrediction', { club_id: clubId, user_email: memberEmail }],
      ['ClubOfficer', { club_id: clubId, member_email: memberEmail }],
      ['ClubLoginEvent', { user_email: memberEmail }],
      ['Notification', { user_email: memberEmail }],
      ['UserUnavailability', { user_email: memberEmail }],
    ];

    for (const [entityName, query] of cascade) {
      try {
        const result = await sr.entities[entityName].deleteMany(query);
        cleared[entityName] = result?.deleted ?? 0;
      } catch (err) {
        console.warn(`removeMember cascade — ${entityName}: ${err.message}`);
      }
    }

    // Drop the member from any squad of this club.
    try {
      const squads = await sr.entities.ClubSquad.filter({ club_id: clubId });
      const updates = squads
        .filter(s => (s.member_ids || []).includes(membershipId))
        .map(s => ({ id: s.id, member_ids: (s.member_ids || []).filter(id => id !== membershipId) }));
      if (updates.length > 0) {
        await sr.entities.ClubSquad.bulkUpdate(updates);
      }
    } catch (err) {
      console.warn(`removeMember cascade — ClubSquad: ${err.message}`);
    }

    // Remove every membership this person holds in this club.
    try {
      const result = await sr.entities.ClubMembership.deleteMany({ club_id: clubId, user_email: memberEmail });
      cleared.ClubMembership = result?.deleted ?? 0;
    } catch (err) {
      console.warn(`removeMember cascade — ClubMembership: ${err.message}`);
      await sr.entities.ClubMembership.delete(membershipId);
    }

    // Finally, remove the app user account itself.
    let accountDeleted = false;
    let accountError = null;
    try {
      const users = await sr.entities.User.filter({ email: memberEmail });
      const target = users[0];
      if (!target) {
        accountError = 'No account found for this email address';
      } else {
        try {
          const subs = await sr.entities.PushSubscription.filter({ user_id: target.id });
          if (subs.length > 0) {
            await sr.entities.PushSubscription.deleteMany({ user_id: target.id });
          }
        } catch (err) {
          console.warn(`removeMember cascade — PushSubscription: ${err.message}`);
        }
        await sr.entities.User.delete(target.id);
        accountDeleted = true;
      }
    } catch (err) {
      accountError = err.message || 'Could not remove the account';
    }

    return Response.json({
      success: true,
      membershipId,
      accountDeleted,
      accountError,
      cleared,
    });
  } catch (error) {
    return Response.json({ error: error.message || 'Failed to remove member' }, { status: 500 });
  }
}