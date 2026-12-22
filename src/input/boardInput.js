/**
 * Pointer / touch controls:
 *  - slide or drag across cells to mark/unmark X
 *  - double-tap or double-click to place/remove an ant
 */

export function bindBoardInput(grid, handlers) {
  let drag = null;
  let lastTap = { time: 0, r: -1, c: -1 };
  let tapTimer = 0;

  function cellFromPoint(x, y) {
    const el = document.elementFromPoint(x, y);
    const cell = el && el.closest("[data-r]");
    if (!cell || !grid.contains(cell)) return null;
    return { r: Number(cell.dataset.r), c: Number(cell.dataset.c), el: cell };
  }

  function onPointerDown(event) {
    if (event.button && event.button !== 0) return;
    const cell = cellFromPoint(event.clientX, event.clientY);
    if (!cell) return;
    event.preventDefault();
    grid.setPointerCapture?.(event.pointerId);
    drag = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      paintX: handlers.shouldPaintX(cell.r, cell.c),
      seen: new Set(),
      start: cell,
    };
  }

  function onPointerMove(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    const cell = cellFromPoint(event.clientX, event.clientY);
    if (!drag.moved && Math.hypot(dx, dy) < 10 && cell && cell.r === drag.start.r && cell.c === drag.start.c) {
      return;
    }
    drag.moved = true;
    event.preventDefault();
    if (!cell) return;
    const key = `${cell.r},${cell.c}`;
    if (drag.seen.has(key)) return;
    drag.seen.add(key);
    handlers.onPaintX(cell.r, cell.c, drag.paintX);
  }

  function onPointerUp(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const cell = cellFromPoint(event.clientX, event.clientY) || drag.start;
    const wasDrag = drag.moved;
    drag = null;
    if (wasDrag) return;

    const now = performance.now();
    const isDouble =
      now - lastTap.time < 320 && lastTap.r === cell.r && lastTap.c === cell.c;
    if (isDouble) {
      clearTimeout(tapTimer);
      lastTap = { time: 0, r: -1, c: -1 };
      handlers.onToggleAnt(cell.r, cell.c);
      return;
    }

    lastTap = { time: now, r: cell.r, c: cell.c };
    clearTimeout(tapTimer);
    tapTimer = window.setTimeout(() => {
      handlers.onPaintX(cell.r, cell.c, handlers.shouldPaintX(cell.r, cell.c));
    }, 280);
  }

  grid.addEventListener("pointerdown", onPointerDown);
  grid.addEventListener("pointermove", onPointerMove);
  grid.addEventListener("pointerup", onPointerUp);
  grid.addEventListener("pointercancel", onPointerUp);
  grid.addEventListener("dblclick", (event) => event.preventDefault());
  grid.addEventListener("touchstart", (event) => event.preventDefault(), { passive: false });

  return () => {
    clearTimeout(tapTimer);
    grid.removeEventListener("pointerdown", onPointerDown);
    grid.removeEventListener("pointermove", onPointerMove);
    grid.removeEventListener("pointerup", onPointerUp);
    grid.removeEventListener("pointercancel", onPointerUp);
  };
}
