// Ma'lumotlar qatlami: bir xil API — Supabase yoki demo (localStorage).
// Do'kon va CRM aynan shu modul orqali ishlaydi, shuning uchun ular doim bir xil ma'lumotni ko'radi.
import { CONFIG, DEMO } from './config.js';
import { SEED_PRODUCTS } from './seed.js';
import { uid, orderCode } from './format.js';

const LS = { products: 'm3d_products', orders: 'm3d_orders', demoSeeded: 'm3d_demo_seeded', demoAuth: 'm3d_demo_auth' };
const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const bus = new EventTarget();
const emit = (type, detail) => bus.dispatchEvent(new CustomEvent(type, { detail }));

/* ------------------------------------------------------------------ DEMO */
function makeDemoOrders() {
  const names = ['Aziz Karimov', 'Dilnoza Yusupova', 'Jasur Toshmatov', 'Malika Rahimova', 'Sardor Aliyev', 'Nilufar Saidova', 'Bekzod Umarov', 'Zarina Nazarova', 'Otabek Ismoilov', 'Madina Qodirova'];
  const streets = ['Amir Temur ko\'chasi 12', 'Navoiy ko\'chasi 45', 'Mustaqillik 7', 'Chilonzor 9-kvartal 21', 'Yunusobod 4-mavze 18', 'Bobur ko\'chasi 3'];
  const prods = SEED_PRODUCTS;
  const out = [];
  const now = Date.now();
  for (let i = 0; i < 46; i++) {
    const daysAgo = Math.floor(Math.random() * 9);
    const t = new Date(now - daysAgo * 864e5 - Math.random() * 6e7);
    const items = [];
    const n = 2 + Math.floor(Math.random() * 6);
    for (let k = 0; k < n; k++) {
      const p = prods[Math.floor(Math.random() * prods.length)];
      if (items.find((x) => x.id === p.id)) continue;
      items.push({ id: p.id, name: p.name, price: p.price, qty: 1 + Math.floor(Math.random() * 3), unit: p.unit, emoji: p.emoji });
    }
    const subtotal = items.reduce((s, x) => s + x.price * x.qty, 0);
    const pickup = Math.random() < 0.2;
    const fee = pickup || subtotal >= CONFIG.freeDeliveryFrom ? 0 : CONFIG.deliveryFee;
    const cn = Math.floor(Math.random() * names.length);
    out.push({
      id: uid(), code: orderCode(), customer_name: names[cn], phone: '+99890' + String(1000000 + cn * 111111 + 123456).slice(0, 7),
      address: pickup ? '' : streets[Math.floor(Math.random() * streets.length)] + ', Toshkent',
      delivery_type: pickup ? 'pickup' : 'delivery',
      payment_method: ['card', 'click', 'payme', 'cash'][Math.floor(Math.random() * 4)],
      payment_status: 'paid', status: daysAgo === 0 ? ['new', 'preparing', 'delivering', 'done'][Math.floor(Math.random() * 4)] : 'done',
      items, subtotal, delivery_fee: fee, total: subtotal + fee, note: '', created_at: t.toISOString(), updated_at: t.toISOString(),
    });
  }
  return out.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

function applyStock(items, sign = -1) {
  const products = read(LS.products, SEED_PRODUCTS);
  for (const it of items) {
    const p = products.find((x) => x.id === it.id);
    if (p) p.stock = Math.max(0, (p.stock || 0) + sign * it.qty);
  }
  write(LS.products, products);
}

const demoApi = {
  mode: 'demo',
  async listProducts() {
    let p = read(LS.products, null);
    if (!p) { p = SEED_PRODUCTS; write(LS.products, p); }
    return p;
  },
  async saveProduct(prod) {
    const all = await this.listProducts();
    const i = all.findIndex((x) => x.id === prod.id);
    if (i >= 0) all[i] = { ...all[i], ...prod }; else all.push(prod);
    write(LS.products, all); emit('products');
  },
  async deleteProduct(id) {
    write(LS.products, (await this.listProducts()).filter((x) => x.id !== id)); emit('products');
  },
  async listOrders() {
    if (!localStorage.getItem(LS.demoSeeded)) { write(LS.orders, makeDemoOrders()); localStorage.setItem(LS.demoSeeded, '1'); }
    return read(LS.orders, []).sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  async createOrder(order) {
    const all = await this.listOrders();
    all.unshift(order); write(LS.orders, all);
    applyStock(order.items, -1);
    emit('orders', { type: 'INSERT', order }); emit('products');
    return order;
  },
  async updateOrder(id, patch) {
    const all = await this.listOrders();
    const o = all.find((x) => x.id === id);
    if (!o) return null;
    const wasCancelled = o.status === 'cancelled';
    Object.assign(o, patch, { updated_at: new Date().toISOString() });
    if (patch.status === 'cancelled' && !wasCancelled) applyStock(o.items, +1);
    write(LS.orders, all); emit('orders', { type: 'UPDATE', order: o });
    return o;
  },
  async trackOrder(code) {
    const o = (await this.listOrders()).find((x) => x.code === code);
    return o ? { code: o.code, status: o.status, total: o.total, delivery_type: o.delivery_type, created_at: o.created_at, updated_at: o.updated_at } : null;
  },
  async resetDemo() {
    localStorage.removeItem(LS.products); localStorage.removeItem(LS.orders); localStorage.removeItem(LS.demoSeeded);
    emit('products'); emit('orders', { type: 'RESET' });
  },
  onOrders(cb) {
    const h = (e) => cb(e.detail || {});
    const st = (e) => { if (e.key !== LS.orders) return; let type = 'UPDATE'; try { type = JSON.parse(e.newValue || '[]').length > JSON.parse(e.oldValue || '[]').length ? 'INSERT' : 'UPDATE'; } catch {} cb({ type }); };
    bus.addEventListener('orders', h); window.addEventListener('storage', st);
    return () => { bus.removeEventListener('orders', h); window.removeEventListener('storage', st); };
  },
  onProducts(cb) {
    const h = () => cb(); const st = (e) => { if (e.key === LS.products) cb(); };
    bus.addEventListener('products', h); window.addEventListener('storage', st);
    return () => { bus.removeEventListener('products', h); window.removeEventListener('storage', st); };
  },
  // CRM kirishi (demo): har qanday email + "demo" parol
  async signIn(email, password) {
    if (password !== 'demo') throw new Error("Demo rejimda parol: demo");
    localStorage.setItem(LS.demoAuth, email || 'demo@market3d.uz'); return { email };
  },
  async signOut() { localStorage.removeItem(LS.demoAuth); },
  async getUser() { const e = localStorage.getItem(LS.demoAuth); return e ? { email: e } : null; },
};

/* -------------------------------------------------------------- SUPABASE */
let sbPromise;
const getSb = () => (sbPromise ||= import('@supabase/supabase-js').then(({ createClient }) =>
  createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true } })));

const unwrap = ({ data, error }) => { if (error) throw error; return data; };

const sbApi = {
  mode: 'supabase',
  async listProducts() {
    const sb = await getSb();
    return unwrap(await sb.from('products').select('*').order('category').order('name'));
  },
  async saveProduct(p) { const sb = await getSb(); unwrap(await sb.from('products').upsert(p)); },
  async deleteProduct(id) { const sb = await getSb(); unwrap(await sb.from('products').delete().eq('id', id)); },
  async listOrders() {
    const sb = await getSb();
    return unwrap(await sb.from('orders').select('*').order('created_at', { ascending: false }).limit(1000));
  },
  async createOrder(order) {
    const sb = await getSb();
    unwrap(await sb.from('orders').insert(order)); // stock trigger bazada ishlaydi
    return order;
  },
  async updateOrder(id, patch) {
    const sb = await getSb();
    return unwrap(await sb.from('orders').update(patch).eq('id', id).select().single());
  },
  async trackOrder(code) {
    const sb = await getSb();
    const rows = unwrap(await sb.rpc('get_order_status', { p_code: code }));
    return Array.isArray(rows) ? rows[0] || null : rows;
  },
  async resetDemo() {},
  onOrders(cb) {
    let ch; let off = false;
    getSb().then((sb) => {
      if (off) return;
      ch = sb.channel('m3d-orders-' + Math.random().toString(36).slice(2)).on('postgres_changes', { event: '*', schema: 'public', table: 'orders' },
        (pl) => cb({ type: pl.eventType, order: pl.new })).subscribe();
    });
    return () => { off = true; if (ch) getSb().then((sb) => sb.removeChannel(ch)); };
  },
  onProducts(cb) {
    let ch; let off = false;
    getSb().then((sb) => {
      if (off) return;
      ch = sb.channel('m3d-products-' + Math.random().toString(36).slice(2)).on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => cb()).subscribe();
    });
    return () => { off = true; if (ch) getSb().then((sb) => sb.removeChannel(ch)); };
  },
  async signIn(email, password) {
    const sb = await getSb();
    const d = unwrap(await sb.auth.signInWithPassword({ email, password }));
    return d.user;
  },
  async signOut() { const sb = await getSb(); await sb.auth.signOut(); },
  async getUser() { const sb = await getSb(); const { data } = await sb.auth.getSession(); return data.session?.user || null; },
};

export const db = DEMO ? demoApi : sbApi;
