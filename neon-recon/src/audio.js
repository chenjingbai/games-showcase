// NEON RECON — synthesised sound, no audio files.
export class SynthJetAndWarningAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.wind = null;
  }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    const engGain = ctx.createGain(); engGain.gain.value = 0.0;
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass'; engFilter.frequency.value = 420;
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 62;
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 31;
    o1.connect(engFilter); o2.connect(engFilter);
    engFilter.connect(engGain); engGain.connect(this.master);
    o1.start(); o2.start();
    this.engine = { o1, o2, gain: engGain, filter: engFilter };
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; data[i] = last * 3.2; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
    const windGain = ctx.createGain(); windGain.gain.value = 0;
    src.connect(windFilter); windFilter.connect(windGain); windGain.connect(this.master);
    src.start();
    this.wind = { gain: windGain, filter: windFilter };
  }
  update(plane, flying) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const on = flying && !this.muted;
    const rpm = 46 + plane.throttle * 74;
    this.engine.o1.frequency.setTargetAtTime(rpm, t, 0.12);
    this.engine.o2.frequency.setTargetAtTime(rpm / 2, t, 0.12);
    this.engine.filter.frequency.setTargetAtTime(320 + plane.throttle * 620, t, 0.15);
    this.engine.gain.gain.setTargetAtTime(on ? 0.055 + plane.throttle * 0.05 : 0, t, 0.2);
    this.wind.gain.gain.setTargetAtTime(on ? Math.min(0.16, plane.speed / 620) : 0, t, 0.25);
    this.wind.filter.frequency.setTargetAtTime(480 + plane.speed * 7, t, 0.3);
  }
  tone(freq, dur, type = 'sine', vol = 0.16, when = 0, slide = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t0 = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  chime() {
    [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => this.tone(f, 0.55, 'sine', 0.14, i * 0.09));
    this.tone(392, 1.4, 'triangle', 0.12, 0.1);
    this.tone(1174.7, 1.1, 'sine', 0.05, 0.1);
  }
  star() { this.tone(1567.98, 0.28, 'sine', 0.10); this.tone(2093, 0.34, 'sine', 0.07, 0.06); }
  ring() { this.tone(880, 0.4, 'triangle', 0.13); this.tone(1320, 0.5, 'sine', 0.10, 0.07); }
  splash() { this.tone(220, 0.5, 'sine', 0.16, 0, -150); }
  thump() { this.tone(84, 0.42, 'sine', 0.30, 0, -38); this.tone(52, 0.5, 'triangle', 0.2, 0.02, -16); }
  fanfare() {
    [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) =>
      this.tone(f, 0.62, 'triangle', 0.15, i * 0.14));
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}