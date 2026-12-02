// Copper Canyon Rush — input: keyboard state plus mouse clicks on menu
// buttons. The game never needs the mouse on the road, but every menu
// action works with a click as well as a key.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // keys hit since the last consume
  let mouseX = 0;
  let mouseY = 0;
  let clickX = null;
  let clickY = null;

  const KEYMAP = {
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    Space: 'brake',
    Enter: 'confirm',
    KeyR: 'restart',
    KeyP: 'pause',
    KeyM: 'mute',
    Escape: 'pause',
  };

  function onKeyDown(e) {
    const action = KEYMAP[e.code];
    if (!action) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) pressed.add(action);
    keys.add(action);
  }
  function onKeyUp(e) {
    const action = KEYMAP[e.code];
    if (action) keys.delete(action);
  }
  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouseX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    mouseY = ((e.clientY - rect.top) / rect.height) * canvas.height;
  }
  function onClick(e) {
    const rect = canvas.getBoundingClientRect();
    clickX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    clickY = ((e.clientY - rect.top) / rect.height) * canvas.height;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('click', onClick);

  return {
    isDown(action) {
      return keys.has(action);
    },
    // True once per physical press; callers consume it each frame.
    wasPressed(action) {
      return pressed.has(action);
    },
    consumePresses() {
      pressed.clear();
    },
    mouse() {
      return { x: mouseX, y: mouseY };
    },
    // Returns the click point once, then clears it.
    takeClick() {
      if (clickX === null) return null;
      const p = { x: clickX, y: clickY };
      clickX = null;
      clickY = null;
      return p;
    },
    // Steering as a signed value: -1 full left, +1 full right.
    steer() {
      let s = 0;
      if (keys.has('left')) s -= 1;
      if (keys.has('right')) s += 1;
      return s;
    },
    throttle() {
      return keys.has('up') ? 1 : 0;
    },
    braking() {
      return keys.has('down') || keys.has('brake') ? 1 : 0;
    },
  };
}
