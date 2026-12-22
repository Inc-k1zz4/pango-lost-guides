import { HORIZON_Y, trailPoint } from "../map/trail.js";
import { guideFrames, guideSrc, markGuideSprite } from "./guideSprites.js";

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function fillRays(root) {
  root.innerHTML = "";
  for (let i = 0; i < 12; i += 1) {
    const ray = document.createElement("span");
    ray.className = "rescue-ray";
    ray.style.setProperty("--rot", `${i * 30}deg`);
    ray.style.animationDelay = `${(i % 4) * 0.08}s`;
    root.appendChild(ray);
  }
}

function burstDust(root, count = 18) {
  root.innerHTML = "";
  for (let i = 0; i < count; i += 1) {
    const spark = document.createElement("span");
    spark.className = "dust-spark";
    const angle = (Math.PI * 2 * i) / count;
    const dist = 70 + (i % 5) * 18;
    spark.style.setProperty("--dx", `${Math.cos(angle) * dist}px`);
    spark.style.setProperty("--dy", `${Math.sin(angle) * dist - 20}px`);
    spark.style.animationDelay = `${(i % 6) * 0.04}s`;
    root.appendChild(spark);
  }
}

export function playGreeting() {
  const pango = document.getElementById("mapPangoImg");
  const guides = [...document.querySelectorAll(".map-guide-bob")];
  if (!pango || !guides.length) return;
  pango.classList.remove("greet");
  guides.forEach((guide) => guide.classList.remove("greet"));
  void pango.offsetWidth;
  pango.classList.add("greet");
  guides.forEach((guide) => guide.classList.add("greet"));
  window.setTimeout(() => {
    pango.classList.remove("greet");
    guides.forEach((guide) => guide.classList.remove("greet"));
  }, 900);
}

export function playGuideCameo(guide) {
  const overlay = document.getElementById("guideCameo");
  const img = document.getElementById("guideCameoImg");
  const sparks = document.getElementById("cameoSparks");
  markGuideSprite(img, guide.id, "celebrate");
  img.alt = guide.name;
  burstDust(sparks, 14);
  overlay.classList.remove("show");
  void overlay.offsetWidth;
  overlay.classList.add("show");
  return wait(780).then(() => {
    overlay.classList.remove("show");
  });
}

export function showGuideToast(text) {
  const toast = document.getElementById("guideToast");
  toast.textContent = text;
  toast.classList.remove("show");
  void toast.offsetWidth;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 3200);
}

export function playGuideRunOff({ guideId = "lion", fromT = 0.08, toT = 0.74, duration = 1700 } = {}) {
  const layer = document.getElementById("guidesLayer");
  document.querySelectorAll(".map-guide, .milestone-beacon").forEach((el) => {
    el.style.opacity = "0";
  });

  const runner = document.createElement("div");
  runner.className = "map-guide runoff";
  runner.id = "guideRunoff";
  runner.dataset.guide = guideId;
  const shadow = document.createElement("span");
  shadow.className = "guide-shadow";
  const img = document.createElement("img");
  markGuideSprite(img, guideId, "run");
  img.dataset.guideAnim = "runoff";
  img.alt = "Lion dashing ahead";
  runner.append(shadow, img);
  layer.appendChild(runner);
  const runFrames = guideFrames(guideId, "run");

  const startPoint = trailPoint(fromT);
  runner.dataset.startY = String(startPoint.y);
  runner.dataset.startScale = String(startPoint.persp);

  return new Promise((resolve) => {
    const started = performance.now();
    let lastDust = 0;
    let lastFrame = 0;
    let runIndex = 0;
    let prevX = startPoint.x;

    function puff(point) {
      const dust = document.createElement("span");
      dust.className = "runoff-dust";
      dust.style.left = `${point.x * 100}%`;
      dust.style.top = `${point.y * 100}%`;
      layer.appendChild(dust);
      window.setTimeout(() => dust.remove(), 520);
    }

    function frame(now) {
      const t = Math.min(1, (now - started) / duration);
      const eased = t * t * (3 - 2 * t);
      const trailT = fromT + (toT - fromT) * eased;
      const point = trailPoint(trailT);
      const horizonPx = HORIZON_Y * layer.clientHeight;
      let size = 68 + point.persp * 118;
      const maxSize = Math.max(32, (point.y * layer.clientHeight - (horizonPx + 8)) / 0.96);
      size = Math.min(size, maxSize);
      runner.style.width = `${size}px`;
      runner.style.height = `${size}px`;
      runner.style.left = `${point.x * 100}%`;
      runner.style.top = `${point.y * 100}%`;
      runner.style.transform = "translate3d(-50%, -96%, 0)";
      img.classList.toggle("face-left", point.x < prevX - 0.002);
      prevX = point.x;
      if (now - lastFrame > 80) {
        runIndex = (runIndex + 1) % runFrames.length;
        img.src = runFrames[runIndex];
        img.dataset.frame = String(runIndex);
        lastFrame = now;
      }
      runner.style.opacity = String(t > 0.82 ? Math.max(0, 1 - (t - 0.82) / 0.18) : 1);
      runner.dataset.y = String(point.y);
      runner.dataset.scale = String(point.persp);
      if (now - lastDust > 140) {
        puff(point);
        lastDust = now;
      }
      if (t < 1) requestAnimationFrame(frame);
      else {
        runner.remove();
        resolve();
      }
    }

    runner.classList.add("perk");
    window.setTimeout(() => {
      runner.classList.remove("perk");
      requestAnimationFrame(frame);
    }, 280);
  });
}

export function playGuideRescue({ guides, reward = 0, preview = false, magnetNote = "" }) {
  const overlay = document.getElementById("guideRescue");
  const card = document.getElementById("rescueCard");
  const cast = document.getElementById("rescueGuides");
  const rays = document.getElementById("rescueRays");
  const dust = document.getElementById("rescueDust");
  const continueBtn = document.getElementById("rescueContinue");
  const tryBtn = document.getElementById("rescueTry");

  fillRays(rays);
  burstDust(dust, 22);
  cast.innerHTML = "";
  guides.forEach((guide, index) => {
    const figure = document.createElement("div");
    figure.className = "rescue-figure";
    const shadow = document.createElement("span");
    shadow.className = "guide-shadow";
    const img = document.createElement("img");
    img.src = guideSrc(guide.id, "celebrate");
    img.alt = guide.name;
    img.dataset.guideId = guide.id;
    img.style.animationDelay = `${0.12 + index * 0.12}s`;
    figure.append(shadow, img);
    cast.appendChild(figure);
  });

  const names = guides.map((guide) => guide.name).join(" & ");
  const powers = guides.map((guide) => `${guide.ability}: ${guide.blurb}`).join(" ");
  document.getElementById("rescueName").textContent = names;
  document.getElementById("rescueTitle").textContent = guides.map((guide) => guide.title).join(" · ");
  document.getElementById("rescuePower").textContent = powers;
  document.getElementById("rescueReward").textContent =
    preview || !reward ? "" : `+${reward} ants collected${magnetNote ? ` · ${magnetNote}` : ""}`;
  continueBtn.textContent = preview ? "Close" : "Continue";
  tryBtn.hidden = preview;
  tryBtn.textContent = "Try Power";

  card.classList.remove("show");
  overlay.classList.add("show");
  overlay.dataset.preview = preview ? "1" : "0";

  return new Promise((resolve) => {
    const reveal = window.setTimeout(() => card.classList.add("show"), 720);

    function finish(action) {
      window.clearTimeout(reveal);
      overlay.classList.remove("show");
      card.classList.remove("show");
      continueBtn.removeEventListener("click", onContinue);
      tryBtn.removeEventListener("click", onTry);
      resolve(action);
    }
    function onContinue() {
      finish("continue");
    }
    function onTry() {
      finish("try");
    }
    continueBtn.addEventListener("click", onContinue);
    tryBtn.addEventListener("click", onTry);
  });
}
