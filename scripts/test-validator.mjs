import { LEVELS } from "../src/levels/levels.js";
import { findSolution } from "../src/puzzle/solver.js";
import { evaluateRules, isWinningBoard, antsTouch } from "../src/puzzle/validator.js";

function emptyBoard(n) {
  return Array.from({ length: n }, () => Array(n).fill("empty"));
}

function boardFromPlacement(n, placement, marks = []) {
  const board = emptyBoard(n);
  placement.forEach((col, row) => {
    board[row][col] = "ant";
  });
  for (const [r, c] of marks) board[r][c] = "x";
  return board;
}

let failed = 0;
function assert(name, cond) {
  if (!cond) {
    console.error(`FAIL ${name}`);
    failed += 1;
  } else {
    console.log(`PASS ${name}`);
  }
}

const level = LEVELS[0];
const solution = findSolution(level.regions);
assert("level 1 has a solver placement", Array.isArray(solution) && solution.length === level.size);

const valid = boardFromPlacement(level.size, solution);
assert("valid placement wins by rules", isWinningBoard(level.regions, valid));

const twoInRow = boardFromPlacement(level.size, solution);
twoInRow[0][(solution[0] + 1) % level.size] = "ant";
assert("two ants in one row fails", !evaluateRules(level.regions, twoInRow).onePerRow);

const twoInCol = boardFromPlacement(level.size, solution);
const stealRow = 1;
twoInCol[stealRow][solution[stealRow]] = "empty";
twoInCol[stealRow][solution[0]] = "ant";
assert("two ants in one column fails", !evaluateRules(level.regions, twoInCol).onePerCol);

const twoInRegion = boardFromPlacement(level.size, solution);
let extra = null;
for (let r = 1; r < level.size && !extra; r += 1) {
  for (let c = 0; c < level.size; c += 1) {
    if (c !== solution[r] && level.regions[r][c] === level.regions[0][solution[0]]) {
      extra = { r, c };
      break;
    }
  }
}
assert("found a second cell in region  of row 0 ant", Boolean(extra));
if (extra) {
  twoInRegion[extra.r][solution[extra.r]] = "empty";
  twoInRegion[extra.r][extra.c] = "ant";
  assert("two ants in one colour region fails", !evaluateRules(level.regions, twoInRegion).onePerRegion);
}

const diagonalTouch = emptyBoard(level.size);
diagonalTouch[0][0] = "ant";
diagonalTouch[1][1] = "ant";
assert("diagonal adjacency fails no-touch rule", !evaluateRules(level.regions, diagonalTouch).noTouch);
assert("diagonal cells are touching", antsTouch({ r: 0, c: 0 }, { r: 1, c: 1 }));

const orthoTouch = emptyBoard(level.size);
orthoTouch[0][0] = "ant";
orthoTouch[0][1] = "ant";
assert("orthogonal adjacency fails no-touch rule", !evaluateRules(level.regions, orthoTouch).noTouch);

const incomplete = boardFromPlacement(level.size, solution);
incomplete[level.size - 1][solution[level.size - 1]] = "empty";
assert("incomplete board does not win", !isWinningBoard(level.regions, incomplete));

const other = LEVELS[24];
const otherSolution = findSolution(other.regions);
const otherBoard = boardFromPlacement(other.size, otherSolution);
assert(
  "non-matching valid placement still wins by rules",
  isWinningBoard(other.regions, otherBoard),
);
assert(
  "win check does not require a stored solution field",
  !Object.prototype.hasOwnProperty.call(other, "solution"),
);

const markedValid = boardFromPlacement(level.size, solution, [[0, (solution[0] + 2) % level.size]]);
assert("X marks do not prevent a valid win", isWinningBoard(level.regions, markedValid));

if (failed) {
  console.error(`${failed} validator tests failed`);
  process.exit(1);
}
console.log("All rule-based win detection tests passed.");
