/**
 * 3D-perspective savanna trail on the ground plane.
 * t = 0 is the near foreground, t = 1 is the vanishing point at the horizon.
 * Ant hills MUST use trailPoint() so they sit on the projected path.
 */

export const HORIZON_Y = 0.535;
export const NEAR_Y = 0.935;
const NEAR_Z = 1;
const FAR_Z = 14;

export function depthAt(t) {
  const clamped = Math.max(0, Math.min(1, t));
  return NEAR_Z + (FAR_Z - NEAR_Z) * clamped;
}

export function perspectiveScale(t) {
  return NEAR_Z / depthAt(t);
}

export function hillScale(t) {
  return 0.34 + perspectiveScale(t) * 0.78;
}

/** Lateral position in world units. Perspective projection compresses distant curves. */
function worldX(t) {
  // Broad S on the near and mid ground. Lateral motion eases out before the
  // vanishing point so the projected path never doubles back on itself.
  const settle = Math.pow(1 - t, 1.15);
  return (
    Math.sin(t * Math.PI * 1.7 + 0.55) * 0.54 +
    Math.sin(t * Math.PI * 3.1 + 1.2) * 0.08
  ) * (0.22 + 0.78 * settle);
}

export function trailPoint(t) {
  const clamped = Math.max(0, Math.min(1, t));
  const persp = perspectiveScale(clamped);
  const y = HORIZON_Y + (NEAR_Y - HORIZON_Y) * persp;
  const x = 0.5 + worldX(clamped) * persp * 0.92;
  return {
    x,
    y,
    t: clamped,
    persp,
    z: depthAt(clamped),
    scale: hillScale(clamped),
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
  return 0.048 + 0.44 * perspectiveScale(t);
}

export function roadUnit(width, height) {
  return Math.min(width, Math.max(320, height * 0.58));
}

export function sampleTrail(count = 96) {
  const samples = [];
  for (let i = 0; i <= count; i += 1) {
    samples.push(trailPoint(i / count));
  }
  return samples;
}

export function hillSlots(currentLevel, totalLevels = 100) {
  const currentT = 0.07;
  const nextT = 0.24;
  const current = { ...trailPoint(currentT), level: currentLevel, role: "current" };
  const next =
    currentLevel < totalLevels
      ? { ...trailPoint(nextT), level: currentLevel + 1, role: "upcoming" }
      : null;
  return { current, next };
}

export function besideTrail(t, side = -1) {
  const point = trailPoint(t);
  const offset = 0.18 + point.persp * 0.12;
  return {
    ...point,
    x: Math.min(0.88, Math.max(0.12, point.x + side * offset)),
    y: Math.min(0.91, point.y + 0.018),
  };
}

function pixelSamples(samples, w, h) {
  return samples.map((p) => ({
    ...p,
    px: p.x * w,
    py: p.y * h,
  }));
}

function edgePoints(samples, side, unit) {
  return samples.map((p, i) => {
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(samples.length - 1, i + 1)];
    const dx = next.px - prev.px;
    const dy = next.py - prev.py;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const half = trailWidth(p.t) * 0.5 * unit;
    return {
      x: p.px + nx * half * side,
      y: Math.max(p.py - half * 0.15, p.py + ny * half * side),
      p,
      nx,
      ny,
      half,
    };
  });
}

function traceRibbon(ctx, left, right) {
  ctx.beginPath();
  ctx.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < left.length; i += 1) ctx.lineTo(left[i].x, left[i].y);
  for (let i = right.length - 1; i >= 0; i -= 1) ctx.lineTo(right[i].x, right[i].y);
  ctx.closePath();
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
  if (w < 2 || h < 2) return;

  const horizonPx = HORIZON_Y * h;
  const samples = pixelSamples(sampleTrail(160), w, h);
  const unit = roadUnit(w, h);
  const left = edgePoints(samples, 1, unit);
  const right = edgePoints(samples, -1, unit);

  // Soft contact shadow so the road sits on the ground.
  ctx.save();
  ctx.translate(0, 3);
  traceRibbon(ctx, left, right);
  ctx.fillStyle = "rgba(62, 28, 10, 0.22)";
  ctx.fill();
  ctx.restore();

  traceRibbon(ctx, left, right);
  const fill = ctx.createLinearGradient(0, h, 0, horizonPx);
  fill.addColorStop(0, "#d08a42");
  fill.addColorStop(0.38, "#c07838");
  fill.addColorStop(0.72, "#a86430");
  fill.addColorStop(1, "rgba(176, 118, 68, 0.28)");
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.save();
  traceRibbon(ctx, left, right);
  ctx.clip();

  // Inner road shading, darker toward the edges.
  ctx.strokeStyle = "rgba(92, 42, 16, 0.28)";
  ctx.lineWidth = Math.max(8, unit * 0.028);
  ctx.beginPath();
  ctx.moveTo(samples[0].px, samples[0].py);
  for (let i = 1; i < samples.length; i += 1) ctx.lineTo(samples[i].px, samples[i].py);
  ctx.stroke();

  // Paw / wheel tracks that shrink with perspective.
  for (let i = 3; i < samples.length - 2; i += 2) {
    const p = samples[i];
    const prev = samples[i - 1];
    const next = samples[i + 1];
    const dx = next.px - prev.px;
    const dy = next.py - prev.py;
    const angle = Math.atan2(dy, dx);
    const spread = trailWidth(p.t) * unit * 0.16;
    const rx = 7.2 * p.persp + 0.7;
    const ry = 2.8 * p.persp + 0.35;
    ctx.fillStyle = `rgba(86, 38, 14, ${0.14 + p.persp * 0.2})`;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(
        p.px + Math.cos(angle + Math.PI / 2) * spread * side,
        p.py + Math.sin(angle + Math.PI / 2) * spread * side,
        rx,
        ry,
        angle,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  // Dirt speckles
  for (let i = 0; i < 120; i += 1) {
    const t = (i + 0.5) / 120;
    const p = trailPoint(t);
    const jitter = ((i * 17) % 13) - 6;
    ctx.globalAlpha = 0.16 + p.persp * 0.12;
    ctx.fillStyle = i % 2 ? "#f0c27a" : "#6d3a1c";
    ctx.beginPath();
    ctx.ellipse(
      p.x * w + jitter * p.persp,
      p.y * h + ((i * 9) % 7) - 3,
      9 * p.persp + 1.1,
      3.4 * p.persp + 0.5,
      0.35,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Atmospheric haze stays inside the road, so the sky and horizon stay clean.
  const haze = ctx.createLinearGradient(0, horizonPx, 0, horizonPx + h * 0.24);
  haze.addColorStop(0, "rgba(236, 186, 122, 0.78)");
  haze.addColorStop(0.45, "rgba(220, 160, 96, 0.28)");
  haze.addColorStop(1, "rgba(220, 160, 96, 0)");
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizonPx, w, h * 0.24);
  ctx.restore();

  // Earthy road-edge shading
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(92, 42, 16, 0.42)";
  ctx.lineWidth = Math.max(2.2, unit * 0.008);
  ctx.beginPath();
  ctx.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < left.length; i += 1) ctx.lineTo(left[i].x, left[i].y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(right[0].x, right[0].y);
  for (let i = 1; i < right.length; i += 1) ctx.lineTo(right[i].x, right[i].y);
  ctx.stroke();

  // Grass tufts along the road edge, smaller toward the horizon.
  for (let i = 2; i < samples.length - 1; i += 3) {
    const edgeL = left[i];
    const edgeR = right[i];
    const persp = samples[i].persp;
    for (const edge of [edgeL, edgeR]) {
      if (edge.y <= horizonPx + 2) continue;
      const tuft = 11 * persp + 2.2;
      ctx.strokeStyle = `rgba(86, 118, 42, ${0.32 + persp * 0.42})`;
      ctx.lineWidth = Math.max(1, 1.7 * persp);
      ctx.beginPath();
      ctx.moveTo(edge.x, edge.y);
      ctx.lineTo(edge.x - tuft * 0.28, edge.y - tuft);
      ctx.moveTo(edge.x, edge.y);
      ctx.lineTo(edge.x + tuft * 0.18, edge.y - tuft * 0.82);
      ctx.moveTo(edge.x, edge.y);
      ctx.lineTo(edge.x + tuft * 0.42, edge.y - tuft * 0.5);
      ctx.stroke();
    }
  }
}
