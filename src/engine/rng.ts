import { BoardState, Card, Rank, Suit } from './types';

export const MIN_DEAL = 1;
export const MAX_DEAL = 1_000_000;

/**
 * The 8 known unsolvable deals in Windows 7 FreeCell (1..1,000,000).
 */
export const UNSOLVABLE_DEALS = new Set<number>([
  11982,
  146692,
  186216,
  455889,
  495505,
  512118,
  517776,
  781948
]);

const SUITS: Suit[] = ['C', 'D', 'H', 'S'];
const RANK_LABELS: Record<Rank, string> = {
  1: 'A',
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K'
};

/**
 * Generates the exact Microsoft FreeCell deal for a given game number (1..1,000,000).
 */
export function dealCards(dealNumber: number): BoardState {
  const deck: Card[] = [];
  for (let r = 1; r <= 13; r++) {
    const rank = r as Rank;
    for (const suit of SUITS) {
      deck.push({
        id: `${RANK_LABELS[rank]}${suit}`,
        suit,
        rank
      });
    }
  }

  let state = dealNumber >>> 0;
  const dealt: Card[] = [];
  let remaining = deck.length;

  while (remaining > 0) {
    state = (Math.imul(state, 214013) + 2531011) & 0x7fffffff;
    const rand = state >>> 16;
    const index = rand % remaining;
    remaining--;
    const chosen = deck[index];
    deck[index] = deck[remaining];
    deck[remaining] = chosen;
    dealt.push(chosen);
  }

  const tableau: BoardState['tableau'] = [[], [], [], [], [], [], [], []];
  for (let i = 0; i < dealt.length; i++) {
    tableau[i % 8].push(dealt[i]);
  }

  return {
    freeCells: [null, null, null, null],
    foundations: [[], [], [], []],
    tableau
  };
}

/**
 * Picks a random deal number in [1, 1_000_000] excluding the 8 unsolvable deals.
 */
export function pickRandomSolvableDeal(): number {
  let deal = 1;
  do {
    deal = Math.floor(Math.random() * MAX_DEAL) + MIN_DEAL;
  } while (UNSOLVABLE_DEALS.has(deal));
  return deal;
}
