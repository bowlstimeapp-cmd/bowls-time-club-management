/**
 * Shared bracket generation logic.
 * Extracted from TournamentEditor so it can be reused anywhere (e.g. Draw Competition feature).
 */

const FORMAT_SIZES = { singles: 1, pairs: 2, triples: 3, fours: 4 };

/**
 * Build a knockout bracket from an ordered list of first-round slots.
 * Slot order runs down the draw: slots 0 and 1 meet in the first match, 2 and 3 in the
 * next, and so on. An empty slot is a bye.
 *
 * @param {(string|null)[]} ordered - Ordered first-round slots
 * @returns {{ rounds: object[], players: string[] }} bracket
 */
export function buildBracketFromOrder(ordered) {
  const entries = ordered.filter(Boolean);
  const bracketSize = Math.pow(2, Math.ceil(Math.log2(Math.max(entries.length, 2))));
  const slots = [...ordered];
  while (slots.length < bracketSize) slots.push(null);

  const rounds = [];
  const firstRound = [];
  for (let i = 0; i < bracketSize / 2; i++) {
    const match = {
      id: `r1_m${i}`,
      player1: slots[i * 2] || null,
      player2: slots[i * 2 + 1] || null,
      winner: null,
    };
    if (match.player1 && !match.player2) {
      match.winner = match.player1;
      match.is_walkover = true;
      match.score_status = 'accepted';
      match.player1_score = 1;
      match.player2_score = 0;
    } else if (!match.player1 && match.player2) {
      match.winner = match.player2;
      match.is_walkover = true;
      match.score_status = 'accepted';
      match.player1_score = 0;
      match.player2_score = 1;
    }
    firstRound.push(match);
  }
  rounds.push(firstRound);

  let prevRoundSize = firstRound.length;
  let roundNum = 2;
  while (prevRoundSize > 1) {
    const round = [];
    for (let i = 0; i < prevRoundSize / 2; i++) {
      round.push({ id: `r${roundNum}_m${i}`, player1: null, player2: null, winner: null });
    }
    rounds.push(round);
    prevRoundSize = round.length;
    roundNum++;
  }

  // Propagate bye (walkover) winners into the next round
  if (rounds.length > 1) {
    firstRound.forEach((match, i) => {
      if (match.winner && match.is_walkover) {
        const nextIdx = Math.floor(i / 2);
        if (i % 2 === 0) rounds[1][nextIdx].player1 = match.winner;
        else rounds[1][nextIdx].player2 = match.winner;
      }
    });
  }

  return { rounds, players: entries };
}

/**
 * Generate a randomly drawn knockout bracket from an array of entry strings.
 * For singles, entries are player emails.
 * For pairs/triples/fours, entries are "email1|email2|..." joined strings.
 *
 * @param {string[]} entries  - Array of entry identifiers
 * @returns {{ rounds: object[], players: string[] }} bracket
 */
export function generateKnockoutBracket(entries) {
  if (entries.length < 2) return null;

  const shuffled = [...entries].sort(() => Math.random() - 0.5);
  const bracketSize = Math.pow(2, Math.ceil(Math.log2(shuffled.length)));
  const byeCount = bracketSize - shuffled.length;

  const entriesWithByes = [...shuffled];
  const byeInterval = shuffled.length > 0 ? Math.floor(bracketSize / (byeCount || 1)) : 0;
  for (let i = 0; i < byeCount; i++) {
    const position = Math.min((i + 1) * byeInterval - 1, entriesWithByes.length);
    entriesWithByes.splice(position, 0, null);
  }

  const bracket = buildBracketFromOrder(entriesWithByes);
  return { ...bracket, players: shuffled };
}

/**
 * Build the list of draw entries from competition entries.
 * For singles: array of user_emails.
 * For pairs/triples/fours: array of "lead|member1|member2..." strings.
 */
export function buildDrawEntries(compEntries, compType) {
  const teamSize = FORMAT_SIZES[compType] || 1;
  return compEntries.map(entry => {
    const members = [entry.user_email, ...(entry.team_members || []).map(m => m.email)];
    return members.slice(0, teamSize).join('|');
  });
}