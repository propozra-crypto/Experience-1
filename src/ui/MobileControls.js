export class MobileControls {
  constructor(root = document.querySelector('#game')) { this.root = root; }
  start() {
    this.root.classList.add('playing');
    if (navigator.maxTouchPoints > 0) navigator.vibrate?.(12);
  }
  stop() { this.root.classList.remove('playing'); }
  confirm() { if (navigator.maxTouchPoints > 0) navigator.vibrate?.(8); }
}
