import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { verifyClubAdmin } from '../../shared/fixtureHelpers.ts';
import { resolveGreen, greenConfig, greensClash } from '../../shared/rinkConfig.ts';
import {
  buildRoundsWithSessions,
  formatTime12h,
  matchVersusLabel,
  scheduleEndTime,
} from '../../shared/tournamentSchedule.ts';

const FORMAT_LABELS = { singles: 'Singles', pairs: 'Pairs', triples: 'Triples', fours: 'Fours' };

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((error) => (error.status === 401 ? null : Promise.reject(error)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { clubId, tournamentId } = await req.json().catch(() => ({}));
    if (!clubId || !tournamentId) {
      return Response.json({ error: 'Missing clubId or tournamentId' }, { status: 400 });
    }

    if (!await verifyClubAdmin(base44, user, clubId)) {
      return Response.json({ error: 'Forbidden: must be a club admin' }, { status: 403 });
    }

    const tournaments = await base44.asServiceRole.entities.ClubTournament.filter({ id: tournamentId, club_id: clubId });
    const tournament = tournaments[0];
    if (!tournament) return Response.json({ error: 'Tournament not found' }, { status: 404 });
    if (!tournament.one_day_competition) {
      return Response.json({ error: 'This tournament is not a one day competition' }, { status: 400 });
    }

    const schedule = tournament.schedule || {};
    const date = schedule.date;
    if (!date) return Response.json({ error: 'Choose the day of the competition first' }, { status: 400 });

    const startTime = schedule.start_time || '10:00';
    const endTime = scheduleEndTime(tournament.bracket, schedule);
    if (!endTime || endTime <= startTime) {
      return Response.json({ error: 'The match day schedule has no games to book' }, { status: 400 });
    }

    const clubs = await base44.asServiceRole.entities.Club.filter({ id: clubId });
    const club = clubs[0];
    if (!club) return Response.json({ error: 'Club not found' }, { status: 404 });

    const green = resolveGreen(club, tournament.season);
    const config = greenConfig(club, green);

    const rounds = buildRoundsWithSessions(tournament.bracket, schedule);
    const rinks = [...new Set(rounds.flatMap((round) => round.sessions.flatMap((session) => session.games.map((game) => game.rink))))]
      .filter((rink) => rink >= 1 && rink <= config.rink_count)
      .sort((a, b) => a - b);
    if (rinks.length === 0) {
      return Response.json({ error: 'No rinks are assigned in the schedule' }, { status: 400 });
    }

    // Member names for the game lines written onto each booking
    const memberships = await base44.asServiceRole.entities.ClubMembership.filter({ club_id: clubId, status: 'approved' });
    const nameByEmail = {};
    memberships.forEach((m) => {
      nameByEmail[m.user_email] = m.user_name
        || [m.first_name, m.surname].filter(Boolean).join(' ')
        || m.user_email;
    });
    const getName = (entry) => {
      if (!entry) return '';
      return String(entry)
        .split('|')
        .map((e) => (e.startsWith('__ANO__') ? 'ANO' : (nameByEmail[e] || e)))
        .join(' / ');
    };

    // Re-booking replaces the rinks this feature booked for this tournament on this day
    const dayBookings = await base44.asServiceRole.entities.Booking.filter({ club_id: clubId, date });
    const previous = dayBookings.filter((b) => b.admin_notes === '__tournament__' && b.competition_other === tournament.name);
    for (const old of previous) {
      await base44.asServiceRole.entities.Booking.delete(old.id);
    }
    const activeOwn = dayBookings.filter(
      (b) => !previous.some((p) => p.id === b.id) && b.status !== 'cancelled' && b.status !== 'rejected',
    );

    // Affiliated clubs share the same physical rinks
    const affiliatedIds = Array.isArray(club.affiliated_club_ids) ? club.affiliated_club_ids : [];
    let activeAff = [];
    for (const aid of affiliatedIds) {
      const list = await base44.asServiceRole.entities.Booking.filter({ club_id: aid, date });
      activeAff = activeAff.concat(list.filter((b) => b.status !== 'cancelled' && b.status !== 'rejected'));
    }

    const clashes = [];
    for (const rink of rinks) {
      const clash = activeOwn.find((b) => b.rink_number === rink
        && startTime < b.end_time && endTime > b.start_time
        && greensClash({ green_type: green }, b, club))
        || activeAff.find((b) => b.rink_number === rink && startTime < b.end_time && endTime > b.start_time);
      if (clash) {
        clashes.push({
          rink,
          clashWith: {
            booker_name: clash.booker_name,
            start_time: clash.start_time,
            end_time: clash.end_time,
            competition_type: clash.competition_type,
          },
        });
      }
    }

    if (clashes.length > 0) {
      return Response.json({ success: false, clashes });
    }

    const adminName = user.first_name && user.surname
      ? `${user.first_name} ${user.surname}`
      : (user.full_name || user.email);

    const noteFor = (rink) => {
      const parts = [`${tournament.name} (one day competition)`];
      rounds.forEach((round) => {
        round.sessions.forEach((session) => {
          session.games.filter((game) => game.rink === rink).forEach(({ match, matchIndex }) => {
            const label = matchVersusLabel(match, round.roundIndex, matchIndex, getName);
            const when = round.sessions.length > 1
              ? `${round.name} session ${session.index + 1} (${formatTime12h(session.time)})`
              : `${round.name} (${formatTime12h(session.time)})`;
            parts.push(`${when}: ${label}`);
          });
        });
      });
      return parts.join(' · ');
    };

    const createdBookings = [];
    for (const rink of rinks) {
      const booking = await base44.asServiceRole.entities.Booking.create({
        club_id: clubId,
        rink_number: rink,
        green_type: green,
        date,
        start_time: startTime,
        end_time: endTime,
        status: 'approved',
        competition_type: 'Club',
        competition_other: tournament.name,
        booking_format: FORMAT_LABELS[tournament.comp_format] || null,
        booker_name: adminName,
        booker_email: user.email,
        notes: noteFor(rink),
        admin_notes: '__tournament__',
      });
      createdBookings.push(booking);
    }

    return Response.json({
      success: true,
      date,
      start_time: startTime,
      end_time: endTime,
      bookings: createdBookings,
    });
  } catch (error) {
    console.error('bookTournamentRinks error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}