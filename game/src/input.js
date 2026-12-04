// Keyboard + pointer input. Keys are read by code ('KeyW', 'ArrowLeft',
// 'Space', ...); one-shot actions (scan, survey, pause, restart, mute,
// launch) are exposed as flags that the world consumes once per press, so a
// held key never double-fires. A click on the canvas sets a waypoint in
// world coordinates through a callback the game supplies.
export class Input {
  constructor(canvas, toWorld) {
    this.down = new Set();
    this.pressed = new Set();
    this.toWorld = toWorld; // (clientX, clientY) => {x, y} in world units
    this.onWaypoint = null; // (worldPos) => void, set by the game
    this.onAnyKey = null; // () => void, used to unlock audio on first input

    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
      if (this.onAnyKey) this.onAnyKey();
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => {
      this.down.clear();
      this.pressed.clear();
    });
    canvas.addEventListener('pointerdown', (e) => {
      const p = this.toWorld(e.clientX, e.clientY);
      if (this.onWaypoint) this.onWaypoint(p);
      if (this.onAnyKey) this.onAnyKey();
    });
  }

  held(...codes) {
    return codes.some((c) => this.down.has(c));
  }

  // True once for the frame after the key went down, then cleared by consume.
  wasPressed(code) {
    return this.pressed.has(code);
  }

  consume() {
    this.pressed.clear();
  }

  thrustVector() {
    let x = 0;
    let y = 0;
    if (this.held('KeyA', 'ArrowLeft')) x -= 1;
    if (this.held('KeyD', 'ArrowRight')) x += 1;
    if (this.held('KeyW', 'ArrowUp')) y -= 1;
    if (this.held('KeyS', 'ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.hypot(x, y);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }
}
