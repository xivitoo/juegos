import type { ScrabblePlacedTileDTO, ScrabblePlacementInput, ScrabbleTileDTO, SeatIndex } from './types.ts';

export type ScrabbleBonus = 'TW' | 'DW' | 'TL' | 'DL' | 'STAR' | null;

// Standard 15x15 Scrabble bonus layout
const BONUS_ROWS: string[] = [
  'T..d...T...d..T',
  '.D...t...t...D.',
  '..D...d.d...D..',
  'd..D...d...D..d',
  '....D.....D....',
  '.t...t...t...t.',
  '..d...d.d...d..',
  'T..d...*...d..T',
  '..d...d.d...d..',
  '.t...t...t...t.',
  '....D.....D....',
  'd..D...d...D..d',
  '..D...d.d...D..',
  '.D...t...t...D.',
  'T..d...T...d..T',
];

export const SCRABBLE_BOARD_BONUS: ScrabbleBonus[][] = BONUS_ROWS.map((row) =>
  row.split('').map((ch): ScrabbleBonus => {
    if (ch === 'T') return 'TW';
    if (ch === 'D') return 'DW';
    if (ch === 't') return 'TL';
    if (ch === 'd') return 'DL';
    if (ch === '*') return 'STAR';
    return null;
  })
);

export const SCRABBLE_BONUS_LABEL: Record<Exclude<ScrabbleBonus, null>, string> = {
  TW: '×3 P',
  DW: '×2 P',
  TL: '×3 L',
  DL: '×2 L',
  STAR: '★',
};

export const SPANISH_SCRABBLE_LETTERS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'L', 'M', 'N', 'Ñ', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'X', 'Y', 'Z',
];

// 100 Spanish tiles
const TILE_SPECS: { letter: string; count: number; points: number }[] = [
  { letter: 'A', count: 12, points: 1 },
  { letter: 'E', count: 13, points: 1 },
  { letter: 'O', count: 9, points: 1 },
  { letter: 'I', count: 6, points: 1 },
  { letter: 'S', count: 6, points: 1 },
  { letter: 'N', count: 5, points: 1 },
  { letter: 'L', count: 5, points: 1 },
  { letter: 'R', count: 6, points: 1 },
  { letter: 'U', count: 5, points: 1 },
  { letter: 'T', count: 4, points: 1 },
  { letter: 'D', count: 5, points: 2 },
  { letter: 'G', count: 2, points: 2 },
  { letter: 'C', count: 4, points: 3 },
  { letter: 'B', count: 2, points: 3 },
  { letter: 'M', count: 2, points: 3 },
  { letter: 'P', count: 2, points: 3 },
  { letter: 'H', count: 2, points: 4 },
  { letter: 'F', count: 1, points: 4 },
  { letter: 'V', count: 1, points: 4 },
  { letter: 'Y', count: 1, points: 4 },
  { letter: 'Q', count: 1, points: 5 },
  { letter: 'J', count: 1, points: 8 },
  { letter: 'Ñ', count: 1, points: 8 },
  { letter: 'X', count: 1, points: 8 },
  { letter: 'Z', count: 1, points: 10 },
  { letter: '*', count: 2, points: 0 },
];

export function shuffleScrabbleBag(): ScrabbleTileDTO[] {
  const bag: ScrabbleTileDTO[] = [];
  let seq = 1;
  for (const spec of TILE_SPECS) {
    for (let i = 0; i < spec.count; i++) {
      bag.push({
        id: `t-${seq++}-${spec.letter === '*' ? 'BLK' : spec.letter}`,
        letter: spec.letter,
        points: spec.points,
      });
    }
  }
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = bag[i];
    bag[i] = bag[j];
    bag[j] = tmp;
  }
  return bag;
}

export function createEmptyScrabbleBoard(): (ScrabblePlacedTileDTO | null)[][] {
  return Array.from({ length: 15 }, () => Array<ScrabblePlacedTileDTO | null>(15).fill(null));
}

export function getDisplayLetter(tile: ScrabbleTileDTO): string {
  if (tile.letter === '*') return (tile.assignedLetter || 'A').toUpperCase();
  return tile.letter;
}

export interface ScrabbleMoveEval {
  valid: boolean;
  error?: string;
  score: number;
  words: { word: string; points: number }[];
  placed: { row: number; col: number; tile: ScrabbleTileDTO }[];
}

export function evaluateScrabbleMove(
  board: (ScrabblePlacedTileDTO | null)[][],
  rack: ScrabbleTileDTO[],
  placements: ScrabblePlacementInput[],
  seat: SeatIndex,
  wordSet: Set<string>
): ScrabbleMoveEval {
  if (!Array.isArray(placements) || placements.length === 0) {
    return { valid: false, error: 'Coloca al menos una ficha en el tablero.', score: 0, words: [], placed: [] };
  }

  const rackMap = new Map<string, ScrabbleTileDTO>();
  for (const t of rack) rackMap.set(t.id, t);

  const usedIds = new Set<string>();
  const posKeySet = new Set<string>();
  const resolved: { row: number; col: number; tile: ScrabbleTileDTO }[] = [];

  for (const p of placements) {
    const r = Math.floor(p.row);
    const c = Math.floor(p.col);
    if (r < 0 || r >= 15 || c < 0 || c >= 15) {
      return { valid: false, error: 'Coordenada fuera del tablero.', score: 0, words: [], placed: [] };
    }
    const key = `${r},${c}`;
    if (posKeySet.has(key)) {
      return { valid: false, error: 'Casilla duplicada en la jugada.', score: 0, words: [], placed: [] };
    }
    posKeySet.add(key);

    if (board[r][c] !== null) {
      return { valid: false, error: 'No puedes colocar sobre una ficha existente.', score: 0, words: [], placed: [] };
    }

    const rackTile = rackMap.get(p.tileId);
    if (!rackTile || usedIds.has(p.tileId)) {
      return { valid: false, error: 'Ficha inválida o no disponible en tu atril.', score: 0, words: [], placed: [] };
    }
    usedIds.add(p.tileId);

    let finalTile: ScrabbleTileDTO = rackTile;
    if (rackTile.letter === '*') {
      const ch = (p.assignedLetter || '').trim().toUpperCase();
      if (!SPANISH_SCRABBLE_LETTERS.includes(ch)) {
        return { valid: false, error: 'Elige una letra válida para el comodín.', score: 0, words: [], placed: [] };
      }
      finalTile = { ...rackTile, assignedLetter: ch };
    }
    resolved.push({ row: r, col: c, tile: finalTile });
  }

  // Check if board currently empty
  let boardHasTiles = false;
  for (let r = 0; r < 15 && !boardHasTiles; r++) {
    for (let c = 0; c < 15; c++) {
      if (board[r][c] !== null) {
        boardHasTiles = true;
        break;
      }
    }
  }

  if (!boardHasTiles) {
    if (resolved.length < 2) {
      return { valid: false, error: 'La primera palabra debe tener al menos 2 letras.', score: 0, words: [], placed: [] };
    }
    if (!resolved.some((p) => p.row === 7 && p.col === 7)) {
      return { valid: false, error: 'La primera jugada debe cubrir la casilla central (★).', score: 0, words: [], placed: [] };
    }
  }

  // Check alignment (all same row or all same col)
  const allSameRow = resolved.every((p) => p.row === resolved[0].row);
  const allSameCol = resolved.every((p) => p.col === resolved[0].col);
  if (!allSameRow && !allSameCol) {
    return { valid: false, error: 'Las fichas deben colocarse en una misma fila o columna.', score: 0, words: [], placed: [] };
  }

  // Build temp board lookup
  const newMap = new Map<string, ScrabblePlacedTileDTO>();
  for (const p of resolved) {
    newMap.set(`${p.row},${p.col}`, { row: p.row, col: p.col, tile: p.tile, bySeat: seat });
  }
  const getCell = (r: number, c: number): ScrabblePlacedTileDTO | null => {
    if (r < 0 || r >= 15 || c < 0 || c >= 15) return null;
    return board[r][c] ?? newMap.get(`${r},${c}`) ?? null;
  };

  // Check contiguity along the main line
  if (allSameRow) {
    const row = resolved[0].row;
    const cols = resolved.map((p) => p.col);
    const minC = Math.min(...cols);
    const maxC = Math.max(...cols);
    for (let c = minC; c <= maxC; c++) {
      if (!getCell(row, c)) {
        return { valid: false, error: 'No puede haber huecos entre las fichas colocadas.', score: 0, words: [], placed: [] };
      }
    }
  } else {
    const col = resolved[0].col;
    const rows = resolved.map((p) => p.row);
    const minR = Math.min(...rows);
    const maxR = Math.max(...rows);
    for (let r = minR; r <= maxR; r++) {
      if (!getCell(r, col)) {
        return { valid: false, error: 'No puede haber huecos entre las fichas colocadas.', score: 0, words: [], placed: [] };
      }
    }
  }

  // Check adjacency to existing tiles if board is not empty
  if (boardHasTiles) {
    const touchesExisting = resolved.some(({ row, col }) => {
      const neighbors: [number, number][] = [
        [row - 1, col],
        [row + 1, col],
        [row, col - 1],
        [row, col + 1],
      ];
      return neighbors.some(([nr, nc]) => nr >= 0 && nr < 15 && nc >= 0 && nc < 15 && board[nr][nc] !== null);
    });
    if (!touchesExisting) {
      return { valid: false, error: 'La palabra debe conectar con alguna ficha ya colocada.', score: 0, words: [], placed: [] };
    }
  }

  const scoreLine = (cells: ScrabblePlacedTileDTO[]): { word: string; points: number } => {
    let word = '';
    let wordMult = 1;
    let sum = 0;

    for (const cell of cells) {
      word += getDisplayLetter(cell.tile);
      let letterPts = cell.tile.points;
      const isNew = newMap.has(`${cell.row},${cell.col}`);
      if (isNew) {
        const bonus = SCRABBLE_BOARD_BONUS[cell.row][cell.col];
        if (bonus === 'DL') letterPts *= 2;
        else if (bonus === 'TL') letterPts *= 3;
        else if (bonus === 'DW' || bonus === 'STAR') wordMult *= 2;
        else if (bonus === 'TW') wordMult *= 3;
      }
      sum += letterPts;
    }
    return { word, points: sum * wordMult };
  };

  const extractWordAt = (r: number, c: number, dr: number, dc: number): ScrabblePlacedTileDTO[] => {
    let sr = r;
    let sc = c;
    while (getCell(sr - dr, sc - dc)) {
      sr -= dr;
      sc -= dc;
    }
    const line: ScrabblePlacedTileDTO[] = [];
    while (true) {
      const cell = getCell(sr, sc);
      if (!cell) break;
      line.push(cell);
      sr += dr;
      sc += dc;
    }
    return line;
  };

  const formedWords: { word: string; points: number }[] = [];
  const primaryHoriz = allSameRow && (resolved.length > 1 || Boolean(getCell(resolved[0].row, resolved[0].col - 1)) || Boolean(getCell(resolved[0].row, resolved[0].col + 1)));

  if (primaryHoriz) {
    const mainLine = extractWordAt(resolved[0].row, resolved[0].col, 0, 1);
    if (mainLine.length >= 2) {
      formedWords.push(scoreLine(mainLine));
    }
    for (const p of resolved) {
      const cross = extractWordAt(p.row, p.col, 1, 0);
      if (cross.length >= 2) {
        formedWords.push(scoreLine(cross));
      }
    }
  } else {
    const mainLine = extractWordAt(resolved[0].row, resolved[0].col, 1, 0);
    if (mainLine.length >= 2) {
      formedWords.push(scoreLine(mainLine));
    }
    for (const p of resolved) {
      const cross = extractWordAt(p.row, p.col, 0, 1);
      if (cross.length >= 2) {
        formedWords.push(scoreLine(cross));
      }
    }
  }

  if (formedWords.length === 0) {
    return { valid: false, error: 'Forma una palabra válida de al menos 2 letras.', score: 0, words: [], placed: [] };
  }

  const invalidWords = formedWords.filter((w) => !wordSet.has(w.word));
  if (invalidWords.length > 0) {
    return {
      valid: false,
      error: `"${invalidWords[0].word}" no está en el diccionario español.`,
      score: 0,
      words: [],
      placed: [],
    };
  }

  let totalScore = formedWords.reduce((acc, w) => acc + w.points, 0);
  if (resolved.length === 7) {
    totalScore += 50; // Scrabble full-rack bonus
  }

  return {
    valid: true,
    score: totalScore,
    words: formedWords,
    placed: resolved,
  };
}
