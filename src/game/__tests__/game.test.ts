import { describe, expect, test } from '@jest/globals';

import { chooseMove, jackHoldValue, opponentJackChance } from '../ai';
import { Card, Rank, Suit, createDeck, makeCard, seededRandom } from '../cards';
import { GameState, Mode, newGame, nextHand, playCard, scoreHand } from '../engine';
import { findCaptures, isValidCapture } from '../rules';

const c = (rank: Rank, suit: Suit = 'H'): Card => makeCard(rank, suit);
const ids = (cards: Card[][]) => cards.map((cs) => cs.map((x) => x.id).sort().join(',')).sort();

describe('captures', () => {
  test('king takes one king, queen takes one queen', () => {
    const table = [c(13, 'S'), c(13, 'D'), c(12, 'C'), c(5)];
    expect(findCaptures(c(13), table)).toHaveLength(2);
    expect(isValidCapture(c(13), [table[0], table[1]], table)).toBe(false);
    expect(isValidCapture(c(12), [table[2]], table)).toBe(true);
    expect(isValidCapture(c(12), [table[0]], table)).toBe(false);
  });

  test('jack takes every Ace..10 and Jack, but not kings or queens', () => {
    const table = [c(13), c(12), c(1), c(10, 'D'), c(7), c(11, 'S')];
    const caps = findCaptures(c(11), table);
    expect(caps).toHaveLength(1);
    expect(caps[0].map((x) => x.rank).sort((a, b) => a - b)).toEqual([1, 7, 10, 11]);
    expect(isValidCapture(c(11), [table[2], table[3], table[4]], table)).toBe(false);
    expect(findCaptures(c(11), [c(13), c(12)])).toEqual([]);
  });

  test('jack takes a lone jack', () => {
    const table = [c(13), c(11, 'C')];
    expect(ids(findCaptures(c(11), table))).toEqual(ids([[table[1]]]));
  });

  test('number cards never combine with a jack on the table', () => {
    expect(findCaptures(c(5), [c(11), c(6)]).map((cs) => cs.map((x) => x.rank))).toEqual([[6]]);
  });

  test('number cards make exactly 11', () => {
    const table = [c(4, 'S'), c(3, 'C'), c(9, 'D'), c(6, 'S'), c(2, 'C')];
    // 4 played: 4+3 (=7), 3+2+... -> need 7: {4,3}, {... }
    expect(ids(findCaptures(c(4), table))).toEqual(ids([[table[0], table[1]]]));
    // 2 played: need 9 -> {9}, {4,3,2}, {3,6}
    expect(ids(findCaptures(c(2), table))).toEqual(
      ids([[table[2]], [table[0], table[1], table[4]], [table[1], table[3]]]),
    );
    // Ace played: need 10 -> {4,6}, {... }
    expect(isValidCapture(c(1), [table[0], table[3]], table)).toBe(true);
    expect(isValidCapture(c(1), [table[0], table[1]], table)).toBe(false);
  });

  test('number cards cannot combine with face cards', () => {
    expect(findCaptures(c(10), [c(13), c(12), c(11)])).toEqual([]);
  });
});

describe('scoring', () => {
  test('5 points split across categories', () => {
    const team0 = [c(10, 'D'), c(3, 'C'), c(4, 'C'), c(5)];
    const team1 = [c(2, 'C'), c(6)];
    const r = scoreHand([team0, team1]);
    expect(r.points).toEqual([4, 1]);
  });

  test('tie on card count awards nobody the 2 points', () => {
    const r = scoreHand([
      [c(10, 'D'), c(3, 'C')],
      [c(2, 'C'), c(6)],
    ]);
    expect(r.points).toEqual([1, 1]);
  });
});

function playOut(mode: Mode, seed: number, target = 11): { state: GameState; hands: number } {
  const rng = seededRandom(seed);
  let state = newGame(mode, target, rng);
  let hands = 1;
  for (let guard = 0; guard < 10000; guard++) {
    if (state.phase === 'gameOver') return { state, hands };
    if (state.phase === 'handOver') {
      state = nextHand(state, rng);
      hands++;
      continue;
    }
    const total =
      state.deck.length + state.table.length + state.piles[0].length + state.piles[1].length +
      state.players.reduce((n, p) => n + p.hand.length, 0);
    expect(total).toBe(52);
    const move = chooseMove(state, state.turn, rng);
    state = playCard(state, move.cardId, move.captureIds);
    if (state.phase !== 'playing') {
      const { points } = state.handResult!;
      expect(points[0] + points[1]).toBeGreaterThanOrEqual(3);
      expect(points[0] + points[1]).toBeLessThanOrEqual(5);
      expect(state.piles[0].length + state.piles[1].length + state.table.length).toBe(52);
    }
  }
  throw new Error('game did not finish');
}

describe('full games (computer vs computer)', () => {
  test.each(['1v1', '2v2'] as Mode[])('%s games finish with a valid winner', (mode) => {
    for (let seed = 1; seed <= 200; seed++) {
      const { state } = playOut(mode, seed);
      expect(state.winner).not.toBeNull();
      expect(Math.max(...state.scores)).toBeGreaterThanOrEqual(11);
      expect(state.scores[0]).not.toBe(state.scores[1]);
    }
  });

  test('custom target: game runs until someone reaches it', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { state } = playOut('2v2', seed, 21);
      expect(state.target).toBe(21);
      expect(Math.max(...state.scores)).toBeGreaterThanOrEqual(21);
      expect(state.scores[0]).not.toBe(state.scores[1]);
    }
  });

  test('target is clamped to 11..21', () => {
    expect(newGame('1v1', 5).target).toBe(11);
    expect(newGame('1v1', 40).target).toBe(21);
    expect(newGame('1v1', 15).target).toBe(15);
  });

  test('deals: 6 rounds in 1v1, 3 rounds in 2v2', () => {
    expect(newGame('1v1', 11, seededRandom(1)).deck).toHaveLength(52 - 4 - 8);
    expect(newGame('2v2', 11, seededRandom(1)).deck).toHaveLength(52 - 4 - 16);
  });

  test('illegal moves are rejected', () => {
    const state = newGame('1v1', 11, seededRandom(7));
    expect(() => playCard(state, 'nope', null)).toThrow();
    const card = state.players[0].hand[0];
    expect(() => playCard(state, card.id, ['not-on-table'])).toThrow();
  });

  test('smart computer beats a random player most of the time', () => {
    let wins = 0;
    const games = 100;
    for (let seed = 1; seed <= games; seed++) {
      const rng = seededRandom(seed);
      let state = newGame('1v1', 11, rng);
      while (state.phase !== 'gameOver') {
        if (state.phase === 'handOver') {
          state = nextHand(state, rng);
          continue;
        }
        let move;
        if (state.turn === 1) move = chooseMove(state, 1, rng);
        else {
          const hand = state.players[0].hand;
          const card = hand[Math.floor(rng() * hand.length)];
          const caps = findCaptures(card, state.table);
          move = { cardId: card.id, captureIds: caps.length ? caps[0].map((x) => x.id) : null };
        }
        state = playCard(state, move.cardId, move.captureIds);
      }
      if (state.winner === 1) wins++;
    }
    expect(wins / games).toBeGreaterThan(0.75);
  });
});

/**
 * A 1v1 position with the computer (seat 1) to move. Every card not placed in a hand,
 * on the table or in a pile goes to the deck.
 */
function position(opts: { computer: Card[]; human: Card[]; table: Card[]; piles?: [Card[], Card[]]; deckEmpty?: boolean }) {
  const used = new Set([...opts.computer, ...opts.human, ...opts.table, ...(opts.piles?.flat() ?? [])].map((x) => x.id));
  const rest = createDeck().filter((x) => !used.has(x.id));
  const base = newGame('1v1', 11, seededRandom(1));
  const piles: [Card[], Card[]] = opts.piles ?? [[], []];
  if (opts.deckEmpty) piles[0] = [...piles[0], ...rest];
  return {
    ...base,
    players: [
      { ...base.players[0], hand: opts.human },
      { ...base.players[1], hand: opts.computer },
    ],
    table: opts.table,
    deck: opts.deckEmpty ? [] : rest,
    piles,
    turn: 1,
  } as GameState;
}

describe('computer Jack timing', () => {
  const human = [c(3, 'S'), c(8, 'S'), c(12, 'H'), c(13, 'S')];

  test('keeps the Jack instead of sweeping one small card early in the round', () => {
    const s = position({ computer: [c(11, 'S'), c(4, 'H'), c(9, 'H'), c(13, 'D')], human, table: [c(5, 'D')] });
    for (let seed = 1; seed <= 20; seed++) {
      expect(chooseMove(s, 1, seededRandom(seed)).cardId).not.toBe('11S');
    }
  });

  test('sweeps a big table when an opponent may hold a Jack', () => {
    const table = [c(1, 'H'), c(2, 'H'), c(4, 'D'), c(6, 'H'), c(7, 'H'), c(9, 'D'), c(10, 'H')];
    const s = position({ computer: [c(11, 'S'), c(13, 'D'), c(12, 'D'), c(13, 'H')], human, table });
    expect(opponentJackChance(s, 1)).toBeGreaterThan(0);
    const m = chooseMove(s, 1, seededRandom(1));
    expect(m.cardId).toBe('11S');
    expect(m.captureIds).toHaveLength(table.length);
  });

  test('uses the Jack with its last card of the round', () => {
    const s = position({ computer: [c(11, 'S')], human: [c(3, 'S')], table: [c(5, 'D')] });
    expect(jackHoldValue(s, 1)).toBe(0);
    expect(chooseMove(s, 1, seededRandom(1))).toEqual({ cardId: '11S', captureIds: ['5D'] });
  });

  test('knows when no other Jack is left, and is more patient then', () => {
    const otherJacks = [c(11, 'H'), c(11, 'D'), c(11, 'C')];
    const table = [c(5, 'D'), c(3, 'H')];
    const computer = [c(11, 'S'), c(4, 'H'), c(9, 'H'), c(13, 'D')];
    const open = position({ computer, human, table });
    const safe = position({ computer, human, table, piles: [otherJacks, []] });
    expect(opponentJackChance(safe, 1)).toBe(0);
    expect(opponentJackChance(open, 1)).toBeGreaterThan(0);
    expect(jackHoldValue(safe, 1)).toBeGreaterThan(jackHoldValue(open, 1));
  });
});

describe('computer card choice when nothing can be captured', () => {
  test('puts down a high card rather than a low one that opens more ways to make 11', () => {
    // Neither card captures: A needs 10, 9 needs 2. After an Ace the table 5+3+A gives the
    // opponent many ways to make 11 (2, 5, 7, 10, ...); after a 9 there are far fewer.
    const s = position({
      computer: [c(1, 'S'), c(9, 'S')],
      human: [c(3, 'S'), c(8, 'S')],
      table: [c(5, 'D'), c(3, 'H')],
    });
    for (let seed = 1; seed <= 10; seed++) {
      expect(chooseMove(s, 1, seededRandom(seed))).toEqual({ cardId: '9S', captureIds: null });
    }
  });
});

describe('computer levels', () => {
  test('Easy sweeps with a Jack at once, where Normal keeps it', () => {
    const s = position({
      computer: [c(11, 'S'), c(4, 'H'), c(9, 'H'), c(13, 'D')],
      human: [c(3, 'S'), c(8, 'S'), c(12, 'H'), c(13, 'S')],
      table: [c(5, 'D')],
    });
    expect(chooseMove(s, 1, seededRandom(1), 'easy').cardId).toBe('11S');
    expect(chooseMove(s, 1, seededRandom(1), 'normal').cardId).not.toBe('11S');
  });

  test('Hard keeps its King for the last capture in the last round', () => {
    // Last round, deck empty, and the computer plays the last card of the hand. The other
    // two Kings are gone, so only the computer's King can take the King on the table.
    // The human's last card, a 5, can take the 6. Taking the King now lets the human
    // capture last and collect the table; putting the Queen down first and keeping the
    // King for the very last card makes the computer the last capturer.
    const computer = [c(13, 'S'), c(12, 'S')];
    const human = [c(5, 'D')];
    const table = [c(13, 'H'), c(6, 'C'), c(10, 'H'), c(8, 'C')];
    const used = new Set([...computer, ...human, ...table].map((x) => x.id));
    const rest = createDeck().filter((x) => !used.has(x.id));
    const piles: [Card[], Card[]] = [rest.filter((_, i) => i % 2 === 0), rest.filter((_, i) => i % 2 === 1)];
    const s = { ...position({ computer, human, table, piles }), deck: [] };
    for (let seed = 1; seed <= 5; seed++) {
      expect(chooseMove(s, 1, seededRandom(seed), 'hard')).toEqual({ cardId: '12S', captureIds: null });
    }
    // Normal does not plan that far and takes the King straight away.
    expect(chooseMove(s, 1, seededRandom(1), 'normal').cardId).toBe('13S');
  });

  test('Hard still takes a King when every point of the hand is already settled', () => {
    // The human has 29 cards, 12 clubs, 10♦ and 2♣: the computer cannot win any point this
    // hand, so taking the King changes nothing. It must take it anyway rather than put its
    // own King down next to it, which looks like a missed capture.
    const computer = [c(13, 'H')];
    const human = [c(5, 'S')];
    const table = [c(13, 'C'), c(10, 'H'), c(10, 'S'), c(3, 'H')];
    const used = new Set([...computer, ...human, ...table].map((x) => x.id));
    const rest = createDeck().filter((x) => !used.has(x.id));
    const first = (x: Card) => (x.suit === 'C' || x.id === '10D' || x.rank === 13 ? 0 : 1);
    const ordered = [...rest].sort((a, b) => first(a) - first(b));
    const piles: [Card[], Card[]] = [ordered.slice(0, 29), ordered.slice(29, 38)];
    const s = { ...position({ computer, human, table, piles }), deck: ordered.slice(38) };
    expect(s.deck).toHaveLength(8);
    for (let seed = 1; seed <= 20; seed++) {
      expect(chooseMove(s, 1, seededRandom(seed), 'hard')).toEqual({ cardId: '13H', captureIds: ['13C'] });
    }
  });

  test('puts down 2♦ rather than 2♣ even when nobody can take a 2 right now', () => {
    // All 9s and Jacks are gone, so neither 2 can be taken at once. The 2♣ is still worth
    // more if it is taken later, so the computer keeps it and puts down the 2♦.
    const nines = createDeck().filter((x) => x.rank === 9 || x.rank === 11);
    const piles: [Card[], Card[]] = [nines.slice(0, 4), nines.slice(4)];
    const s = position({ computer: [c(2, 'C'), c(2, 'D')], human: [c(5, 'S'), c(6, 'S')], table: [], piles });
    for (const level of ['normal', 'hard'] as const) {
      for (let seed = 1; seed <= 20; seed++) {
        expect(chooseMove(s, 1, seededRandom(seed), level)).toEqual({ cardId: '2D', captureIds: null });
      }
    }
    // Same in the last round, where Hard looks ahead to the end of the hand.
    const last = position({ computer: [c(2, 'C'), c(2, 'D')], human: [c(5, 'S'), c(6, 'S')], table: [], piles, deckEmpty: true });
    for (let seed = 1; seed <= 5; seed++) {
      expect(chooseMove(last, 1, seededRandom(seed), 'hard')).toEqual({ cardId: '2D', captureIds: null });
    }
  });

  test('Normal beats Easy most of the time', () => {
    let wins = 0;
    const games = 200;
    for (let i = 0; i < games; i++) {
      const random = seededRandom(5000 + i);
      const normalTeam = i % 2;
      let s = newGame('1v1', 11, random);
      for (;;) {
        while (s.phase === 'playing') {
          const level = s.players[s.turn].team === normalTeam ? 'normal' : 'easy';
          const m = chooseMove(s, s.turn, random, level);
          s = playCard(s, m.cardId, m.captureIds);
        }
        if (s.phase === 'gameOver') break;
        s = nextHand(s, random);
      }
      if (s.winner === normalTeam) wins++;
    }
    expect(wins / games).toBeGreaterThan(0.65);
  });
});
