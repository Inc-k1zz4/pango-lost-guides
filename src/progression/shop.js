import { GEAR, SHOP_ITEMS, rankFromXp } from "../config.js";

export function buyItem(state, itemId) {
  const item = SHOP_ITEMS.find((entry) => entry.id === itemId);
  if (!item) return { ok: false, reason: "Unknown item" };
  const rank = rankFromXp(state.xp);
  let cost = item.cost;
  if (item.id === "hint" && state.gear.includes("scarf")) cost = Math.max(8, cost - 2);
  if (state.ants < cost) return { ok: false, reason: "Not enough ants" };

  if (item.kind === "upgrade") {
    const level = state.upgrades[item.id] || 0;
    if (level >= item.max) return { ok: false, reason: "Already maxed" };
    state.ants -= cost + level * 30;
    if (state.ants < 0) {
      state.ants += cost + level * 30;
      return { ok: false, reason: "Not enough ants" };
    }
    state.upgrades[item.id] = level + 1;
    return { ok: true };
  }

  state.ants -= cost;
  state.inventory[item.id] = (state.inventory[item.id] || 0) + 1;
  return { ok: true, rank };
}

export function applyRankGear(state) {
  const rank = rankFromXp(state.xp);
  for (const gear of GEAR) {
    if (rank >= gear.rank && !state.gear.includes(gear.id)) state.gear.push(gear.id);
  }
  return rank;
}

export function renderShop(state) {
  const list = document.getElementById("shopList");
  list.innerHTML = "";
  for (const item of SHOP_ITEMS) {
    const owned =
      item.kind === "upgrade" ? state.upgrades[item.id] || 0 : state.inventory[item.id] || 0;
    const row = document.createElement("div");
    row.className = "shop-row";
    row.innerHTML = `
      <div>
        <strong>${item.name}</strong>
        <p>${item.desc}</p>
        <small>Owned: ${owned}${item.max ? ` / ${item.max}` : ""}</small>
      </div>
      <button class="btn small" data-buy="${item.id}">${item.cost} ants</button>
    `;
    list.appendChild(row);
  }
}

export function renderLevelUp(state) {
  const rank = rankFromXp(state.xp);
  const panel = document.getElementById("levelUpBody");
  panel.innerHTML = `
    <p>Pango rank <strong>${rank}</strong> · ${state.xp} XP</p>
    <div class="xp-bar"><span style="width:${(state.xp % 40) * 2.5}%"></span></div>
    <ul class="gear-list">
      ${GEAR.map(
        (gear) =>
          `<li class="${state.gear.includes(gear.id) ? "owned" : ""}"><strong>${gear.name}</strong> · Rank ${gear.rank}<br>${gear.desc}</li>`,
      ).join("")}
    </ul>
  `;
}
