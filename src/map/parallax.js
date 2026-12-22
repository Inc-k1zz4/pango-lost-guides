export function applyParallax(level) {
  const progress = Math.max(0, level - 1);
  const far = document.getElementById("plxFar");
  const mid = document.getElementById("plxMid");
  const near = document.getElementById("plxNear");
  const trail = document.getElementById("trailCanvas");
  if (!far || !mid || !near) return;

  const farY = -progress * 0.35;
  const midY = -progress * 0.7;
  const nearY = -progress * 1.15;
  const farS = 1.04 + progress * 0.0018;
  const midS = 1.06 + progress * 0.0032;
  const nearS = 1.08 + progress * 0.0045;

  far.style.transform = `translate3d(0, ${farY}px, 0) scale(${farS})`;
  mid.style.transform = `translate3d(0, ${midY}px, 0) scale(${midS})`;
  near.style.transform = `translate3d(0, ${nearY}px, 0) scale(${nearS})`;
  if (trail) trail.style.transform = `translate3d(0, ${nearY * 0.55}px, 0) scale(${1 + progress * 0.0028})`;
}
