import { GUIDES } from "../config.js";
import { findSolution } from "../puzzle/solver.js";
import { autoMarkAroundAnts } from "../puzzle/board.js";
import { guideSrc, markGuideSprite } from "../anim/guideSprites.js";

export function renderGuides(state, onReplay) {
  const roster = document.getElementById("guideRoster");
  roster.innerHTML = "";
  for (const guide of GUIDES) {
    const unlocked = state.unlockedGuides.includes(guide.id);
    const card = document.createElement("article");
    card.className = `guide-card ${unlocked ? "unlocked" : "locked"}`;
    card.innerHTML = `
      <img src="${guideSrc(guide.id, unlocked ? "celebrate" : "idle")}" alt="${guide.name}" data-guide-id="${guide.id}">
      <div>
        <h3>${guide.name}</h3>
        <p>${guide.title}</p>
        <small>${unlocked ? guide.ability + " · " + guide.blurb : `Unlocks at level ${guide.unlockAt}`}</small>
      </div>
    `;
    if (unlocked && onReplay) {
      const replay = document.createElement("button");
      replay.type = "button";
      replay.className = "btn small replay-rescue";
      replay.textContent = "Replay Rescue";
      replay.addEventListener("click", () => onReplay(guide.id));
      card.appendChild(replay);
    }
    roster.appendChild(card);
  }
}

export function renderGuideBar(state, onUse) {
  const bar = document.getElementById("guideBar");
  bar.innerHTML = "";
  for (const guide of GUIDES) {
    const unlocked = state.unlockedGuides.includes(guide.id);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `guide-btn ${unlocked ? "" : "locked"}`;
    btn.disabled = !unlocked;
    btn.dataset.guide = guide.id;
    btn.title = unlocked ? `${guide.name}: ${guide.ability}` : `${guide.name} locked`;
    btn.innerHTML = `<img src="${guideSrc(guide.id, "idle")}" alt="${guide.name}"><span>${guide.name}</span>`;
    if (unlocked) markGuideSprite(btn.querySelector("img"), guide.id, "idle");
    btn.addEventListener("click", () => onUse(guide.id));
    bar.appendChild(btn);
  }
}

export function useGuideAbility(id, ctx) {
  const { level, board, state } = ctx;
  if (!state.unlockedGuides.includes(id)) return { ok: false, message: "Guide still lost." };
  const solution = findSolution(level.regions);

  if (id === "lion") {
    for (let r = 0; r < level.size; r += 1) {
      if (board[r][solution[r]] !== "ant") {
        board[r][solution[r]] = "ant";
        return {
          ok: true,
          message: "Lion's roar reveals a true ant!",
          cells: [`${r},${solution[r]}`],
        };
      }
    }
    return { ok: false, message: "Every true ant is already found." };
  }

  if (id === "leopard") {
    const cells = [];
    for (let r = 0; r < level.size && cells.length < 3; r += 1) {
      for (let c = 0; c < level.size && cells.length < 3; c += 1) {
        if (c !== solution[r] && board[r][c] === "empty") {
          board[r][c] = "x";
          cells.push(`${r},${c}`);
        }
      }
    }
    return { ok: true, message: `Leopard marked ${cells.length} false trails.`, cells };
  }

  if (id === "elephant") {
    const missing = new Set();
    for (let r = 0; r < level.size; r += 1) {
      const region = level.regions[r][solution[r]];
      const hasAnt = board.some((row, rr) =>
        row.some((cell, cc) => cell === "ant" && level.regions[rr][cc] === region),
      );
      if (!hasAnt) {
        for (let rr = 0; rr < level.size; rr += 1) {
          for (let cc = 0; cc < level.size; cc += 1) {
            if (level.regions[rr][cc] === region) missing.add(`${rr},${cc}`);
          }
        }
      }
    }
    return {
      ok: true,
      message: "Elephant remembers the empty territories.",
      highlights: missing,
      cells: [...missing],
    };
  }

  if (id === "rhino") {
    ctx.shield = true;
    return { ok: true, message: "Rhino raises a charge shield.", cells: [] };
  }

  if (id === "buffalo") {
    ctx.buffaloBonus = true;
    autoMarkAroundAnts(board);
    return { ok: true, message: "Buffalo herds a bonus and sweeps nearby dust.", cells: [] };
  }

  return { ok: false, message: "No ability." };
}
