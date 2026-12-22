import { Card, JACK, KING, QUEEN, isNumberCard } from './cards';

export const TARGET_SUM = 11;

/** A Jack takes everything except Kings and Queens. */
function jackTakes(card: Card): boolean {
  return card.rank <= JACK;
}

/**
 * Is taking `selected` from the table with `played` a legal capture?
 * - King takes exactly one King; Queen takes exactly one Queen.
 * - Jack takes every card on the table except Kings and Queens, i.e. all Ace..10
 *   and any Jacks (there must be at least one such card).
 * - Any Ace..10 takes one combination of table number cards that, together
 *   with the played card, sums to exactly 11 (Ace = 1).
 */
export function isValidCapture(played: Card, selected: Card[], table: Card[]): boolean {
  if (selected.length === 0) return false;
  const tableIds = new Set(table.map((c) => c.id));
  if (!selected.every((c) => tableIds.has(c.id))) return false;
  if (new Set(selected.map((c) => c.id)).size !== selected.length) return false;

  if (played.rank === KING || played.rank === QUEEN) {
    return selected.length === 1 && selected[0].rank === played.rank;
  }
  if (played.rank === JACK) {
    const takeable = table.filter(jackTakes);
    return takeable.length > 0 && selected.length === takeable.length && selected.every(jackTakes);
  }
  if (!selected.every(isNumberCard)) return false;
  const sum = selected.reduce((s, c) => s + c.rank, 0);
  return sum + played.rank === TARGET_SUM;
}

/** Every legal capture for `played` against `table` (each a list of table cards). */
export function findCaptures(played: Card, table: Card[]): Card[][] {
  if (played.rank === KING || played.rank === QUEEN) {
    return table.filter((c) => c.rank === played.rank).map((c) => [c]);
  }
  if (played.rank === JACK) {
    const takeable = table.filter(jackTakes);
    return takeable.length > 0 ? [takeable] : [];
  }

  const need = TARGET_SUM - played.rank;
  const numbers = table.filter(isNumberCard).sort((a, b) => a.rank - b.rank);
  const results: Card[][] = [];
  const current: Card[] = [];

  // Depth-first subset search; sorted ascending so we can prune once the sum overshoots.
  const search = (start: number, remaining: number) => {
    if (remaining === 0) {
      results.push(current.slice());
      return;
    }
    for (let i = start; i < numbers.length; i++) {
      const card = numbers[i];
      if (card.rank > remaining) break;
      current.push(card);
      search(i + 1, remaining - card.rank);
      current.pop();
    }
  };
  search(0, need);
  return results;
}

export function canCapture(played: Card, table: Card[]): boolean {
  return findCaptures(played, table).length > 0;
}
