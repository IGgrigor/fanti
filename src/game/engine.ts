import { Card, createDeck, isSpecial, shuffle } from './cards';
import { isValidCapture } from './rules';

export type Mode = '1v1' | '2v2';
export type Team = 0 | 1;
export type Phase = 'playing' | 'handOver' | 'gameOver';

export const CARDS_PER_DEAL = 4;
export const TABLE_CARDS = 4;
/** Points needed to win: the player picks a target between these. */
export const MIN_TARGET = 11;
export const MAX_TARGET = 21;
export const DEFAULT_TARGET = MIN_TARGET;

export interface Player {
  name: string;
  isHuman: boolean;
  team: Team;
  hand: Card[];
}

export interface LastMove {
  player: number;
  played: Card;
  /** Table cards taken; empty when the card was put on the table. */
  captured: Card[];
}

export interface HandResult {
  cards: [number, number];
  clubs: [number, number];
  tenOfDiamonds: Team | null;
  twoOfClubs: Team | null;
  points: [number, number];
  /** Team that collected the cards left on the table at the end, if any. */
  leftoverTo: Team | null;
  leftoverCount: number;
}

export interface GameState {
  mode: Mode;
  /** Seats in clockwise order; seat 0 is the human. In 2v2, seats 0 and 2 are partners. */
  players: Player[];
  deck: Card[];
  table: Card[];
  /** Captured cards per team. */
  piles: [Card[], Card[]];
  dealer: number;
  turn: number;
  lastCapturer: number | null;
  scores: [number, number];
  /** Points needed to win the game (MIN_TARGET..MAX_TARGET). */
  target: number;
  handNumber: number;
  phase: Phase;
  lastMove: LastMove | null;
  handResult: HandResult | null;
  winner: Team | null;
}

function createPlayers(mode: Mode): Player[] {
  if (mode === '1v1') {
    return [
      { name: 'You', isHuman: true, team: 0, hand: [] },
      { name: 'Computer', isHuman: false, team: 1, hand: [] },
    ];
  }
  return [
    { name: 'You', isHuman: true, team: 0, hand: [] },
    { name: 'West', isHuman: false, team: 1, hand: [] },
    { name: 'Partner', isHuman: false, team: 0, hand: [] },
    { name: 'East', isHuman: false, team: 1, hand: [] },
  ];
}

/** Deal 4 cards to each player, starting left of the dealer. */
function dealRound(players: Player[], deck: Card[], dealer: number): { players: Player[]; deck: Card[] } {
  const n = players.length;
  const next = players.map((p) => ({ ...p, hand: p.hand.slice() }));
  let rest = deck;
  for (let k = 1; k <= n; k++) {
    const seat = (dealer + k) % n;
    next[seat].hand.push(...rest.slice(0, CARDS_PER_DEAL));
    rest = rest.slice(CARDS_PER_DEAL);
  }
  return { players: next, deck: rest };
}

function startHand(
  base: Omit<GameState, 'deck' | 'table' | 'piles' | 'turn' | 'lastCapturer' | 'phase' | 'lastMove' | 'handResult'>,
  random: () => number,
): GameState {
  const shuffled = shuffle(createDeck(), random);
  const emptied = base.players.map((p) => ({ ...p, hand: [] }));
  const { players, deck } = dealRound(emptied, shuffled, base.dealer);
  return {
    ...base,
    players,
    table: deck.slice(0, TABLE_CARDS),
    deck: deck.slice(TABLE_CARDS),
    piles: [[], []],
    turn: (base.dealer + 1) % players.length,
    lastCapturer: null,
    phase: 'playing',
    lastMove: null,
    handResult: null,
  };
}

export function newGame(
  mode: Mode,
  target: number = DEFAULT_TARGET,
  random: () => number = Math.random,
): GameState {
  const players = createPlayers(mode);
  const clamped = Math.min(MAX_TARGET, Math.max(MIN_TARGET, Math.round(target)));
  // The last seat deals first, so the human leads the first hand.
  return startHand(
    { mode, players, dealer: players.length - 1, scores: [0, 0], target: clamped, handNumber: 1, winner: null },
    random,
  );
}

export function nextHand(state: GameState, random: () => number = Math.random): GameState {
  if (state.phase !== 'handOver') throw new Error('Hand is not over');
  return startHand(
    {
      mode: state.mode,
      players: state.players,
      dealer: (state.dealer + 1) % state.players.length,
      scores: state.scores,
      target: state.target,
      handNumber: state.handNumber + 1,
      winner: null,
    },
    random,
  );
}

export function scoreHand(piles: [Card[], Card[]]): Omit<HandResult, 'leftoverTo' | 'leftoverCount'> {
  const cards: [number, number] = [piles[0].length, piles[1].length];
  const clubs: [number, number] = [
    piles[0].filter((c) => c.suit === 'C').length,
    piles[1].filter((c) => c.suit === 'C').length,
  ];
  const owner = (pred: (c: Card) => boolean): Team | null =>
    piles[0].some(pred) ? 0 : piles[1].some(pred) ? 1 : null;
  const tenOfDiamonds = owner((c) => isSpecial(c) && c.suit === 'D');
  const twoOfClubs = owner((c) => isSpecial(c) && c.suit === 'C');

  const points: [number, number] = [0, 0];
  if (cards[0] !== cards[1]) points[cards[0] > cards[1] ? 0 : 1] += 2;
  if (clubs[0] !== clubs[1]) points[clubs[0] > clubs[1] ? 0 : 1] += 1;
  if (tenOfDiamonds !== null) points[tenOfDiamonds] += 1;
  if (twoOfClubs !== null) points[twoOfClubs] += 1;

  return { cards, clubs, tenOfDiamonds, twoOfClubs, points };
}

function finishHand(state: GameState): GameState {
  const piles: [Card[], Card[]] = [state.piles[0].slice(), state.piles[1].slice()];
  let leftoverTo: Team | null = null;
  const leftoverCount = state.table.length;
  if (state.table.length > 0 && state.lastCapturer !== null) {
    leftoverTo = state.players[state.lastCapturer].team;
    piles[leftoverTo].push(...state.table);
  }
  const result = scoreHand(piles);
  const scores: [number, number] = [state.scores[0] + result.points[0], state.scores[1] + result.points[1]];
  const top = Math.max(scores[0], scores[1]);
  const winner: Team | null = top >= state.target && scores[0] !== scores[1] ? (scores[0] > scores[1] ? 0 : 1) : null;

  return {
    ...state,
    piles,
    table: leftoverTo !== null ? [] : state.table,
    scores,
    handResult: { ...result, leftoverTo, leftoverCount },
    winner,
    phase: winner !== null ? 'gameOver' : 'handOver',
  };
}

/**
 * Play `cardId` from the current player's hand. With `captureIds` (table card ids)
 * it captures them; with null/empty it puts the card on the table.
 * Throws if the move is illegal.
 */
export function playCard(state: GameState, cardId: string, captureIds: string[] | null): GameState {
  if (state.phase !== 'playing') throw new Error('Not in play');
  const seat = state.turn;
  const player = state.players[seat];
  const played = player.hand.find((c) => c.id === cardId);
  if (!played) throw new Error(`Card ${cardId} is not in ${player.name}'s hand`);

  const capturing = captureIds !== null && captureIds.length > 0;
  const captured = capturing ? state.table.filter((c) => captureIds!.includes(c.id)) : [];
  if (capturing && (captured.length !== captureIds!.length || !isValidCapture(played, captured, state.table))) {
    throw new Error('Illegal capture');
  }

  let players = state.players.map((p, i) =>
    i === seat ? { ...p, hand: p.hand.filter((c) => c.id !== cardId) } : p,
  );
  let table: Card[];
  let piles = state.piles;
  let lastCapturer = state.lastCapturer;
  if (capturing) {
    const ids = new Set(captureIds);
    table = state.table.filter((c) => !ids.has(c.id));
    const team = player.team;
    piles = (team === 0 ? [[...piles[0], played, ...captured], piles[1]] : [piles[0], [...piles[1], played, ...captured]]) as [
      Card[],
      Card[],
    ];
    lastCapturer = seat;
  } else {
    table = [...state.table, played];
  }

  let deck = state.deck;
  let next: GameState = {
    ...state,
    players,
    table,
    piles,
    lastCapturer,
    deck,
    turn: (seat + 1) % players.length,
    lastMove: { player: seat, played, captured },
  };

  if (players.every((p) => p.hand.length === 0)) {
    if (deck.length > 0) {
      ({ players, deck } = dealRound(players, deck, state.dealer));
      next = { ...next, players, deck };
    } else {
      next = finishHand(next);
    }
  }
  return next;
}

/** Cards no player can see yet from `seat`'s point of view: other hands + deck. */
export function unseenCards(state: GameState, seat: number): Card[] {
  return [...state.deck, ...state.players.flatMap((p, i) => (i === seat ? [] : p.hand))];
}
