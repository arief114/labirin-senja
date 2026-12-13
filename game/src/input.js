// input.js — keyboard, mouse and touch, all saying the same four directions.
// Hold a direction to keep walking; click a neighbouring tile to step there;
// swipe on touch screens. Menus take clicks through the same pointer.

const KEY_DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createInput(canvas, handlers) {
  const held = new Set();
  let pointerStart = null;

  window.addEventListener('keydown', (e) => {
    if (KEY_DIRS[e.code]) {
      e.preventDefault();
      if (!held.has(e.code)) {
        held.add(e.code);
        handlers.onDirection(...KEY_DIRS[e.code]);
      }
    } else if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      handlers.onConfirm();
    } else if (e.code === 'Escape') handlers.onBack();
    else if (e.code === 'KeyR') handlers.onRestart();
    else if (e.code === 'KeyM') handlers.onMute();
    else if (e.code === 'KeyP') handlers.onPause();
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));

  canvas.addEventListener('pointerdown', (e) => {
    pointerStart = { x: e.clientX, y: e.clientY, time: performance.now() };
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!pointerStart) return;
    const dx = e.clientX - pointerStart.x;
    const dy = e.clientY - pointerStart.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 36) {
      if (Math.abs(dx) > Math.abs(dy)) handlers.onDirection(Math.sign(dx), 0);
      else handlers.onDirection(0, Math.sign(dy));
    } else {
      handlers.onTap(e.clientX, e.clientY);
    }
    pointerStart = null;
  });

  // The direction currently held, for smooth repeat walking.
  return {
    heldDirection() {
      let last = null;
      for (const code of held) last = KEY_DIRS[code];
      return last;
    },
  };
}
