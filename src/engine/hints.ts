import { canPlaceOnFoundation, getValidRunLength, validateMove } from './rules';
import { BoardState, Move } from './types';

interface RankedHint {
  move: Move;
  score: number;
}

/**
 * Computes ranked helpful moves for manual hints (H) and subtle idle glow hints.
 */
export function getHints(board: BoardState): Move[] {
  const hints: RankedHint[] = [];

  // 1. Moves to foundation (highest priority)
  for (let i = 0; i < 4; i++) {
    const card = board.freeCells[i];
    if (!card) continue;
    for (let f = 0; f < 4; f++) {
      if (canPlaceOnFoundation(card, board.foundations[f])) {
        hints.push({
          move: { from: { zone: 'freecell', index: i }, to: { zone: 'foundation', index: f }, count: 1 },
          score: 100 - card.rank
        });
        break;
      }
    }
  }

  for (let c = 0; c < 8; c++) {
    const col = board.tableau[c];
    if (col.length === 0) continue;
    const card = col[col.length - 1];
    for (let f = 0; f < 4; f++) {
      if (canPlaceOnFoundation(card, board.foundations[f])) {
        hints.push({
          move: {
            from: { zone: 'tableau', index: c, cardIndex: col.length - 1 },
            to: { zone: 'foundation', index: f },
            count: 1
          },
          score: 100 - card.rank
        });
        break;
      }
    }
  }

  // 2. Freecell to non-empty tableau
  for (let i = 0; i < 4; i++) {
    const card = board.freeCells[i];
    if (!card) continue;
    for (let c = 0; c < 8; c++) {
      if (board.tableau[c].length === 0) continue;
      const res = validateMove(board, { zone: 'freecell', index: i }, { zone: 'tableau', index: c });
      if (res.valid) {
        hints.push({
          move: { from: { zone: 'freecell', index: i }, to: { zone: 'tableau', index: c }, count: 1 },
          score: 75
        });
      }
    }
  }

  // 3. Tableau stack to non-empty tableau (avoid pointless lateral swaps)
  for (let fromCol = 0; fromCol < 8; fromCol++) {
    const col = board.tableau[fromCol];
    if (col.length === 0) continue;
    const runLen = getValidRunLength(col);
    const startIdx = col.length - runLen;

    for (let idx = startIdx; idx < col.length; idx++) {
      const uncoversCard = idx > 0;
      const parentCard = idx > 0 ? col[idx - 1] : null;

      for (let toCol = 0; toCol < 8; toCol++) {
        if (fromCol === toCol || board.tableau[toCol].length === 0) continue;
        const destTop = board.tableau[toCol][board.tableau[toCol].length - 1];
        // Skip lateral swap onto same rank if it doesn't uncover anything new
        if (!uncoversCard && parentCard && parentCard.rank === destTop.rank) continue;

        const res = validateMove(
          board,
          { zone: 'tableau', index: fromCol, cardIndex: idx },
          { zone: 'tableau', index: toCol }
        );
        if (res.valid) {
          hints.push({
            move: {
              from: { zone: 'tableau', index: fromCol, cardIndex: idx },
              to: { zone: 'tableau', index: toCol },
              count: res.count
            },
            score: uncoversCard ? 65 + res.count : 45 + res.count
          });
        }
      }
    }
  }

  // 4. Tableau stack to empty column (only if it uncovers cards)
  const emptyColIdx = board.tableau.findIndex((c) => c.length === 0);
  if (emptyColIdx !== -1) {
    for (let fromCol = 0; fromCol < 8; fromCol++) {
      const col = board.tableau[fromCol];
      if (col.length <= 1) continue;
      const runLen = getValidRunLength(col);
      const startIdx = Math.max(1, col.length - runLen);
      for (let idx = startIdx; idx < col.length; idx++) {
        const res = validateMove(
          board,
          { zone: 'tableau', index: fromCol, cardIndex: idx },
          { zone: 'tableau', index: emptyColIdx }
        );
        if (res.valid) {
          hints.push({
            move: {
              from: { zone: 'tableau', index: fromCol, cardIndex: idx },
              to: { zone: 'tableau', index: emptyColIdx },
              count: res.count
            },
            score: 40
          });
          break;
        }
      }
    }
  }

  // 5. Move blocking tableau card to empty freecell
  const emptyFcIdx = board.freeCells.findIndex((c) => c === null);
  if (emptyFcIdx !== -1) {
    for (let fromCol = 0; fromCol < 8; fromCol++) {
      const col = board.tableau[fromCol];
      if (col.length <= 1) continue;
      const res = validateMove(
        board,
        { zone: 'tableau', index: fromCol, cardIndex: col.length - 1 },
        { zone: 'freecell', index: emptyFcIdx }
      );
      if (res.valid) {
        hints.push({
          move: {
            from: { zone: 'tableau', index: fromCol, cardIndex: col.length - 1 },
            to: { zone: 'freecell', index: emptyFcIdx },
            count: 1
          },
          score: 20
        });
      }
    }
  }

  hints.sort((a, b) => b.score - a.score);
  return hints.map((h) => h.move);
}
