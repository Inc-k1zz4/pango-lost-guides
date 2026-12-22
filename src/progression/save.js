import { SAVE_KEY, TOTAL_LEVELS } from "../config.js";

export function defaultSave() {
  return {
    ants: 0,
    highestWon: 0,
    currentLevel: 1,
    xp: 0,
    inventory: { hint: 1, shield: 0, autox: 1 },
    upgrades: { magnet: 0 },
    gear: [],
    guidesUsed: {},
    seenIntro: false,
    unlockedGuides: [],
  };
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    return { ...defaultSave(), ...JSON.parse(raw) };
  } catch {
    return defaultSave();
  }
}

export function writeSave(state) {
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));
}

export function isUnlocked(state, level) {
  return level >= 1 && level <= TOTAL_LEVELS && level <= state.highestWon + 1;
}

export function unlockedGuidesFor(highestWon) {
  const ids = [];
  if (highestWon >= 25) ids.push("lion");
  if (highestWon >= 50) ids.push("leopard");
  if (highestWon >= 75) ids.push("elephant");
  if (highestWon >= 100) ids.push("rhino", "buffalo");
  return ids;
}
