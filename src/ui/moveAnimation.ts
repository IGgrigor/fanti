import { ComponentRef, RefObject } from 'react';
import { View } from 'react-native';

import { Move } from '../game/ai';
import { Card } from '../game/cards';
import { GameState, playCard } from '../game/engine';
import { Flight, Point } from './FlyingCards';
import { CardSize } from './PlayingCard';

/** A mounted View, as a ref receives it. */
export type ViewHandle = ComponentRef<typeof View>;

/** Timings (ms) for the move animations. */
export const ANIM = {
  /** Computer "thinks" before showing its card. */
  think: 650,
  /** Played card flies from the computer's seat to the table. */
  flyIn: 450,
  /** How long the played card and its targets stay highlighted before the capture. */
  revealCapture: 1300,
  revealDrop: 700,
  /** Captured cards fly to the capturer. */
  collect: 650,
  /** Gap between one captured card leaving and the next. */
  stagger: 70,
  /** Pause before the end-of-hand leftovers fly to the last capturer. */
  leftoverPause: 450,
  /** Dealing: gap between cards leaving the deck, and each card's flight time. */
  dealStagger: 85,
  dealFly: 380,
  /** Pause before a deal starts (new hand / after the last capture of a round). */
  dealPause: 250,
};

/** How long after a hand's last move before the result appears. */
export const RESULT_DELAY_MS = 2200;

/** Views the animations measure, keyed by what they show. */
export interface AnimRefs {
  root: RefObject<ViewHandle | null>;
  table: RefObject<ViewHandle | null>;
  deck: RefObject<ViewHandle | null>;
  /** Seat panels; seat 0 (you) points at your captured-pile line. */
  seats: RefObject<Record<number, ViewHandle | null>>;
  tableCards: RefObject<Record<string, ViewHandle | null>>;
  handCards: RefObject<Record<string, ViewHandle | null>>;
}

export function tableCardSize(count: number): CardSize {
  return count > 12 ? 'sm' : 'md';
}

function measure(view: ViewHandle | null | undefined): Promise<{ x: number; y: number; w: number; h: number } | null> {
  return new Promise((resolve) => {
    if (!view) return resolve(null);
    view.measureInWindow((x, y, w, h) => resolve({ x, y, w, h }));
  });
}

/** Centre of `view` relative to the root (the overlay's coordinate space). */
export async function centerOf(view: ViewHandle | null | undefined, refs: AnimRefs): Promise<Point | null> {
  const [root, box] = await Promise.all([measure(refs.root.current), measure(view)]);
  if (!root || !box) return null;
  return { x: box.x - root.x + box.w / 2, y: box.y - root.y + box.h / 2 };
}

/**
 * Where a computer's played card is shown: low in the table area, so it does
 * not cover the (top-aligned) table cards it is about to capture.
 */
export async function playSpotOf(refs: AnimRefs): Promise<Point | null> {
  const [root, box] = await Promise.all([measure(refs.root.current), measure(refs.table.current)]);
  if (!root || !box) return null;
  return { x: box.x - root.x + box.w / 2, y: box.y - root.y + box.h * 0.72 };
}

let flightCounter = 0;
export const flightKey = (card: Card) => `${card.id}-${++flightCounter}`;

/**
 * Apply `move` and work out which card copies should fly where, so the cards
 * visibly travel instead of vanishing:
 *  - a capture sends the played card and the captured cards to the capturer's seat;
 *  - when the move ends the hand, the leftover table cards then fly to the last capturer.
 * `playedFrom` is where the played card is on screen right now (a hand card, or
 * the computer's card shown on the table); null means the table centre.
 */
export async function animateMove(
  prev: GameState,
  move: Move,
  playedFrom: Point | null,
  refs: AnimRefs,
): Promise<{ next: GameState; flights: Flight[] }> {
  const seat = prev.turn;
  const next = playCard(prev, move.cardId, move.captureIds);
  const card = prev.players[seat].hand.find((c) => c.id === move.cardId)!;
  const capturedIds = new Set(move.captureIds ?? []);
  const size = tableCardSize(prev.table.length);

  const tablePos: Record<string, Point | null> = {};
  await Promise.all(
    prev.table.map(async (c) => {
      tablePos[c.id] = await centerOf(refs.tableCards.current?.[c.id], refs);
    }),
  );
  const tableCenter = await centerOf(refs.table.current, refs);
  const from = playedFrom ?? tableCenter;

  const flights: Flight[] = [];
  const fly = (c: Card, start: Point | null | undefined, to: Point | null, delay: number) => {
    if (!start || !to) return;
    flights.push({ key: flightKey(c), card: c, size, from: start, to, delay, duration: ANIM.collect, kind: 'collect' });
  };

  if (capturedIds.size > 0) {
    const to = await centerOf(refs.seats.current?.[seat], refs);
    fly(card, from, to, 0);
    prev.table
      .filter((c) => capturedIds.has(c.id))
      .forEach((c, i) => fly(c, tablePos[c.id], to, (i + 1) * ANIM.stagger));
  }

  const result = next.handResult;
  if (next.phase !== 'playing' && result && result.leftoverTo !== null && next.lastCapturer !== null) {
    const to = await centerOf(refs.seats.current?.[next.lastCapturer], refs);
    const start = capturedIds.size > 0 ? ANIM.collect + ANIM.leftoverPause : ANIM.leftoverPause;
    const leftovers = prev.table.filter((c) => !capturedIds.has(c.id));
    leftovers.forEach((c, i) => fly(c, tablePos[c.id], to, start + i * ANIM.stagger));
    if (capturedIds.size === 0) fly(card, from, to, start + leftovers.length * ANIM.stagger);
  }

  return { next, flights };
}

/** One card to deal: to a seat, or to the table (seat null). */
export interface DealItem {
  card: Card;
  seat: number | null;
}

/**
 * Cards just dealt in `state`, in dealing order: 4 to each player starting left of
 * the dealer, then (at the start of a hand) the 4 table cards.
 * Only valid right after a deal, when every hand holds only freshly dealt cards.
 */
export function dealOrder(state: GameState, includeTable: boolean): DealItem[] {
  const n = state.players.length;
  const items: DealItem[] = [];
  for (let k = 1; k <= n; k++) {
    const seat = (state.dealer + k) % n;
    for (const card of state.players[seat].hand) items.push({ card, seat });
  }
  if (includeTable) for (const card of state.table) items.push({ card, seat: null });
  return items;
}

/**
 * Face-down flights from the deck to each dealt card's place. Your cards and table
 * cards land on their own (invisible, already laid out) slots; computer cards land on
 * their seat. Items whose positions cannot be measured get no flight.
 */
export async function dealFlights(items: DealItem[], tableSize: CardSize, refs: AnimRefs, delay: number): Promise<Flight[]> {
  const from = await centerOf(refs.deck.current, refs);
  if (!from) return [];
  const targets = await Promise.all(
    items.map(({ card, seat }) =>
      seat === null
        ? centerOf(refs.tableCards.current?.[card.id], refs)
        : seat === 0
          ? centerOf(refs.handCards.current?.[card.id], refs)
          : centerOf(refs.seats.current?.[seat], refs),
    ),
  );
  const flights: Flight[] = [];
  items.forEach(({ card, seat }, i) => {
    const to = targets[i];
    if (!to) return;
    const size: CardSize = seat === null ? tableSize : seat === 0 ? 'lg' : 'sm';
    flights.push({
      key: flightKey(card),
      card,
      size,
      from,
      to,
      delay: delay + i * ANIM.dealStagger,
      duration: ANIM.dealFly,
      kind: 'deal',
    });
  });
  return flights;
}
