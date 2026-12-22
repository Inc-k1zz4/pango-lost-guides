import { TOTAL_LEVELS } from "../config.js";
import { applyParallax } from "./parallax.js";
import { drawTrail, hillSlots, trailPoint } from "./trail.js";
import { placeOnTrail } from "../anim/pango.js";

export function renderMap({ state, onPlay }) {
  const canvas = document.getElementById("trailCanvas");
  drawTrail(canvas);
  applyParallax(state.currentLevel);

  const layer = document.getElementById("hillsLayer");
  layer.innerHTML = "";
  const slots = hillSlots(state.currentLevel, TOTAL_LEVELS);
  const visible = [slots.current, slots.next].filter(Boolean);

  for (const slot of visible) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `hill ${slot.role}`;
    btn.dataset.level = String(slot.level);
    btn.dataset.t = String(slot.t);
    btn.dataset.x = String(slot.x);
    btn.dataset.y = String(slot.y);
    const scale = 1.12 - slot.t * 0.5;
    btn.style.left = `${slot.x * 100}%`;
    btn.style.top = `${slot.y * 100}%`;
    btn.style.transform = `translate3d(-50%, -78%, 0) scale(${scale})`;
    const img = document.createElement("img");
    img.src = slot.role === "current" ? "./assets/hills/current.png" : "./assets/hills/upcoming.png";
    img.alt = `Level ${slot.level} ant hill`;
    const label = document.createElement("span");
    label.className = "hill-label";
    label.textContent = String(slot.level);
    btn.append(img, label);
    btn.addEventListener("click", () => onPlay(slot.level));
    layer.appendChild(btn);
  }

  const pango = document.getElementById("mapPango");
  const stand = trailPoint(Math.max(0.18, slots.current.t - 0.05));
  placeOnTrail(pango, stand, 1.08 - stand.t * 0.42);

  const playBtn = document.getElementById("playBtn");
  playBtn.textContent = `Play Level ${state.currentLevel}`;
}

export function visibleHillData() {
  return [...document.querySelectorAll(".hill")].map((el) => ({
    level: Number(el.dataset.level),
    t: Number(el.dataset.t),
    x: Number(el.dataset.x),
    y: Number(el.dataset.y),
    role: el.classList.contains("current") ? "current" : "upcoming",
  }));
}
