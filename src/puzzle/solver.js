/**
 * Exact backtracking solver for the ant-placement puzzle.
 * Counts solutions and stops once `limit` is reached.
 */

export function countSolutions(regions, limit = 2) {
  const n = regions.length;
  const usedCol = new Array(n).fill(false);
  const usedRegion = new Array(n).fill(false);
  const placement = new Array(n).fill(-1);
  let count = 0;

  function dfs(row) {
    if (count >= limit) return;
    if (row === n) {
      count += 1;
      return;
    }
    for (let col = 0; col < n; col += 1) {
      if (usedCol[col]) continue;
      const region = regions[row][col];
      if (usedRegion[region]) continue;
      if (row > 0 && Math.abs(placement[row - 1] - col) <= 1) continue;
      usedCol[col] = true;
      usedRegion[region] = true;
      placement[row] = col;
      dfs(row + 1);
      usedCol[col] = false;
      usedRegion[region] = false;
      placement[row] = -1;
      if (count >= limit) return;
    }
  }

  dfs(0);
  return count;
}

export function findSolutions(regions, limit = 2) {
  const n = regions.length;
  const usedCol = new Array(n).fill(false);
  const usedRegion = new Array(n).fill(false);
  const placement = new Array(n).fill(-1);
  const found = [];

  function dfs(row) {
    if (found.length >= limit) return;
    if (row === n) {
      found.push(placement.slice());
      return;
    }
    for (let col = 0; col < n; col += 1) {
      if (usedCol[col]) continue;
      const region = regions[row][col];
      if (usedRegion[region]) continue;
      if (row > 0 && Math.abs(placement[row - 1] - col) <= 1) continue;
      usedCol[col] = true;
      usedRegion[region] = true;
      placement[row] = col;
      dfs(row + 1);
      usedCol[col] = false;
      usedRegion[region] = false;
      placement[row] = -1;
      if (found.length >= limit) return;
    }
  }

  dfs(0);
  return found;
}

export function findSolution(regions) {
  const n = regions.length;
  const usedCol = new Array(n).fill(false);
  const usedRegion = new Array(n).fill(false);
  const placement = new Array(n).fill(-1);

  function dfs(row) {
    if (row === n) return true;
    for (let col = 0; col < n; col += 1) {
      if (usedCol[col]) continue;
      const region = regions[row][col];
      if (usedRegion[region]) continue;
      if (row > 0 && Math.abs(placement[row - 1] - col) <= 1) continue;
      usedCol[col] = true;
      usedRegion[region] = true;
      placement[row] = col;
      if (dfs(row + 1)) return true;
      usedCol[col] = false;
      usedRegion[region] = false;
      placement[row] = -1;
    }
    return false;
  }

  return dfs(0) ? placement.slice() : null;
}
