export const SAVE_KEY = "pango-lost-guides-v1";
export const TOTAL_LEVELS = 100;

export const REGION_COLORS = [
  "#e2a04a",
  "#d4653f",
  "#efc15a",
  "#7d9a45",
  "#e8c48a",
  "#b86a3a",
  "#c9844a",
  "#8f7340",
  "#d98a62",
];

export const GUIDES = [
  {
    id: "lion",
    name: "Lion",
    title: "King of the Pride",
    unlockAt: 25,
    ability: "Roar Hint",
    blurb: "Places one true ant on the board.",
  },
  {
    id: "leopard",
    name: "Leopard",
    title: "Silent Stalker",
    unlockAt: 50,
    ability: "Stalk Marks",
    blurb: "Marks three impossible cells with X.",
  },
  {
    id: "elephant",
    name: "Elephant",
    title: "Memory of the Herd",
    unlockAt: 75,
    ability: "Remember",
    blurb: "Highlights every colour region that still needs an ant.",
  },
  {
    id: "rhino",
    name: "Rhino",
    title: "Unbreakable Charge",
    unlockAt: 100,
    ability: "Charge Shield",
    blurb: "Blocks the next rule break on this puzzle.",
  },
  {
    id: "buffalo",
    name: "Buffalo",
    title: "Strength in Numbers",
    unlockAt: 100,
    ability: "Herd Bonus",
    blurb: "Adds 20 extra ants when you clear the level.",
  },
];

export const SHOP_ITEMS = [
  {
    id: "hint",
    name: "Scent Hint",
    cost: 18,
    kind: "consumable",
    desc: "Reveal one correct ant cell.",
  },
  {
    id: "shield",
    name: "Scale Shield",
    cost: 28,
    kind: "consumable",
    desc: "Ignore the next mistaken ant placement.",
  },
  {
    id: "autox",
    name: "Dust Sweep",
    cost: 24,
    kind: "consumable",
    desc: "Auto-mark X around every placed ant.",
  },
  {
    id: "magnet",
    name: "Ant Magnet",
    cost: 80,
    kind: "upgrade",
    max: 3,
    desc: "Earn more ants from every cleared mound.",
  },
];

export const GEAR = [
  { rank: 2, id: "scarf", name: "Sunset Scarf", desc: "Hints cost 2 fewer ants." },
  { rank: 4, id: "hat", name: "Acacia Hat", desc: "Start each puzzle with one free Dust Sweep." },
  { rank: 6, id: "scales", name: "Golden Scales", desc: "First-clear bonus +10 ants." },
];

export const MILESTONE_LEVELS = [25, 50, 75, 100];
export const TEASER_LEVEL = 10;
export const FIRST_GUIDE_ID = "lion";

export function isMilestoneLevel(level) {
  return MILESTONE_LEVELS.includes(level);
}

export function guidesUnlockedAt(level) {
  return GUIDES.filter((guide) => guide.unlockAt === level);
}

export function xpForLevel(level, firstClear) {
  const size = level <= 12 ? 4 : level <= 28 ? 5 : level <= 48 ? 6 : level <= 68 ? 7 : level <= 86 ? 8 : 9;
  return firstClear ? 12 + size * 3 : 5;
}

export function rankFromXp(xp) {
  return Math.min(10, 1 + Math.floor(xp / 40));
}

export function antsReward(level, firstClear, magnetLevel, gear) {
  const size = level <= 12 ? 4 : level <= 28 ? 5 : level <= 48 ? 6 : level <= 68 ? 7 : level <= 86 ? 8 : 9;
  let ants = firstClear ? 16 + size * 4 : 6 + size;
  ants += magnetLevel * 4;
  if (firstClear && gear.includes("scales")) ants += 10;
  return ants;
}
