import { ic } from '../shared/icons.js';
import { CATEGORIES, CAT } from '../shared/categories.js';
import { CONFIG, DEMO } from '../shared/config.js';
import { money, esc, uid, orderCode, STATUS, PAYMENTS, fmtDate } from '../shared/format.js';
import { db } from '../shared/db.js';
import { labelTexture } from './productMesh.js';
import { SKINS, SHIRTS, HAIRS, STYLES } from './avatar.js';
import { sfx } from './sfx.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const LS_PROFILE = 'm3d_profile';
const LS_ORDERS = 'm3d_my_orders';
const loadJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

export function createUI({ cart, hooks }) {
  const root = document.getElementById('ui');
  root.innerHTML = `
  <div id="hud" class="hidden">
    <header class="topbar">
      <div class="brand"><span class="logo">${ic('store',19)}</span><b>${esc(CONFIG.storeName)}</b><span class="mode ${DEMO ? 'demo' : 'live'}">${DEMO ? 'DEMO' : 'ONLINE'}</span></div>
      <div class="search"><input id="search" placeholder="Mahsulot qidirish… (masalan: sut, non, olma)" autocomplete="off" /><div id="searchRes" class="search-res hidden"></div></div>
      <button id="btnOrders" class="chip">${ic('box',17)}<span>Buyurtmalarim</span></button>
      <button id="btnSound" class="icon" title="Ovoz">${ic('volume',19)}</button>
      <button id="btnCart" class="cart-btn">${ic('cart',19)}<span id="cartCount" class="badge">0</span><span id="cartTotal" class="cart-total">0 so'm</span></button>
    </header>
    <nav id="cats" class="cats"></nav>
    <div class="minimap"><canvas id="minimap" width="220" height="170"></canvas><div class="mm-title">Do'kon xaritasi</div></div>
    <div id="hint" class="hint"></div>
    <div id="tooltip" class="tooltip hidden"></div>
    <div class="fab"><button id="btnKassa" class="btn primary">${ic('card',18)}Kassaga borish</button></div>
    <div class="cross" id="cross"><i></i></div>
    <div id="target" class="target hidden"></div>
    <div id="lockhint" class="lockhint hidden"><b>${ic('mouse',18)}Davom etish uchun bosing</b><span>WASD — yurish · sichqoncha — qarash · chap tugma / E — savatga olish · F yoki o'ng tugma — batafsil · C — savat · Esc — kursorni chiqarish</span></div>
    <div id="joy" class="joy"><div class="knob"></div></div>
  </div>
  <aside id="cartPanel" class="cart-panel"></aside>
  <div id="modal" class="modal hidden"><div class="sheet" role="dialog"></div></div>
  <div id="toasts"></div>
  <div id="intro" class="intro hidden"></div>
  <div id="loading" class="loading"><div class="spin"></div><p>3D do'kon yuklanmoqda…</p></div>`;

  const hud = $('#hud'); const modalEl = $('#modal'); const sheet = $('.sheet', modalEl);
  let modalCleanup = null; let modalLocked = false;

  /* ------------------------------------------------------------ yordamchilar */
  function toast(msg, type = 'info', ms = 2800) {
    const t = document.createElement('div'); t.className = `toast ${type}`; t.textContent = msg; $('#toasts').appendChild(t);
    requestAnimationFrame(() => t.classList.add('in')); setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, ms);
  }
  function openModal(html, { wide = false, onClose, lock = false } = {}) {
    closeModal(true); modalLocked = lock; sheet.className = 'sheet' + (wide ? ' wide' : ''); sheet.innerHTML = html;
    modalEl.classList.remove('hidden'); modalCleanup = onClose || null; hooks.onModal?.(true); return sheet;
  }
  function closeModal(silent = false) {
    if (modalLocked && !silent) return;
    if (modalEl.classList.contains('hidden') && !silent) return;
    modalEl.classList.add('hidden'); modalLocked = false; sheet.innerHTML = '';
    if (modalCleanup) { const f = modalCleanup; modalCleanup = null; f(); }
    if (!silent) hooks.onModal?.(false);
  }
  modalEl.addEventListener('pointerdown', (e) => { if (e.target === modalEl) closeModal(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!modalEl.classList.contains('hidden')) closeModal(); else closeCart(); } });

  const getProfile = () => ({ name: '', phone: '', address: '', type: 'delivery', slot: 'Imkon qadar tez', note: '', ...loadJSON(LS_PROFILE, {}) });
  const saveProfile = (p) => localStorage.setItem(LS_PROFILE, JSON.stringify({ ...loadJSON(LS_PROFILE, {}), ...p }));

  /* ------------------------------------------------------------ kategoriyalar */
  $('#cats').innerHTML = CATEGORIES.map((c) => `<button class="cat" data-cat="${c.id}" style="--c:${c.color}"><b>${esc(c.name)}</b></button>`).join('');
  $('#cats').addEventListener('click', (e) => { const b = e.target.closest('.cat'); if (b) { sfx.click(); hooks.focusCategory(b.dataset.cat); } });

  /* ------------------------------------------------------------ qidiruv */
  const searchEl = $('#search'); const resEl = $('#searchRes');
  const norm = (s) => String(s).toLowerCase().replace(/[ʻʼ`´']/g, '');
  function doSearch() {
    const q = norm(searchEl.value.trim()); if (!q) { resEl.classList.add('hidden'); return; }
    const list = hooks.getProducts().filter((p) => p.active !== false && (norm(p.name).includes(q) || norm(CAT[p.category]?.name || '').includes(q))).slice(0, 8);
    resEl.innerHTML = list.length ? list.map((p) => `<button class="sr" data-id="${esc(p.id)}"><span class="e sq" style="background:${esc(p.color)}"></span><span class="n">${esc(p.name)}<small>${esc(CAT[p.category]?.name || '')}</small></span><b>${money(p.price)}</b></button>`).join('') : '<div class="sr-empty">Hech narsa topilmadi</div>';
    resEl.classList.remove('hidden');
  }
  searchEl.addEventListener('input', doSearch); searchEl.addEventListener('focus', doSearch);
  resEl.addEventListener('click', (e) => {
    const b = e.target.closest('.sr'); if (!b) return; const p = hooks.getProducts().find((x) => x.id === b.dataset.id);
    resEl.classList.add('hidden'); searchEl.blur(); if (p) { hooks.focusProduct(p); }
  });
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.search')) resEl.classList.add('hidden'); });
  searchEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const b = $('.sr', resEl); if (b) b.click(); } });

  /* ------------------------------------------------------------ tooltip va hint */
  const tip = $('#tooltip');
  function showTooltip(p, x, y) {
    tip.innerHTML = `<span class="e sq" style="background:${esc(p.color)}"></span><div><b>${esc(p.name)}</b><small>${esc(CAT[p.category]?.name || '')}</small></div><strong>${p.stock > 0 ? money(p.price) : 'Tugagan'}</strong>`;
    tip.classList.remove('hidden'); const w = tip.offsetWidth;
    tip.style.left = Math.min(window.innerWidth - w - 8, x + 16) + 'px'; tip.style.top = Math.max(70, y - 10) + 'px';
  }
  const hideTooltip = () => tip.classList.add('hidden');
  const setHint = (t) => { $('#hint').innerHTML = t; };

  /* ------------------------------------------------------------ mahsulot kartasi */
  function openProduct(p) {
    let qty = 1; const inCart = () => cart.items.get(p.id)?.qty || 0; const max = () => Math.max(0, cart.max(p) - inCart());
    const cat = CAT[p.category];
    const s = openModal(`
      <button class="x" data-close aria-label="Yopish">${ic('x',18)}</button>
      <div class="pcard">
        <div class="plabel"><canvas width="256" height="352"></canvas></div>
        <div class="pinfo">
          <span class="pill" style="--c:${cat?.color}">${esc(cat?.name || '')}</span>
          <h2>${esc(p.name)}</h2>
          <div class="price">${money(p.price)} <small>/ ${esc(p.unit || 'dona')}</small>${p.old_price ? `<s>${money(p.old_price)}</s><em>-${Math.round((1 - p.price / p.old_price) * 100)}%</em>` : ''}</div>
          <div class="stock ${p.stock > 0 ? (p.stock < 10 ? 'low' : 'ok') : 'out'}">${p.stock > 0 ? (p.stock < 10 ? `Oz qoldi: ${p.stock} ${esc(p.unit || 'dona')}` : 'Omborda bor') : 'Hozircha tugagan'}</div>
          ${p.stock > 0 ? `<div class="stepper"><button data-q="-1">−</button><b id="q">1</b><button data-q="1">+</button></div>
          <button class="btn primary big" id="add"></button>` : '<button class="btn ghost big" data-close>Yopish</button>'}
          ${inCart() ? `<div class="note">Savatda: ${inCart()} ${esc(p.unit || 'dona')}</div>` : ''}
        </div>
      </div>`, { onClose: () => document.removeEventListener('keydown', onKey) });
    const cv = $('canvas', s); try { cv.getContext('2d').drawImage(labelTexture(p).image, 0, 0, 256, 352); } catch {}
    const upd = () => { const q = $('#q', s); if (q) q.textContent = qty; const a = $('#add', s); if (a) { a.disabled = max() <= 0; a.textContent = max() <= 0 ? 'Savatda maksimal miqdor' : `Savatga qo'shish · ${money(qty * p.price)}`; } };
    const add = () => { const q = Math.min(qty, max()); if (q > 0 && cart.add(p, q)) { sfx.add(); hooks.onAdd(p, q); closeModal(); } };
    s.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) return closeModal();
      const b = e.target.closest('[data-q]'); if (b) { qty = Math.max(1, Math.min(Math.max(1, max()), qty + Number(b.dataset.q))); sfx.click(); upd(); }
      if (e.target.closest('#add')) add();
    });
    const onKey = (e) => { if (e.key === 'Enter') add(); if (e.key === '+') { qty = Math.min(Math.max(1, max()), qty + 1); upd(); } if (e.key === '-') { qty = Math.max(1, qty - 1); upd(); } };
    document.addEventListener('keydown', onKey); upd();
  }

  /* ------------------------------------------------------------ savat paneli */
  const panel = $('#cartPanel');
  const openCart = () => { panel.classList.add('open'); renderCart(); };
  const closeCart = () => panel.classList.remove('open');
  $('#btnCart').addEventListener('click', () => (panel.classList.contains('open') ? closeCart() : openCart()));

  function renderCart() {
    const list = cart.list(); const sub = cart.subtotal(); const fee = cart.deliveryFee(); const left = Math.max(0, CONFIG.freeDeliveryFrom - sub);
    panel.innerHTML = `
      <div class="cp-head"><h3>Savat <small>${cart.count()} ta</small></h3><button class="x" data-act="close" aria-label="Yopish">${ic('x',18)}</button></div>
      ${list.length ? `<div class="cp-list">${list.map(({ product: p, qty }) => `
        <div class="row" data-id="${esc(p.id)}">
          <div class="thumb" style="background:${esc(p.color)}"></div>
          <div class="meta"><b>${esc(p.name)}</b><small>${money(p.price)} / ${esc(p.unit || 'dona')}</small>
            <div class="stepper sm"><button data-act="dec">−</button><span>${qty}</span><button data-act="inc">+</button></div></div>
          <div class="sum">${money(p.price * qty)}<button class="rm" data-act="rm" title="O'chirish">${ic('trash',17)}</button></div>
        </div>`).join('')}</div>
      <div class="cp-foot">
        <div class="free ${left ? '' : 'done'}">${left ? `Bepul yetkazish uchun yana <b>${money(left)}</b>` : 'Yetkazib berish bepul'}<i style="width:${Math.min(100, (sub / CONFIG.freeDeliveryFrom) * 100)}%"></i></div>
        <div class="line"><span>Mahsulotlar</span><b>${money(sub)}</b></div>
        <div class="line"><span>Yetkazib berish</span><b>${fee ? money(fee) : 'Bepul'}</b></div>
        <div class="line total"><span>Jami</span><b>${money(sub + fee)}</b></div>
        <button class="btn primary big" data-act="checkout">To'lovga o'tish</button>
        <button class="btn ghost" data-act="kassa">${ic('nav',17)}Kassaga yurib borish</button>
        <button class="link" data-act="clear">Savatni tozalash</button>
      </div>` : `<div class="cp-empty"><div>${ic('cart',40)}</div><p>Savat hozircha bo'sh.<br>Javonlardagi mahsulotni bosing.</p></div>`}`;
  }
  panel.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]'); if (!a) return; const id = a.closest('.row')?.dataset.id; const act = a.dataset.act;
    if (act === 'close') closeCart();
    else if (act === 'inc') { const it = cart.items.get(id); if (it) cart.setQty(id, it.qty + 1); sfx.click(); }
    else if (act === 'dec') { const it = cart.items.get(id); if (it) cart.setQty(id, it.qty - 1); sfx.click(); }
    else if (act === 'rm') { cart.remove(id); sfx.remove(); }
    else if (act === 'clear') { cart.clear(); sfx.remove(); }
    else if (act === 'checkout') { closeCart(); openCheckout(); }
    else if (act === 'kassa') { closeCart(); hooks.walkToKassa(); }
  });
  cart.subscribe(() => {
    $('#cartCount').textContent = cart.count(); $('#cartTotal').textContent = money(cart.subtotal());
    $('#btnCart').classList.toggle('has', cart.count() > 0); if (panel.classList.contains('open')) renderCart();
  });

  /* ------------------------------------------------------------ checkout */
  function openCheckout() {
    if (!cart.count()) { toast("Savat bo'sh. Avval mahsulot tanlang.", 'warn'); return; }
    let step = 1; const prof = getProfile(); let method = 'card'; let digits = (prof.phone || '').replace(/\D/g, '').replace(/^998/, '').slice(0, 9);
    const state = { ...prof };
    const fmtPhone = (d) => [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(' ');
    const summary = () => {
      const sub = cart.subtotal(); const fee = cart.deliveryFee(state.type);
      return `<div class="sum-box"><h4>Buyurtma</h4><div class="mini">${cart.list().map(({ product: p, qty }) => `<div><span>${esc(p.name)} × ${qty}</span><b>${money(p.price * qty)}</b></div>`).join('')}</div>
        <div class="line"><span>Mahsulotlar</span><b>${money(sub)}</b></div><div class="line"><span>Yetkazib berish</span><b>${fee ? money(fee) : 'Bepul'}</b></div>
        <div class="line total"><span>Jami</span><b>${money(sub + fee)}</b></div></div>`;
    };
    const steps = () => `<div class="steps"><span class="${step >= 1 ? 'on' : ''}">1 · Ma'lumot</span><span class="${step >= 2 ? 'on' : ''}">2 · To'lov</span><span class="${step >= 3 ? 'on' : ''}">3 · Chek</span></div>`;

    const shell = () => openModal(`<button class="x" data-close aria-label="Yopish">${ic('x',18)}</button><h2 class="mh">Buyurtmani rasmiylashtirish</h2>${steps()}<div class="co"><div class="co-main"></div><div class="co-side">${summary()}</div></div>`, { wide: true });
    shell();
    const main = () => $('.co-main', sheet);

    function viewInfo() {
      step = 1; $('.steps', sheet).outerHTML = steps();
      main().innerHTML = `
        <div class="seg" id="typeSeg"><button data-t="delivery" class="${state.type === 'delivery' ? 'on' : ''}">${ic('truck',17)}Yetkazib berish</button><button data-t="pickup" class="${state.type === 'pickup' ? 'on' : ''}">${ic('store',17)}Olib ketish</button></div>
        <label>Ismingiz<input id="f-name" value="${esc(state.name)}" placeholder="Ism familiya" autocomplete="name" /></label>
        <label>Telefon<div class="phone"><span>+998</span><input id="f-phone" inputmode="numeric" value="${fmtPhone(digits)}" placeholder="90 123 45 67" autocomplete="tel-national" /></div></label>
        <label id="addrWrap" class="${state.type === 'pickup' ? 'hidden' : ''}">Manzil<textarea id="f-addr" rows="2" placeholder="Shahar, ko'cha, uy, mo'ljal">${esc(state.address)}</textarea></label>
        <label>Vaqt<select id="f-slot">${['Imkon qadar tez', '1–2 soat ichida', 'Bugun kechqurun', 'Ertaga ertalab'].map((s) => `<option ${state.slot === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label>Izoh<input id="f-note" value="${esc(state.note)}" placeholder="Masalan: qo'ng'iroq qilmang, eshik oldiga qoldiring" /></label>
        <div class="err" id="err"></div>
        <button class="btn primary big" id="toPay">To'lovga o'tish →</button>`;
      $('#typeSeg', main()).addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; state.type = b.dataset.t; $$('#typeSeg button').forEach((x) => x.classList.toggle('on', x === b)); $('#addrWrap').classList.toggle('hidden', state.type === 'pickup'); $('.co-side', sheet).innerHTML = summary(); });
      $('#f-phone').addEventListener('input', (e) => { digits = e.target.value.replace(/\D/g, '').slice(0, 9); e.target.value = fmtPhone(digits); });
      $('#toPay').addEventListener('click', () => {
        state.name = $('#f-name').value.trim(); state.address = $('#f-addr').value.trim(); state.slot = $('#f-slot').value; state.note = $('#f-note').value.trim();
        const err = (m) => { $('#err').textContent = m; sfx.error(); };
        if (state.name.length < 2) return err('Ismingizni kiriting');
        if (digits.length !== 9) return err("Telefon raqamini to'liq kiriting (9 ta raqam)");
        if (state.type === 'delivery' && state.address.length < 5) return err('Yetkazib berish manzilini kiriting');
        saveProfile({ name: state.name, phone: digits, address: state.address, type: state.type, slot: state.slot, note: state.note });
        viewPay();
      });
    }

    function viewPay() {
      step = 2; $('.steps', sheet).outerHTML = steps();
      const total = cart.subtotal() + cart.deliveryFee(state.type);
      main().innerHTML = `
        <div class="demo-banner">${ic('info',17)}<span><b>Test rejim:</b> bu soxta to'lov — haqiqiy pul yechilmaydi.</span></div>
        <div class="methods" id="methods">${[['card', ic('card', 22), 'Bank kartasi', 'Uzcard / Humo / Visa'], ['click', '<i class="pm click">C</i>', 'Click', 'Ilova orqali'], ['payme', '<i class="pm payme">P</i>', 'Payme', 'Ilova orqali'], ['cash', ic('bag', 22), 'Naqd pul', state.type === 'pickup' ? "Do'konda to'lanadi" : 'Kuryerga topshirganda']].map(([id, icon, n, d]) => `<button data-m="${id}" class="${method === id ? 'on' : ''}"><span>${icon}</span><b>${n}</b><small>${d}</small></button>`).join('')}</div>
        <div id="cardForm" class="${method === 'card' ? '' : 'hidden'}">
          <label>Karta raqami<input id="c-num" inputmode="numeric" placeholder="8600 0000 0000 0000" maxlength="19" value="8600 1234 5678 9012" /></label>
          <div class="two"><label>Amal qilish muddati<input id="c-exp" inputmode="numeric" placeholder="MM/YY" maxlength="5" value="12/29" /></label><label>CVC<input id="c-cvc" inputmode="numeric" placeholder="123" maxlength="3" value="123" /></label></div>
        </div>
        <div class="err" id="err"></div>
        <div class="row-btns"><button class="btn ghost" id="back">← Orqaga</button><button class="btn primary big" id="pay">${method === 'cash' ? 'Buyurtmani tasdiqlash' : `To'lash · ${money(total)}`}</button></div>`;
      $('#methods', main()).addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (!b) return; method = b.dataset.m; sfx.click(); viewPay(); });
      const num = $('#c-num'); if (num) { num.addEventListener('input', () => { num.value = num.value.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim(); }); $('#c-exp').addEventListener('input', (e) => { let v = e.target.value.replace(/\D/g, '').slice(0, 4); if (v.length > 2) v = v.slice(0, 2) + '/' + v.slice(2); e.target.value = v; }); }
      $('#back').addEventListener('click', viewInfo);
      $('#pay').addEventListener('click', () => {
        const err = (m) => { $('#err').textContent = m; sfx.error(); };
        if (method === 'card') {
          if ($('#c-num').value.replace(/\D/g, '').length !== 16) return err("Karta raqami 16 ta raqamdan iborat bo'lishi kerak");
          if ($('#c-exp').value.length !== 5) return err('Amal qilish muddatini kiriting (MM/YY)');
          if ($('#c-cvc').value.length !== 3) return err('CVC 3 ta raqam');
          viewProcessing("Bank bilan bog'lanilmoqda…", 1300, viewOtp);
        } else if (method === 'cash') { finalize('pending'); }
        else viewProcessing(`${PAYMENTS[method]} ilovasiga yo'naltirilmoqda…`, 1200, viewApp);
      });
    }

    function viewProcessing(text, ms, next) {
      modalLocked = true;
      main().innerHTML = `<div class="proc"><div class="spin"></div><p>${esc(text)}</p></div>`;
      setTimeout(() => { modalLocked = false; next(); }, ms);
    }
    function viewOtp() {
      main().innerHTML = `<div class="otp"><h3>SMS kodni kiriting</h3><p>+998 ${fmtPhone(digits)} raqamiga tasdiqlash kodi yuborildi.<br><small>Demo: istalgan 6 ta raqam (masalan <b>123456</b>)</small></p>
        <input id="otp" inputmode="numeric" maxlength="6" placeholder="••••••" value="123456" /><div class="err" id="err"></div>
        <div class="row-btns"><button class="btn ghost" id="back">← Orqaga</button><button class="btn primary big" id="confirm">Tasdiqlash</button></div></div>`;
      $('#back').addEventListener('click', viewPay);
      $('#confirm').addEventListener('click', () => { if ($('#otp').value.replace(/\D/g, '').length !== 6) { $('#err').textContent = '6 ta raqam kiriting'; sfx.error(); return; } viewProcessing("To'lov tasdiqlanmoqda…", 1100, () => finalize('paid')); });
    }
    function viewApp() {
      const total = cart.subtotal() + cart.deliveryFee(state.type); const nm = PAYMENTS[method];
      main().innerHTML = `<div class="fakeapp ${method}"><div class="fa-head">${nm}</div><p>${esc(CONFIG.storeName)} do'koni uchun to'lov</p><div class="fa-sum">${money(total)}</div><small>Test rejim · haqiqiy to'lov amalga oshirilmaydi</small>
        <button class="btn primary big" id="confirm">To'lovni tasdiqlash</button><button class="btn ghost" id="back">Bekor qilish</button></div>`;
      $('#back').addEventListener('click', viewPay); $('#confirm').addEventListener('click', () => viewProcessing("To'lov tasdiqlanmoqda…", 1000, () => finalize('paid')));
    }

    async function finalize(payStatus) {
      modalLocked = true; main().innerHTML = `<div class="proc"><div class="spin"></div><p>Buyurtma yuborilmoqda…</p></div>`;
      const items = cart.list().map(({ product: p, qty }) => ({ id: p.id, name: p.name, price: p.price, qty, unit: p.unit, emoji: p.emoji }));
      const subtotal = cart.subtotal(); const fee = cart.deliveryFee(state.type);
      const order = {
        id: uid(), code: orderCode(), customer_name: state.name, phone: '+998' + digits, address: state.type === 'pickup' ? '' : state.address,
        delivery_type: state.type, payment_method: method, payment_status: payStatus, status: 'new', items, subtotal, delivery_fee: fee, total: subtotal + fee,
        note: [state.slot, state.note].filter(Boolean).join(' · '), created_at: new Date().toISOString(),
      };
      try { await db.createOrder(order); } catch (err) { console.error(err); modalLocked = false; toast("Buyurtma yuborilmadi: " + (err.message || 'xatolik'), 'error', 5000); viewPay(); return; }
      const mine = loadJSON(LS_ORDERS, []); mine.unshift({ code: order.code, total: order.total, created_at: order.created_at, type: order.delivery_type }); localStorage.setItem(LS_ORDERS, JSON.stringify(mine.slice(0, 20)));
      cart.clear(); modalLocked = false; hooks.onOrderPlaced(order); viewReceipt(order);
    }

    function viewReceipt(o) {
      step = 3; $('.steps', sheet).outerHTML = steps(); $('.co-side', sheet).innerHTML = '';
      $('.co', sheet).classList.add('single');
      main().innerHTML = `<div class="receipt"><div class="ok">${ic('check',30)}</div><h3>Buyurtma qabul qilindi!</h3><p class="code">${esc(o.code)}</p>
        <div class="rc"><div class="rc-h">${esc(CONFIG.storeName)} · ${fmtDate(o.created_at)}</div>
        ${o.items.map((i) => `<div class="l"><span>${esc(i.name)} × ${i.qty}</span><b>${money(i.price * i.qty)}</b></div>`).join('')}
        <div class="l sep"><span>Yetkazib berish</span><b>${o.delivery_fee ? money(o.delivery_fee) : 'Bepul'}</b></div>
        <div class="l tot"><span>Jami</span><b>${money(o.total)}</b></div>
        <div class="l"><span>To'lov</span><b>${PAYMENTS[o.payment_method]} · ${o.payment_status === 'paid' ? "to'langan" : "to'lanmagan"}</b></div>
        <div class="l"><span>${o.delivery_type === 'pickup' ? 'Olib ketish' : 'Manzil'}</span><b>${o.delivery_type === 'pickup' ? "Do'konda" : esc(o.address)}</b></div></div>
        <div class="row-btns"><button class="btn ghost" id="print">${ic('printer',17)}Chop etish</button><button class="btn primary" id="track">${ic('pin',17)}Buyurtmani kuzatish</button></div></div>`;
      $('#print').addEventListener('click', () => window.print());
      $('#track').addEventListener('click', () => openTracking(o.code));
    }

    sheet.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeModal(); });
    viewInfo();
  }

  /* ------------------------------------------------------------ kuzatuv va buyurtmalarim */
  function openTracking(code) {
    let timer; let stop = false;
    const s = openModal(`<button class="x" data-close aria-label="Yopish">${ic('x',18)}</button><h2 class="mh">Buyurtma ${esc(code)}</h2><div id="trk"><div class="proc"><div class="spin"></div></div></div>`, { onClose: () => { stop = true; clearInterval(timer); } });
    s.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeModal(); });
    const render = async () => {
      let r = null; try { r = await db.trackOrder(code); } catch (e) { console.warn(e); }
      if (stop) return; const el = $('#trk', s); if (!el) return;
      if (!r) { el.innerHTML = '<p class="muted">Buyurtma topilmadi.</p>'; return; }
      const pickup = r.delivery_type === 'pickup';
      const flow = [['new', 'Qabul qilindi'], ['preparing', "Yig'ilmoqda"], ['delivering', pickup ? 'Olib ketishga tayyor' : "Yo'lda"], ['done', 'Yakunlandi']];
      const idx = flow.findIndex((f) => f[0] === r.status);
      el.innerHTML = r.status === 'cancelled' ? `<div class="cancelled">Buyurtma bekor qilindi</div>` : `<div class="timeline">${flow.map((f, i) => `<div class="tl ${i < idx ? 'past' : ''} ${i === idx ? 'now' : ''}"><i>${i < idx ? ic('check',14) : i + 1}</i><span>${f[1]}</span></div>`).join('')}</div>
        <p class="muted">Jami: <b>${money(r.total)}</b> · ${fmtDate(r.created_at)}<br>Holat CRM'dan avtomatik yangilanadi.</p>`;
    };
    render(); timer = setInterval(render, 3500);
  }
  function openOrders() {
    const mine = loadJSON(LS_ORDERS, []);
    const s = openModal(`<button class="x" data-close aria-label="Yopish">${ic('x',18)}</button><h2 class="mh">Buyurtmalarim</h2>${mine.length ? `<div class="olist">${mine.map((o) => `<button class="o" data-code="${esc(o.code)}"><b>${esc(o.code)}</b><span>${fmtDate(o.created_at)}</span><strong>${money(o.total)}</strong></button>`).join('')}</div>` : '<p class="muted">Hali buyurtma yo\'q.</p>'}`);
    s.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) return closeModal(); const b = e.target.closest('[data-code]'); if (b) openTracking(b.dataset.code); });
  }
  $('#btnOrders').addEventListener('click', openOrders);
  $('#btnKassa').addEventListener('click', () => { sfx.click(); hooks.walkToKassa(); });
  $('#btnSound').addEventListener('click', (e) => { sfx.enabled = !sfx.enabled; e.currentTarget.innerHTML = ic(sfx.enabled ? 'volume' : 'mute', 19); });

  /* ------------------------------------------------------------ intro */
  function showIntro(onStart) {
    const prof = getProfile(); const intro = $('#intro');
    intro.innerHTML = `<div class="intro-card">
      <div class="brand big"><span class="logo">${ic('store',24)}</span><b>${esc(CONFIG.storeName)}</b></div>
      <h1>Do'konga o'z ko'zingiz bilan kiring</h1>
      <p class="sub">Birinchi shaxs 3D supermarket: savatni itarib yuring, mahsulotni qo'lingiz bilan olib savatga soling, kassada to'lang.</p>
      <label>Ismingiz<input id="av-name" maxlength="20" placeholder="Masalan: Aziz" value="${esc(prof.name || '')}" /></label>
      <button class="btn primary big" id="go">Do'konga kirish →</button>
      <div class="keys"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> yurish</span><span><kbd>Shift</kbd> yugurish</span><span>sichqoncha — qarash</span><span><kbd>LMB</kbd>/<kbd>E</kbd> savatga olish</span><span><kbd>F</kbd> batafsil</span><span><kbd>C</kbd> savat</span><span><kbd>Esc</kbd> kursor</span></div>
      <p class="demo-note vrnote hidden">Meta Quest brauzerida pastdagi <b>ENTER VR</b> tugmasi bilan VR rejimiga o'ting.</p>
      ${DEMO ? '<p class="demo-note">DEMO rejim: ma\'lumotlar brauzerda saqlanadi. CRM: <a href="./crm/" target="_blank">/crm</a> (parol: <b>demo</b>)</p>' : ''}
    </div>`;
    intro.classList.remove('hidden');
    $('#go', intro).addEventListener('click', () => {
      const name = ($('#av-name', intro).value || '').trim() || 'Mehmon'; saveProfile({ name });
      intro.classList.add('hidden'); hud.classList.remove('hidden'); onStart({ name });
    });
  }

  return {
    hud, toast, openProduct, closeModal, openCart, closeCart, openCheckout, openTracking, showTooltip, hideTooltip, setHint, showIntro,
    minimapCanvas: $('#minimap'), joyEl: $('#joy'),
    setTarget(p) {
      const t = $('#target'); const c = $('#cross');
      if (!p) { t.classList.add('hidden'); c.classList.remove('on'); return; }
      c.classList.add('on'); t.classList.remove('hidden');
      t.innerHTML = `<span class="e sq" style="background:${esc(p.color)}"></span><div><b>${esc(p.name)}</b><small>${esc(CAT[p.category]?.name || '')}</small></div><strong>${p.stock > 0 ? money(p.price) : 'Tugagan'}</strong><em>${p.stock > 0 ? '<kbd>LMB</kbd> savatga · <kbd>F</kbd> batafsil' : 'Hozircha tugagan'}</em>`;
    },
    setLockHint(v) { $('#lockhint').classList.toggle('hidden', !v); },
    showVrNote() { $('.vrnote')?.classList.remove('hidden'); },
    hideLoading() { $('#loading').classList.add('hide'); setTimeout(() => $('#loading').remove(), 600); },
    get modalOpen() { return !modalEl.classList.contains('hidden'); },
    get cartOpen() { return panel.classList.contains('open'); },
    getSavedLook: () => loadJSON(LS_PROFILE, {}).look,
  };
}
