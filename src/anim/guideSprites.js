const FRAME_SETS = {
  lion: {
    idle: ["idle", "idle2", "walk1", "idle", "idle2", "walk2", "idle", "walk3"],
    walk: ["walk1", "walk2", "walk3", "walk2"],
    run: ["run1", "run2", "run3", "run2"],
    celebrate: ["celebrate"],
  },
  leopard: {
    idle: ["idle", "idle2", "walk1", "idle", "idle2", "walk2", "idle", "walk3"],
    walk: ["walk1", "walk2", "walk3", "walk2"],
    run: ["run1", "run2", "run1", "run2"],
    celebrate: ["celebrate"],
  },
  elephant: {
    idle: ["idle", "idle2", "walk1", "idle", "idle2", "walk2", "idle", "walk3"],
    walk: ["walk1", "walk2", "walk3", "walk2"],
    run: ["run1", "run2", "run1", "run2"],
    celebrate: ["celebrate"],
  },
  rhino: {
    idle: ["idle", "idle2", "walk1", "idle", "idle2", "walk2", "idle", "walk3"],
    walk: ["walk1", "walk2", "walk3", "walk2"],
    run: ["run1", "run2", "run1", "run2"],
    celebrate: ["celebrate"],
  },
  buffalo: {
    idle: ["idle", "idle2", "walk1", "idle", "idle2", "walk2", "idle", "walk3"],
    walk: ["walk1", "walk2", "walk3", "walk2"],
    run: ["run1", "run2", "run1", "run2"],
    celebrate: ["celebrate"],
  },
};

export function guideSrc(id, pose = "idle") {
  return `./assets/guides/${id}/${pose}.png`;
}

export function guideFrames(id, mode = "idle") {
  const set = FRAME_SETS[id] || FRAME_SETS.lion;
  return (set[mode] || set.idle).map((pose) => guideSrc(id, pose));
}

export function startGuideSpriteLoop() {
  let lastIdle = 0;
  let lastWalk = 0;
  let lastRun = 0;

  function advance(selector, now, stamp, interval) {
    if (now - stamp < interval) return stamp;
    document.querySelectorAll(selector).forEach((img) => {
      const id = img.dataset.guideId;
      const mode = img.dataset.guideAnim;
      if (!id || !mode) return;
      const frames = guideFrames(id, mode);
      const next = (Number(img.dataset.frame || "0") + 1) % frames.length;
      img.dataset.frame = String(next);
      img.src = frames[next];
    });
    return now;
  }

  function tick(now) {
    lastIdle = advance('img[data-guide-anim="idle"]', now, lastIdle, 180);
    lastWalk = advance('img[data-guide-anim="walk"]', now, lastWalk, 120);
    lastRun = advance('img[data-guide-anim="run"]', now, lastRun, 80);
    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
}

export function markGuideSprite(img, id, mode = "idle") {
  img.dataset.guideId = id;
  img.dataset.guideAnim = mode;
  img.dataset.frame = "0";
  img.src = guideFrames(id, mode)[0];
}
