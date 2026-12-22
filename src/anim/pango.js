const WALK_FRAMES = [1, 2, 3, 4, 5, 6].map((n) => `./assets/pango/walk${n}.png`);

export function createPangoAnimator(img) {
  let walking = false;
  let frame = 0;
  let last = 0;
  let raf = 0;

  function tick(now) {
    if (walking && now - last > 80) {
      frame = (frame + 1) % WALK_FRAMES.length;
      img.src = WALK_FRAMES[frame];
      last = now;
    }
    raf = requestAnimationFrame(tick);
  }

  raf = requestAnimationFrame(tick);

  return {
    setWalking(value) {
      walking = value;
      img.classList.toggle("walking", value);
      if (!value) img.src = "./assets/pango/idle.png";
    },
    setEating() {
      walking = false;
      img.src = "./assets/pango/eat.png";
    },
    destroy() {
      cancelAnimationFrame(raf);
    },
  };
}

export function placeOnTrail(el, point, scale = 1) {
  el.style.left = `${point.x * 100}%`;
  el.style.top = `${point.y * 100}%`;
  el.style.transform = `translate3d(-50%, -86%, 0) scale(${scale})`;
}

export function walkAlongTrail(el, animator, fromT, toT, trailPoint, duration = 1100) {
  return new Promise((resolve) => {
    animator.setWalking(true);
    const start = performance.now();
    function step(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = t * t * (3 - 2 * t);
      const point = trailPoint(fromT + (toT - fromT) * eased);
      const scale = 0.7 + (point.scale || 1) * 0.38;
      placeOnTrail(el, point, scale);
      if (t < 1) requestAnimationFrame(step);
      else {
        animator.setWalking(false);
        resolve();
      }
    }
    requestAnimationFrame(step);
  });
}
