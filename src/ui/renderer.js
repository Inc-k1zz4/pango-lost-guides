import { REGION_COLORS } from "../config.js";

export function renderGrid(grid, regions, board, highlights = new Set()) {
  const n = regions.length;
  grid.style.setProperty("--n", String(n));
  grid.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`;
  grid.style.gridTemplateRows = `repeat(${n}, minmax(0, 1fr))`;
  grid.innerHTML = "";
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "cell";
      cell.dataset.r = String(r);
      cell.dataset.c = String(c);
      cell.style.background = REGION_COLORS[regions[r][c] % REGION_COLORS.length];
      if (c === n - 1 || regions[r][c] !== regions[r][c + 1]) cell.classList.add("edge-r");
      if (r === n - 1 || regions[r][c] !== regions[r + 1][c]) cell.classList.add("edge-b");
      if (c === 0 || regions[r][c] !== regions[r][c - 1]) cell.classList.add("edge-l");
      if (r === 0 || regions[r][c] !== regions[r - 1][c]) cell.classList.add("edge-t");
      if (highlights.has(`${r},${c}`)) cell.classList.add("hint-glow");
      if (board[r][c] === "x") {
        const mark = document.createElement("span");
        mark.className = "mark-x";
        mark.textContent = "✕";
        cell.appendChild(mark);
      } else if (board[r][c] === "ant") {
        const img = document.createElement("img");
        img.className = "ant-sprite";
        img.src = "./assets/ants/ant.png";
        img.alt = "Ant";
        cell.appendChild(img);
      }
      grid.appendChild(cell);
    }
  }
}

export function updateRuleChips(rules) {
  const map = {
    ruleRow: rules.onePerRow,
    ruleCol: rules.onePerCol,
    ruleRegion: rules.onePerRegion,
    ruleTouch: rules.noTouch && rules.ants.length > 0,
  };
  for (const [id, ok] of Object.entries(map)) {
    document.getElementById(id)?.classList.toggle("ok", Boolean(ok));
  }
}

export function setHud(state, rank) {
  document.querySelectorAll("[data-ants]").forEach((el) => {
    el.textContent = String(state.ants);
  });
  const high = document.getElementById("hudHighest");
  if (high) high.textContent = String(Math.max(1, state.highestWon));
  const rankEl = document.getElementById("hudRank");
  if (rankEl) rankEl.textContent = String(rank);
}
