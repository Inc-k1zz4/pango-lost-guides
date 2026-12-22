import { LEVELS } from "./levels/levels.js";
import {
  antsReward,
  GUIDES,
  guidesUnlockedAt,
  isMilestoneLevel,
  TEASER_LEVEL,
  rankFromXp,
  TOTAL_LEVELS,
  xpForLevel,
} from "./config.js";
import { createPangoAnimator, walkAlongTrail } from "./anim/pango.js";
import { playCelebration } from "./anim/celebrate.js";
import { playGreeting, playGuideCameo, playGuideRescue, playGuideRunOff, showGuideToast } from "./anim/guideShow.js";
import { startGuideSpriteLoop } from "./anim/guideSprites.js";
import { bindBoardInput } from "./input/boardInput.js";
import { renderMap, visibleGuideData, visibleHillData } from "./map/mapScreen.js";
import { HORIZON_Y, besideTrail, sampleTrail, trailPoint } from "./map/trail.js";
import {
  autoMarkAroundAnts,
  cloneBoard,
  createBoard,
  paintMark,
  toggleAnt,
} from "./puzzle/board.js";
import { findSolution } from "./puzzle/solver.js";
import { evaluateRules, isWinningBoard } from "./puzzle/validator.js";
import { renderGuideBar, renderGuides, useGuideAbility } from "./progression/guides.js";
import { applyRankGear, buyItem, renderLevelUp, renderShop } from "./progression/shop.js";
import {
  isUnlocked,
  loadSave,
  unlockedGuidesFor,
  writeSave,
} from "./progression/save.js";
import { renderGrid, setHud, updateRuleChips } from "./ui/renderer.js";

const state = loadSave();
state.unlockedGuides = unlockedGuidesFor(state.highestWon);

const els = {
  map: document.getElementById("mapScreen"),
  puzzle: document.getElementById("puzzleScreen"),
  grid: document.getElementById("grid"),
  mapPango: document.getElementById("mapPangoImg"),
  celebratePango: document.getElementById("celebratePango"),
  status: document.getElementById("statusLine"),
};

let board = createBoard(4);
let activeLevel = LEVELS[0];
let highlights = new Set();
let puzzleShield = false;
let buffaloBonus = false;
let inputLocked = false;
let guideBusy = false;
let greetedLevel = 0;
let unbindInput = null;
const mapAnimator = createPangoAnimator(els.mapPango);

function persist() {
  state.unlockedGuides = unlockedGuidesFor(state.highestWon);
  applyRankGear(state);
  writeSave(state);
  setHud(state, rankFromXp(state.xp));
}

function showScreen(name) {
  els.map.classList.toggle("active", name === "map");
  els.puzzle.classList.toggle("active", name === "puzzle");
}

function openDrawer(id) {
  document.querySelectorAll(".drawer").forEach((drawer) => {
    drawer.classList.toggle("open", drawer.id === id);
  });
  document.getElementById("scrim").classList.toggle("show", Boolean(id));
}

function closeDrawers() {
  openDrawer(null);
}

function refreshMap(options = {}) {
  renderMap({
    state,
    viewLevel: options.viewLevel ?? state.currentLevel,
    forceTeaser: Boolean(options.forceTeaser),
    onPlay: (level) => {
      if (level === state.currentLevel || level === state.currentLevel + 1) {
        if (isUnlocked(state, level) && level === state.currentLevel) startLevel(level);
      }
    },
  });
  if (!options.skipPersist) persist();
}

function greetMilestoneIfNeeded() {
  if (!isMilestoneLevel(state.currentLevel)) return;
  if (greetedLevel === state.currentLevel) return;
  greetedLevel = state.currentLevel;
  playGreeting();
}

async function returnToMap() {
  showScreen("map");
  refreshMap();
  const fromT = 0.02;
  const toT = 0.07;
  const side = trailPoint(toT).x >= 0.52 ? -1 : 1;
  await walkAlongTrail(
    document.getElementById("mapPango"),
    mapAnimator,
    fromT,
    toT,
    (t) => besideTrail(t, side),
    900,
  );
  refreshMap();
  greetMilestoneIfNeeded();
}

function startLevel(levelId) {
  if (!isUnlocked(state, levelId)) return;
  activeLevel = LEVELS[levelId - 1];
  board = createBoard(activeLevel.size);
  highlights = new Set();
  puzzleShield = (state.inventory.shield || 0) > 0;
  buffaloBonus = false;
  inputLocked = false;
  if (state.gear.includes("hat") && (state.inventory.autox || 0) >= 0) {
    // free sweep is applied after the first ant via the Dust Sweep button availability
  }
  document.getElementById("puzzleTitle").textContent = `Level ${levelId} · ${activeLevel.size}×${activeLevel.size}`;
  document.getElementById("puzzleHintCount").textContent = String(state.inventory.hint || 0);
  renderGuideBar(state, onGuide);
  paintPuzzle();
  showScreen("puzzle");
  els.status.textContent = "Slide for ✕ · Double-tap for an ant";
}

function paintPuzzle() {
  renderGrid(els.grid, activeLevel.regions, board, highlights);
  updateRuleChips(evaluateRules(activeLevel.regions, board));
}

function maybeWin() {
  if (!isWinningBoard(activeLevel.regions, board) || inputLocked) return;
  inputLocked = true;
  finishLevel();
}

async function finishLevel() {
  const levelId = activeLevel.id;
  const firstClear = state.highestWon < levelId;
  await playCelebration({
    boardEl: els.grid,
    pangoEl: els.celebratePango,
    counterEl: document.getElementById("puzzleAnts"),
    ants: activeLevel.size,
  });

  let reward = antsReward(levelId, firstClear, state.upgrades.magnet || 0, state.gear);
  if (buffaloBonus) reward += 20;
  state.ants += reward;
  state.xp += xpForLevel(levelId, firstClear);
  if (firstClear) {
    state.highestWon = Math.max(state.highestWon, levelId);
    state.currentLevel = Math.min(TOTAL_LEVELS, levelId + 1);
  }
  persist();

  if (levelId === TEASER_LEVEL && firstClear) {
    showScreen("map");
    refreshMap({ viewLevel: TEASER_LEVEL, forceTeaser: true, skipPersist: true });
    await playGuideRunOff({ guideId: "lion", fromT: 0.08, toT: 0.74, duration: 1700 });
    showGuideToast("The Lion dashed ahead to Level 25—follow the trail to unlock them!");
    refreshMap();
    return;
  }

  if (isMilestoneLevel(levelId)) {
    const guides = guidesUnlockedAt(levelId);
    const action = await playGuideRescue({ guides, reward, preview: false });
    if (action === "try") {
      startLevel(state.currentLevel);
      return;
    }
    await returnToMap();
    return;
  }

  document.getElementById("winReward").textContent = String(reward);
  document.getElementById("winTitle").textContent = firstClear ? "Mound Cleared!" : "Replay Feast!";
  document.getElementById("winGuideNote").textContent = "";
  document.getElementById("winModal").classList.add("show");
}

async function onGuide(id) {
  if (inputLocked || guideBusy) return;
  const guide = GUIDES.find((item) => item.id === id);
  const before = cloneBoard(board);
  const result = useGuideAbility(id, {
    level: activeLevel,
    board,
    state,
    get shield() {
      return puzzleShield;
    },
    set shield(value) {
      puzzleShield = value;
    },
    get buffaloBonus() {
      return buffaloBonus;
    },
    set buffaloBonus(value) {
      buffaloBonus = value;
    },
  });
  if (!result.ok) {
    board = before;
    els.status.textContent = result.message;
    return;
  }
  if (result.highlights) highlights = result.highlights;
  els.status.textContent = result.message;
  paintPuzzle();
  for (const key of result.cells || []) {
    const [r, c] = key.split(",");
    els.grid.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`)?.classList.add("power-glow");
  }
  guideBusy = true;
  if (guide) await playGuideCameo(guide);
  guideBusy = false;
  maybeWin();
}

function useHint() {
  if ((state.inventory.hint || 0) <= 0) {
    els.status.textContent = "No hints left. Visit the shop!";
    return;
  }
  const solution = findSolution(activeLevel.regions);
  for (let r = 0; r < activeLevel.size; r += 1) {
    if (board[r][solution[r]] !== "ant") {
      board[r][solution[r]] = "ant";
      state.inventory.hint -= 1;
      persist();
      document.getElementById("puzzleHintCount").textContent = String(state.inventory.hint || 0);
      paintPuzzle();
      maybeWin();
      return;
    }
  }
}

function useSweep() {
  if ((state.inventory.autox || 0) <= 0 && !state.gear.includes("hat")) {
    els.status.textContent = "No Dust Sweeps left.";
    return;
  }
  autoMarkAroundAnts(board);
  if ((state.inventory.autox || 0) > 0) state.inventory.autox -= 1;
  persist();
  paintPuzzle();
}

function bindUi() {
  document.getElementById("playBtn").addEventListener("click", () => startLevel(state.currentLevel));
  document.getElementById("backBtn").addEventListener("click", () => {
    showScreen("map");
    refreshMap();
  });
  document.getElementById("resetBtn").addEventListener("click", () => {
    if (inputLocked) return;
    board = createBoard(activeLevel.size);
    highlights = new Set();
    paintPuzzle();
  });
  document.getElementById("hintBtn").addEventListener("click", useHint);
  document.getElementById("sweepBtn").addEventListener("click", useSweep);
  document.getElementById("shopBtn").addEventListener("click", () => {
    renderShop(state);
    openDrawer("shopDrawer");
  });
  document.getElementById("levelBtn").addEventListener("click", () => {
    renderLevelUp(state);
    openDrawer("levelDrawer");
  });
  document.getElementById("guidesBtn").addEventListener("click", () => {
    renderGuides(state, async (id) => {
      const guide = GUIDES.find((item) => item.id === id);
      if (!guide) return;
      closeDrawers();
      await playGuideRescue({ guides: [guide], preview: true });
    });
    openDrawer("guidesDrawer");
  });
  document.getElementById("replayBtn").addEventListener("click", () => {
    const list = document.getElementById("replayList");
    list.innerHTML = "";
    for (let i = 1; i <= Math.max(1, state.highestWon); i += 1) {
      const btn = document.createElement("button");
      btn.className = "btn small replay-item";
      btn.textContent = `Level ${i}`;
      btn.addEventListener("click", () => {
        closeDrawers();
        startLevel(i);
      });
      list.appendChild(btn);
    }
    if (state.highestWon < 1) {
      list.innerHTML = "<p>Clear level 1 to unlock replays.</p>";
    }
    openDrawer("replayDrawer");
  });
  document.getElementById("scrim").addEventListener("click", closeDrawers);
  document.querySelectorAll("[data-close]").forEach((btn) => btn.addEventListener("click", closeDrawers));
  document.getElementById("shopList").addEventListener("click", (event) => {
    const id = event.target.dataset.buy;
    if (!id) return;
    const result = buyItem(state, id);
    els.status && (document.getElementById("shopNote").textContent = result.ok ? "Purchased!" : result.reason);
    persist();
    renderShop(state);
  });
  document.getElementById("winContinue").addEventListener("click", async () => {
    document.getElementById("winModal").classList.remove("show");
    await returnToMap();
  });
  document.getElementById("introContinue").addEventListener("click", () => {
    document.getElementById("introModal").classList.remove("show");
    state.seenIntro = true;
    persist();
  });

  unbindInput = bindBoardInput(els.grid, {
    shouldPaintX(r, c) {
      return board[r][c] !== "x";
    },
    onPaintX(r, c, mark) {
      if (inputLocked) return;
      paintMark(board, r, c, mark);
      paintPuzzle();
    },
    onToggleAnt(r, c) {
      if (inputLocked) return;
      const next = cloneBoard(board);
      toggleAnt(next, r, c);
      const placed = next[r][c] === "ant";
      const ants = [];
      for (let rr = 0; rr < next.length; rr += 1) {
        for (let cc = 0; cc < next[rr].length; cc += 1) {
          if (next[rr][cc] === "ant") ants.push({ r: rr, c: cc });
        }
      }
      const conflict =
        placed &&
        (ants.filter((a) => a.r === r).length > 1 ||
          ants.filter((a) => a.c === c).length > 1 ||
          ants.filter((a) => activeLevel.regions[a.r][a.c] === activeLevel.regions[r][c]).length > 1 ||
          ants.some(
            (a) =>
              (a.r !== r || a.c !== c) && Math.max(Math.abs(a.r - r), Math.abs(a.c - c)) <= 1,
          ));
      if (placed && conflict && puzzleShield) {
        puzzleShield = false;
        if ((state.inventory.shield || 0) > 0) state.inventory.shield -= 1;
        persist();
        els.status.textContent = "Scale Shield absorbed a mistake.";
        return;
      }
      board = next;
      paintPuzzle();
      maybeWin();
    },
  });
}

function exposeDebug() {
  window.__PANGO__ = {
    ready: true,
    trailPoint,
    sampleTrail,
    horizonY: () => HORIZON_Y,
    visibleHills: visibleHillData,
    visibleGuides: visibleGuideData,
    getState: () => ({ ...state, board: cloneBoard(board), level: activeLevel.id }),
    startLevel,
    markX: (r, c) => {
      paintMark(board, r, c, true);
      paintPuzzle();
    },
    toggleAnt: (r, c) => {
      toggleAnt(board, r, c);
      paintPuzzle();
      maybeWin();
    },
    solveForTest() {
      const solution = findSolution(activeLevel.regions);
      board = createBoard(activeLevel.size);
      solution.forEach((col, row) => {
        board[row][col] = "ant";
      });
      paintPuzzle();
      maybeWin();
    },
    evaluate: () => evaluateRules(activeLevel.regions, board),
    isWinning: () => isWinningBoard(activeLevel.regions, board),
  };
}

async function boot() {
  persist();
  startGuideSpriteLoop();
  bindUi();
  refreshMap();
  greetMilestoneIfNeeded();
  exposeDebug();
  window.addEventListener("resize", () => {
    if (els.map.classList.contains("active")) refreshMap();
  });
  if (!state.seenIntro) document.getElementById("introModal").classList.add("show");
  document.getElementById("boot").classList.add("hide");
}

boot();
