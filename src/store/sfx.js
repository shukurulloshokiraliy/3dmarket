let ctx; let enabled = true;
function ac() { if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } } if (ctx.state === 'suspended') ctx.resume(); return ctx; }
function tone(freq, dur = 0.1, type = 'sine', vol = 0.06, delay = 0) {
  if (!enabled) return; const a = ac(); if (!a) return;
  const t = a.currentTime + delay; const o = a.createOscillator(); const g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
let noiseBuf; let roll; let rollGain; let ambient;
function noise() { const a = ac(); if (!a) return null; if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return noiseBuf; }
function burst(freq, dur, vol, q = 1.2) {
  if (!enabled) return; const a = ac(); const b = noise(); if (!b) return;
  const src = a.createBufferSource(); src.buffer = b; const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; const g = a.createGain();
  const t = a.currentTime; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); src.connect(f).connect(g).connect(a.destination); src.start(t, Math.random()); src.stop(t + dur + 0.02);
}
export const sfx = {
  step() { burst(180 + Math.random() * 60, 0.09, 0.09, 0.9); },
  thud() { burst(260, 0.12, 0.12, 1.5); tone(180, 0.1, 'triangle', 0.05); },
  cartRoll(v) {
    if (!enabled) return; const a = ac(); if (!a) return;
    if (!roll) { roll = a.createBufferSource(); roll.buffer = noise(); roll.loop = true; const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 0.7; rollGain = a.createGain(); rollGain.gain.value = 0; roll.connect(f).connect(rollGain).connect(a.destination); roll.start(); }
    rollGain.gain.setTargetAtTime(Math.min(0.05, v * 0.012), a.currentTime, 0.08);
  },
  startAmbient() {
    if (ambient || !enabled) return; const a = ac(); if (!a) return; ambient = true;
    const mk = (type, f, v) => { const o = a.createOscillator(); const g = a.createGain(); o.type = type; o.frequency.value = f; g.gain.value = v; o.connect(g).connect(a.destination); o.start(); };
    mk('sine', 50, 0.012); mk('sine', 100, 0.006); mk('triangle', 7800, 0.0008);
  },
  get enabled() { return enabled; }, set enabled(v) { enabled = v; },
  add() { tone(660, 0.08); tone(990, 0.12, 'sine', 0.05, 0.07); },
  remove() { tone(330, 0.12, 'triangle', 0.05); },
  click() { tone(520, 0.05, 'square', 0.025); },
  scan() { tone(1500, 0.06, 'square', 0.03); },
  success() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'sine', 0.06, i * 0.1)); },
  error() { tone(200, 0.25, 'sawtooth', 0.05); },
};
