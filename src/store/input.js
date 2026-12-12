// Birinchi shaxs boshqaruvi: pointer lock (sichqoncha), WASD, sensorli ekranda joystik + sudrab qarash
export function createInput(canvas, joyEl) {
  const s = {
    yaw: Math.PI, pitch: 0, keys: new Set(), joy: { x: 0, y: 0 }, locked: false, enabled: true, sens: 0.0022,
    coarse: window.matchMedia('(pointer: coarse)').matches,
    onAction: () => {}, onDetails: () => {}, onTap: () => {}, onLock: () => {}, blockLock: () => false,
  };
  const isTyping = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  const lock = () => { try { const r = canvas.requestPointerLock?.(); r?.catch?.(() => {}); } catch {} };
  s.lock = lock;

  canvas.addEventListener('mousedown', (e) => {
    if (s.coarse) return;
    if (document.pointerLockElement !== canvas) { if (s.enabled && !s.blockLock()) lock(); return; }
    if (e.button === 0) s.onAction(); else if (e.button === 2) s.onDetails();
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas || !s.enabled) return;
    s.yaw -= e.movementX * s.sens; s.pitch = Math.max(-1.45, Math.min(1.45, s.pitch - e.movementY * s.sens));
  });
  document.addEventListener('pointerlockchange', () => { s.locked = document.pointerLockElement === canvas; if (!s.locked) s.keys.clear(); s.onLock(s.locked); });

  // sensorli ekran: sudrab qarash, bosish — olish
  let tp = null;
  canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { tp = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, drag: false }; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener('pointermove', (e) => {
    if (!tp || e.pointerId !== tp.id || !s.enabled) return;
    const dx = e.clientX - tp.x, dy = e.clientY - tp.y; tp.x = e.clientX; tp.y = e.clientY;
    if (!tp.drag && Math.hypot(tp.x - tp.sx, tp.y - tp.sy) > 8) tp.drag = true;
    if (tp.drag) { s.yaw -= dx * 0.005; s.pitch = Math.max(-1.45, Math.min(1.45, s.pitch - dy * 0.005)); }
  });
  const tend = (e) => { if (tp && e.pointerId === tp.id) { if (!tp.drag && e.type === 'pointerup' && s.enabled) s.onTap(e); tp = null; } };
  canvas.addEventListener('pointerup', tend); canvas.addEventListener('pointercancel', tend);

  window.addEventListener('keydown', (e) => {
    if (isTyping(e.target) || !s.enabled) return;
    s.keys.add(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) { if (e.code === 'KeyE') s.onAction(); if (e.code === 'KeyF') s.onDetails(); }
  });
  window.addEventListener('keyup', (e) => s.keys.delete(e.code));
  window.addEventListener('blur', () => s.keys.clear());

  if (joyEl) {
    const knob = joyEl.querySelector('.knob'); let id = null; const R = 44;
    const set = (e) => {
      const r = joyEl.getBoundingClientRect(); let x = e.clientX - (r.left + r.width / 2); let y = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(x, y); if (d > R) { x = (x / d) * R; y = (y / d) * R; }
      s.joy.x = x / R; s.joy.y = y / R; knob.style.transform = `translate(${x}px,${y}px)`;
    };
    joyEl.addEventListener('pointerdown', (e) => { id = e.pointerId; joyEl.setPointerCapture(id); set(e); });
    joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
    const end = (e) => { if (e.pointerId !== id) return; id = null; s.joy.x = s.joy.y = 0; knob.style.transform = ''; };
    joyEl.addEventListener('pointerup', end); joyEl.addEventListener('pointercancel', end);
  }

  s.move = () => {
    if (!s.enabled) return { x: 0, y: 0, run: false, len: 0 };
    const k = s.keys; let x = 0, y = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1; if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1; if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    x += s.joy.x; y -= s.joy.y;
    const raw = Math.hypot(x, y); const len = Math.min(1, raw); const n = raw || 1;
    return { x: x / n, y: y / n, len, run: k.has('ShiftLeft') || k.has('ShiftRight') || Math.hypot(s.joy.x, s.joy.y) > 0.95 };
  };
  return s;
}
