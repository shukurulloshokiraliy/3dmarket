import { ic } from '../shared/icons.js';
import { db } from '../shared/db.js';
import { CONFIG, DEMO } from '../shared/config.js';
import { CATEGORIES, CAT } from '../shared/categories.js';
import { money, esc, uid, orderCode, fmtDate, STATUS, STATUS_FLOW, PAYMENTS } from '../shared/format.js';
import './crm.css';

document.documentElement.style.setProperty('--brand', CONFIG.brandColor);
const root = document.getElementById('root');
const S = { orders: [], products: [], route: 'dashboard', user: null, flash: new Set(), q: '', cat: '', st: '' };
const $ = (s, r = document) => r.querySelector(s);

/* ---------- yordamchilar ---------- */
function toast(msg, type = 'ok') { let c = $('.toasts'); if (!c) { c = document.createElement('div'); c.className = 'toasts'; document.body.appendChild(c); } const t = document.createElement('div'); t.className = 'toast ' + type; t.textContent = msg; c.appendChild(t); setTimeout(() => t.remove(), 3500); }
function beep() { try { const a = new (window.AudioContext || window.webkitAudioContext)(); [880, 1175].forEach((f, i) => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = f; g.gain.value = 0.08; o.connect(g).connect(a.destination); o.start(a.currentTime + i * 0.15); o.stop(a.currentTime + i * 0.15 + 0.12); }); } catch {} }
const tag = (s) => `<span class="tag" style="background:${STATUS[s]?.color || '#64748b'}">${STATUS[s]?.label || s}</span>`;
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const valid = (o) => o.status !== 'cancelled';

async function load() { [S.orders, S.products] = await Promise.all([db.listOrders(), db.listProducts()]); }

/* ---------- kirish ---------- */
function loginView(err = '') {
  root.innerHTML = `<div class="login"><form class="card" id="lf"><div class="logo" style="color:#0f172a"><i>${ic('store',20)}</i>${esc(CONFIG.storeName)} CRM</div>
    <h1>Kirish</h1><p>${DEMO ? "Demo rejim: istalgan email va parol <b>demo</b>" : 'Supabase foydalanuvchisi (email va parol)'}</p>
    <label>Email<input name="email" type="email" required value="${DEMO ? 'admin@market3d.uz' : ''}" /></label>
    <label>Parol<input name="password" type="password" required value="${DEMO ? 'demo' : ''}" /></label>
    <div class="err">${esc(err)}</div><button class="btn p">Kirish</button></form></div>`;
  $('#lf').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    try { S.user = await db.signIn(f.get('email'), f.get('password')); start(); } catch (x) { loginView(x.message || 'Kirishda xatolik'); }
  });
}

/* ---------- ramka ---------- */
const NAV = [['dashboard', ic('chart'), 'Dashboard'], ['orders', ic('receipt'), 'Buyurtmalar'], ['products', ic('box'), 'Mahsulotlar'], ['customers', ic('users'), 'Mijozlar'], ['settings', ic('gear'), 'Sozlamalar']];
function shell() {
  const nw = S.orders.filter((o) => o.status === 'new').length;
  root.innerHTML = `<div class="app"><aside class="nav"><div class="logo"><i>${ic('store',20)}</i>${esc(CONFIG.storeName)}</div>
    ${NAV.map(([id, ic, n]) => `<a href="#/${id}" class="${S.route === id ? 'on' : ''}">${ic} ${n}${id === 'orders' && nw ? `<span class="nb">${nw}</span>` : ''}</a>`).join('')}
    <div class="sp"></div><a href="../" target="_blank">${ic('bag')}3D do'kon</a><div class="who">${esc(S.user?.email || '')}</div><a href="#" id="out">${ic('out')}Chiqish</a></aside><main id="main"></main></div>`;
  $('#out').addEventListener('click', async (e) => { e.preventDefault(); await db.signOut(); S.user = null; loginView(); });
}
function render() {
  if (!S.user) return; shell(); const m = $('#main');
  ({ dashboard: dashboard, orders: ordersView, products: productsView, customers: customersView, settings: settingsView }[S.route] || dashboard)(m);
}
window.addEventListener('hashchange', () => { S.route = location.hash.replace('#/', '') || 'dashboard'; render(); });

/* ---------- dashboard ---------- */
function dashboard(m) {
  const today = new Date(); const ok = S.orders.filter(valid);
  const td = ok.filter((o) => sameDay(o.created_at, today)); const rev = (l) => l.reduce((s, o) => s + o.total, 0);
  const low = S.products.filter((p) => p.active !== false && p.stock < 10).sort((a, b) => a.stock - b.stock).slice(0, 6);
  const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); const l = ok.filter((o) => sameDay(o.created_at, d)); return { d, v: rev(l), n: l.length }; });
  const top = {}; ok.forEach((o) => o.items.forEach((i) => { top[i.name] = (top[i.name] || 0) + i.qty; }));
  const tops = Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 6); const tmax = tops[0]?.[1] || 1;
  m.innerHTML = `<h2 class="pt">Dashboard <span class="mode ${DEMO ? 'demo' : 'live'}">${DEMO ? 'DEMO' : 'SUPABASE'}</span></h2>
  <div class="kpis"><div class="kpi"><small>Bugungi buyurtmalar</small><b>${td.length}</b><em>Yangi: ${S.orders.filter((o) => o.status === 'new').length}</em></div>
  <div class="kpi"><small>Bugungi tushum</small><b>${money(rev(td))}</b></div>
  <div class="kpi"><small>O'rtacha chek</small><b>${money(ok.length ? rev(ok) / ok.length : 0)}</b><em>Jami ${ok.length} ta buyurtma</em></div>
  <div class="kpi"><small>Jami tushum</small><b>${money(rev(ok))}</b></div></div>
  <div class="grid2"><div class="panel"><h3>Oxirgi 7 kun tushumi</h3><div class="chart" id="chart"></div></div>
  <div class="panel"><h3>Eng ko'p sotilgan</h3><div class="rank">${tops.map(([n, q]) => `<div><span>${esc(n)}</span><b>${q}</b><i style="width:${(q / tmax) * 100}%"></i></div>`).join('') || '<span class="muted">Ma\'lumot yo\'q</span>'}</div></div></div>
  <div class="grid2"><div class="panel"><h3>Oxirgi buyurtmalar</h3><table><tr><th>Kod</th><th>Mijoz</th><th>Summa</th><th>Holat</th></tr>${S.orders.slice(0, 7).map((o) => `<tr class="click" data-o="${o.id}"><td><b>${esc(o.code)}</b></td><td>${esc(o.customer_name)}</td><td>${money(o.total)}</td><td>${tag(o.status)}</td></tr>`).join('')}</table></div>
  <div class="panel"><h3>Zaxira kam</h3><table>${low.map((p) => `<tr><td><span class="sq" style="background:${esc(p.color)}"></span>${esc(p.name)}</td><td><b style="color:${p.stock ? '#b45309' : '#b91c1c'}">${p.stock}</b></td></tr>`).join('') || '<tr><td class="muted">Hammasi yetarli</td></tr>'}</table></div></div>`;
  drawChart($('#chart'), days);
  m.querySelectorAll('[data-o]').forEach((r) => r.addEventListener('click', () => openOrder(r.dataset.o)));
}
function drawChart(el, days) {
  const W = 640, H = 220, pl = 52, pb = 28, pt = 12; const max = Math.max(1, ...days.map((d) => d.v)); const nice = Math.ceil(max / 1e5) * 1e5 || 1; const bw = (W - pl - 10) / days.length;
  const y = (v) => pt + (H - pt - pb) * (1 - v / nice); const wd = ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan'];
  const grid = [0, 0.5, 1].map((f) => `<line x1="${pl}" x2="${W}" y1="${y(nice * f)}" y2="${y(nice * f)}" stroke="#e2e8f0"/><text x="${pl - 6}" y="${y(nice * f) + 4}" text-anchor="end" font-size="11" fill="#64748b">${f === 0 ? '0' : nice * f >= 1e6 ? (nice * f / 1e6).toFixed(1) + ' mln' : Math.round(nice * f / 1000) + ' ming'}</text>`).join('');
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${grid}${days.map((d, i) => { const x = pl + i * bw + bw * 0.22; const w = bw * 0.56; const h = Math.max(0, y(0) - y(d.v)); return `<path data-i="${i}" d="M${x},${y(0)} v${-Math.max(0, h - 4)} q0,-4 4,-4 h${w - 8} q4,0 4,4 v${Math.max(0, h - 4)} z" fill="${CONFIG.brandColor}"/><rect data-i="${i}" x="${pl + i * bw}" y="${pt}" width="${bw}" height="${H - pt - pb}" fill="transparent"/><text x="${x + w / 2}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#64748b">${wd[d.d.getDay()]} ${d.d.getDate()}</text>`; }).join('')}</svg><div class="tip hidden"></div>`;
  const tip = $('.tip', el);
  el.addEventListener('pointermove', (e) => { const r = e.target.closest('rect[data-i]'); if (!r) { tip.classList.add('hidden'); return; } const d = days[r.dataset.i]; const b = el.getBoundingClientRect(); tip.innerHTML = `<b>${d.d.toLocaleDateString('uz')}</b><br>${money(d.v)} · ${d.n} ta`; tip.style.left = e.clientX - b.left + 'px'; tip.style.top = e.clientY - b.top + 'px'; tip.classList.remove('hidden'); });
  el.addEventListener('pointerleave', () => tip.classList.add('hidden'));
}

/* ---------- buyurtmalar ---------- */
function ordersView(m) {
  const cols = [...STATUS_FLOW, 'cancelled'];
  const list = S.orders.filter((o) => !S.q || (o.code + o.customer_name + o.phone).toLowerCase().includes(S.q.toLowerCase()));
  m.innerHTML = `<h2 class="pt">Buyurtmalar <button class="btn sm" id="newTest">+ Test buyurtma</button></h2><div class="tools"><input id="q" placeholder="Qidirish: kod, ism, telefon" value="${esc(S.q)}"/></div>
  <div class="kanban">${cols.map((c) => { const l = list.filter((o) => o.status === c).slice(0, c === 'done' || c === 'cancelled' ? 12 : 60); return `<div class="col" data-s="${c}"><h4>${STATUS[c].label}<span>${list.filter((o) => o.status === c).length}</span></h4>${l.map((o) => `<div class="oc ${S.flash.has(o.id) ? 'flash' : ''}" draggable="true" data-o="${o.id}"><b>${esc(o.code)} · ${money(o.total)}</b><span>${esc(o.customer_name)}</span><span class="m">${o.delivery_type === 'pickup' ? 'Olib ketish' : '' + esc(o.address)}</span><span class="m">${fmtDate(o.created_at)} · ${PAYMENTS[o.payment_method] || ''}</span></div>`).join('')}</div>`; }).join('')}</div>`;
  const q = $('#q'); q.addEventListener('input', () => { S.q = q.value; const p = q.selectionStart; ordersView(m); const n = $('#q'); n.focus(); n.setSelectionRange(p, p); });
  $('#newTest').addEventListener('click', async () => { const p = S.products.filter((x) => x.stock > 0).slice(0, 3); const items = p.map((x) => ({ id: x.id, name: x.name, price: x.price, qty: 1, unit: x.unit, emoji: x.emoji })); const sub = items.reduce((s, i) => s + i.price, 0); await db.createOrder({ id: uid(), code: orderCode(), customer_name: 'Test Mijoz', phone: '+998901234567', address: 'Test manzil 1', delivery_type: 'delivery', payment_method: 'card', payment_status: 'paid', status: 'new', items, subtotal: sub, delivery_fee: 15000, total: sub + 15000, note: 'CRM test', created_at: new Date().toISOString() }); await refresh(); });
  m.querySelectorAll('.oc').forEach((c) => { c.addEventListener('click', () => openOrder(c.dataset.o)); c.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', c.dataset.o)); });
  m.querySelectorAll('.col').forEach((c) => { c.addEventListener('dragover', (e) => { e.preventDefault(); c.classList.add('over'); }); c.addEventListener('dragleave', () => c.classList.remove('over')); c.addEventListener('drop', async (e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); await setStatus(id, c.dataset.s); }); });
}
async function setStatus(id, status) { try { await db.updateOrder(id, { status, updated_at: new Date().toISOString() }); toast(`Holat: ${STATUS[status].label}`); await refresh(); } catch (e) { toast(e.message, 'err'); } }
function openOrder(id) {
  const o = S.orders.find((x) => x.id === id); if (!o) return; document.querySelector('.drawer')?.remove();
  const i = STATUS_FLOW.indexOf(o.status); const next = STATUS_FLOW[i + 1];
  const d = document.createElement('div'); d.className = 'drawer';
  d.innerHTML = `<div style="display:flex;justify-content:space-between"><h3>${esc(o.code)}</h3><button class="btn sm" data-x>${ic('x',16)}</button></div><div>${tag(o.status)} <span class="muted">${fmtDate(o.created_at)}</span></div>
  <div class="btns">${next ? `<button class="btn p" data-s="${next}">→ ${o.delivery_type === 'pickup' && next === 'delivering' ? 'Olib ketishga tayyor' : STATUS[next].label}</button>` : ''}${o.status !== 'cancelled' && o.status !== 'done' ? '<button class="btn d" data-s="cancelled">Bekor qilish</button>' : ''}<button class="btn" onclick="window.print()">${ic('printer',16)}Chop etish</button></div>
  <div class="dl"><span>Mijoz</span><b>${esc(o.customer_name)}</b></div><div class="dl"><span>Telefon</span><b><a href="tel:${esc(o.phone)}">${esc(o.phone)}</a></b></div>
  <div class="dl"><span>${o.delivery_type === 'pickup' ? 'Turi' : 'Manzil'}</span><b>${o.delivery_type === 'pickup' ? 'Olib ketish' : esc(o.address)}</b></div><div class="dl"><span>To'lov</span><b>${PAYMENTS[o.payment_method]} · ${o.payment_status === 'paid' ? "to'langan" : "to'lanmagan"}</b></div>${o.note ? `<div class="dl"><span>Izoh</span><b>${esc(o.note)}</b></div>` : ''}
  <h4>Mahsulotlar</h4>${o.items.map((x) => `<div class="dl"><span>${esc(x.name)} × ${x.qty}</span><b>${money(x.price * x.qty)}</b></div>`).join('')}
  <div class="dl"><span>Yetkazib berish</span><b>${o.delivery_fee ? money(o.delivery_fee) : 'Bepul'}</b></div><div class="dl t"><span>Jami</span><b>${money(o.total)}</b></div>`;
  document.body.appendChild(d);
  d.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) d.remove(); const b = e.target.closest('[data-s]'); if (b) { setStatus(o.id, b.dataset.s).then(() => { d.remove(); openOrder(o.id); }); } });
}

/* ---------- mahsulotlar ---------- */
function productsView(m) {
  const list = S.products.filter((p) => (!S.cat || p.category === S.cat) && (!S.q || p.name.toLowerCase().includes(S.q.toLowerCase())));
  m.innerHTML = `<h2 class="pt">Mahsulotlar <span class="muted" style="font-size:14px">${S.products.length} ta · o'zgarishlar 3D do'konda darhol ko'rinadi</span></h2>
  <div class="tools"><input id="q" placeholder="Qidirish…" value="${esc(S.q)}"/><select id="cat"><option value="">Barcha bo'limlar</option>${CATEGORIES.map((c) => `<option value="${c.id}" ${S.cat === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select><button class="btn p" id="add">+ Yangi mahsulot</button></div>
  <div class="panel" style="padding:6px 10px"><table><tr><th>Mahsulot</th><th>Bo'lim</th><th>Narx</th><th>Zaxira</th><th>Holat</th><th></th></tr>${list.map((p) => `<tr><td><span class="pe" style="background:${esc(p.color)}"></span><b>${esc(p.name)}</b></td><td>${esc(CAT[p.category]?.name || p.category)}</td>
  <td><input class="inl" data-id="${esc(p.id)}" data-f="price" type="number" value="${p.price}" style="width:110px"/></td><td><input class="inl" data-id="${esc(p.id)}" data-f="stock" type="number" value="${p.stock}" style="width:80px"/></td>
  <td>${p.active === false ? '<span class="muted">Yashirin</span>' : p.stock > 0 ? '<span class="ok-dot"></span>Bor' : '<b style="color:#b91c1c">Tugagan</b>'}</td><td style="white-space:nowrap"><button class="btn sm" data-e="${esc(p.id)}">Tahrir</button> <button class="btn sm d" data-d="${esc(p.id)}">O'chirish</button></td></tr>`).join('')}</table></div>`;
  const q = $('#q'); q.addEventListener('input', () => { S.q = q.value; const p = q.selectionStart; productsView(m); const n = $('#q'); n.focus(); n.setSelectionRange(p, p); });
  $('#cat').addEventListener('change', (e) => { S.cat = e.target.value; productsView(m); });
  $('#add').addEventListener('click', () => productForm());
  m.querySelectorAll('.inl').forEach((i) => i.addEventListener('change', async () => { const p = S.products.find((x) => x.id === i.dataset.id); p[i.dataset.f] = Math.max(0, Number(i.value) || 0); try { await db.saveProduct(p); toast('Saqlandi'); await refresh(); } catch (e) { toast(e.message, 'err'); } }));
  m.querySelectorAll('[data-e]').forEach((b) => b.addEventListener('click', () => productForm(S.products.find((p) => p.id === b.dataset.e))));
  m.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', async () => { if (confirm("Mahsulot o'chirilsinmi?")) { await db.deleteProduct(b.dataset.d); await refresh(); } }));
}
function productForm(p = null) {
  const v = p || { id: 'p-' + uid().slice(0, 8), name: '', category: 'grocery', price: 10000, old_price: null, unit: 'dona', stock: 50, shape: 'box', color: '#3b82f6', emoji: '🛒', active: true };
  const el = document.createElement('div'); el.className = 'modal';
  el.innerHTML = `<form class="sheet"><h3>${p ? 'Mahsulotni tahrirlash' : 'Yangi mahsulot'}</h3>
  <label class="full">Nomi<input name="name" required value="${esc(v.name)}"/></label>
  <label>Bo'lim<select name="category">${CATEGORIES.map((c) => `<option value="${c.id}" ${v.category === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>
  <label>Shakli (3D)<select name="shape">${['bottle', 'can', 'carton', 'jar', 'tub', 'bag', 'box', 'tray', 'loaf', 'fruit'].map((s) => `<option ${v.shape === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
  <label>Narx (so'm)<input name="price" type="number" min="0" required value="${v.price}"/></label><label>Eski narx (chegirma)<input name="old_price" type="number" min="0" value="${v.old_price || ''}"/></label>
  <label>Birlik<input name="unit" value="${esc(v.unit)}"/></label><label>Zaxira<input name="stock" type="number" min="0" value="${v.stock}"/></label>
  <label>Etiketka belgisi<input name="emoji" value="${esc(v.emoji)}"/></label><label>Etiketka rangi<input name="color" type="color" value="${esc(v.color)}"/></label>
  <label class="full" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="active" style="width:auto" ${v.active !== false ? 'checked' : ''}/> Do'konda ko'rsatilsin</label>
  <div class="acts"><button type="button" class="btn" data-x>Bekor</button><button class="btn p">Saqlash</button></div></form>`;
  document.body.appendChild(el);
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-x]')) el.remove(); });
  $('form', el).addEventListener('submit', async (e) => { e.preventDefault(); const f = new FormData(e.target);
    const np = { ...v, name: f.get('name').trim(), category: f.get('category'), shape: f.get('shape'), price: Number(f.get('price')), old_price: Number(f.get('old_price')) || null, unit: f.get('unit') || 'dona', stock: Number(f.get('stock')), emoji: f.get('emoji') || '🛒', color: f.get('color'), active: f.get('active') === 'on' };
    try { await db.saveProduct(np); el.remove(); toast('Saqlandi'); await refresh(); } catch (x) { toast(x.message, 'err'); } });
}

/* ---------- mijozlar ---------- */
function customers() {
  const map = new Map();
  for (const o of S.orders.filter(valid)) { const k = o.phone; const c = map.get(k) || { phone: k, name: o.customer_name, n: 0, sum: 0, last: o.created_at, orders: [] }; c.n++; c.sum += o.total; c.orders.push(o); if (o.created_at > c.last) c.last = o.created_at; map.set(k, c); }
  return [...map.values()].sort((a, b) => b.sum - a.sum);
}
function customersView(m) {
  const list = customers().filter((c) => !S.q || (c.name + c.phone).toLowerCase().includes(S.q.toLowerCase()));
  m.innerHTML = `<h2 class="pt">Mijozlar <span class="muted" style="font-size:14px">${list.length} ta</span></h2><div class="tools"><input id="q" placeholder="Ism yoki telefon" value="${esc(S.q)}"/></div>
  <div class="panel" style="padding:6px 10px"><table><tr><th>Mijoz</th><th>Telefon</th><th>Buyurtmalar</th><th>Jami xarid</th><th>Oxirgi</th><th>Status</th></tr>${list.map((c) => `<tr class="click" data-p="${esc(c.phone)}"><td><b>${esc(c.name)}</b></td><td>${esc(c.phone)}</td><td>${c.n}</td><td>${money(c.sum)}</td><td>${fmtDate(c.last)}</td><td>${c.sum > 1e6 ? '<span class="tag" style="background:#d97706">⭐ VIP</span>' : c.n > 1 ? '<span class="tag" style="background:#2563eb">Doimiy</span>' : '<span class="tag" style="background:#64748b">Yangi</span>'}</td></tr>`).join('')}</table></div>`;
  const q = $('#q'); q.addEventListener('input', () => { S.q = q.value; const p = q.selectionStart; customersView(m); const n = $('#q'); n.focus(); n.setSelectionRange(p, p); });
  m.querySelectorAll('[data-p]').forEach((r) => r.addEventListener('click', () => { const c = list.find((x) => x.phone === r.dataset.p); document.querySelector('.drawer')?.remove(); const d = document.createElement('div'); d.className = 'drawer'; d.innerHTML = `<div style="display:flex;justify-content:space-between"><h3>${esc(c.name)}</h3><button class="btn sm" data-x>${ic('x',16)}</button></div><p><a href="tel:${esc(c.phone)}">${esc(c.phone)}</a> · jami ${money(c.sum)}</p>${c.orders.map((o) => `<div class="dl"><span>${esc(o.code)} · ${fmtDate(o.created_at)}</span><b>${money(o.total)} ${tag(o.status)}</b></div>`).join('')}`; document.body.appendChild(d); d.querySelector('[data-x]').onclick = () => d.remove(); }));
}

/* ---------- sozlamalar ---------- */
function settingsView(m) {
  m.innerHTML = `<h2 class="pt">Sozlamalar</h2><div class="panel" style="display:flex;flex-direction:column;gap:12px;max-width:640px">
  <div class="dl"><span>Ma'lumotlar bazasi</span><b>${DEMO ? 'DEMO (brauzer localStorage)' : 'Supabase'}</b></div><div class="dl"><span>Supabase URL</span><b>${esc(CONFIG.supabaseUrl || '—')}</b></div>
  <div class="dl"><span>Do'kon nomi</span><b>${esc(CONFIG.storeName)}</b></div><div class="dl"><span>Bepul yetkazish</span><b>${money(CONFIG.freeDeliveryFrom)} dan</b></div><div class="dl"><span>Yetkazish narxi</span><b>${money(CONFIG.deliveryFee)}</b></div>
  <div class="btns"><button class="btn" id="csv">⬇ Buyurtmalarni CSV</button>${DEMO ? '<button class="btn d" id="reset">Demo ma\'lumotlarni tiklash</button>' : ''}</div>
  <p class="muted">Sozlamalar .env faylida (VITE_STORE_NAME, VITE_BRAND_COLOR, VITE_FREE_DELIVERY_FROM, VITE_DELIVERY_FEE). Supabase ulash: README.md.</p></div>`;
  $('#csv').addEventListener('click', () => { const rows = [['kod', 'sana', 'mijoz', 'telefon', 'manzil', 'tur', 'tolov', 'holat', 'jami']].concat(S.orders.map((o) => [o.code, o.created_at, o.customer_name, o.phone, o.address, o.delivery_type, o.payment_method, o.status, o.total])); const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = 'orders.csv'; a.click(); });
  $('#reset')?.addEventListener('click', async () => { if (confirm('Barcha demo ma\'lumotlar tiklansinmi?')) { await db.resetDemo(); await refresh(); } });
}

/* ---------- yuklash va realtime ---------- */
async function refresh() { await load(); render(); }
let unsub = [];
async function start() {
  await load(); S.route = location.hash.replace('#/', '') || 'dashboard'; render();
  unsub.forEach((f) => f()); unsub = [];
  unsub.push(db.onOrders(async (ev) => { const before = new Set(S.orders.map((o) => o.id)); await load(); const fresh = S.orders.filter((o) => !before.has(o.id)); if (ev.type === 'INSERT' || fresh.length) { fresh.forEach((o) => S.flash.add(o.id)); beep(); toast(`Yangi buyurtma${fresh[0] ? ': ' + fresh[0].code + ' · ' + money(fresh[0].total) : ''}`); setTimeout(() => S.flash.clear(), 2500); } render(); }));
  unsub.push(db.onProducts(async () => { await load(); if (S.route === 'products' && !document.querySelector('.modal') && !document.activeElement?.classList?.contains('inl')) render(); }));
}
(async () => { try { S.user = await db.getUser(); } catch {} S.user ? start() : loginView(); })();
