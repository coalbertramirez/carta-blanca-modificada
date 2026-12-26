import { dealCards, pickRandomSolvableDeal } from './rng';
import { applyMove, cloneBoard, findSafeAutoMove, isGameWon, isNoMoreMoves } from './rules';
import { BoardState, GameOptions, GameStats, MoveLocation, PersistedState } from './types';

export interface StorageAdapter {
  load(): Promise<PersistedState | null>;
  save(state: PersistedState): Promise<boolean>;
}

const DEFAULT_STATS: GameStats = {
  gamesPlayed: 0,
  gamesWon: 0,
  currentStreak: 0,
  longestWinStreak: 0,
  longestLoseStreak: 0
};

const DEFAULT_OPTIONS: GameOptions = {
  showAnimations: true,
  playSounds: true,
  showIdleHints: true,
  deckStyle: 'classic',
  feltTheme: 'classic-green'
};

export class GameController {
  public dealNumber: number;
  public board: BoardState;
  public undoStack: BoardState[];
  public won: boolean;
  public stats: GameStats;
  public options: GameOptions;
  public streakImported: boolean;

  private storage: StorageAdapter;

  constructor(storage: StorageAdapter, initial?: PersistedState | null) {
    this.storage = storage;
    if (initial && initial.version === 1 && initial.board) {
      this.dealNumber = initial.dealNumber;
      this.board = initial.board;
      this.undoStack = initial.undoStack ?? [];
      this.won = Boolean(initial.won);
      this.stats = { ...DEFAULT_STATS, ...initial.stats };
      this.options = { ...DEFAULT_OPTIONS, ...initial.options };
      this.streakImported = Boolean(initial.streakImported);
    } else {
      this.dealNumber = pickRandomSolvableDeal();
      this.board = dealCards(this.dealNumber);
      this.undoStack = [];
      this.won = false;
      this.stats = { ...DEFAULT_STATS };
      this.options = { ...DEFAULT_OPTIONS };
      this.streakImported = false;
    }
  }

  public getPersistedState(): PersistedState {
    return {
      version: 1,
      dealNumber: this.dealNumber,
      board: this.board,
      undoStack: this.undoStack,
      won: this.won,
      stats: this.stats,
      options: this.options,
      streakImported: this.streakImported
    };
  }

  public async persist(): Promise<void> {
    await this.storage.save(this.getPersistedState());
  }

  public async startNewDeal(dealNumber?: number, countAbandonAsLoss = false): Promise<void> {
    if (countAbandonAsLoss && !this.won && this.undoStack.length > 0) {
      this.recordLoss();
    }
    this.dealNumber = dealNumber ?? pickRandomSolvableDeal();
    this.board = dealCards(this.dealNumber);
    this.undoStack = [];
    this.won = false;
    // Save immediately even at 0 moves so power loss never loses or penalizes the deal
    await this.persist();
  }

  public async restartCurrentDeal(): Promise<void> {
    this.board = dealCards(this.dealNumber);
    this.undoStack = [];
    this.won = false;
    // Never counts as a loss or breaks streak
    await this.persist();
  }

  public async makeMove(from: MoveLocation, to: MoveLocation): Promise<boolean> {
    if (this.won) return false;
    try {
      const next = applyMove(this.board, from, to);
      this.undoStack.push(cloneBoard(this.board));
      this.board = next;
      if (isGameWon(this.board)) {
        this.won = true;
        this.recordWin();
      }
      await this.persist();
      return true;
    } catch {
      return false;
    }
  }

  public stepSafeAutoMove(): { from: MoveLocation; to: MoveLocation } | null {
    if (this.won) return null;
    const auto = findSafeAutoMove(this.board);
    if (!auto) return null;
    this.board = applyMove(this.board, auto.from, auto.to);
    if (isGameWon(this.board)) {
      this.won = true;
      this.recordWin();
    }
    return auto;
  }

  public async undo(): Promise<boolean> {
    if (this.undoStack.length === 0 || this.won) return false;
    const prev = this.undoStack.pop()!;
    this.board = prev;
    await this.persist();
    return true;
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0 && !this.won;
  }

  public isDeadlocked(): boolean {
    return isNoMoreMoves(this.board);
  }

  public recordWin(): void {
    this.stats.gamesPlayed += 1;
    this.stats.gamesWon += 1;
    this.stats.currentStreak += 1;
    if (this.stats.currentStreak > this.stats.longestWinStreak) {
      this.stats.longestWinStreak = this.stats.currentStreak;
    }
  }

  public recordLoss(): void {
    this.stats.gamesPlayed += 1;
    this.stats.currentStreak = 0;
    if (this.stats.longestLoseStreak === 0) {
      this.stats.longestLoseStreak = 1;
    }
  }

  public getWinPercentage(): number {
    if (this.stats.gamesPlayed === 0) return 0;
    return Math.round((this.stats.gamesWon / this.stats.gamesPlayed) * 100);
  }

  /**
   * One-time streak import for migrating grandma's existing streak (e.g. 1713).
   * Permanently locks after first use.
   */
  public async importStreakOnce(streak: number): Promise<boolean> {
    if (this.streakImported) return false;
    if (!Number.isInteger(streak) || streak < 0) return false;
    this.stats.gamesPlayed = streak;
    this.stats.gamesWon = streak;
    this.stats.currentStreak = streak;
    this.stats.longestWinStreak = streak;
    this.stats.longestLoseStreak = 0;
    this.streakImported = true;
    await this.persist();
    return true;
  }

  public async resetStats(): Promise<void> {
    this.stats = { ...DEFAULT_STATS };
    await this.persist();
  }

  public async updateOptions(partial: Partial<GameOptions>): Promise<void> {
    this.options = { ...this.options, ...partial };
    await this.persist();
  }
}
