import { TOTAL_LEVELS } from "../config.js";
import { applyParallax } from "./parallax.js";
import { HORIZON_Y, besideTrail, drawTrail, hillScale, hillSlots } from "./trail.js";
import { placeOnTrail } from "../anim/pango.js";

function hillPixelSize(scale) {
  const base = Math.min(window.innerWidth * 0.36, 156);
  return Math.round(base * scale);
}

export function renderMap({ state, onPlay }) {
  const canvas = document.getElementById("trailCanvas");
  drawTrail(canvas);
  applyParallax(state.currentLevel);

  const layer = document.getElementById("hillsLayer");
  layer.innerHTML = "";
  const slots = hillSlots(state.currentLevel, TOTAL_LEVELS);
  const visible = [slots.current, slots.next].filter(Boolean);
  const viewH = layer.clientHeight || window.innerHeight;
  const horizonPx = HORIZON_Y * viewH;

  for (const slot of visible) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `hill ${slot.role}`;
    btn.dataset.level = String(slot.level);
    btn.dataset.t = String(slot.t);
    btn.dataset.x = String(slot.x);
    btn.dataset.y = String(slot.y);
    const scale = hillScale(slot.t);
    let size = hillPixelSize(scale);
    const anchorY = 0.78;
    let top = slot.y * viewH - size * anchorY;
    if (top < horizonPx + 6) {
      const maxSize = Math.max(36, (slot.y * viewH - (horizonPx + 6)) / anchorY);
      size = Math.min(size, Math.floor(maxSize));
      top = slot.y * viewH - size * anchorY;
    }
    btn.style.width = `${size}px`;
    btn.style.height = `${size}px`;
    btn.style.left = `${slot.x * 100}%`;
    btn.style.top = `${slot.y * 100}%`;
    btn.style.transform = `translate3d(-50%, -${anchorY * 100}%, 0)`;
    btn.dataset.scale = String(scale);
    btn.dataset.horizon = String(HORIZON_Y);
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
  const side = slots.current.x >= 0.52 ? -1 : 1;
  const stand = besideTrail(slots.current.t, side);
  placeOnTrail(pango, stand, 0.58 + slots.current.persp * 0.46);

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
    scale: Number(el.dataset.scale),
    rect: el.getBoundingClientRect(),
  }));
}

export function horizonY() {
  return HORIZON_Y;
}
