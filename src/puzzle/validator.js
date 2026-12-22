/**
 * Rule-based win detection. Never compares against a pre-generated solution.
 *
 * Rules:
 *  1. Exactly one ant per row
 *  2. Exactly one ant per column
 *  3. Exactly one ant per colour region
 *  4. Ants cannot touch horizontally, vertically, or diagonally
 */

export function collectAnts(board) {
  const ants = [];
  for (let r = 0; r < board.length; r += 1) {
    for (let c = 0; c < board[r].length; c += 1) {
      if (board[r][c] === "ant") ants.push({ r, c });
    }
  }
  return ants;
}

export function antsTouch(a, b) {
  return Math.max(Math.abs(a.r - b.r), Math.abs(a.c - b.c)) <= 1 && !(a.r === b.r && a.c === b.c);
}

export function validateRegions(regions) {
  const n = regions.length;
  if (!n || regions.some((row) => row.length !== n)) {
    return { ok: false, reason: "Grid must be N×N" };
  }
  const seen = new Set();
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      const id = regions[r][c];
      if (!Number.isInteger(id) || id < 0 || id >= n) {
        return { ok: false, reason: `Invalid region id at ${r},${c}` };
      }
      seen.add(id);
    }
  }
  if (seen.size !== n) {
    return { ok: false, reason: `Expected ${n} regions, found ${seen.size}` };
  }
  for (let id = 0; id < n; id += 1) {
    if (!isContiguous(regions, id)) {
      return { ok: false, reason: `Region ${id} is not 4-connected` };
    }
  }
  return { ok: true };
}

export function isContiguous(regions, id) {
  const n = regions.length;
  let start = null;
  let total = 0;
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (regions[r][c] === id) {
        total += 1;
        if (!start) start = { r, c };
      }
    }
  }
  if (!start) return false;
  const stack = [start];
  const visited = new Set([`${start.r},${start.c}`]);
  while (stack.length) {
    const { r, c } = stack.pop();
    for (const [dr, dc] of [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ]) {
      const nr = r + dr;
      const nc = c + dc;
      const key = `${nr},${nc}`;
      if (nr < 0 || nc < 0 || nr >= n || nc >= n) continue;
      if (regions[nr][nc] !== id || visited.has(key)) continue;
      visited.add(key);
      stack.push({ r: nr, c: nc });
    }
  }
  return visited.size === total;
}

export function evaluateRules(regions, board) {
  const n = regions.length;
  const ants = collectAnts(board);
  const rows = new Array(n).fill(0);
  const cols = new Array(n).fill(0);
  const regs = new Array(n).fill(0);
  let touching = false;

  for (const ant of ants) {
    rows[ant.r] += 1;
    cols[ant.c] += 1;
    regs[regions[ant.r][ant.c]] += 1;
  }
  for (let i = 0; i < ants.length; i += 1) {
    for (let j = i + 1; j < ants.length; j += 1) {
      if (antsTouch(ants[i], ants[j])) touching = true;
    }
  }

  const onePerRow = ants.length === n && rows.every((v) => v === 1);
  const onePerCol = ants.length === n && cols.every((v) => v === 1);
  const onePerRegion = ants.length === n && regs.every((v) => v === 1);
  const noTouch = ants.length > 0 && !touching;

  return {
    ants,
    onePerRow,
    onePerCol,
    onePerRegion,
    noTouch,
    won: onePerRow && onePerCol && onePerRegion && noTouch,
  };
}

export function isWinningBoard(regions, board) {
  return evaluateRules(regions, board).won;
}
