// audio.js — every sound is synthesized in the browser: soft footsteps on
// packed earth, a brass key's chime, planks creaking, the homecoming bell.
// No audio files, nothing to load.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, seconds, type, gainPeak, slideTo) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  const t = ac.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(gainPeak, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + seconds + 0.05);
}

function noiseBurst(seconds, gainPeak, filterFreq) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const buffer = ac.createBuffer(1, ac.sampleRate * seconds, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ac.createGain();
  gain.gain.value = gainPeak;
  source.connect(filter).connect(gain).connect(ac.destination);
  source.start();
}

let stepFlip = false;

export function playEvent(event) {
  switch (event) {
    case 'step':
      stepFlip = !stepFlip;
      noiseBurst(0.07, 0.05, stepFlip ? 500 : 420);
      break;
    case 'bump': tone(90, 0.09, 'sine', 0.08, 60); break;
    case 'locked': tone(180, 0.12, 'square', 0.03, 140); break;
    case 'key': tone(1320, 0.18, 'sine', 0.07); tone(1760, 0.3, 'sine', 0.05); break;
    case 'door': noiseBurst(0.35, 0.06, 300); tone(220, 0.3, 'triangle', 0.04, 330); break;
    case 'lantern': tone(880, 0.4, 'sine', 0.06, 1320); break;
    case 'star': tone(1568, 0.25, 'sine', 0.06); tone(2093, 0.35, 'sine', 0.04); break;
    case 'bridge': tone(140, 0.25, 'sawtooth', 0.025, 110); break;
    case 'collapse': noiseBurst(0.5, 0.12, 700); tone(70, 0.5, 'sine', 0.1, 45); break;
    case 'shadow': tone(660, 0.3, 'triangle', 0.05, 990); break;
    case 'home':
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.55, 'triangle', 0.07), i * 130));
      break;
    case 'dark': tone(392, 0.9, 'sine', 0.06, 196); break;
  }
}

// A sparse cricket chorus that thickens as the light fails.
let cricketTimer = 0;
export function ambientCrickets(dt, darkness) {
  if (muted || darkness < 0.35) return;
  cricketTimer -= dt;
  if (cricketTimer <= 0) {
    cricketTimer = 0.4 + Math.random() * (1.6 - darkness);
    tone(4200 + Math.random() * 600, 0.06, 'sine', 0.012 * darkness);
  }
}
