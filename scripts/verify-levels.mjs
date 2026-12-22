import { LEVELS } from "../src/levels/levels.js";
import { countSolutions, findSolution } from "../src/puzzle/solver.js";
import { validateRegions, evaluateRules } from "../src/puzzle/validator.js";
import { sizeForLevel } from "../src/puzzle/generator.js";

if (LEVELS.length !== 100) {
  console.error(`Expected 100 levels, found ${LEVELS.length}`);
  process.exit(1);
}

let failed = 0;
for (const level of LEVELS) {
  const expected = sizeForLevel(level.id);
  if (level.size !== expected || level.regions.length !== expected) {
    console.error(`Level ${level.id}: expected ${expected}x${expected}, got ${level.size}`);
    failed += 1;
    continue;
  }
  const regions = validateRegions(level.regions);
  if (!regions.ok) {
    console.error(`Level ${level.id}: ${regions.reason}`);
    failed += 1;
    continue;
  }
  const count = countSolutions(level.regions, 2);
  if (count !== 1) {
    console.error(`Level ${level.id}: solutionCount=${count}`);
    failed += 1;
    continue;
  }
  const placement = findSolution(level.regions);
  const board = Array.from({ length: level.size }, () => Array(level.size).fill("empty"));
  placement.forEach((col, row) => {
    board[row][col] = "ant";
  });
  const rules = evaluateRules(level.regions, board);
  if (!rules.won) {
    console.error(`Level ${level.id}: solver placement failed rule check`);
    failed += 1;
  }
}

if (failed) {
  console.error(`FAILED ${failed} levels`);
  process.exit(1);
}
console.log("All 100 levels have contiguous regions, valid N×N dimensions, and solutionCount === 1.");
