// Synthesised sound only — no audio files, nothing fetched. A soft plucked
// scale for shards, a low thud for walls, a small fanfare for the gate.
let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}
export function isMuted() {
  return muted;
}

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, when, length, type = 'sine', volume = 0.12) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  const start = ac.currentTime + when;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(ac.destination);
  osc.start(start);
  osc.stop(start + length + 0.05);
}

export function stepSound() {
  tone(190 + Math.random() * 40, 0, 0.07, 'triangle', 0.025);
}
export function bumpSound() {
  tone(82, 0, 0.14, 'sine', 0.09);
}
export function shardSound(index) {
  const scale = [523.25, 659.25, 783.99, 1046.5];
  tone(scale[Math.min(index, scale.length - 1)], 0, 0.35, 'sine', 0.14);
  tone(scale[Math.min(index, scale.length - 1)] * 2, 0.02, 0.22, 'sine', 0.05);
}
export function unlockSound() {
  [392, 523.25, 659.25].forEach((f, i) => tone(f, i * 0.09, 0.4, 'triangle', 0.12));
}
export function caughtSound() {
  tone(220, 0, 0.3, 'sawtooth', 0.06);
  tone(164.8, 0.12, 0.42, 'sawtooth', 0.06);
}
export function winSound() {
  [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
    tone(f, i * 0.11, 0.55, 'triangle', 0.13));
}
export function clickSound() {
  tone(660, 0, 0.08, 'triangle', 0.06);
}
