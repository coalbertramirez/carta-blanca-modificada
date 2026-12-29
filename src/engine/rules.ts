import { BoardState, Card, MoveLocation, Suit } from './types';

export function isRed(suit: Suit): boolean {
  return suit === 'D' || suit === 'H';
}

export function cloneBoard(board: BoardState): BoardState {
  return {
    freeCells: [
      board.freeCells[0],
      board.freeCells[1],
      board.freeCells[2],
      board.freeCells[3]
    ],
    foundations: [
      [...board.foundations[0]],
      [...board.foundations[1]],
      [...board.foundations[2]],
      [...board.foundations[3]]
    ],
    tableau: [
      [...board.tableau[0]],
      [...board.tableau[1]],
      [...board.tableau[2]],
      [...board.tableau[3]],
      [...board.tableau[4]],
      [...board.tableau[5]],
      [...board.tableau[6]],
      [...board.tableau[7]]
    ]
  };
}

export function canPlaceOnTableau(movingCard: Card, destTopCard: Card): boolean {
  return isRed(movingCard.suit) !== isRed(destTopCard.suit) && movingCard.rank === destTopCard.rank - 1;
}

export function canPlaceOnFoundation(card: Card, foundationPile: Card[]): boolean {
  if (foundationPile.length === 0) {
    return card.rank === 1;
  }
  const top = foundationPile[foundationPile.length - 1];
  return card.suit === top.suit && card.rank === top.rank + 1;
}

/**
 * Returns the length of the valid alternating-color descending run at the bottom of a tableau column.
 */
export function getValidRunLength(column: Card[]): number {
  if (column.length === 0) return 0;
  let run = 1;
  for (let i = column.length - 1; i > 0; i--) {
    const lower = column[i];
    const upper = column[i - 1];
    if (isRed(lower.suit) !== isRed(upper.suit) && lower.rank === upper.rank - 1) {
      run++;
    } else {
      break;
    }
  }
  return run;
}

/**
 * Standard FreeCell supermove capacity: (F + 1) * 2^E
 * where E excludes the destination column if moving into an empty column.
 */
export function maxSupermoveSize(board: BoardState, destIsEmptyColumn: boolean): number {
  const emptyFreeCells = board.freeCells.filter((c) => c === null).length;
  let emptyColumns = board.tableau.filter((col) => col.length === 0).length;
  if (destIsEmptyColumn && emptyColumns > 0) {
    emptyColumns--;
  }
  return (emptyFreeCells + 1) * Math.pow(2, emptyColumns);
}

export interface MoveValidation {
  valid: boolean;
  count: number;
  reason?: string;
}

export function validateMove(board: BoardState, from: MoveLocation, to: MoveLocation): MoveValidation {
  if (from.zone === to.zone && from.index === to.index) {
    return { valid: false, count: 0 };
  }

  let movingCards: Card[] = [];

  if (from.zone === 'freecell') {
    const card = board.freeCells[from.index];
    if (!card) return { valid: false, count: 0 };
    movingCards = [card];
  } else if (from.zone === 'tableau') {
    const col = board.tableau[from.index];
    if (col.length === 0) return { valid: false, count: 0 };
    const startIdx = from.cardIndex ?? col.length - 1;
    if (startIdx < 0 || startIdx >= col.length) return { valid: false, count: 0 };
    const count = col.length - startIdx;
    const validRun = getValidRunLength(col);
    if (count > validRun) {
      return {
        valid: false,
        count: 0,
        reason: 'Solo puedes mover cartas que formen una secuencia descendente alternando colores.'
      };
    }
    movingCards = col.slice(startIdx);
  } else {
    // Cannot move out of foundation in standard FreeCell
    return { valid: false, count: 0, reason: 'No puedes retirar cartas que ya están en la base.' };
  }

  const leadCard = movingCards[0];
  const count = movingCards.length;

  if (to.zone === 'freecell') {
    if (count !== 1) {
      return { valid: false, count: 0, reason: 'Solo puedes colocar una carta a la vez en una celda libre.' };
    }
    if (board.freeCells[to.index] !== null) {
      return { valid: false, count: 0, reason: 'Esa celda libre ya está ocupada por otra carta.' };
    }
    return { valid: true, count: 1 };
  }

  if (to.zone === 'foundation') {
    if (count !== 1) {
      return { valid: false, count: 0, reason: 'Solo puedes colocar una carta a la vez en una base.' };
    }
    const pile = board.foundations[to.index];
    if (!canPlaceOnFoundation(leadCard, pile)) {
      return {
        valid: false,
        count: 0,
        reason: 'Las bases deben construirse por pinta en orden ascendente, empezando por el As.'
      };
    }
    return { valid: true, count: 1 };
  }

  // Destination is tableau
  const destCol = board.tableau[to.index];
  const destIsEmpty = destCol.length === 0;
  const maxAllowed = maxSupermoveSize(board, destIsEmpty);
  if (count > maxAllowed) {
    return {
      valid: false,
      count: 0,
      reason: `No hay suficientes espacios libres para mover ${count} cartas a la vez (máximo ${maxAllowed}).`
    };
  }

  if (destIsEmpty) {
    return { valid: true, count };
  }

  const destTop = destCol[destCol.length - 1];
  if (!canPlaceOnTableau(leadCard, destTop)) {
    return {
      valid: false,
      count: 0,
      reason: 'Solo puedes colocar una carta sobre otra si es de distinto color y del número inmediatamente inferior.'
    };
  }

  return { valid: true, count };
}

export function applyMove(board: BoardState, from: MoveLocation, to: MoveLocation): BoardState {
  const validation = validateMove(board, from, to);
  if (!validation.valid) {
    throw new Error('Movimiento inválido');
  }

  const next = cloneBoard(board);
  let movingCards: Card[] = [];

  if (from.zone === 'freecell') {
    const card = next.freeCells[from.index]!;
    next.freeCells[from.index] = null;
    movingCards = [card];
  } else if (from.zone === 'tableau') {
    const col = next.tableau[from.index];
    movingCards = col.splice(col.length - validation.count, validation.count);
  }

  if (to.zone === 'freecell') {
    next.freeCells[to.index] = movingCards[0];
  } else if (to.zone === 'foundation') {
    next.foundations[to.index].push(movingCards[0]);
  } else {
    next.tableau[to.index].push(...movingCards);
  }

  return next;
}

/**
 * Returns true if every tableau column is in non-increasing rank order from top to bottom.
 */
export function isBoardTriviallyWinnable(board: BoardState): boolean {
  return board.tableau.every((col) => {
    for (let i = 0; i < col.length - 1; i++) {
      if (col[i].rank < col[i + 1].rank) return false;
    }
    return true;
  });
}

/**
 * Finds a card that can be safely auto-moved to a foundation without starving the tableau.
 * If the board is trivially winnable, auto-finishes the lowest-rank available card.
 */
export function findSafeAutoMove(board: BoardState): { from: MoveLocation; to: MoveLocation } | null {
  const minOppositeFoundationRank = (suit: Suit): number => {
    const targetRed = !isRed(suit);
    let minRank = 13;
    let foundCount = 0;
    for (const pile of board.foundations) {
      if (pile.length > 0 && isRed(pile[0].suit) === targetRed) {
        foundCount++;
        minRank = Math.min(minRank, pile[pile.length - 1].rank);
      }
    }
    return foundCount < 2 ? 0 : minRank;
  };

  const isSafe = (card: Card): boolean => {
    if (card.rank <= 2) return true;
    return minOppositeFoundationRank(card.suit) >= card.rank - 1;
  };

  const findFoundationIndex = (card: Card): number => {
    for (let i = 0; i < 4; i++) {
      if (canPlaceOnFoundation(card, board.foundations[i])) return i;
    }
    return -1;
  };

  for (let i = 0; i < 4; i++) {
    const card = board.freeCells[i];
    if (card && isSafe(card)) {
      const fIdx = findFoundationIndex(card);
      if (fIdx !== -1) {
        return { from: { zone: 'freecell', index: i }, to: { zone: 'foundation', index: fIdx } };
      }
    }
  }

  for (let c = 0; c < 8; c++) {
    const col = board.tableau[c];
    if (col.length === 0) continue;
    const card = col[col.length - 1];
    if (isSafe(card)) {
      const fIdx = findFoundationIndex(card);
      if (fIdx !== -1) {
        return {
          from: { zone: 'tableau', index: c, cardIndex: col.length - 1 },
          to: { zone: 'foundation', index: fIdx }
        };
      }
    }
  }

  if (isBoardTriviallyWinnable(board)) {
    let best: { card: Card; from: MoveLocation; to: MoveLocation } | null = null;
    for (let i = 0; i < 4; i++) {
      const card = board.freeCells[i];
      if (!card) continue;
      const fIdx = findFoundationIndex(card);
      if (fIdx !== -1 && (!best || card.rank < best.card.rank)) {
        best = { card, from: { zone: 'freecell', index: i }, to: { zone: 'foundation', index: fIdx } };
      }
    }
    for (let c = 0; c < 8; c++) {
      const col = board.tableau[c];
      if (col.length === 0) continue;
      const card = col[col.length - 1];
      const fIdx = findFoundationIndex(card);
      if (fIdx !== -1 && (!best || card.rank < best.card.rank)) {
        best = {
          card,
          from: { zone: 'tableau', index: c, cardIndex: col.length - 1 },
          to: { zone: 'foundation', index: fIdx }
        };
      }
    }
    if (best) {
      return { from: best.from, to: best.to };
    }
  }

  return null;
}

export function isGameWon(board: BoardState): boolean {
  return board.foundations.every((pile) => pile.length === 13);
}

export function cardsLeft(board: BoardState): number {
  const placed = board.foundations.reduce((sum, pile) => sum + pile.length, 0);
  return 52 - placed;
}

/**
 * Returns true if the game is not won and no productive legal move exists.
 */
export function isNoMoreMoves(board: BoardState): boolean {
  if (isGameWon(board)) return false;

  // Any empty freecell allows moving a tableau card (if any tableau has cards)
  const hasEmptyFreeCell = board.freeCells.some((c) => c === null);
  const hasTableauCards = board.tableau.some((col) => col.length > 0);
  if (hasEmptyFreeCell && hasTableauCards) return false;

  // Any legal move to foundation?
  for (let i = 0; i < 4; i++) {
    const card = board.freeCells[i];
    if (card && board.foundations.some((p) => canPlaceOnFoundation(card, p))) {
      return false;
    }
  }
  for (let c = 0; c < 8; c++) {
    const col = board.tableau[c];
    if (col.length === 0) continue;
    const top = col[col.length - 1];
    if (board.foundations.some((p) => canPlaceOnFoundation(top, p))) {
      return false;
    }
  }

  // Any legal move from freecell to tableau (non-empty or empty)?
  const emptyColIdx = board.tableau.findIndex((col) => col.length === 0);
  for (let i = 0; i < 4; i++) {
    const card = board.freeCells[i];
    if (!card) continue;
    if (emptyColIdx !== -1) return false;
    for (let c = 0; c < 8; c++) {
      const col = board.tableau[c];
      if (col.length > 0 && canPlaceOnTableau(card, col[col.length - 1])) {
        return false;
      }
    }
  }

  // Any productive move between tableau columns?
  for (let fromCol = 0; fromCol < 8; fromCol++) {
    const col = board.tableau[fromCol];
    if (col.length === 0) continue;
    const runLen = getValidRunLength(col);
    const startIdx = col.length - runLen;

    // Moving a sub-stack into an empty column is productive if it uncovers cards beneath
    if (emptyColIdx !== -1 && col.length > 1) {
      return false;
    }

    for (let idx = startIdx; idx < col.length; idx++) {
      for (let toCol = 0; toCol < 8; toCol++) {
        if (fromCol === toCol || board.tableau[toCol].length === 0) continue;
        const res = validateMove(
          board,
          { zone: 'tableau', index: fromCol, cardIndex: idx },
          { zone: 'tableau', index: toCol }
        );
        if (res.valid) return false;
      }
    }
  }

  return true;
}
