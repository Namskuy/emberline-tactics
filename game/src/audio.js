// Emberline Tactics — synthesized sound: every effect is generated with the
// Web Audio API in code. No audio files, no network.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function audioCtx() {
  if (typeof window === 'undefined') return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq, dur, type, gainValue, when = 0, slideTo = null) {
  if (muted) return;
  const ac = audioCtx();
  if (!ac) return;
  try {
    const t0 = ac.currentTime + when;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(gainValue, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch { /* sound is decoration; never break the game */ }
}

function noiseBurst(dur, gainValue, when = 0) {
  if (muted) return;
  const ac = audioCtx();
  if (!ac) return;
  try {
    const t0 = ac.currentTime + when;
    const len = Math.floor(ac.sampleRate * dur);
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const gain = ac.createGain();
    gain.gain.value = gainValue;
    src.connect(gain).connect(ac.destination);
    src.start(t0);
  } catch { /* ignore */ }
}

export const sfx = {
  select() { tone(660, 0.07, 'sine', 0.08); },
  move() { tone(330, 0.09, 'triangle', 0.1, 0, 520); },
  attack() { noiseBurst(0.12, 0.22); tone(180, 0.14, 'sawtooth', 0.12, 0, 90); },
  hit() { tone(220, 0.1, 'square', 0.1, 0, 140); },
  miss() { tone(300, 0.16, 'sine', 0.07, 0, 180); },
  ability() { tone(520, 0.12, 'sine', 0.1); tone(780, 0.16, 'sine', 0.1, 0.09); tone(1040, 0.2, 'sine', 0.08, 0.18); },
  levelUp() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.1, i * 0.09)); },
  victory() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.28, 'triangle', 0.11, i * 0.12)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'sine', 0.1, i * 0.14)); },
  tide() { tone(98, 0.5, 'sawtooth', 0.06, 0, 196); noiseBurst(0.3, 0.05); },
  turn() { tone(440, 0.08, 'sine', 0.07); },
};
