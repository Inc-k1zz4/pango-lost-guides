import { countSolutions, findSolutions } from "./solver.js";
import { isContiguous, validateRegions } from "./validator.js";

export function mulberry32(seed) {
  let t = seed >>> 0;
  return function rng() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function sizeForLevel(level) {
  if (level <= 12) return 4;
  if (level <= 28) return 5;
  if (level <= 48) return 6;
  if (level <= 68) return 7;
  if (level <= 86) return 8;
  return 9;
}

function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function randomPlacement(n, rng) {
  for (let attempt = 0; attempt < 4000; attempt += 1) {
    const cols = shuffle(
      Array.from({ length: n }, (_, i) => i),
      rng,
    );
    let ok = true;
    for (let r = 1; r < n; r += 1) {
      if (Math.abs(cols[r] - cols[r - 1]) <= 1) {
        ok = false;
        break;
      }
    }
    if (ok) return cols;
  }
  return null;
}

export function growRegions(n, placement, rng) {
  const regions = Array.from({ length: n }, () => new Array(n).fill(-1));
  const owned = Array.from({ length: n }, () => []);
  for (let r = 0; r < n; r += 1) {
    const c = placement[r];
    regions[r][c] = r;
    owned[r].push({ r, c });
  }

  let remaining = n * n - n;
  const dirs = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];

  while (remaining > 0) {
    const frontier = [];
    for (let id = 0; id < n; id += 1) {
      for (const cell of owned[id]) {
        for (const [dr, dc] of dirs) {
          const nr = cell.r + dr;
          const nc = cell.c + dc;
          if (nr < 0 || nc < 0 || nr >= n || nc >= n) continue;
          if (regions[nr][nc] !== -1) continue;
          frontier.push({ r: nr, c: nc, id });
        }
      }
    }
    if (!frontier.length) return null;
    const pick = frontier[Math.floor(rng() * frontier.length)];
    if (regions[pick.r][pick.c] !== -1) continue;
    regions[pick.r][pick.c] = pick.id;
    owned[pick.id].push({ r: pick.r, c: pick.c });
    remaining -= 1;
  }
  return regions;
}

function cloneRegions(regions) {
  return regions.map((row) => row.slice());
}

function intendedStillValid(regions, placement) {
  const n = regions.length;
  const seen = new Set();
  for (let r = 0; r < n; r += 1) {
    const region = regions[r][placement[r]];
    if (seen.has(region)) return false;
    seen.add(region);
  }
  return seen.size === n;
}

function neighborRegions(regions, r, c) {
  const n = regions.length;
  const ids = new Set();
  for (const [dr, dc] of [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ]) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nc < 0 || nr >= n || nc >= n) continue;
    ids.add(regions[nr][nc]);
  }
  ids.delete(regions[r][c]);
  return [...ids];
}

function repairUniqueness(regions, placement, rng) {
  const n = regions.length;
  const board = cloneRegions(regions);
  const locked = new Set(placement.map((c, r) => `${r},${c}`));

  for (let iter = 0; iter < 240; iter += 1) {
    const sols = findSolutions(board, 2);
    if (sols.length === 1) return board;
    if (sols.length === 0) return null;

    const alt = sols.find((sol) => sol.some((c, r) => c !== placement[r])) || sols[1];
    const diffs = [];
    for (let r = 0; r < n; r += 1) {
      if (alt[r] !== placement[r]) diffs.push({ r, c: alt[r] });
    }
    const candidates = diffs.length ? diffs : [];
    if (!candidates.length) {
      for (let r = 0; r < n; r += 1) {
        for (let c = 0; c < n; c += 1) {
          if (!locked.has(`${r},${c}`)) candidates.push({ r, c });
        }
      }
    }

    let changed = false;
    for (const cell of shuffle(candidates, rng)) {
      if (locked.has(`${cell.r},${cell.c}`)) continue;
      const oldId = board[cell.r][cell.c];
      for (const nextId of shuffle(neighborRegions(board, cell.r, cell.c), rng)) {
        board[cell.r][cell.c] = nextId;
        if (
          isContiguous(board, oldId) &&
          isContiguous(board, nextId) &&
          intendedStillValid(board, placement)
        ) {
          changed = true;
          break;
        }
        board[cell.r][cell.c] = oldId;
      }
      if (changed) break;
    }
    if (!changed) return null;
  }
  return countSolutions(board, 2) === 1 ? board : null;
}

export function generateLevel(level, seed = 1000 + level * 97) {
  const n = sizeForLevel(level);
  const rng = mulberry32(seed);
  for (let attempt = 0; attempt < 12000; attempt += 1) {
    const placement = randomPlacement(n, rng);
    if (!placement) continue;
    let regions = growRegions(n, placement, rng);
    if (!regions) continue;
    const regionCheck = validateRegions(regions);
    if (!regionCheck.ok) continue;
    let solutions = countSolutions(regions, 2);
    if (solutions !== 1) {
      regions = repairUniqueness(regions, placement, rng);
      if (!regions) continue;
      if (!validateRegions(regions).ok) continue;
      solutions = countSolutions(regions, 2);
    }
    if (solutions === 1) {
      return {
        id: level,
        size: n,
        regions,
        solution: placement,
        seed,
        attempts: attempt + 1,
      };
    }
  }
  throw new Error(`Failed to generate unique level ${level} (size ${n})`);
}

export function generateAllLevels(count = 100) {
  const levels = [];
  for (let i = 1; i <= count; i += 1) {
    levels.push(generateLevel(i));
  }
  return levels;
}
