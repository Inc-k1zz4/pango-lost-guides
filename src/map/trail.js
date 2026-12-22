/**
 * Parametric savanna trail. Ant hills MUST use trailPoint() so they sit on the path.
 * t = 0 is the near foreground, t = 1 is the distant horizon.
 */

export const TRAIL_POINTS = [
  { x: 0.5, y: 1.04 },
  { x: 0.28, y: 0.86 },
  { x: 0.7, y: 0.7 },
  { x: 0.32, y: 0.54 },
  { x: 0.66, y: 0.38 },
  { x: 0.4, y: 0.22 },
  { x: 0.52, y: 0.1 },
  { x: 0.5, y: 0.02 },
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export function trailPoint(t) {
  const clamped = Math.max(0, Math.min(1, t));
  const pts = TRAIL_POINTS;
  const n = pts.length - 1;
  const scaled = clamped * n;
  const i = Math.min(n - 1, Math.floor(scaled));
  const local = scaled - i;
  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[i + 1];
  const p3 = pts[Math.min(pts.length - 1, i + 2)];
  return {
    x: catmull(p0.x, p1.x, p2.x, p3.x, local),
    y: catmull(p0.y, p1.y, p2.y, p3.y, local),
    t: clamped,
  };
}

export function trailTangent(t) {
  const a = trailPoint(Math.max(0, t - 0.01));
  const b = trailPoint(Math.min(1, t + 0.01));
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

export function trailWidth(t) {
  return 0.2 * (1 - t) + 0.045 * t;
}

export function sampleTrail(count = 96) {
  const samples = [];
  for (let i = 0; i <= count; i += 1) {
    samples.push(trailPoint(i / count));
  }
  return samples;
}

export function hillSlots(currentLevel, totalLevels = 100) {
  const currentT = 0.27;
  const nextT = 0.49;
  const current = { ...trailPoint(currentT), level: currentLevel, role: "current" };
  const next =
    currentLevel < totalLevels
      ? { ...trailPoint(nextT), level: currentLevel + 1, role: "upcoming" }
      : null;
  return { current, next };
}

export function drawTrail(canvas) {
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = Math.max(1, Math.floor(w * dpr));
  canvas.height = Math.max(1, Math.floor(h * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const samples = sampleTrail(120);
  const left = [];
  const right = [];
  for (const p of samples) {
    const tan = trailTangent(p.t);
    const nx = -tan.y;
    const ny = tan.x;
    const half = trailWidth(p.t) * 0.5;
    left.push({ x: (p.x + nx * half) * w, y: (p.y + ny * half) * h });
    right.push({ x: (p.x - nx * half) * w, y: (p.y - ny * half) * h });
  }

  ctx.beginPath();
  ctx.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < left.length; i += 1) ctx.lineTo(left[i].x, left[i].y);
  for (let i = right.length - 1; i >= 0; i -= 1) ctx.lineTo(right[i].x, right[i].y);
  ctx.closePath();

  const fill = ctx.createLinearGradient(0, h, 0, 0);
  fill.addColorStop(0, "#c9843e");
  fill.addColorStop(0.45, "#b56a32");
  fill.addColorStop(1, "#8d4e28");
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.globalAlpha = 0.18;
  for (let i = 0; i < 80; i += 1) {
    const t = i / 80;
    const p = trailPoint(t);
    ctx.fillStyle = i % 2 ? "#f0c27a" : "#6d3a1c";
    ctx.beginPath();
    ctx.ellipse(p.x * w + ((i * 17) % 11) - 5, p.y * h, 7 * (1 - t) + 2, 3, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = "rgba(90, 42, 16, 0.35)";
  ctx.lineWidth = 3;
  ctx.stroke();
}
