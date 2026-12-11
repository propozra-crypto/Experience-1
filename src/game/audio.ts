/** Полностью процедурный звук (Web Audio API): двигатель, выстрелы, взрывы, рикошеты, ремкомплект. */
export class Sfx {
  ctx: AudioContext | null = null;
  master!: GainNode;
  noise!: AudioBuffer;
  eng?: { o1: OscillatorNode; o2: OscillatorNode; lp: BiquadFilterNode; g: GainNode };
  muted = false;

  init() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.7;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp);
    comp.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  startEngine() {
    if (!this.ctx || this.eng) return;
    const c = this.ctx;
    const o1 = c.createOscillator(), o2 = c.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'square';
    o1.frequency.value = 38; o2.frequency.value = 19;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 220;
    const g = c.createGain(); g.gain.value = 0.0;
    o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(this.master);
    o1.start(); o2.start();
    this.eng = { o1, o2, lp, g };
  }

  setEngine(load: number, speed: number) {
    if (!this.ctx || !this.eng) return;
    const t = this.ctx.currentTime;
    const f = 34 + speed * 26 + load * 16;
    this.eng.o1.frequency.setTargetAtTime(f, t, 0.08);
    this.eng.o2.frequency.setTargetAtTime(f * 0.5, t, 0.08);
    this.eng.lp.frequency.setTargetAtTime(180 + load * 260 + speed * 220, t, 0.1);
    this.eng.g.gain.setTargetAtTime(this.muted ? 0 : 0.07 + load * 0.05 + speed * 0.04, t, 0.1);
  }

  stopEngine() {
    if (!this.eng) return;
    try { this.eng.o1.stop(); this.eng.o2.stop(); } catch { /* ignore */ }
    this.eng = undefined;
  }

  private burst(dur: number, freq: number, q: number, vol: number, type: BiquadFilterType = 'lowpass', sweep = 0.3) {
    if (!this.ctx || this.muted || vol < 0.01) return;
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * sweep), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t, Math.random(), dur + 0.05);
  }

  private tone(f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine') {
    if (!this.ctx || this.muted || vol < 0.01) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  shot(v = 1, heavy = 1) { this.burst(0.5 + heavy * 0.15, 2600, 0.7, 0.9 * v); this.tone(110 - heavy * 25, 30, 0.45, 0.8 * v); }
  boom(v = 1) { this.burst(1.3, 1500, 0.5, 1.0 * v, 'lowpass', 0.05); this.tone(70, 22, 1.0, 0.9 * v); }
  hit(v = 1) { this.burst(0.15, 3800, 4, 0.6 * v, 'bandpass', 0.5); this.tone(220, 90, 0.2, 0.5 * v, 'square'); }
  ricochet(v = 1) { this.tone(2400, 900, 0.35, 0.3 * v, 'triangle'); this.burst(0.2, 6000, 6, 0.25 * v, 'bandpass', 0.4); }
  repair() { this.tone(520, 520, 0.12, 0.25, 'square'); setTimeout(() => this.tone(780, 780, 0.18, 0.25, 'square'), 130); }
  click() { this.tone(660, 440, 0.07, 0.2, 'square'); }
  thud(v = 0.6) { this.burst(0.28, 360, 0.8, 0.55 * v); this.tone(82, 28, 0.26, 0.6 * v); }
  splash(v = 0.6) { this.burst(0.45, 1900, 0.9, 0.45 * v, 'bandpass', 0.35); }
  alarm() { this.tone(900, 900, 0.12, 0.2, 'square'); setTimeout(() => this.tone(900, 900, 0.12, 0.2, 'square'), 180); }
  dispose() { this.stopEngine(); void this.ctx?.close(); this.ctx = null; }
}
