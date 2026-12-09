import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { verifyApprovedMember, verifyBelongsToClub, getClubMembership, memberMatchesFixtureGender } from '../../shared/fixtureHelpers.ts';

const STATUSES = ['available', 'unavailable'];
const POSITIONS = ['1', '2', '3', 'skip'];

/**
 * Set the signed-in member's availability for one club fixture.
 * One FixtureInterest record per member per fixture.
 *   status null -> delete the record (always allowed)
 *   unavailable -> preferred_position is cleared
 * The member's email always comes from the session.
 */
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { club_id, fixture_id, status = null, preferred_position = null } = await req.json().catch(() => ({}));
    if (!club_id || !fixture_id) {
      return Response.json({ error: 'Missing required fields: club_id, fixture_id' }, { status: 400 });
    }
    if (status !== null && !STATUSES.includes(status)) {
      return Response.json({ error: 'status must be available, unavailable or null' }, { status: 400 });
    }
    const position = POSITIONS.includes(preferred_position) ? preferred_position : null;

    if (!await verifyApprovedMember(base44, user, club_id)) {
      return Response.json({ error: 'Forbidden: must be an approved club member' }, { status: 403 });
    }

    const fixture = await verifyBelongsToClub(base44, 'ClubFixture', fixture_id, club_id)
      .catch(() => null);
    if (!fixture) {
      return Response.json({ error: 'Fixture not found or does not belong to this club' }, { status: 404 });
    }

    const existing = await base44.asServiceRole.entities.FixtureInterest.filter({
      club_id,
      fixture_id,
      user_email: user.email,
    });

    // Clearing is always allowed, even if the fixture has since been un-broadcast
    if (status === null) {
      if (existing[0]) await base44.asServiceRole.entities.FixtureInterest.delete(existing[0].id);
      return Response.json({ success: true, status: null, preferred_position: null });
    }

    // Unavailable never carries a preferred position
    const nextPosition = status === 'available' ? position : null;

    if (existing[0]) {
      await base44.asServiceRole.entities.FixtureInterest.update(existing[0].id, {
        status,
        preferred_position: nextPosition,
      });
      return Response.json({ success: true, status, preferred_position: nextPosition });
    }

    // New records only: the fixture must be open, upcoming and open to this member
    const today = new Date().toISOString().slice(0, 10);
    if (!fixture.date || fixture.date < today) {
      return Response.json({ error: 'This fixture has passed' }, { status: 400 });
    }
    if (fixture.broadcast !== true) {
      return Response.json({ error: 'This fixture is not open for sign-up' }, { status: 400 });
    }

    const membership = await getClubMembership(base44, user.email, club_id);
    if (membership && !memberMatchesFixtureGender(fixture.gender, membership.gender)) {
      return Response.json({
        error: fixture.gender === 'men'
          ? "This fixture is for male members only"
          : "This fixture is for female members only",
      }, { status: 400 });
    }

    await base44.asServiceRole.entities.FixtureInterest.create({
      club_id,
      fixture_id,
      user_email: user.email,
      status,
      preferred_position: nextPosition,
    });
    return Response.json({ success: true, status, preferred_position: nextPosition });
  } catch (error) {
    console.error('toggleFixtureInterest error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}