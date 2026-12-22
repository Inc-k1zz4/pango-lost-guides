import { FIRST_GUIDE_ID, GUIDES, TEASER_LEVEL, TOTAL_LEVELS, guidesUnlockedAt, isMilestoneLevel } from "../config.js";
import { applyParallax } from "./parallax.js";
import { HORIZON_Y, besideTrail, drawTrail, hillScale, hillSlots } from "./trail.js";
import { placeOnTrail } from "../anim/pango.js";
import { markGuideSprite } from "../anim/guideSprites.js";

function hillPixelSize(scale) {
  const base = Math.min(window.innerWidth * 0.36, 156);
  return Math.round(base * scale);
}

function placeMilestoneGuide(layer, slot, guide, index, viewH, horizonPx, pangoSide, bannerText) {
  const scale = hillScale(slot.t);
  let size = Math.round(hillPixelSize(scale) * (slot.role === "current" ? 1.28 : 1.12));
  const preferred = slot.role === "current" ? -pangoSide : slot.x >= 0.5 ? -1 : 1;
  const y = Math.min(0.9, slot.y + 0.02);
  const anchorY = 0.96;
  let top = y * viewH - size * anchorY;
  if (top < horizonPx + 6) {
    const maxSize = Math.max(32, (y * viewH - (horizonPx + 6)) / anchorY);
    size = Math.min(size, Math.floor(maxSize));
    top = y * viewH - size * anchorY;
  }
  const viewW = Math.max(window.innerWidth, 1);
  const fits = (cx, sprite) => {
    const half = (sprite / 2 + 6) / viewW;
    return cx - half >= 0.02 && cx + half <= 0.98;
  };
  let side = index === 0 ? preferred : pangoSide;
  let offset = index === 0 ? 0.2 : 0.46;
  let x = slot.x + side * offset;
  if (!fits(x, size)) {
    offset = index === 0 ? 0.15 : 0.38;
    x = slot.x + side * offset;
  }
  if (!fits(x, size)) {
    size = Math.min(size, Math.round(viewW * 0.34));
    x = slot.x + side * offset;
  }
  const half = (size / 2 + 6) / viewW;
  x = Math.min(0.98 - half, Math.max(0.02 + half, x));

  const beacon = document.createElement("div");
  beacon.className = `milestone-beacon ${slot.role}`;
  beacon.style.left = `${slot.x * 100}%`;
  beacon.style.top = `${slot.y * 100}%`;
  beacon.style.width = `${Math.round(size * 1.7)}px`;
  beacon.style.height = `${Math.round(size * 1.7)}px`;
  for (let i = 0; i < 8; i += 1) {
    const ray = document.createElement("span");
    ray.className = "beacon-ray";
    ray.style.setProperty("--rot", `${i * 45}deg`);
    beacon.appendChild(ray);
  }
  layer.appendChild(beacon);

  const wrap = document.createElement("div");
  wrap.className = `map-guide ${slot.role}`;
  wrap.dataset.guide = guide.id;
  wrap.dataset.level = String(slot.level);
  wrap.dataset.x = String(x);
  wrap.dataset.y = String(y);
  wrap.style.width = `${size}px`;
  wrap.style.height = `${size}px`;
  wrap.style.left = `${x * 100}%`;
  wrap.style.top = `${y * 100}%`;
  wrap.style.transform = `translate3d(-50%, -${anchorY * 100}%, 0)`;

  const shadow = document.createElement("span");
  shadow.className = "guide-shadow";
  const sparkles = document.createElement("span");
  sparkles.className = "guide-sparkles";
  for (let i = 0; i < 6; i += 1) {
    const spark = document.createElement("i");
    spark.style.setProperty("--sx", `${18 + (i * 13) % 64}%`);
    spark.style.setProperty("--sy", `${12 + (i * 17) % 58}%`);
    spark.style.animationDelay = `${i * 0.18}s`;
    sparkles.appendChild(spark);
  }

  const bob = document.createElement("div");
  bob.className = "map-guide-bob";
  const img = document.createElement("img");
  markGuideSprite(img, guide.id, "idle");
  img.alt = `${guide.name} waiting by level ${slot.level}`;
  if (side > 0) img.classList.add("face-left");
  bob.appendChild(img);

  const banner = document.createElement("span");
  banner.className = "milestone-banner";
  banner.textContent = bannerText || "A Lost Guide!";
  wrap.append(shadow, sparkles, bob, banner);
  layer.appendChild(wrap);
  const bannerBox = banner.getBoundingClientRect();
  if (bannerBox.left < 6) banner.style.left = `calc(50% + ${6 - bannerBox.left}px)`;
  if (bannerBox.right > viewW - 6) banner.style.left = `calc(50% - ${bannerBox.right - (viewW - 6)}px)`;
}

export function renderMap({ state, onPlay, viewLevel = state.currentLevel, forceTeaser = false }) {
  const canvas = document.getElementById("trailCanvas");
  drawTrail(canvas);
  applyParallax(viewLevel);

  const layer = document.getElementById("hillsLayer");
  const guidesLayer = document.getElementById("guidesLayer");
  layer.innerHTML = "";
  guidesLayer.innerHTML = "";
  const slots = hillSlots(viewLevel, TOTAL_LEVELS);
  const visible = [slots.current, slots.next].filter(Boolean);
  const viewH = layer.clientHeight || window.innerHeight;
  const horizonPx = HORIZON_Y * viewH;
  const pangoSide = slots.current.x >= 0.52 ? -1 : 1;

  for (const slot of visible) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `hill ${slot.role}${isMilestoneLevel(slot.level) ? " milestone" : ""}`;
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

    if (isMilestoneLevel(slot.level)) {
      guidesUnlockedAt(slot.level).forEach((guide, index) => {
        placeMilestoneGuide(guidesLayer, slot, guide, index, viewH, horizonPx, pangoSide);
      });
    } else if (slot.level === TEASER_LEVEL && (forceTeaser || state.highestWon < TEASER_LEVEL)) {
      const lion = GUIDES.find((guide) => guide.id === FIRST_GUIDE_ID);
      if (lion) {
        placeMilestoneGuide(guidesLayer, slot, lion, 0, viewH, horizonPx, pangoSide, "A Lost Guide!");
      }
    }
  }

  const pango = document.getElementById("mapPango");
  const stand = besideTrail(slots.current.t, pangoSide);
  placeOnTrail(pango, stand, 0.58 + slots.current.persp * 0.46);

  const playBtn = document.getElementById("playBtn");
  playBtn.textContent = `Play Level ${state.currentLevel}`;
}

export function mapGuideAnchor() {
  const guide = document.querySelector(".map-guide");
  if (!guide) return null;
  return {
    x: Number(guide.dataset.x),
    y: Number(guide.dataset.y),
    level: Number(guide.dataset.level),
  };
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

export function visibleGuideData() {
  return [...document.querySelectorAll(".map-guide")].map((el) => ({
    id: el.dataset.guide,
    level: Number(el.dataset.level),
    x: Number(el.dataset.x),
    y: Number(el.dataset.y),
    role: el.classList.contains("current") ? "current" : "upcoming",
    rect: el.getBoundingClientRect(),
    animation: getComputedStyle(el.querySelector(".map-guide-bob")).animationName,
    src: el.querySelector("img")?.getAttribute("src") || "",
    frame: el.querySelector("img")?.dataset.frame || "0",
    radius: getComputedStyle(el.querySelector("img")).borderRadius,
  }));
}

export function horizonY() {
  return HORIZON_Y;
}
