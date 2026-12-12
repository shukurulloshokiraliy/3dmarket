let ctx; let enabled = true;
function ac() { if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } } if (ctx.state === 'suspended') ctx.resume(); return ctx; }
function tone(freq, dur = 0.1, type = 'sine', vol = 0.06, delay = 0) {
  if (!enabled) return; const a = ac(); if (!a) return;
  const t = a.currentTime + delay; const o = a.createOscillator(); const g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
export const sfx = {
  get enabled() { return enabled; }, set enabled(v) { enabled = v; },
  add() { tone(660, 0.08); tone(990, 0.12, 'sine', 0.05, 0.07); },
  remove() { tone(330, 0.12, 'triangle', 0.05); },
  click() { tone(520, 0.05, 'square', 0.025); },
  scan() { tone(1500, 0.06, 'square', 0.03); },
  success() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'sine', 0.06, i * 0.1)); },
  error() { tone(200, 0.25, 'sawtooth', 0.05); },
};
