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

// Groups each round into sessions: when a rink holds more than one game in a round,
// the second game on that rink is played in the next session.
export const buildRoundsWithSessions = (bracket, schedule) => {
  const rounds = bracket?.rounds || [];
  const rinks = schedule?.rinks_available || 4;
  const startTime = schedule?.start_time || '10:00';
  const minutesPerRound = schedule?.minutes_per_round ?? 60;
  const assignments = schedule?.rink_assignments || {};

  let cursor = startTime;

  return rounds.map((round, roundIndex) => {
    const byRink = {};
    round.forEach((match, matchIndex) => {
      const rink = Math.min(assignments[match.id] || (matchIndex % rinks) + 1, rinks);
      if (!byRink[rink]) byRink[rink] = [];
      byRink[rink].push(match);
    });

    const rinkNumbers = Object.keys(byRink).map(Number).sort((a, b) => a - b);
    const sessionCount = Math.max(1, ...rinkNumbers.map((rink) => byRink[rink].length));

    const sessions = Array.from({ length: sessionCount }, (_, sessionIndex) => ({
      index: sessionIndex,
      time: addMinutesToTime(cursor, sessionIndex * minutesPerRound),
      games: rinkNumbers
        .filter((rink) => byRink[rink][sessionIndex])
        .map((rink) => ({ rink, match: byRink[rink][sessionIndex] })),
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
};