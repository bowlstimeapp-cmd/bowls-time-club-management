export const roundName = (totalRounds, index) => {
  const remaining = totalRounds - index;
  if (remaining === 1) return 'Final';
  if (remaining === 2) return 'Semi Finals';
  if (remaining === 3) return 'Quarter Finals';
  return `Round ${index + 1}`;
};

export const addMinutesToTime = (time, minutes) => {
  const [hours, mins] = (time || '10:00').split(':').map(Number);
  const total = (hours * 60 + mins + minutes + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

export const formatTime12h = (time) => {
  const [hours, mins] = (time || '10:00').split(':').map(Number);
  const suffix = hours >= 12 ? 'pm' : 'am';
  const hour = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour}:${String(mins).padStart(2, '0')}${suffix}`;
};

// Rounds that can be drawn openly instead of following the bracket feeders
export const OPEN_DRAW_ROUND_NAMES = ['Quarter Finals', 'Semi Finals'];

export const isOpenDrawRound = (roundName) => OPEN_DRAW_ROUND_NAMES.includes(roundName);

// The player who came through a feeder game, once that game has a winner.
const feederWinner = (rounds, roundIndex, feederMatchIndex) =>
  rounds?.[roundIndex - 1]?.[feederMatchIndex]?.winner || null;

// A game in round 2 onwards is fed by two games from the round before.
// A decided feeder game shows the player who is through; an undecided one
// reads "Winner of game 1" / "Winner of game 2".
// An open draw round reads "Open draw" until its players are known.
export const matchVersusLabel = (match, roundIndex, matchIndex, getName, openDraw = false, rounds = null) => {
  const name = (entry) => (entry ? getName(entry) : null);
  const player1 = name(match.player1);
  const player2 = name(match.player2);
  if (openDraw && (!player1 || !player2)) return 'Open draw';
  if (roundIndex === 0) {
    return `${player1 || 'TBD'} vs ${player2 || 'TBD'}`;
  }
  const firstGameIndex = matchIndex * 2;
  const secondGameIndex = matchIndex * 2 + 1;
  const through1 = name(feederWinner(rounds, roundIndex, firstGameIndex));
  const through2 = name(feederWinner(rounds, roundIndex, secondGameIndex));
  return `${player1 || through1 || `Winner of game ${firstGameIndex + 1}`} vs ${player2 || through2 || `Winner of game ${secondGameIndex + 1}`}`;
};

/**
 * Lays every game out on the day's session slots.
 *
 * By default each round runs after the round before it, and games sharing a rink
 * in a round go into consecutive sessions. `schedule.session_assignments`
 * ({ matchId: slotIndex }) overrides that per game, so a round 2 game can be
 * dropped into an earlier session and played alongside round 1.
 */
export const buildDaySessions = (bracket, schedule, openDraw = false) => {
  const rounds = bracket?.rounds || [];
  const rinkCount = schedule?.rinks_available || 4;
  const startTime = schedule?.start_time || '10:00';
  const minutesPerSlot = schedule?.minutes_per_round ?? 60;
  const rinkAssignments = schedule?.rink_assignments || {};
  const sessionAssignments = schedule?.session_assignments || {};
  // Per-session start time overrides ({ sessionIndex: 'HH:MM' })
  const sessionTimes = schedule?.session_times || {};

  const games = [];
  let offset = 0;

  rounds.forEach((round, roundIndex) => {
    const byRink = {};
    round.forEach((match, matchIndex) => {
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
};

// When the last game of the day finishes.
export const scheduleEndTime = (bracket, schedule) => {
  const { sessions } = buildDaySessions(bracket, schedule);
  if (sessions.length === 0) return null;
  const lastTime = sessions.map((session) => session.time).sort().pop();
  return addMinutesToTime(lastTime, schedule?.minutes_per_round ?? 60);
};