// VEINCUT sound: tiny WebAudio synth, no files, no network.
// Saw whine, coin chime, the crack nobody wants to hear.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function noise(dur, gain = 0.2, freq = 900) {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = freq;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start();
}

export const sfx = {
  click() { tone(660, 0.07, 'triangle', 0.06); },
  card() { noise(0.12, 0.08, 2400); tone(520, 0.09, 'triangle', 0.05); },
  buy() { tone(440, 0.12, 'triangle', 0.1); tone(660, 0.16, 'triangle', 0.1, null, 0.09); },
  saw(level = 1) { const base = 150 + level * 70; tone(base, 0.55, 'sawtooth', 0.05, base * 3.2); noise(0.5, 0.05, 2600 + level * 500); },
  crack() { noise(0.4, 0.32, 500); tone(140, 0.5, 'square', 0.12, 55); },
  coin() { [880, 1174, 1568].forEach((f, i) => tone(f, 0.22, 'sine', 0.11, null, i * 0.08)); },
  leave() { tone(392, 0.25, 'triangle', 0.09, 262); },
  bell() { tone(1568, 0.7, 'sine', 0.1); tone(2093, 0.5, 'sine', 0.05); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.45, 'triangle', 0.13, null, i * 0.14)); },
  loss() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.5, 'triangle', 0.12, null, i * 0.2)); },
};
