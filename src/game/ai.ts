import { Card, JACK, RANKS, Rank, isSpecial, makeCard, shuffle } from './cards';
import { GameState, Team, unseenCards } from './engine';
import { findCaptures } from './rules';

export interface Move {
  cardId: string;
  /** Table card ids to take, or null to put the card on the table. */
  captureIds: string[] | null;
}

/** How strong the computer players are. */
export type Level = 'easy' | 'normal' | 'hard';
export const LEVELS: Level[] = ['easy', 'normal', 'hard'];
export const DEFAULT_LEVEL: Level = 'normal';
export const LEVEL_LABEL: Record<Level, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };

/** How much a set of cards is worth to whoever collects it. */
export function cardsValue(cards: Card[]): number {
  return cards.reduce((v, c) => v + 1 + (c.suit === 'C' ? 0.6 : 0) + (isSpecial(c) ? 5 : 0), 0);
}

/**
 * Jack timing model. Each other player's turn, the table keeps this share of its value
 * (others capture some of it) and gains this much (cards put down).
 */
const TABLE_KEEP = 0.9;
const TABLE_GROWTH = 0.6;
/** Putting a Jack down without capturing gives up its sweep entirely. */
const JACK_DROP_PENALTY = 1;
/** How much we fear what the next (opposing) player can take from the table we leave. */
const RISK_WEIGHT = 0.9;
/**
 * A card put down may be taken later even if nobody can take it right now, so between
 * two otherwise equal cards (2♣ or 2♦) the computer puts down the cheaper one.
 */
const DROP_VALUE_SHARE = 0.05;

export function legalMoves(state: GameState, seat: number): Move[] {
  const moves: Move[] = [];
  for (const card of state.players[seat].hand) {
    moves.push({ cardId: card.id, captureIds: null });
    for (const capture of findCaptures(card, state.table)) {
      moves.push({ cardId: card.id, captureIds: capture.map((c) => c.id) });
    }
  }
  return moves;
}

/** Values a set of cards from one team's point of view. */
type Valuer = (cards: Card[]) => number;

/** Chance that a hand of `handSize` cards holds at least one of `count` cards among `unseen`. */
type HoldChance = (count: number, unseen: number, handSize: number) => number;

/** Quick estimate: as if each card in the hand were drawn independently. */
const roughHoldChance: HoldChance = (count, unseen, handSize) => 1 - Math.pow(1 - count / unseen, handSize);

/** Exact chance (drawing without replacement): with no deck left it is 1 whenever the cards exist. */
const exactHoldChance: HoldChance = (count, unseen, handSize) => {
  let none = 1;
  for (let i = 0; i < handSize; i++) {
    if (unseen - i <= 0) return 1;
    none *= Math.max(0, unseen - count - i) / (unseen - i);
  }
  return 1 - none;
};

interface Thinking {
  /** Value of cards to the computer's team. */
  mine: Valuer;
  /** Value of cards to the other team (what we lose if they take them). */
  theirs: Valuer;
  holdChance: HoldChance;
}

/**
 * Expected value the next player could take from `table`, estimated from the ranks
 * still unseen by `seat` (cards in other hands and in the deck).
 *
 * Every rank that could capture something counts, not just the most dangerous one:
 * the opponent plays their best capture, so we add up each capture's value times the
 * chance it is their best option (they hold that rank but none that takes more).
 * A table with many ways to make 11 (e.g. after putting down an Ace or a 2) is
 * therefore riskier than one with a single way, even if the worst case is the same.
 */
function opponentThreat(state: GameState, seat: number, table: Card[], thinking: Thinking): number {
  if (table.length === 0) return 0;
  const nextSeat = (seat + 1) % state.players.length;
  const handSize = state.players[nextSeat].hand.length || (state.deck.length > 0 ? 4 : 0);
  if (handSize === 0) return 0;

  const unseen = unseenCards(state, seat);
  if (unseen.length === 0) return 0;

  const options: { value: number; p: number }[] = [];
  for (const rank of RANKS) {
    const count = unseen.filter((c) => c.rank === rank).length;
    if (count === 0) continue;
    const probe = makeCard(rank as Rank, 'S');
    let best = 0;
    for (const capture of findCaptures(probe, table)) best = Math.max(best, thinking.theirs(capture) + 1);
    if (best > 0) options.push({ value: best, p: thinking.holdChance(count, unseen.length, handSize) });
  }
  options.sort((a, b) => b.value - a.value);
  let expected = 0;
  let noBetter = 1;
  for (const { value, p } of options) {
    expected += value * p * noBetter;
    noBetter *= 1 - p;
  }
  return expected;
}

/**
 * Chance that at least one opponent of `seat` holds a Jack, judged only from what `seat`
 * knows: Jacks not in its own hand, on the table or in the captured piles may be in any
 * other hand or in the deck. Hand sizes are public.
 */
export function opponentJackChance(state: GameState, seat: number): number {
  const unseen = unseenCards(state, seat);
  const jacks = unseen.filter((c) => c.rank === JACK).length;
  if (jacks === 0) return 0;
  const team = state.players[seat].team;
  let none = 1;
  state.players.forEach((p, i) => {
    if (i !== seat && p.team !== team) none *= Math.pow(1 - jacks / unseen.length, p.hand.length);
  });
  return 1 - none;
}

/**
 * What `seat` expects to sweep with a Jack if it holds it instead of using it now.
 * Every hand must be played out before the next deal, so the Jack can wait at most
 * until this player's last card of the round; on that card it is worth using whatever
 * is there. Waiting pays when the table is small and no opponent can sweep it first.
 */
export function jackHoldValue(state: GameState, seat: number): number {
  const turnsLeft = state.players[seat].hand.length - 1;
  if (turnsLeft <= 0) return 0;
  const otherTurns = turnsLeft * (state.players.length - 1);
  let later = cardsValue(state.table.filter((c) => c.rank <= JACK));
  for (let t = 0; t < otherTurns; t++) later = later * TABLE_KEEP + TABLE_GROWTH;
  // If an opponent sweeps first, only what builds up afterwards is left for us.
  const afterSweep = TABLE_GROWTH * turnsLeft;
  const pOpp = opponentJackChance(state, seat);
  return (1 - pOpp) * later + pOpp * afterSweep;
}

function evaluate(state: GameState, seat: number, move: Move, jackHold: number, thinking: Thinking): number {
  const card = state.players[seat].hand.find((c) => c.id === move.cardId)!;
  // Using the Jack now gives up what it would sweep later. The Jack itself ends up in our
  // pile either way, so it only counts as a gain if this is its last chance (jackHold 0).
  const spend = card.rank === JACK && jackHold > 0 ? jackHold + thinking.mine([card]) : 0;
  if (move.captureIds) {
    const ids = new Set(move.captureIds);
    const taken = state.table.filter((c) => ids.has(c.id));
    const remaining = state.table.filter((c) => !ids.has(c.id));
    return thinking.mine([card, ...taken]) - spend - RISK_WEIGHT * opponentThreat(state, seat, remaining, thinking);
  }
  const dropPenalty = (card.rank === JACK ? JACK_DROP_PENALTY : 0) + DROP_VALUE_SHARE * cardsValue([card]);
  return -spend - dropPenalty - RISK_WEIGHT * opponentThreat(state, seat, [...state.table, card], thinking);
}

/* ------------------------------------------------------------------ Hard level */

const CLUBS_IN_DECK = 13;
const DECK_SIZE = 52;
/** One point is worth this many "cards" on the scale used by cardsValue. */
const POINT_VALUE = 5;
/** Share of the plain card value Hard keeps on top of its point-based value. */
const SETTLED_SHARE = 0.1;

/** P(have + X >= need) for X ~ Binomial(rest, 1/2): the chance to reach `need` if the rest splits evenly. */
function reachChance(have: number, rest: number, need: number): number {
  const short = need - have;
  if (short <= 0) return 1;
  if (short > rest) return 0;
  // Sum the upper tail of Binomial(rest, 1/2).
  let coef = 1; // C(rest, 0)
  let tail = 0;
  for (let k = 0; k <= rest; k++) {
    if (k >= short) tail += coef;
    coef = (coef * (rest - k)) / (k + 1);
  }
  return tail / Math.pow(2, rest);
}

/**
 * Hard level: values cards by how much they change the team's chance of winning
 * "most cards" (27 of 52) and "most clubs" (7 of 13), given what both teams have
 * already collected. A card that completes 27 or the 7th club is worth a lot; once a
 * point is settled, more of the same is worth nothing.
 */
function thresholdValuer(state: GameState, team: Team): Valuer {
  const mine = state.piles[team];
  const theirs = state.piles[team === 0 ? 1 : 0];
  const myCards = mine.length;
  const myClubs = mine.filter((c) => c.suit === 'C').length;
  const restCards = DECK_SIZE - myCards - theirs.length;
  const restClubs = CLUBS_IN_DECK - myClubs - theirs.filter((c) => c.suit === 'C').length;
  const cardsNeed = DECK_SIZE / 2 + 1;
  const clubsNeed = Math.ceil(CLUBS_IN_DECK / 2);
  const baseCards = reachChance(myCards, restCards, cardsNeed);
  const baseClubs = reachChance(myClubs, restClubs, clubsNeed);

  return (cards) => {
    const n = cards.length;
    const clubs = cards.filter((c) => c.suit === 'C').length;
    const specials = cards.filter(isSpecial).length;
    const cardsGain = reachChance(myCards + n, restCards - n, cardsNeed) - baseCards;
    const clubsGain = reachChance(myClubs + clubs, restClubs - clubs, clubsNeed) - baseClubs;
    // A small share of the plain card value keeps taking cards worthwhile once a point
    // is settled, so Hard never passes up a free capture.
    return POINT_VALUE * (2 * cardsGain + clubsGain + specials) + SETTLED_SHARE * cardsValue(cards);
  };
}

/** Compact position for the end-of-hand search. */
interface Endgame {
  hands: Card[][];
  table: Card[];
  cards: [number, number];
  clubs: [number, number];
  specials: [number, number];
  /** Team of the last capturer, who collects the leftovers. */
  last: Team | null;
}

function endgameScore(pos: Endgame, team: Team): number {
  const cards: [number, number] = [pos.cards[0], pos.cards[1]];
  const clubs: [number, number] = [pos.clubs[0], pos.clubs[1]];
  const specials: [number, number] = [pos.specials[0], pos.specials[1]];
  if (pos.last !== null) {
    cards[pos.last] += pos.table.length;
    clubs[pos.last] += pos.table.filter((c) => c.suit === 'C').length;
    specials[pos.last] += pos.table.filter(isSpecial).length;
  }
  const points = [specials[0], specials[1]];
  if (cards[0] !== cards[1]) points[cards[0] > cards[1] ? 0 : 1] += 2;
  if (clubs[0] !== clubs[1]) points[clubs[0] > clubs[1] ? 0 : 1] += 1;
  const other = team === 0 ? 1 : 0;
  // Points decide; card and club margins only break ties (they never add up to 1 point).
  return points[team] - points[other] + 0.002 * (cards[team] - cards[other]) + 0.004 * (clubs[team] - clubs[other]);
}

function endgameMoves(hand: Card[], table: Card[]): { card: Card; taken: Card[] | null }[] {
  const moves: { card: Card; taken: Card[] | null }[] = [];
  for (const card of hand) {
    // Captures come before putting the same card down, so on an equal result the
    // computer takes rather than drops a card that could have captured.
    for (const taken of findCaptures(card, table)) moves.push({ card, taken });
    moves.push({ card, taken: null });
  }
  return moves;
}

function applyEndgame(pos: Endgame, seat: number, team: Team, card: Card, taken: Card[] | null): Endgame {
  const hands = pos.hands.slice();
  hands[seat] = hands[seat].filter((c) => c !== card);
  if (!taken) return { ...pos, hands, table: [...pos.table, card] };
  const got = [card, ...taken];
  const add = (pair: [number, number], n: number): [number, number] =>
    team === 0 ? [pair[0] + n, pair[1]] : [pair[0], pair[1] + n];
  return {
    hands,
    table: pos.table.filter((c) => !taken.includes(c)),
    cards: add(pos.cards, got.length),
    clubs: add(pos.clubs, got.filter((c) => c.suit === 'C').length),
    specials: add(pos.specials, got.filter(isSpecial).length),
    last: team,
  };
}

/** Best result for `team` with everyone playing perfectly (alpha-beta search). */
function searchEndgame(
  pos: Endgame,
  turn: number,
  teams: Team[],
  team: Team,
  alpha: number,
  beta: number,
): number {
  const hand = pos.hands[turn];
  if (hand.length === 0) return endgameScore(pos, team);
  const next = (turn + 1) % pos.hands.length;
  const maximizing = teams[turn] === team;
  let best = maximizing ? -Infinity : Infinity;
  for (const { card, taken } of endgameMoves(hand, pos.table)) {
    const value = searchEndgame(applyEndgame(pos, turn, teams[turn], card, taken), next, teams, team, alpha, beta);
    if (maximizing) {
      best = Math.max(best, value);
      alpha = Math.max(alpha, value);
    } else {
      best = Math.min(best, value);
      beta = Math.min(beta, value);
    }
    if (beta <= alpha) break;
  }
  return best;
}

function teamCounts(piles: Card[][], pred: (c: Card) => boolean): [number, number] {
  return [piles[0].filter(pred).length, piles[1].filter(pred).length];
}

/** In 2 vs 2 the last round is searched only once this few cards are left in all hands. */
const SEARCH_CARDS_2V2 = 8;
/** How many possible layouts of the unseen cards the 2 vs 2 search tries. */
const SEARCH_SAMPLES_2V2 = 16;

/**
 * Last round of the hand: the deck is empty, so every card the computer has not seen is
 * in another player's hand. That is plain card counting (it never looks at a hand).
 * In 1 vs 1 it pins down the opponent's hand exactly, which makes the rest of the hand
 * a puzzle with a known answer: which King to keep for the last capture, who holds the
 * last Queen, which cards settle 27 cards or 7 clubs. In 2 vs 2 the unseen cards could
 * be in any of three hands, so it tries many possible layouts and picks the move that
 * does best across them.
 */
function solveLastRound(state: GameState, seat: number, random: () => number): Move | null {
  if (state.deck.length > 0) return null;
  const n = state.players.length;
  const sizes = state.players.map((p) => p.hand.length);
  const unseen = unseenCards(state, seat);
  if (unseen.length !== sizes.reduce((a, b) => a + b, 0) - sizes[seat]) return null;
  const exact = n === 2;
  if (!exact && unseen.length + sizes[seat] > SEARCH_CARDS_2V2) return null;

  const teams = state.players.map((p) => p.team);
  const team = teams[seat];
  const base: Endgame = {
    hands: [],
    table: state.table,
    cards: [state.piles[0].length, state.piles[1].length],
    clubs: teamCounts(state.piles, (c) => c.suit === 'C'),
    specials: teamCounts(state.piles, isSpecial),
    last: state.lastCapturer === null ? null : state.players[state.lastCapturer].team,
  };
  const myHand = state.players[seat].hand;
  const moves = endgameMoves(myHand, state.table);
  const totals = moves.map(() => 0);
  const samples = exact ? 1 : SEARCH_SAMPLES_2V2;

  for (let s = 0; s < samples; s++) {
    // Deal the unseen cards into the other hands (a random layout in 2 vs 2).
    const pool = exact ? unseen : shuffle(unseen, random);
    const hands: Card[][] = [];
    let at = 0;
    for (let i = 0; i < n; i++) {
      if (i === seat) hands.push(myHand);
      else {
        hands.push(pool.slice(at, at + sizes[i]));
        at += sizes[i];
      }
    }
    const pos = { ...base, hands };
    moves.forEach(({ card, taken }, m) => {
      totals[m] += searchEndgame(applyEndgame(pos, seat, team, card, taken), (seat + 1) % n, teams, team, -Infinity, Infinity);
    });
  }

  let best = 0;
  for (let m = 1; m < moves.length; m++) if (totals[m] > totals[best] + 1e-9) best = m;
  // Putting down 2♣ or 2♦ may end the hand equally well (nobody can take a 2 any more);
  // then put down the cheaper card and keep the special one in hand.
  if (!moves[best].taken) {
    for (let m = 0; m < moves.length; m++) {
      const { card, taken } = moves[m];
      if (
        !taken &&
        card.rank === moves[best].card.rank &&
        cardsValue([card]) < cardsValue([moves[best].card]) &&
        Math.abs(totals[m] - totals[best]) <= 1e-9
      ) {
        best = m;
      }
    }
  }
  const { card, taken } = moves[best];
  return { cardId: card.id, captureIds: taken ? taken.map((c) => c.id) : null };
}

/* ------------------------------------------------------------------ Easy level */

/**
 * Easy level: grabs the biggest capture it can see (using a Jack as soon as it takes
 * anything) and never thinks about what it leaves for the next player. With nothing
 * to take it puts down a random card.
 */
function chooseEasy(state: GameState, seat: number, random: () => number): Move {
  const moves = legalMoves(state, seat);
  const hand = state.players[seat].hand;
  let best: Move | null = null;
  let bestScore = -Infinity;
  for (const move of moves) {
    if (!move.captureIds) continue;
    const ids = new Set([move.cardId, ...move.captureIds]);
    const score = cardsValue([...hand, ...state.table].filter((c) => ids.has(c.id))) + random() * 0.01;
    if (score > bestScore) {
      bestScore = score;
      best = move;
    }
  }
  if (best) return best;
  const card = hand[Math.floor(random() * hand.length)];
  return { cardId: card.id, captureIds: null };
}

/* ------------------------------------------------------------------ choosing */

export function chooseMove(
  state: GameState,
  seat: number,
  random: () => number = Math.random,
  level: Level = DEFAULT_LEVEL,
): Move {
  if (level === 'easy') return chooseEasy(state, seat, random);

  if (level === 'hard') {
    const solved = solveLastRound(state, seat, random);
    if (solved) return solved;
  }

  const team = state.players[seat].team;
  const thinking: Thinking =
    level === 'hard'
      ? {
          mine: thresholdValuer(state, team),
          theirs: thresholdValuer(state, team === 0 ? 1 : 0),
          holdChance: exactHoldChance,
        }
      : { mine: cardsValue, theirs: cardsValue, holdChance: roughHoldChance };

  const moves = legalMoves(state, seat);
  const hasJack = state.players[seat].hand.some((c) => c.rank === JACK);
  const jackHold = hasJack ? jackHoldValue(state, seat) : 0;
  let best = moves[0];
  let bestScore = -Infinity;
  for (const move of moves) {
    // Tiny noise breaks ties so the computer is not perfectly predictable.
    const score = evaluate(state, seat, move, jackHold, thinking) + random() * 0.01;
    if (score > bestScore) {
      bestScore = score;
      best = move;
    }
  }
  return best;
}
