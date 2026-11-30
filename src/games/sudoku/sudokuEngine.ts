export type SudokuDifficulty = 'easy' | 'medium' | 'hard';

export interface SudokuPuzzle {
  puzzle: number[]; // 81 cells, 0 = empty
  solution: number[]; // 81 cells
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function isValidPlacement(board: number[], idx: number, num: number): boolean {
  const row = Math.floor(idx / 9);
  const col = idx % 9;

  for (let c = 0; c < 9; c++) {
    if (board[row * 9 + c] === num) return false;
  }
  for (let r = 0; r < 9; r++) {
    if (board[r * 9 + col] === num) return false;
  }

  const boxR = Math.floor(row / 3) * 3;
  const boxC = Math.floor(col / 3) * 3;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (board[(boxR + r) * 9 + (boxC + c)] === num) return false;
    }
  }
  return true;
}

function fillBoard(board: number[]): boolean {
  const emptyIdx = board.indexOf(0);
  if (emptyIdx === -1) return true;

  const candidates = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  for (const num of candidates) {
    if (isValidPlacement(board, emptyIdx, num)) {
      board[emptyIdx] = num;
      if (fillBoard(board)) return true;
      board[emptyIdx] = 0;
    }
  }
  return false;
}

function countSolutions(board: number[], limit = 2): number {
  let bestIdx = -1;
  let bestCandidates: number[] = [];

  // MRV heuristic for fast uniqueness verification
  for (let i = 0; i < 81; i++) {
    if (board[i] === 0) {
      const cands: number[] = [];
      for (let n = 1; n <= 9; n++) {
        if (isValidPlacement(board, i, n)) cands.push(n);
      }
      if (cands.length === 0) return 0;
      if (bestIdx === -1 || cands.length < bestCandidates.length) {
        bestIdx = i;
        bestCandidates = cands;
        if (cands.length === 1) break;
      }
    }
  }

  if (bestIdx === -1) return 1;

  let total = 0;
  for (const num of bestCandidates) {
    board[bestIdx] = num;
    total += countSolutions(board, limit - total);
    board[bestIdx] = 0;
    if (total >= limit) return total;
  }
  return total;
}

export function generateSudoku(difficulty: SudokuDifficulty): SudokuPuzzle {
  const solution = Array(81).fill(0);
  fillBoard(solution);

  const cluesTarget = difficulty === 'easy' ? 40 : difficulty === 'medium' ? 32 : 26;
  const maxRemovals = 81 - cluesTarget;
  const puzzle = [...solution];
  const indices = shuffle(Array.from({ length: 81 }, (_, i) => i));

  let removed = 0;
  for (const idx of indices) {
    if (removed >= maxRemovals) break;
    const backup = puzzle[idx];
    puzzle[idx] = 0;

    const testBoard = [...puzzle];
    if (countSolutions(testBoard, 2) !== 1) {
      puzzle[idx] = backup;
    } else {
      removed++;
    }
  }

  return { puzzle, solution };
}
