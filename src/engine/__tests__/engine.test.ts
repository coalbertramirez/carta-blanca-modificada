import { describe, expect, it } from 'vitest';
import { GameController, StorageAdapter } from '../game';
import { dealCards, pickRandomSolvableDeal, UNSOLVABLE_DEALS } from '../rng';
import { findSafeAutoMove, isBoardTriviallyWinnable, isNoMoreMoves, maxSupermoveSize, validateMove } from '../rules';
import { BoardState, Card, PersistedState } from '../types';

function createMemoryStorage(): StorageAdapter {
  let saved: PersistedState | null = null;
  return {
    async load() {
      return saved;
    },
    async save(state) {
      saved = structuredClone(state);
      return true;
    }
  };
}

describe('Microsoft FreeCell RNG', () => {
  it('generates exact Deal #1 top row matching Windows FreeCell', () => {
    const board = dealCards(1);
    const topRow = board.tableau.map((col) => col[0].id);
    expect(topRow).toEqual(['JD', '2D', '9H', 'JC', '5D', '7H', '7C', '5H']);

    const allIds = new Set(board.tableau.flat().map((c) => c.id));
    expect(allIds.size).toBe(52);
  });

  it('never picks any of the 8 known unsolvable deals', () => {
    for (let i = 0; i < 200; i++) {
      const deal = pickRandomSolvableDeal();
      expect(UNSOLVABLE_DEALS.has(deal)).toBe(false);
    }
  });
});

describe('FreeCell Rules & Supermoves', () => {
  it('calculates supermove capacity (F + 1) * 2^E correctly', () => {
    const board = dealCards(1);
    // 4 empty freecells, 0 empty columns -> (4 + 1) * 2^0 = 5
    expect(maxSupermoveSize(board, false)).toBe(5);

    // 2 empty freecells, 2 empty columns
    board.freeCells[0] = { id: 'AC', suit: 'C', rank: 1 };
    board.freeCells[1] = { id: 'AD', suit: 'D', rank: 1 };
    board.tableau[6] = [];
    board.tableau[7] = [];
    // Moving to non-empty column: (2 + 1) * 2^2 = 12
    expect(maxSupermoveSize(board, false)).toBe(12);
    // Moving to empty column: E is reduced by 1 -> (2 + 1) * 2^1 = 6
    expect(maxSupermoveSize(board, true)).toBe(6);
  });

  it('finds safe auto-moves for Aces and Twos', () => {
    const board = dealCards(1);
    board.tableau[0].push({ id: 'AS', suit: 'S', rank: 1 });
    const auto = findSafeAutoMove(board);
    expect(auto).not.toBeNull();
    expect(auto?.to.zone).toBe('foundation');
  });

  it('auto-finishes trivially winnable boards even with uneven foundation ranks', () => {
    const makeCard = (id: string, suit: Card['suit'], rank: Card['rank']): Card => ({ id, suit, rank });
    const board: BoardState = {
      freeCells: [null, null, null, null],
      foundations: [
        [makeCard('AC', 'C', 1), makeCard('2C', 'C', 2), makeCard('3C', 'C', 3)],
        [],
        [],
        []
      ],
      tableau: [
        [makeCard('5C', 'C', 5), makeCard('4C', 'C', 4)],
        [],
        [],
        [],
        [],
        [],
        [],
        []
      ]
    };
    expect(isBoardTriviallyWinnable(board)).toBe(true);
    const auto = findSafeAutoMove(board);
    expect(auto).toEqual({
      from: { zone: 'tableau', index: 0, cardIndex: 1 },
      to: { zone: 'foundation', index: 0 }
    });

    // Buried lower card should NOT be trivially winnable
    board.tableau[0] = [makeCard('4C', 'C', 4), makeCard('5C', 'C', 5)];
    expect(isBoardTriviallyWinnable(board)).toBe(false);
    expect(findSafeAutoMove(board)).toBeNull();
  });

  it('detects deadlock when no productive moves exist', () => {
    const makeCard = (id: string, suit: Card['suit'], rank: Card['rank']): Card => ({ id, suit, rank });
    const board: BoardState = {
      freeCells: [
        makeCard('KC', 'C', 13),
        makeCard('KD', 'D', 13),
        makeCard('KH', 'H', 13),
        makeCard('KS', 'S', 13)
      ],
      foundations: [[], [], [], []],
      tableau: [
        [makeCard('10C', 'C', 10)],
        [makeCard('10S', 'S', 10)],
        [makeCard('8C', 'C', 8)],
        [makeCard('8S', 'S', 8)],
        [makeCard('6C', 'C', 6)],
        [makeCard('6S', 'S', 6)],
        [makeCard('4C', 'C', 4)],
        [makeCard('4S', 'S', 4)]
      ]
    };
    expect(isNoMoreMoves(board)).toBe(true);
  });

  it('allows valid supermove onto empty column within capacity', () => {
    const board: BoardState = {
      freeCells: [null, null, null, null],
      foundations: [[], [], [], []],
      tableau: [
        [
          { id: '9S', suit: 'S', rank: 9 },
          { id: '8H', suit: 'H', rank: 8 },
          { id: '7C', suit: 'C', rank: 7 }
        ],
        [],
        [],
        [],
        [],
        [],
        [],
        []
      ]
    };
    const res = validateMove(board, { zone: 'tableau', index: 0, cardIndex: 0 }, { zone: 'tableau', index: 1 });
    expect(res.valid).toBe(true);
    expect(res.count).toBe(3);
  });
});

describe('GameController Streak Protection & One-Time Import', () => {
  it('restarting current deal never counts as a loss or breaks streak', async () => {
    const storage = createMemoryStorage();
    const ctrl = new GameController(storage);
    await ctrl.importStreakOnce(1713);
    await ctrl.restartCurrentDeal();
    expect(ctrl.stats.gamesPlayed).toBe(1713);
    expect(ctrl.stats.gamesWon).toBe(1713);
    expect(ctrl.stats.currentStreak).toBe(1713);
    expect(ctrl.getWinPercentage()).toBe(100);
  });

  it('allows importing streak only once and locks permanently afterwards', async () => {
    const storage = createMemoryStorage();
    const ctrl = new GameController(storage);
    const first = await ctrl.importStreakOnce(1713);
    expect(first).toBe(true);
    expect(ctrl.streakImported).toBe(true);

    const second = await ctrl.importStreakOnce(5000);
    expect(second).toBe(false);
    expect(ctrl.stats.currentStreak).toBe(1713);
  });
});
