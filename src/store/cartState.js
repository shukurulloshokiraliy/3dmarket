import { CONFIG } from '../shared/config.js';

const KEY = 'm3d_cart';

export function createCart() {
  const items = new Map(); // id -> {product, qty}
  const subs = new Set();
  const emit = () => { persist(); subs.forEach((f) => f(api)); };
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify([...items.values()].map((i) => [i.product.id, i.qty]))); } catch {} };
  const api = {
    items,
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
    list: () => [...items.values()],
    count: () => [...items.values()].reduce((s, i) => s + i.qty, 0),
    subtotal: () => [...items.values()].reduce((s, i) => s + i.qty * i.product.price, 0),
    deliveryFee(type = 'delivery') { const st = api.subtotal(); return type === 'pickup' || st === 0 || st >= CONFIG.freeDeliveryFrom ? 0 : CONFIG.deliveryFee; },
    max: (p) => Math.max(0, Math.min(99, p.stock ?? 99)),
    add(p, q = 1) {
      if (!(p.stock > 0)) return false;
      const cur = items.get(p.id)?.qty || 0; const next = Math.min(api.max(p), cur + q);
      if (next === cur) return false;
      items.set(p.id, { product: p, qty: next }); emit(); return true;
    },
    setQty(id, q) { const it = items.get(id); if (!it) return; if (q <= 0) items.delete(id); else it.qty = Math.min(api.max(it.product), q); emit(); },
    remove(id) { items.delete(id); emit(); },
    clear() { items.clear(); emit(); },
    /** katalog yangilanganda savatni moslashtirish */
    sync(products) {
      const map = new Map(products.map((p) => [p.id, p]));
      for (const [id, it] of [...items]) {
        const p = map.get(id);
        if (!p || p.active === false || !(p.stock > 0)) items.delete(id); else { it.product = p; it.qty = Math.min(it.qty, api.max(p)); }
      }
      emit();
    },
    restore(products) {
      try {
        const saved = JSON.parse(localStorage.getItem(KEY) || '[]'); const map = new Map(products.map((p) => [p.id, p]));
        for (const [id, qty] of saved) { const p = map.get(id); if (p && p.active !== false && p.stock > 0) items.set(id, { product: p, qty: Math.min(qty, api.max(p)) }); }
      } catch {}
      subs.forEach((f) => f(api));
    },
  };
  return api;
}
