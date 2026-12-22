export function applyParallax(level) {
  const progress = Math.max(0, level - 1);
  const travel = Math.min(progress, 28);
  const far = document.getElementById("plxFar");
  const mid = document.getElementById("plxMid");
  const near = document.getElementById("plxNear");
  const ground = document.getElementById("groundPlane");
  if (!far || !mid || !near) return;

  const farS = 1.02 + travel * 0.0014;
  const midS = 1.04 + travel * 0.0032;
  const nearS = 1.06 + travel * 0.0055;
  const groundS = 1 + travel * 0.0036;
  const groundY = travel * 0.55;

  far.style.transform = `translate3d(0, ${-travel * 0.12}px, 0) scale(${farS})`;
  mid.style.transform = `translate3d(0, ${travel * 0.28}px, 0) scale(${midS})`;
  near.style.transform = `translate3d(0, ${travel * 0.7}px, 0) scale(${nearS})`;
  if (ground) {
    ground.style.transformOrigin = "50% 53.5%";
    ground.style.transform = `translate3d(0, ${groundY}px, 0) scale(${groundS})`;
  }
}
