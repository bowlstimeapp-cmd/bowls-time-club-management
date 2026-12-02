import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { resolveGreen, greenConfig, greensClash, isDualGreens } from '../../shared/rinkConfig.ts';
import { hasElevatedSelectorAccess } from '../../shared/selectionElevation.ts';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((error) => error.status === 401 ? null : Promise.reject(error));

    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { club_id, rink_number, date, start_time, end_time, competition_type, competition_other, booking_format, notes, rollup_members, booker_name, booker_email, green_type, selection_id } = body;

    if (!club_id || !rink_number || !date || !start_time || !end_time) {
      return Response.json({ error: 'Missing required booking fields' }, { status: 400 });
    }

    // Verify the caller is an approved member of this club
    const memberships = await base44.asServiceRole.entities.ClubMembership.filter({
      club_id,
      user_email: user.email,
      status: 'approved',
    });
    const membership = memberships[0];
    if (!membership) {
      return Response.json({ error: 'Forbidden: not an approved member of this club' }, { status: 403 });
    }

    // Fetch club to check auto_approve_bookings and affiliated_club_ids
    const clubs = await base44.asServiceRole.entities.Club.filter({ id: club_id });
    const club = clubs[0];
    if (!club) return Response.json({ error: 'Club not found' }, { status: 404 });

    const affiliatedIds = Array.isArray(club.affiliated_club_ids) ? club.affiliated_club_ids : [];

    // Which green is this booking on, and does that green have this rink?
    const green = resolveGreen(club, green_type);
    const greenSettings = greenConfig(club, green);
    if (Number(rink_number) < 1 || Number(rink_number) > greenSettings.rink_count) {
      return Response.json({ error: `Rink ${rink_number} does not exist on the ${green} green` }, { status: 400 });
    }

    // ── Clash detection across own club AND all affiliated clubs ──────────
    // A booking conflicts if it's on the same rink + date and the time ranges
    // overlap (and is not cancelled/rejected). This prevents double-booking a
    // shared physical rink that two affiliated clubs use.
    const clashCheckIds = [club_id, ...affiliatedIds];
    let conflictClubName = null;
    for (const cid of clashCheckIds) {
      const existing = await base44.asServiceRole.entities.Booking.filter({
        club_id: cid,
        rink_number,
        date,
      });
      const overlap = existing.find(b => {
        if (b.status === 'cancelled' || b.status === 'rejected') return false;
        // Time overlap: newStart < existingEnd AND newEnd > existingStart
        if (!(start_time < b.end_time && end_time > b.start_time)) return false;
        // The indoor and outdoor greens are independent, so a booking on the other green doesn't clash
        if (cid === club_id && !greensClash({ green_type: green }, b, club)) return false;
        return true;
      });
      if (overlap) {
        if (cid !== club_id) {
          try {
            const ac = await base44.asServiceRole.entities.Club.filter({ id: cid });
            conflictClubName = ac[0]?.name || null;
          } catch { conflictClubName = null; }
        }
        const greenLabel = isDualGreens(club) ? ` on the ${green} green` : '';
        const msg = conflictClubName
          ? `This rink is already booked by ${conflictClubName} at this time`
          : `This rink is already booked${greenLabel} at this time`;
        return Response.json({ error: msg }, { status: 409 });
      }
    }

    // Determine booker identity — always the authenticated user (or the name they provided for display)
    // IMPORTANT: booker_email is ALWAYS forced to the authenticated user — it cannot be spoofed
    const isKioskAccount = club.kiosk_mode_enabled && club.kiosk_account_email && user.email === club.kiosk_account_email;

    // For kiosk accounts, allow the submitted booker_email (must be a club member) — otherwise force to user.email
    let finalBookerEmail = user.email;
    let finalBookerName = booker_name || user.full_name || user.email;

    if (isKioskAccount && booker_email && booker_email !== user.email) {
      // Verify the kiosk member is actually a member of this club
      const kioskMemberships = await base44.asServiceRole.entities.ClubMembership.filter({
        club_id,
        user_email: booker_email,
        status: 'approved',
      });
      if (!kioskMemberships[0]) {
        return Response.json({ error: 'Forbidden: kiosk booker is not a member of this club' }, { status: 403 });
      }
      finalBookerEmail = booker_email;
      finalBookerName = booker_name || kioskMemberships[0].user_name || booker_email;
    }

    // A member given selector access to one selection books that match's rinks as
    // approved, exactly like a club selector — until the end of match day.
    let elevatedSelector = false;
    if (selection_id) {
      // Use the array-returning signature supported by this SDK version.
      const selections = await base44.asServiceRole.entities.TeamSelection.filter(
        { id: selection_id, club_id }, '-created_date', 1
      );
      elevatedSelector = hasElevatedSelectorAccess(selections[0], user.email);
    }

    // Status: admins/stewards/selectors can create as approved; regular members always get pending (unless auto_approve)
    const isPrivileged = elevatedSelector || membership.role === 'admin' || membership.role === 'steward' || membership.role === 'selector';
    const status = (club.auto_approve_bookings || isPrivileged) ? 'approved' : 'pending';

    const booking = await base44.asServiceRole.entities.Booking.create({
      club_id,
      rink_number,
      green_type: green,
      date,
      start_time,
      end_time,
      status,
      competition_type: competition_type || null,
      competition_other: competition_other || '',
      booking_format: booking_format || null,
      booker_name: finalBookerName,
      booker_email: finalBookerEmail,
      notes: notes || '',
      rollup_members: rollup_members || [],
    });

    return Response.json({ success: true, booking });
  } catch (error) {
    console.error('createBooking error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}