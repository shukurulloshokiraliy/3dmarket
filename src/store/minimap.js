import { CATEGORIES } from '../shared/categories.js';

export function createMinimap(canvas, world) {
  const ctx = canvas.getContext('2d'); const W = canvas.width, H = canvas.height; const pad = 6;
  const sx = (W - pad * 2) / world.size.W; const sz = (H - pad * 2) / world.size.D;
  const X = (x) => pad + (x + world.size.W / 2) * sx; const Z = (z) => pad + (z + world.size.D / 2) * sz;
  let pin = null; let t = 0;
  return {
    setPin(p) { pin = p ? { x: p.x, z: p.z } : null; },
    draw(player, npcs, dt) {
      t += dt;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#f1f5f9'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(pad, pad, W - pad * 2, H - pad * 2);
      for (const c of world.colliders) { ctx.fillStyle = c.color; ctx.globalAlpha = 0.85; ctx.fillRect(X(c.minX), Z(c.minZ), Math.max(2, (c.maxX - c.minX) * sx), Math.max(2, (c.maxZ - c.minZ) * sz)); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#94a3b8';
      for (const n of npcs) { ctx.beginPath(); ctx.arc(X(n.holder.position.x), Z(n.holder.position.z), 2.2, 0, 7); ctx.fill(); }
      for (const k of world.kassas) { ctx.fillStyle = '#e11d48'; ctx.font = 'bold 8px system-ui'; ctx.fillText('K' + k.index, X(k.x) - 5, Z(k.z) + 18); }
      if (pin) { const r = 4 + Math.abs(Math.sin(t * 4)) * 4; ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(pin.x), Z(pin.z), r, 0, 7); ctx.stroke(); ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(X(pin.x), Z(pin.z), 3, 0, 7); ctx.fill(); }
      // o'yinchi
      ctx.save(); ctx.translate(X(player.pos.x), Z(player.pos.z)); ctx.rotate(-player.ang + Math.PI);
      ctx.fillStyle = '#2563eb'; ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 5); ctx.lineTo(0, 2); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
    },
  };
}
