export function createInput(canvas, joyEl) {
  const s = {
    yaw: 0, pitch: 0.92, dist: 11.5, keys: new Set(), joy: { x: 0, y: 0 }, interacted: false,
    onClick: () => {}, onHover: () => {}, onAnyMove: () => {}, enabled: true,
  };
  const ptrs = new Map(); let dragged = false; let pinch = 0;
  const isTyping = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); dragged = true; }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse') s.onHover(e); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) s.dist = Math.min(24, Math.max(4.5, s.dist * (pinch / d))); pinch = d; return;
    }
    if (!dragged && Math.hypot(p.x - p.sx, p.y - p.sy) > 6) dragged = true;
    if (dragged) { s.yaw -= dx * 0.006; s.pitch = Math.min(1.35, Math.max(0.3, s.pitch + dy * 0.004)); s.onAnyMove(); }
  });
  const up = (e) => {
    if (!ptrs.has(e.pointerId)) return;
    const was = dragged; ptrs.delete(e.pointerId);
    if (!was && ptrs.size === 0 && e.type === 'pointerup') s.onClick(e);
    if (ptrs.size === 0) { dragged = false; pinch = 0; }
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); s.dist = Math.min(24, Math.max(4.5, s.dist * Math.exp(e.deltaY * 0.0012))); }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    if (isTyping(e.target) || !s.enabled) return;
    s.keys.add(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    s.onAnyMove();
  });
  window.addEventListener('keyup', (e) => s.keys.delete(e.code));
  window.addEventListener('blur', () => s.keys.clear());

  // virtual joystick
  if (joyEl) {
    const knob = joyEl.querySelector('.knob'); let id = null; const R = 44;
    const set = (e) => {
      const r = joyEl.getBoundingClientRect(); let x = e.clientX - (r.left + r.width / 2); let y = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(x, y); if (d > R) { x = (x / d) * R; y = (y / d) * R; }
      s.joy.x = x / R; s.joy.y = y / R; knob.style.transform = `translate(${x}px,${y}px)`;
    };
    joyEl.addEventListener('pointerdown', (e) => { id = e.pointerId; joyEl.setPointerCapture(id); set(e); s.onAnyMove(); });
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
    const len = Math.min(1, Math.hypot(x, y)); const n = Math.hypot(x, y) || 1;
    return { x: x / n, y: y / n, len, run: k.has('ShiftLeft') || k.has('ShiftRight') || len > 0.92 && (s.joy.x || s.joy.y) !== 0 && Math.hypot(s.joy.x, s.joy.y) > 0.95 };
  };
  return s;
}
