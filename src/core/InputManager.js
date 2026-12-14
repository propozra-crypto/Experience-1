export class InputManager {
  constructor(element) {
    console.info('[InputManager] Binding keyboard, camera, and touch controls');
    this.element = element; this.keys = new Set(); this.actions = new Set();
    this.pressed = new Set(); this.stick = { x: 0, y: 0 };
    this.pointer = { x: 0, y: 0, down: false }; this.bind();
  }
  bind() {
    window.addEventListener('keydown', event => {
      this.keys.add(event.code);
      const action = this.keyAction(event.code);
      if (action && !event.repeat) this.pressed.add(action);
    });
    window.addEventListener('keyup', event => this.keys.delete(event.code));
    this.element.addEventListener('pointerdown', e => {
      if (e.target.closest('button,.stick,.interface-panel')) return;
      this.pointer.down = true; this.pointer.x = e.clientX; this.pointer.y = e.clientY;
      this.element.setPointerCapture?.(e.pointerId);
    });
    this.element.addEventListener('pointermove', e => {
      if (!this.pointer.down) return;
      this.pointer.dx = e.clientX - this.pointer.x; this.pointer.dy = e.clientY - this.pointer.y;
      this.pointer.x = e.clientX; this.pointer.y = e.clientY;
    });
    window.addEventListener('pointerup', () => { this.pointer.down = false; });
    this.bindStick(); this.bindButtons();
  }
  keyAction(code) {
    return ({ ShiftLeft: 'sprint', ShiftRight: 'sprint', Space: 'jump', KeyF: 'interact',
      KeyJ: 'fire', KeyP: 'phone', Escape: 'pause', KeyE: 'interact' })[code];
  }
  bindStick() {
    const stick = document.querySelector('#move-stick'); const knob = stick?.querySelector('.stick-knob');
    if (!stick || !knob) return;
    stick.addEventListener('pointerdown', e => { e.preventDefault(); stick.setPointerCapture(e.pointerId); this.moveStick(e, stick, knob); });
    stick.addEventListener('pointermove', e => { if (stick.hasPointerCapture(e.pointerId)) this.moveStick(e, stick, knob); });
    ['pointerup', 'pointercancel'].forEach(type => stick.addEventListener(type, () => {
      this.stick.x = this.stick.y = 0; knob.style.transform = 'translate(0,0)';
    }));
  }
  bindButtons() {
    document.querySelectorAll('[data-action]').forEach(button => {
      const action = button.dataset.action;
      button.addEventListener('pointerdown', event => {
        event.preventDefault(); button.setPointerCapture(event.pointerId);
        this.actions.add(action); this.pressed.add(action);
      });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => button.addEventListener(type, () => this.actions.delete(action)));
    });
  }
  moveStick(event, stick, knob) {
    const rect = stick.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2, y = event.clientY - rect.top - rect.height / 2;
    const limit = rect.width * 0.3, scale = Math.min(1, limit / (Math.hypot(x, y) || 1));
    this.stick.x = x * scale / limit; this.stick.y = y * scale / limit;
    knob.style.transform = `translate(${x * scale}px,${y * scale}px)`;
  }
  axis() {
    const axis = (positive, negative) => Number(this.keys.has(positive)) - Number(this.keys.has(negative));
    return { x: axis('KeyD', 'KeyA') + axis('ArrowRight', 'ArrowLeft') + this.stick.x,
      z: axis('KeyS', 'KeyW') + axis('ArrowDown', 'ArrowUp') + this.stick.y };
  }
  isAction(name) {
    const keyMap = { sprint: ['ShiftLeft', 'ShiftRight'], jump: ['Space'], fire: ['KeyJ'] };
    return this.actions.has(name) || (keyMap[name] ?? []).some(key => this.keys.has(key));
  }
  takeAction(name) { const active = this.pressed.has(name); this.pressed.delete(name); return active; }
  consumeLook() {
    const value = { x: this.pointer.dx || 0, y: this.pointer.dy || 0 };
    this.pointer.dx = this.pointer.dy = 0; return value;
  }
}
