export class PhoneUI {
  constructor(actions) {
    this.panel = document.querySelector('#phone-screen'); this.actions = actions; this.weather = 0;
    document.querySelectorAll('[data-ui]').forEach(button => button.addEventListener('click', () => this.ui(button.dataset.ui)));
    document.querySelectorAll('[data-phone]').forEach(button => button.addEventListener('click', () => this.command(button.dataset.phone)));
    document.querySelector('#quality').addEventListener('change', event => actions.quality(event.target.value));
  }
  ui(action) {
    if (action === 'start') this.actions.start();
    if (action === 'help') this.actions.help();
    if (action === 'help-close') this.actions.closeHelp();
    if (action === 'phone') this.toggle();
    if (action === 'phone-close') this.close();
    if (action === 'pause') { this.close(); this.actions.pause(); }
    if (action === 'resume') this.actions.resume();
    if (action === 'restart') { this.actions.closePause(); this.actions.restart(); }
    if (action === 'main-menu') this.actions.mainMenu();
    if (action === 'respawn') this.actions.respawn();
  }
  command(action) {
    if (action === 'mission') this.actions.startMission();
    if (action === 'weather') {
      this.weather = (this.weather + 1) % 3;
      const names = ['Закат', 'Облачно', 'Солнечно'];
      this.actions.weather(this.weather); document.querySelector('#weather-label').textContent = names[this.weather];
    }
    if (action === 'heal') this.actions.heal();
    if (action === 'clear') this.actions.clearWanted();
    this.close();
  }
  toggle() { this.panel.classList.toggle('open'); }
  close() { this.panel.classList.remove('open'); }
}
