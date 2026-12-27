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

export const OPEN_DRAW_ROUND_NAMES = ['Quarter Finals', 'Semi Finals'];

export const isOpenDrawRound = (name: string) => OPEN_DRAW_ROUND_NAMES.includes(name);

export function matchVersusLabel(
  match: any,
  roundIndex: number,
  matchIndex: number,
  getName: (entry: string) => string,
  openDraw = false,
): string {
  const name = (entry: any) => (entry ? getName(entry) : null);
  const player1 = name(match.player1);
  const player2 = name(match.player2);
  if (openDraw && (!player1 || !player2)) return 'Open draw';
  if (roundIndex === 0) {
    return `${player1 || 'TBD'} vs ${player2 || 'TBD'}`;
  }
  const firstGame = matchIndex * 2 + 1;
  const secondGame = matchIndex * 2 + 2;
  return `${player1 || `Winner of game ${firstGame}`} vs ${player2 || `Winner of game ${secondGame}`}`;
}

/**
 * Lays every game out on the day's session slots, honouring the manual
 * `schedule.session_assignments` ({ matchId: slotIndex }) when present.
 */
export function buildDaySessions(bracket: any, schedule: any, openDraw = false) {
  const rounds = bracket?.rounds || [];
  const rinkCount = schedule?.rinks_available || 4;
  const startTime = schedule?.start_time || '10:00';
  const minutesPerSlot = schedule?.minutes_per_round ?? 60;
  const rinkAssignments = schedule?.rink_assignments || {};
  const sessionAssignments = schedule?.session_assignments || {};
  // Per-session start time overrides ({ sessionIndex: 'HH:MM' })
  const sessionTimes = schedule?.session_times || {};

  const games: any[] = [];
  let offset = 0;

  rounds.forEach((round: any[], roundIndex: number) => {
    const byRink: Record<number, any[]> = {};
    round.forEach((match: any, matchIndex: number) => {
      const rink = Math.min(rinkAssignments[match.id] || (matchIndex % rinkCount) + 1, rinkCount);
      if (!byRink[rink]) byRink[rink] = [];
      byRink[rink].push({ match, matchIndex, rink });
    });

    const rinkNumbers = Object.keys(byRink).map(Number).sort((a, b) => a - b);
    const roundSessionCount = Math.max(1, ...rinkNumbers.map((rink) => byRink[rink].length));
    const name = roundName(rounds.length, roundIndex);
    const openDrawRound = openDraw && isOpenDrawRound(name);

    rinkNumbers.forEach((rink) => {
      byRink[rink].forEach((game, positionInRink) => {
        const assigned = sessionAssignments[game.match.id];
        games.push({
          ...game,
          roundIndex,
          roundName: name,
          openDraw: openDrawRound,
          slot: Number.isInteger(assigned) ? assigned : offset + positionInRink,
        });
      });
    });

    offset += roundSessionCount;
  });

  const highestSlot = games.reduce((max, game) => Math.max(max, game.slot), -1);
  const slotCount = Math.max(offset, highestSlot + 1, 0);

  const sessions = Array.from({ length: slotCount }, (_, index) => ({
    index,
    time: sessionTimes[index] || addMinutesToTime(startTime, index * minutesPerSlot),
    games: games.filter((game) => game.slot === index).sort((a, b) => a.rink - b.rink),
  }));

  return { sessions };
}

export function scheduleEndTime(bracket: any, schedule: any): string | null {
  const { sessions } = buildDaySessions(bracket, schedule);
  if (sessions.length === 0) return null;
  const lastTime = sessions.map((session) => session.time).sort().pop() as string;
  return addMinutesToTime(lastTime, schedule?.minutes_per_round ?? 60);
}