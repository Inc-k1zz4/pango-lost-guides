export function createBoard(size) {
  return Array.from({ length: size }, () => Array(size).fill("empty"));
}

export function cloneBoard(board) {
  return board.map((row) => row.slice());
}

export function toggleMark(board, r, c) {
  if (board[r][c] === "ant") return board;
  board[r][c] = board[r][c] === "x" ? "empty" : "x";
  return board;
}

export function paintMark(board, r, c, mark) {
  if (board[r][c] === "ant") return board;
  board[r][c] = mark ? "x" : "empty";
  return board;
}

export function toggleAnt(board, r, c) {
  board[r][c] = board[r][c] === "ant" ? "empty" : "ant";
  return board;
}

export function autoMarkAroundAnts(board) {
  const n = board.length;
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (board[r][c] !== "ant") continue;
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nc < 0 || nr >= n || nc >= n) continue;
          if (board[nr][nc] === "empty") board[nr][nc] = "x";
        }
      }
    }
  }
  return board;
}
