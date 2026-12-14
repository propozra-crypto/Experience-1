export class MobileControls {
  constructor() { this.root = document.querySelector('#game'); }
  setDriving(active) {
    this.root.classList.toggle('driving', active);
    const enter = document.querySelectorAll('.interact-button');
    enter.forEach(button => { button.textContent = active ? 'ВЫЙТИ' : 'В МАШИНУ'; });
  }
}
