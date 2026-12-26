export type Suit = 'C' | 'D' | 'H' | 'S';
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;

export interface Card {
  id: string; // e.g. 'AS', '10H', 'KC'
  suit: Suit;
  rank: Rank;
}

export interface BoardState {
  freeCells: [Card | null, Card | null, Card | null, Card | null];
  foundations: [Card[], Card[], Card[], Card[]];
  tableau: [Card[], Card[], Card[], Card[], Card[], Card[], Card[], Card[]];
}

export type PileZone = 'freecell' | 'foundation' | 'tableau';

export interface MoveLocation {
  zone: PileZone;
  index: number; // 0-3 for freecell/foundation, 0-7 for tableau
  cardIndex?: number; // for tableau supermove: index of the top-most card in the moving stack
}

export interface Move {
  from: MoveLocation;
  to: MoveLocation;
  count: number;
}

export interface GameStats {
  gamesPlayed: number;
  gamesWon: number;
  currentStreak: number;
  longestWinStreak: number;
  longestLoseStreak: number;
}

export type DeckStyle = 'classic' | 'hearts' | 'seasons';
export type FeltTheme = 'classic-green' | 'forest-green' | 'royal-blue';

export interface GameOptions {
  showAnimations: boolean;
  playSounds: boolean;
  showIdleHints: boolean;
  deckStyle: DeckStyle;
  feltTheme: FeltTheme;
}

export interface PersistedState {
  version: 1;
  dealNumber: number;
  board: BoardState;
  undoStack: BoardState[];
  won: boolean;
  stats: GameStats;
  options: GameOptions;
  streakImported: boolean;
}
