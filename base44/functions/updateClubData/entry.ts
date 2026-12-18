import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// ---------------------------------------------------------------------------
// Auth helpers (inlined — no local imports in Deno Deploy)
// ---------------------------------------------------------------------------

function isPlatformAdmin(user) { return user?.role === 'admin'; }

async function getClubMembership(base44, userEmail, clubId) {
  const results = await base44.asServiceRole.entities.ClubMembership.filter({
    club_id: clubId, user_email: userEmail, status: 'approved',
  });
  return results[0] || null;
}

async function hasClubRole(base44, userEmail, clubId, roles) {
  const m = await getClubMembership(base44, userEmail, clubId);
  return m ? roles.includes(m.role) : false;
}

async function isAuthorized(base44, user, clubId, roles) {
  if (isPlatformAdmin(user)) return true;
  return hasClubRole(base44, user.email, clubId, roles);
}

async function verifyBelongsToClub(base44, entityName, recordId, clubId) {
  const records = await base44.asServiceRole.entities[entityName].filter({ id: recordId });
  if (!records[0]) return null;
  if (records[0].club_id && records[0].club_id !== clubId) return null;
  return records[0];
}

// ---------------------------------------------------------------------------

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { entity, action, clubId, id, ids, data } = await req.json();

    if (!entity || !action || !clubId) {
      return Response.json({ error: 'Missing required fields: entity, action, clubId' }, { status: 400 });
    }

    // Most operations require club admin (or platform admin).
    // Exceptions handled per-action below before this check.

    // ── BOOKING (member-level cancel — own booking only) ─────────────────────
    if (entity === 'Booking' && action === 'cancel_own') {
      if (!id) return Response.json({ error: 'Missing id' }, { status: 400 });
      const record = await verifyBelongsToClub(base44, 'Booking', id, clubId);
      if (!record) return Response.json({ error: 'Booking not found or does not belong to this club' }, { status: 404 });
      if (record.booker_email !== user.email) {
        return Response.json({ error: 'Forbidden: can only cancel your own bookings' }, { status: 403 });
      }
      await base44.asServiceRole.entities.Booking.delete(id);
      return Response.json({ success: true });
    }

    // ── BOOKING (member-level edit — own booking: competition type & notes) ──
    if (entity === 'Booking' && action === 'update_own_details') {
      if (!id || !data) return Response.json({ error: 'Missing id or data' }, { status: 400 });
      const record = await verifyBelongsToClub(base44, 'Booking', id, clubId);
      if (!record) return Response.json({ error: 'Booking not found or does not belong to this club' }, { status: 404 });
      if (record.booker_email !== user.email) {
        return Response.json({ error: 'Forbidden: can only edit your own bookings' }, { status: 403 });
      }
      const updates = {};
      if (data.competition_type !== undefined) updates.competition_type = data.competition_type || null;
      if (data.competition_other !== undefined) updates.competition_other = data.competition_other || '';
      if (data.notes !== undefined) updates.notes = data.notes || '';
      if (Object.keys(updates).length === 0) {
        return Response.json({ error: 'Nothing to update' }, { status: 400 });
      }
      await base44.asServiceRole.entities.Booking.update(id, updates);
      return Response.json({ success: true, booking: { ...record, ...updates } });
    }

    // ── BOOKING (join/leave roll-up — any approved member of the club) ───
    if (entity === 'Booking' && (action === 'join_rollup' || action === 'leave_rollup')) {
      if (!id) return Response.json({ error: 'Missing id' }, { status: 400 });
      const membership = await getClubMembership(base44, user.email, clubId);
      if (!membership && !isPlatformAdmin(user)) {
        return Response.json({ error: 'Forbidden: must be an approved member of this club' }, { status: 403 });
      }
      const record = await verifyBelongsToClub(base44, 'Booking', id, clubId);
      if (!record) return Response.json({ error: 'Booking not found or does not belong to this club' }, { status: 404 });
      if (record.competition_type !== 'Roll-up' && record.competition_type !== 'Private Roll-up') {
        return Response.json({ error: 'Can only join/leave Roll-up bookings' }, { status: 400 });
      }
      const existingMembers = record.rollup_members || [];
      const memberName = user.first_name && user.surname
        ? `${user.first_name} ${user.surname}`
        : (user.full_name || user.email);
      if (action === 'join_rollup') {
        if (existingMembers.some(m => m.email === user.email)) {
          return Response.json({ success: true, rollup_members: existingMembers });
        }
        const updatedMembers = [...existingMembers, { email: user.email, name: memberName }];
        await base44.asServiceRole.entities.Booking.update(id, { rollup_members: updatedMembers });
        return Response.json({ success: true, rollup_members: updatedMembers });
      } else {
        // leave_rollup — remove only the caller's own entry
        const updatedMembers = existingMembers.filter(m => m.email !== user.email);
        await base44.asServiceRole.entities.Booking.update(id, { rollup_members: updatedMembers });
        return Response.json({ success: true, rollup_members: updatedMembers });
      }
    }

    // ── LEAGUE TEAM (captain-level update — own team only) ───────────────────
    if (entity === 'LeagueTeam' && action === 'captain_update') {
      if (!id || !data) return Response.json({ error: 'Missing id or data' }, { status: 400 });
      const record = await verifyBelongsToClub(base44, 'LeagueTeam', id, clubId);
      if (!record) return Response.json({ error: 'Team not found or does not belong to this club' }, { status: 404 });
      const isPlatAdmin = isPlatformAdmin(user);
      const isCaptain = record.captain_email === user.email;
      const isClubAdmin = isPlatAdmin || await hasClubRole(base44, user.email, clubId, ['admin']);
      if (!isCaptain && !isClubAdmin) {
        return Response.json({ error: 'Forbidden: must be the team captain or club admin' }, { status: 403 });
      }
      // Only allow safe player/rota fields — never allow captain_email change by non-admin
      const allowedFields = ['players', 'fixture_rota', 'player_unavailability'];
      if (!isClubAdmin) {
        const safeData = {};
        for (const field of allowedFields) {
          if (field in data) safeData[field] = data[field];
        }
        if (Object.keys(safeData).length === 0) return Response.json({ error: 'No allowed fields to update' }, { status: 400 });
        await base44.asServiceRole.entities.LeagueTeam.update(id, safeData);
      } else {
        await base44.asServiceRole.entities.LeagueTeam.update(id, data);
      }
      return Response.json({ success: true });
    }

    // All remaining operations require club admin (or platform admin)
    const allowed = await isAuthorized(base44, user, clubId, ['admin']);
    if (!allowed) {
      return Response.json({ error: 'Forbidden: must be a club admin for this club' }, { status: 403 });
    }

    // ── BOOKING ──────────────────────────────────────────────────────────────
    if (entity === 'Booking') {
      if (action === 'update') {
        if (!id || !data) return Response.json({ error: 'Missing id or data' }, { status: 400 });
        const record = await verifyBelongsToClub(base44, 'Booking', id, clubId);
        if (!record) return Response.json({ error: 'Booking not found or does not belong to this club' }, { status: 404 });
        await base44.asServiceRole.entities.Booking.update(id, data);
        return Response.json({ success: true });
      }
      if (action === 'delete') {
        if (!id) return Response.json({ error: 'Missing id' }, { status: 400 });
        const record = await verifyBelongsToClub(base44, 'Booking', id, clubId);
        if (!record) return Response.json({ error: 'Booking not found or does not belong to this club' }, { status: 404 });
        await base44.asServiceRole.entities.Booking.delete(id);
        return Response.json({ success: true });
      }
      if (action === 'bulk_delete') {
        if (!ids || !Array.isArray(ids)) return Response.json({ error: 'Missing ids array' }, { status: 400 });
        const deletedIds = [];
        for (const bid of ids) {
          const record = await verifyBelongsToClub(base44, 'Booking', bid, clubId);
          if (record) {
            await base44.asServiceRole.entities.Booking.delete(bid);
            deletedIds.push(bid);
          }
        }
        return Response.json({ success: true, deleted: deletedIds.length });
      }
      if (action === 'bulk_update') {
        if (!ids || !Array.isArray(ids) || !data) return Response.json({ error: 'Missing ids array or data' }, { status: 400 });
        const updatedIds = [];
        for (const bid of ids) {
          const record = await verifyBelongsToClub(base44, 'Booking', bid, clubId);
          if (record) {
            await base44.asServiceRole.entities.Booking.update(bid, data);
            updatedIds.push(bid);
          }
        }
        return Response.json({ success: true, updated: updatedIds.length });
      }
      if (action === 'bulk_create') {
        if (!data || !Array.isArray(data)) return Response.json({ error: 'Missing data array' }, { status: 400 });
        const records = data.map(b => ({ ...b, club_id: clubId }));
        const created = await base44.asServiceRole.entities.Booking.bulkCreate(records);
        return Response.json({ success: true, records: created });
      }
    }

    // ── COMPETITION ──────────────────────────────────────────────────────────
    if (entity === 'Competition') {
      if (action === 'create') {
        if (!data) return Response.json({ error: 'Missing data' }, { status: 400 });
        const created = await base44.asServiceRole.entities.Competition.create({ ...data, club_id: clubId });
        return Response.json({ success: true, id: created.id, record: created });
      }
      if (action === 'update') {
        if (!id || !data) return Response.json({ error: 'Missing id or data' }, { status: 400 });
        const record = await verifyBelongsToClub(base44, 'Competition', id, clubId);
        if (!record) return Response.json({ error: 'Competition not found or does not belong to this club' }, { status: 404 });
        await base44.asServiceRole.entities.Competition.update(id, data);
        return Response.json({ success: true });
      }
      if (action === 'delete') {
        if (!id) return Response.json({ error: 'Missing id' }, { status: 400 });
        const record = await verifyBelongsToClub(base44, 'Competition', id, clubId);
        if (!record) return Response.json({ error: 'Competition not found or does not belong to this club' }, { status: 404 });
        await base44.asServiceRole.entities.Competition.delete(id);
        return Response.json({ success: true });
      }
    }

    // ── LEAGUE ───────────────────────────────────────────────────────────────
    if (entity === 'League') {
      if (action === 'create') {
        if (!data) return Response.json({ error: 'Missing data' }, { status: 400 });
        const created = await base44.asServiceRole.entities.League.create({ ...data, club_id: clubId });
        return Response.json({ success: true, id: created.id, record: created });
      }
      if (action === 'update') {
        if (!id || !data) return Response.json({ error: 'Missing id or data' }, { status: 400 });
        const record = await verifyBelongsToClub(base44, 'League', id, clubId);
        if (!record) return Response.json({ error: 'League not found or does not belong to this club' }, { status: 404 });
        await base44.asServiceRole.entities.League.update(id, data);
        return Response.json({ success: true });
      }
      if (action === 'delete') {
        if (!id) return Response.json({ error: 'Missing id' }, { status: 400 });
        const record = await verifyBelongsToClub(base44, 'League', id, clubId);
        if (!record) return Response.json({ error: 'League not found or does not belong to this club' }, { status: 404 });
        await base44.asServiceRole.entities.League.delete(id);
        return Response.json({ success: true });
      }
    }

    // ── LEAGUE TEAM ──────────────────────────────────────────────────────────
    if (entity === 'LeagueTeam') {
      if (action === 'create') {
        if (!data) return Response.json({ error: 'Missing data' }, { status: 400 });
        const created = await base44.asServiceRole.entities.LeagueTeam.create({ ...data, club_id: clubId });
        return Response.json({ success: true, id: created.id, record: created });
      }
      if (action === 'update') {
        if (!id || !data) return Response.json({ error: 'Missing id or data' }, { status: 400 });
        const record = await verifyBelongsToClub(base44, 'LeagueTeam', id, clubId);
        if (!record) return Response.json({ error: 'Team not found or does not belong to this club' }, { status: 404 });
        await base44.asServiceRole.entities.LeagueTeam.update(id, data);
        return Response.json({ success: true });
      }
      if (action === 'delete') {
        if (!id) return Response.json({ error: 'Missing id' }, { status: 400 });
        const record = await verifyBelongsToClub(base44, 'LeagueTeam', id, clubId);
        if (!record) return Response.json({ error: 'Team not found or does not belong to this club' }, { status: 404 });
        await base44.asServiceRole.entities.LeagueTeam.delete(id);
        return Response.json({ success: true });
      }
    }

    // ── LEAGUE FIXTURE ───────────────────────────────────────────────────────
    if (entity === 'LeagueFixture') {
      if (action === 'bulk_create') {
        if (!data || !Array.isArray(data)) return Response.json({ error: 'Missing data array' }, { status: 400 });
        const created = await base44.asServiceRole.entities.LeagueFixture.bulkCreate(data);
        return Response.json({ success: true, records: created });
      }
      if (action === 'update') {
        if (!id || !data) return Response.json({ error: 'Missing id or data' }, { status: 400 });
        const record = await verifyBelongsToClub(base44, 'LeagueFixture', id, clubId);
        if (!record) return Response.json({ error: 'Fixture not found or does not belong to this club' }, { status: 404 });
        await base44.asServiceRole.entities.LeagueFixture.update(id, data);
        return Response.json({ success: true });
      }
      if (action === 'delete') {
        if (!id) return Response.json({ error: 'Missing id' }, { status: 400 });
        await base44.asServiceRole.entities.LeagueFixture.delete(id);
        return Response.json({ success: true });
      }
      if (action === 'bulk_delete') {
        if (!ids || !Array.isArray(ids)) return Response.json({ error: 'Missing ids array' }, { status: 400 });
        await Promise.all(ids.map(fid => base44.asServiceRole.entities.LeagueFixture.delete(fid)));
        return Response.json({ success: true });
      }
    }

    // ── CLUB TOURNAMENT ──────────────────────────────────────────────────────
    if (entity === 'ClubTournament') {
      if (action === 'create') {
        if (!data) return Response.json({ error: 'Missing data' }, { status: 400 });
        const created = await base44.asServiceRole.entities.ClubTournament.create({ ...data, club_id: clubId });
        return Response.json({ success: true, id: created.id, record: created });
      }
      if (action === 'delete') {
        if (!id) return Response.json({ error: 'Missing id' }, { status: 400 });
        const record = await verifyBelongsToClub(base44, 'ClubTournament', id, clubId);
        if (!record) return Response.json({ error: 'Tournament not found or does not belong to this club' }, { status: 404 });
        await base44.asServiceRole.entities.ClubTournament.delete(id);
        return Response.json({ success: true });
      }
      if (action === 'update') {
        if (!id || !data) return Response.json({ error: 'Missing id or data' }, { status: 400 });
        const record = await verifyBelongsToClub(base44, 'ClubTournament', id, clubId);
        if (!record) return Response.json({ error: 'Tournament not found or does not belong to this club' }, { status: 404 });
        await base44.asServiceRole.entities.ClubTournament.update(id, data);
        return Response.json({ success: true });
      }
    }

    // ── AUDIT LOG ────────────────────────────────────────────────────────────
    if (entity === 'AuditLog') {
      if (action === 'create') {
        if (!data) return Response.json({ error: 'Missing data' }, { status: 400 });
        const created = await base44.asServiceRole.entities.AuditLog.create({ ...data, club_id: clubId });
        return Response.json({ success: true, id: created.id });
      }
    }

    // ── CLUB OFFICER ────────────────────────────────────────────────────────
    if (entity === 'ClubOfficer') {
      if (action === 'create') {
        if (!data || !data.role_title) return Response.json({ error: 'Missing data or role_title' }, { status: 400 });
        const created = await base44.asServiceRole.entities.ClubOfficer.create({ ...data, club_id: clubId });
        return Response.json({ success: true, id: created.id, record: created });
      }
      if (action === 'update') {
        if (!id || !data) return Response.json({ error: 'Missing id or data' }, { status: 400 });
        const record = await verifyBelongsToClub(base44, 'ClubOfficer', id, clubId);
        if (!record) return Response.json({ error: 'Officer not found or does not belong to this club' }, { status: 404 });
        await base44.asServiceRole.entities.ClubOfficer.update(id, data);
        return Response.json({ success: true });
      }
      if (action === 'delete') {
        if (!id) return Response.json({ error: 'Missing id' }, { status: 400 });
        const record = await verifyBelongsToClub(base44, 'ClubOfficer', id, clubId);
        if (!record) return Response.json({ error: 'Officer not found or does not belong to this club' }, { status: 404 });
        await base44.asServiceRole.entities.ClubOfficer.delete(id);
        return Response.json({ success: true });
      }
      if (action === 'reorder') {
        if (!data || !Array.isArray(data) || data.length === 0) return Response.json({ error: 'Missing data reorder array' }, { status: 400 });
        // data is an array of { id, display_order }
        for (const item of data) {
          if (!item.id) continue;
          const record = await verifyBelongsToClub(base44, 'ClubOfficer', item.id, clubId);
          if (record) {
            await base44.asServiceRole.entities.ClubOfficer.update(item.id, { display_order: item.display_order });
          }
        }
        return Response.json({ success: true });
      }
    }

    return Response.json({ error: `Unknown entity/action: ${entity}/${action}` }, { status: 400 });

  } catch (error) {
    console.error('updateClubData error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});