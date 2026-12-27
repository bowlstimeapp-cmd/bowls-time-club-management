// Single-day knockout schedule helpers shared by the tournament rink booking function.
// Mirrors src/lib/tournamentSchedule.js (the browser cannot import from base44/shared).

export function roundName(totalRounds: number, index: number): string {
  const remaining = totalRounds - index;
  if (remaining === 1) return 'Final';
  if (remaining === 2) return 'Semi Finals';
  if (remaining === 3) return 'Quarter Finals';
  return `Round ${index + 1}`;
}

export function addMinutesToTime(time: string, minutes: number): string {
  const [hours, mins] = (time || '10:00').split(':').map(Number);
  const total = (hours * 60 + mins + minutes + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function formatTime12h(time: string): string {
  const [hours, mins] = (time || '10:00').split(':').map(Number);
  const suffix = hours >= 12 ? 'pm' : 'am';
  const hour = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour}:${String(mins).padStart(2, '0')}${suffix}`;
}

export function buildRoundsWithSessions(bracket: any, schedule: any) {
  const rounds = bracket?.rounds || [];
  const rinks = schedule?.rinks_available || 4;
  const startTime = schedule?.start_time || '10:00';
  const minutesPerRound = schedule?.minutes_per_round ?? 60;
  const assignments = schedule?.rink_assignments || {};

  let cursor = startTime;

  return rounds.map((round: any[], roundIndex: number) => {
    const byRink: Record<number, any[]> = {};
    round.forEach((match: any, matchIndex: number) => {
      const rink = Math.min(assignments[match.id] || (matchIndex % rinks) + 1, rinks);
      if (!byRink[rink]) byRink[rink] = [];
      byRink[rink].push({ match, matchIndex });
    });

    const rinkNumbers = Object.keys(byRink).map(Number).sort((a, b) => a - b);
    const sessionCount = Math.max(1, ...rinkNumbers.map((rink) => byRink[rink].length));

    const sessions = Array.from({ length: sessionCount }, (_, sessionIndex) => ({
      index: sessionIndex,
      time: addMinutesToTime(cursor, sessionIndex * minutesPerRound),
      games: rinkNumbers
        .filter((rink) => byRink[rink][sessionIndex])
        .map((rink) => ({ rink, ...byRink[rink][sessionIndex] })),
    })).filter((session) => session.games.length > 0);

    const roundStartTime = cursor;
    cursor = addMinutesToTime(cursor, sessionCount * minutesPerRound);

    return {
      roundIndex,
      name: roundName(rounds.length, roundIndex),
      startTime: roundStartTime,
      sessions,
    };
  });
}

export function scheduleEndTime(bracket: any, schedule: any): string | null {
  const rounds = buildRoundsWithSessions(bracket, schedule);
  if (rounds.length === 0) return null;
  const lastRound = rounds[rounds.length - 1];
  const lastSession = lastRound.sessions[lastRound.sessions.length - 1];
  if (!lastSession) return null;
  return addMinutesToTime(lastSession.time, schedule?.minutes_per_round ?? 60);
}

export function matchVersusLabel(
  match: any,
  roundIndex: number,
  matchIndex: number,
  getName: (entry: string) => string,
): string {
  const name = (entry: any) => (entry ? getName(entry) : null);
  if (roundIndex === 0) {
    return `${name(match.player1) || 'TBD'} vs ${name(match.player2) || 'TBD'}`;
  }
  const firstGame = matchIndex * 2 + 1;
  const secondGame = matchIndex * 2 + 2;
  return `${name(match.player1) || `Winner of game ${firstGame}`} vs ${name(match.player2) || `Winner of game ${secondGame}`}`;
}