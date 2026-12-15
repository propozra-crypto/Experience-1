export class InputManager {
  constructor(element) {
    console.info('[InputManager] Mobile-first input ready');
    this.element = element; this.keys = new Set(); this.actions = new Set(); this.pressed = new Set();
    this.stick = { x: 0, y: 0 };
    this.pointer = { x: 0, y: 0, dx: 0, dy: 0, down: false, pointerId: null }; this.bind();
  }
  bind() {
    window.addEventListener('keydown', event => {
      this.keys.add(event.code); const action = this.keyAction(event.code);
      if (action && !event.repeat) this.pressed.add(action);
    });
    window.addEventListener('keyup', event => this.keys.delete(event.code));
    this.element.addEventListener('pointerdown', event => {
      if (event.target.closest('button,.stick,.interface-panel')) return;
      event.preventDefault(); this.pointer.down = true; this.pointer.pointerId = event.pointerId;
      this.pointer.x = event.clientX; this.pointer.y = event.clientY;
      this.element.setPointerCapture?.(event.pointerId);
    });
    this.element.addEventListener('pointermove', event => {
      if (!this.pointer.down || event.pointerId !== this.pointer.pointerId) return;
      this.pointer.dx += event.clientX - this.pointer.x; this.pointer.dy += event.clientY - this.pointer.y;
      this.pointer.x = event.clientX; this.pointer.y = event.clientY;
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => window.addEventListener(type, event => {
      if (event.pointerId === this.pointer.pointerId) { this.pointer.down = false; this.pointer.pointerId = null; }
    }));
    this.bindStick('#move-stick', this.stick);
    this.bindButtons();
  }
  keyAction(code) {
    return ({ ShiftLeft: 'sprint', ShiftRight: 'sprint', Space: 'jump', KeyF: 'interact',
      KeyE: 'interact', KeyJ: 'fire', KeyP: 'phone', Escape: 'pause' })[code];
  }
  bindStick(selector, axis) {
    const stick = document.querySelector(selector); const knob = stick?.querySelector('.stick-knob');
    if (!stick || !knob) return;
    stick.addEventListener('pointerdown', event => {
      event.preventDefault(); stick.setPointerCapture(event.pointerId); this.updateStick(event, stick, knob, axis);
    });
    stick.addEventListener('pointermove', event => {
      if (stick.hasPointerCapture(event.pointerId)) this.updateStick(event, stick, knob, axis);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => stick.addEventListener(type, () => this.releaseStick(axis, knob)));
    let touchId = null;
    stick.addEventListener('touchstart', event => {
      event.preventDefault(); const touch = event.changedTouches[0]; touchId = touch.identifier;
      this.updateStick(touch, stick, knob, axis);
    }, { passive: false });
    stick.addEventListener('touchmove', event => {
      event.preventDefault(); const touch = [...event.touches].find(item => item.identifier === touchId);
      if (touch) this.updateStick(touch, stick, knob, axis);
    }, { passive: false });
    ['touchend', 'touchcancel'].forEach(type => stick.addEventListener(type, event => {
      if ([...event.changedTouches].some(item => item.identifier === touchId)) {
        touchId = null; this.releaseStick(axis, knob);
      }
    }, { passive: false }));
  }
  releaseStick(axis, knob) { axis.x = axis.y = 0; knob.style.transform = 'translate(0,0)'; }
  updateStick(event, stick, knob, axis) {
    const rect = stick.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2, y = event.clientY - rect.top - rect.height / 2;
    const max = rect.width * 0.3, scale = Math.min(1, max / (Math.hypot(x, y) || 1));
    axis.x = x * scale / max; axis.y = y * scale / max;
    knob.style.transform = `translate(${x * scale}px,${y * scale}px)`;
  }
  bindButtons() {
    document.querySelectorAll('[data-action]').forEach(button => {
      const action = button.dataset.action;
      button.addEventListener('pointerdown', event => {
        event.preventDefault(); button.setPointerCapture(event.pointerId);
        this.actions.add(action); this.pressed.add(action);
      });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => button.addEventListener(type, () => this.actions.delete(action)));
      button.addEventListener('touchstart', event => { event.preventDefault(); this.actions.add(action); this.pressed.add(action); }, { passive: false });
      ['touchend', 'touchcancel'].forEach(type => button.addEventListener(type, () => this.actions.delete(action)));
    });
  }
  axis() {
    const key = (positive, negative) => Number(this.keys.has(positive)) - Number(this.keys.has(negative));
    return {
      x: Math.max(-1, Math.min(1, key('KeyD', 'KeyA') + key('ArrowRight', 'ArrowLeft') + this.stick.x)),
      z: Math.max(-1, Math.min(1, key('KeyS', 'KeyW') + key('ArrowDown', 'ArrowUp') + this.stick.y))
    };
  }
  isAction(name) {
    const map = { sprint: ['ShiftLeft', 'ShiftRight'], fire: ['KeyJ'], jump: ['Space'] };
    return this.actions.has(name) || (map[name] ?? []).some(key => this.keys.has(key));
  }
  takeAction(name) { const active = this.pressed.has(name); this.pressed.delete(name); return active; }
  consumeLook() {
    const value = { x: this.pointer.dx || 0, y: this.pointer.dy || 0 };
    this.pointer.dx = this.pointer.dy = 0; return value;
  }
}
