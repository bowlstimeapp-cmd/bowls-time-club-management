// Auth + time helpers shared across fixture backend functions.
// Inlined pattern mirrors updateClubSettings/createBooking — kept here to avoid
// duplicating across createFixture, updateFixture, deleteFixture, bookFixtureRinks.

export function isPlatformAdmin(user) {
  return user?.role === 'admin';
}

export async function getClubMembership(base44, userEmail, clubId) {
  const results = await base44.asServiceRole.entities.ClubMembership.filter({
    club_id: clubId, user_email: userEmail, status: 'approved',
  });
  return results[0] || null;
}

export async function verifyClubAdmin(base44, user, clubId) {
  if (isPlatformAdmin(user)) return true;
  const membership = await getClubMembership(base44, user.email, clubId);
  return !!(membership && membership.role === 'admin');
}

// Match types (TeamSelection.competition) that a fixture can auto-create a
// draft selection for. Shared by createFixture and updateFixture.
export const SELECTION_ENUM = ['Bramley', 'Wessex League', 'Denny', 'Top Club'];

/** Which TeamSelection.competition value a Competition name maps to, if any. */
export function matchSelectionType(competitionName) {
  const name = (competitionName || '').trim().toLowerCase();
  return SELECTION_ENUM.find((e) => e.toLowerCase() === name) || null;
}

/**
 * The draft selection's details, mirrored from the fixture it belongs to:
 * match type, opponent, date, start/finish time and venue.
 * Used by createFixture and updateFixture so the two always agree.
 */
export function selectionFieldsFromFixture(fixture, competition) {
  const venue = fixture.venue === 'Home' || fixture.venue === 'Away' ? fixture.venue : '';
  return {
    competition: (competition?.name || '').trim(),
    match_date: fixture.date,
    match_start_time: fixture.time || '',
    match_end_time: fixture.finish_time || '',
    opponent: fixture.opponent || '',
    match_name: fixture.opponent || '',
    friendly_location: venue,
  };
}

/** Any approved member of the club (platform admins always pass). */
export async function verifyApprovedMember(base44, user, clubId) {
  if (isPlatformAdmin(user)) return true;
  return !!(await getClubMembership(base44, user.email, clubId));
}

/** Club admin or selector — the same permission the selection editor requires. */
export async function verifySelectorAccess(base44, user, clubId) {
  if (isPlatformAdmin(user)) return true;
  const membership = await getClubMembership(base44, user.email, clubId);
  return !!(membership && (membership.role === 'admin' || membership.role === 'selector'));
}

/** Which players a fixture is open to. */
export const FIXTURE_GENDERS = ['mixed', 'men', 'women'];

export function normaliseFixtureGender(value) {
  return FIXTURE_GENDERS.includes(value) ? value : 'mixed';
}

/** True when a member with this recorded gender may sign up for / be picked in the fixture. */
export function memberMatchesFixtureGender(fixtureGender, memberGender) {
  const g = normaliseFixtureGender(fixtureGender);
  if (g === 'mixed') return true;
  const m = String(memberGender || '').toLowerCase();
  return g === 'men' ? m === 'male' : m === 'female';
}

export function memberDisplayName(membership) {
  if (!membership) return '';
  if (membership.first_name && membership.surname) return `${membership.first_name} ${membership.surname}`;
  return membership.user_name || membership.user_email || '';
}

export async function verifyBelongsToClub(base44, entityName, recordId, clubId) {
  const records = await base44.asServiceRole.entities[entityName].filter({ id: recordId });
  if (!records[0]) return null;
  if (records[0].club_id && records[0].club_id !== clubId) return null;
  return records[0];
}

export function addHoursToTime(timeStr, hours) {
  const [h, m] = timeStr.split(':').map(Number);
  const totalMinutes = h * 60 + m + hours * 60;
  const newH = Math.floor(totalMinutes / 60) % 24;
  const newM = totalMinutes % 60;
  return String(newH).padStart(2, '0') + ':' + String(newM).padStart(2, '0');
}

export function generateSessions(startTime, endTime, club) {
  if (club.use_custom_sessions && club.custom_sessions && club.custom_sessions.length > 0) {
    return club.custom_sessions.filter(s =>
      s.start < endTime && s.end > startTime
    );
  }

  const sessions = [];
  let current = startTime;
  const durationMinutes = Math.round((club.session_duration || 2) * 60);

  while (current < endTime) {
    const [h, m] = current.split(':').map(Number);
    const totalMinutes = h * 60 + m + durationMinutes;
    let sessionEnd = String(Math.floor(totalMinutes / 60) % 24).padStart(2, '0') + ':' + String(totalMinutes % 60).padStart(2, '0');

    if (sessionEnd > endTime) sessionEnd = endTime;

    sessions.push({ start: current, end: sessionEnd });
    current = sessionEnd;
  }

  return sessions;
}