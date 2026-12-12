import * as THREE from 'three';
import { db } from '../shared/db.js';
import { CONFIG, DEMO } from '../shared/config.js';
import { CAT } from '../shared/categories.js';
import { buildWorld, BOUNDS } from './world.js';
import { createAvatar, DEFAULT_LOOK } from './avatar.js';
import { createCartModel } from './cart3d.js';
import { createInput } from './input.js';
import { createCart } from './cartState.js';
import { createUI } from './ui.js';
import { createMinimap } from './minimap.js';
import { createSingleProduct, resetCaches } from './productMesh.js';
import { sfx } from './sfx.js';
import './store.css';

document.documentElement.style.setProperty('--brand', CONFIG.brandColor);
document.title = `${CONFIG.storeName} — 3D supermarket`;

async function boot() {
  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#cfe0ee'); scene.fog = new THREE.Fog('#cfe0ee', 60, 140);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 300);

  /* -------------------------------------------------- holat */
  let products = await db.listProducts();
  const cart = createCart();
  let world = buildWorld(products); scene.add(world.group);
  let minimap; let lastPick = null; let holdRefresh = false;

  const savedLook = (() => { try { return JSON.parse(localStorage.getItem('m3d_profile') || '{}').look; } catch { return null; } })();
  const look = { ...DEFAULT_LOOK, ...(savedLook || {}) };
  const player = { pos: new THREE.Vector3(-14, 0, 14.4), ang: Math.PI, speed: 0, avatar: createAvatar(look, { name: 'Siz' }), cart: createCartModel({ accent: CONFIG.brandColor }), cartPos: new THREE.Vector3(-14, 0, 13.2), cartAng: Math.PI };
  player.avatar.pushing = true; player.avatar.group.position.copy(player.pos);
  scene.add(player.avatar.group, player.cart.group);

  /* -------------------------------------------------- UI */
  let mode = 'intro'; let auto = null; let beacon = null; let beaconT = 0; const flyers = [];
  const ui = createUI({
    cart,
    hooks: {
      getProducts: () => products,
      focusCategory: (id) => { const c = CAT[id]; const pos = world.categoryPosition(id); const ap = world.approach(null, id); if (!ap) return ui.toast('Bu bo\'limda hozircha mahsulot yo\'q', 'warn'); setBeacon(pos); ui.setHint(`📍 ${c.emoji} ${c.name} bo'limiga yo'l`); walkTo(ap, () => { setBeacon(null); }); },
      focusProduct: (p) => { const pos = world.locate(p.id); const ap = world.approach(p.id); if (!ap) return ui.openProduct(p); setBeacon(pos); ui.setHint(`📍 ${p.emoji} ${p.name} tomon yurilmoqda…`); walkTo(ap, () => { setBeacon(null); ui.openProduct(p); }); },
      walkToKassa: () => {
        if (!cart.count()) return ui.toast("Savat bo'sh. Avval mahsulot tanlang.", 'warn');
        const k = world.kassas.reduce((b, c) => (Math.hypot(c.zoneX - player.pos.x, c.zoneZ - player.pos.z) < Math.hypot(b.zoneX - player.pos.x, b.zoneZ - player.pos.z) ? c : b));
        ui.setHint(`💳 Kassa ${k.index} tomon yurilmoqda…`); walkTo({ x: k.zoneX, z: k.zoneZ }, null);
      },
      resetCamera: () => resetCamera(),
      onAdd: (p, q) => { holdRefresh = true; flyProduct(p); ui.toast(`${p.emoji} ${p.name} savatga qo'shildi${q > 1 ? ' × ' + q : ''}`, 'ok', 1800); },
      onOrderPlaced: (o) => { sfx.success(); player.avatar.jump = 0.6; const k = nearestKassa(); k.cashier.wave = 1.6; confetti(); ui.toast(`Buyurtma ${o.code} qabul qilindi`, 'ok', 4000); },
      onModal: (open) => { input.enabled = !open; if (open) { input.keys.clear(); ui.hideTooltip(); } },
    },
  });
  const input = createInput(canvas, ui.joyEl);
  minimap = createMinimap(ui.minimapCanvas, world);
  cart.restore(products);
  const refreshCartItems = () => { player.cart.setItems(cart.list()); };
  cart.subscribe(() => setTimeout(() => { if (!holdRefresh) refreshCartItems(); }, 0));
  refreshCartItems();

  /* -------------------------------------------------- intro */
  ui.showIntro(look, (l, nameOnly) => { if (nameOnly) player.avatar.setName(l.name || 'Siz'); else player.avatar.setLook(l); }, (profile) => {
    player.avatar.setLook(profile); player.avatar.setName(profile.name); mode = 'play'; camera.clearViewOffset(); resetCamera(true);
    ui.setHint('WASD / strelkalar — yurish · Shift — yugurish · sudrab — kamera · mahsulotni bosing');
    ui.toast(`Xush kelibsiz, ${profile.name}! 👋`, 'ok'); player.avatar.wave = 1.4; sfx.success();
  });
  ui.hideLoading();

  /* -------------------------------------------------- yordamchilar */
  const nearestKassa = () => world.kassas.reduce((b, c) => (Math.hypot(c.x - player.pos.x, c.z - player.pos.z) < Math.hypot(b.x - player.pos.x, b.z - player.pos.z) ? c : b));
  function resetCamera(snap) { input.yaw = player.ang + Math.PI; input.pitch = 0.92; input.dist = 11.5; if (snap) camSnap = true; }
  let camSnap = false;
  function walkTo(target, onArrive) {
    const pts = world.findPath(player.pos, target); auto = { pts, i: 0, onArrive, last: player.pos.clone(), stuck: 0 };
    if (!pts.length) auto = null;
  }
  function setBeacon(pos) {
    if (beacon) { scene.remove(beacon); beacon.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); beacon = null; }
    minimap.setPin(pos); if (!pos) return;
    beacon = new THREE.Group();
    const col = new THREE.Color('#f59e0b');
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 7, 20, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    beam.position.y = 3.5; const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.7, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; beacon.add(beam, ring); beacon.userData = { ring, beam };
    beacon.position.set(pos.x, 0, pos.z); scene.add(beacon); beaconT = 14;
  }
  function flyProduct(p) {
    const m = createSingleProduct(p, 1.2);
    const from = (lastPick && performance.now() - lastPick.t < 4000) ? lastPick.pos.clone() : player.pos.clone().add(new THREE.Vector3(0, 1.6, 0));
    m.position.copy(from); scene.add(m);
    flyers.push({ m, from, t: 0, dur: 0.75 });
  }
  function confetti() {
    const colors = ['#f43f5e', '#f59e0b', '#10b981', '#3b82f6', '#a855f7'];
    for (let i = 0; i < 70; i++) {
      const d = document.createElement('i'); d.className = 'confetti'; d.style.left = Math.random() * 100 + 'vw'; d.style.background = colors[i % colors.length];
      d.style.animationDuration = 1.8 + Math.random() * 1.6 + 's'; d.style.animationDelay = Math.random() * 0.4 + 's'; d.style.transform = `rotate(${Math.random() * 360}deg)`;
      document.body.appendChild(d); setTimeout(() => d.remove(), 4200);
    }
  }

  /* -------------------------------------------------- tanlash (hover / click) */
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2(); const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const setNdc = (e) => { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); };
  function pick(e) {
    setNdc(e); const hits = ray.intersectObjects(world.hitboxes, false); if (!hits.length) return null;
    const h = hits[0]; const solid = ray.intersectObject(world.solid, false)[0];
    if (solid && solid.distance < h.distance - 0.08) return null;
    return { product: h.object.userData.product, object: h.object, point: h.point };
  }
  const highlight = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, depthWrite: false })); highlight.visible = false; highlight.renderOrder = 5;
  const hlEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#ffffff' })); highlight.add(hlEdges); scene.add(highlight);
  let hoverT = 0; const box3 = new THREE.Box3(); const sz = new THREE.Vector3(); const ctr = new THREE.Vector3();
  input.onHover = (e) => {
    const now = performance.now(); if (now - hoverT < 70 || mode !== 'play' || ui.modalOpen) return; hoverT = now;
    const h = pick(e);
    if (h) { box3.setFromObject(h.object); box3.getSize(sz); box3.getCenter(ctr); highlight.position.copy(ctr); highlight.scale.copy(sz).addScalar(0.04); highlight.visible = true; ui.showTooltip(h.product, e.clientX, e.clientY); canvas.style.cursor = 'pointer'; }
    else { highlight.visible = false; ui.hideTooltip(); canvas.style.cursor = ''; }
  };
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.4, 24), new THREE.MeshBasicMaterial({ color: CONFIG.brandColor, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })); marker.rotation.x = -Math.PI / 2; marker.visible = false; scene.add(marker);
  let markerT = 0;
  input.onClick = (e) => {
    if (mode !== 'play' || ui.modalOpen) return;
    const h = pick(e);
    if (h) { lastPick = { pos: h.point, t: performance.now() }; sfx.click(); ui.hideTooltip(); highlight.visible = false; ui.openProduct(h.product); return; }
    setNdc(e); const pt = new THREE.Vector3();
    if (ray.ray.intersectPlane(floorPlane, pt)) {
      pt.x = THREE.MathUtils.clamp(pt.x, BOUNDS.minX, BOUNDS.maxX); pt.z = THREE.MathUtils.clamp(pt.z, BOUNDS.minZ, BOUNDS.maxZ);
      auto = { pts: [{ x: pt.x, z: pt.z }], i: 0, onArrive: null, last: player.pos.clone(), stuck: 0 };
      marker.position.set(pt.x, 0.04, pt.z); marker.visible = true; markerT = 1.2;
    }
  };
  input.onAnyMove = () => { if (auto && input.move().len > 0.05) { auto = null; ui.setHint(defaultHint); } };
  const defaultHint = 'WASD / strelkalar — yurish · Shift — yugurish · sudrab — kamera · mahsulotni bosing';

  /* -------------------------------------------------- fizika */
  function pushOut(pos, r, list) {
    for (const c of list) {
      const nx = Math.max(c.minX, Math.min(pos.x, c.maxX)); const nz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      let dx = pos.x - nx; let dz = pos.z - nz; const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); pos.x += (dx / d) * (r - d); pos.z += (dz / d) * (r - d); }
      else { const l = pos.x - c.minX, rr = c.maxX - pos.x, t = pos.z - c.minZ, b = c.maxZ - pos.z; const m = Math.min(l, rr, t, b); if (m === l) pos.x = c.minX - r; else if (m === rr) pos.x = c.maxX + r; else if (m === t) pos.z = c.minZ - r; else pos.z = c.maxZ + r; }
    }
  }
  const tmp = new THREE.Vector3();
  function updatePlayer(dt) {
    let dirX = 0, dirZ = 0, targetSpeed = 0; const mv = input.move();
    if (mode === 'play') {
      if (mv.len > 0.05) {
        const s = Math.sin(input.yaw), c = Math.cos(input.yaw);
        dirX = -s * mv.y + c * mv.x; dirZ = -c * mv.y - s * mv.x; const l = Math.hypot(dirX, dirZ) || 1; dirX /= l; dirZ /= l;
        targetSpeed = (mv.run ? 6.4 : 3.9) * Math.max(0.35, mv.len);
      } else if (auto) {
        const p = auto.pts[auto.i]; const dx = p.x - player.pos.x, dz = p.z - player.pos.z; const d = Math.hypot(dx, dz);
        const last = auto.i === auto.pts.length - 1;
        if (d < (last ? 0.3 : 0.7)) {
          auto.i++; if (auto.i >= auto.pts.length) { const cb = auto.onArrive; auto = null; ui.setHint(defaultHint); cb && cb(); }
        } else {
          dirX = dx / d; dirZ = dz / d; targetSpeed = 4.4;
          auto.stuck += dt; if (auto.stuck > 0.6) { if (player.pos.distanceTo(auto.last) < 0.5) { auto = null; ui.setHint(defaultHint); ui.toast("Yo'l to'sildi — qo'lda yuring", 'warn', 1800); } else { auto.last.copy(player.pos); auto.stuck = 0; } }
        }
      }
    }
    player.speed += (targetSpeed - player.speed) * Math.min(1, dt * 10);
    if (player.speed > 0.05 && (dirX || dirZ)) {
      player.pos.x += dirX * player.speed * dt; player.pos.z += dirZ * player.speed * dt;
      const target = Math.atan2(dirX, dirZ); let da = target - player.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); player.ang += da * Math.min(1, dt * 9);
    }
    // to'qnashuvlar: odam va savat
    for (let k = 0; k < 2; k++) {
      pushOut(player.pos, 0.5, world.colliders);
      tmp.set(player.pos.x + Math.sin(player.ang) * 1.25, 0, player.pos.z + Math.cos(player.ang) * 1.25);
      const before = tmp.clone(); pushOut(tmp, 0.42, world.colliders); player.pos.x += tmp.x - before.x; player.pos.z += tmp.z - before.z;
    }
    player.pos.x = THREE.MathUtils.clamp(player.pos.x, BOUNDS.minX, BOUNDS.maxX); player.pos.z = THREE.MathUtils.clamp(player.pos.z, BOUNDS.minZ, BOUNDS.maxZ);
    player.avatar.group.position.copy(player.pos); player.avatar.group.rotation.y = player.ang; player.avatar.update(dt, player.speed);
    // savat
    const cx = player.pos.x + Math.sin(player.ang) * 1.2; const cz = player.pos.z + Math.cos(player.ang) * 1.2; const k = 1 - Math.exp(-14 * dt);
    player.cartPos.x += (cx - player.cartPos.x) * k; player.cartPos.z += (cz - player.cartPos.z) * k;
    let da = player.ang - player.cartAng; da = Math.atan2(Math.sin(da), Math.cos(da)); player.cartAng += da * k;
    player.cart.group.position.set(player.cartPos.x, 0, player.cartPos.z); player.cart.group.rotation.y = player.cartAng;
  }

  /* -------------------------------------------------- kamera */
  const camTarget = new THREE.Vector3(); const desired = new THREE.Vector3();
  function updateCamera(dt, t) {
    if (mode === 'intro') {
      const a = 0.45 + Math.sin(t * 0.35) * 0.45;
      desired.set(player.pos.x + Math.sin(a) * 3.6, 1.55, player.pos.z - Math.cos(a) * 3.6); camTarget.set(player.pos.x, 1.05, player.pos.z - 0.4);
      camera.position.lerp(desired, 1 - Math.exp(-3 * dt)); camera.lookAt(camTarget);
      return;
    }
    const cp = Math.cos(input.pitch);
    desired.set(player.pos.x + Math.sin(input.yaw) * cp * input.dist, 0.9 + Math.sin(input.pitch) * input.dist, player.pos.z + Math.cos(input.yaw) * cp * input.dist);
    const tt = new THREE.Vector3(player.pos.x + Math.sin(player.ang) * 0.9, 1.0, player.pos.z + Math.cos(player.ang) * 0.9);
    const k = camSnap ? 1 : 1 - Math.exp(-7 * dt); camSnap = false;
    camera.position.lerp(desired, k); camTarget.lerp(tt, k); camera.lookAt(camTarget);
  }

  /* -------------------------------------------------- kassa zonasi + joylashuv haqida hint */
  let inZone = false; let hintT = 0; let areaName = '';
  function zoneLogic() {
    const z = world.kassas.find((k) => Math.abs(player.pos.x - k.zoneX) < k.w / 2 && Math.abs(player.pos.z - k.zoneZ) < k.d / 2);
    if (z && !inZone) {
      inZone = true;
      if (cart.count() && !ui.modalOpen && mode === 'play') { sfx.scan(); z.cashier.wave = 1.2; ui.openCheckout(); }
      else if (!cart.count()) ui.toast("Kassa: savat bo'sh. Avval mahsulot tanlang 🙂", 'info', 2500);
    }
    if (!z) inZone = false;
  }
  function areaHint() {
    if (auto || ui.modalOpen) return; let best = null; let bd = 3.8;
    for (const h of world.hitboxes) { const p = h.matrixWorld.elements; const d = Math.hypot(p[12] - player.pos.x, p[14] - player.pos.z); if (d < bd) { bd = d; best = h.userData.product.category; } }
    const nm = best ? `${CAT[best].emoji} ${CAT[best].name} bo'limi` : ''; if (nm !== areaName) { areaName = nm; ui.setHint(nm ? `<b>${nm}</b> · mahsulotni bosing yoki ustiga olib boring` : defaultHint); }
  }

  /* -------------------------------------------------- katalogni jonli yangilash */
  const sig = (list) => list.map((p) => [p.id, p.name, p.price, p.old_price, p.color, p.emoji, p.active, p.category, p.stock > 0, p.unit, p.shape].join('|')).sort().join('\n');
  let reloadTimer;
  db.onProducts(() => {
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(async () => {
      const next = await db.listProducts();
      if (sig(next) === sig(products)) { products = next; cart.sync(products); return; }
      products = next; resetCaches(); scene.remove(world.group); world.dispose(); world = buildWorld(products); scene.add(world.group);
      minimap = createMinimap(ui.minimapCanvas, world); cart.sync(products); refreshCartItems(); setBeacon(null);
      ui.toast("Katalog yangilandi (CRM'dan)", 'info', 2500);
    }, 1000);
  });

  /* -------------------------------------------------- tsikl */
  function resize() { const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; if (mode === 'intro' && w > 900) camera.setViewOffset(w, h, -w * 0.17, 0, w, h); else camera.clearViewOffset(); camera.updateProjectionMatrix(); }
  window.addEventListener('resize', resize); resize();
  const clock = new THREE.Clock(); let time = 0; let mmT = 0;
  const wasIntro = () => mode === 'intro';
  function frame() {
    const dt = Math.min(0.05, clock.getDelta()); time += dt;
    updatePlayer(dt); updateCamera(dt, time); world.update(dt, camera.position);
    // flyers
    for (let i = flyers.length - 1; i >= 0; i--) {
      const f = flyers[i]; f.t += dt / f.dur; const u = Math.min(1, f.t);
      const to = player.cart.group.localToWorld(player.cart.basketTop.clone());
      f.m.position.lerpVectors(f.from, to, u); f.m.position.y += Math.sin(u * Math.PI) * 1.4; f.m.rotation.y += dt * 8; f.m.scale.setScalar(1.2 * (1 - u * 0.5));
      if (u >= 1) { scene.remove(f.m); f.m.traverse((o) => o.geometry?.dispose()); flyers.splice(i, 1); if (!flyers.length) { holdRefresh = false; refreshCartItems(); } }
    }
    if (beacon) { beaconT -= dt; const s = 1 + Math.sin(time * 4) * 0.12; beacon.userData.ring.scale.setScalar(s * (1 + (time % 1) * 0.6)); beacon.userData.ring.material.opacity = 0.9 - (time % 1) * 0.7; beacon.userData.beam.material.opacity = 0.28 + Math.sin(time * 3) * 0.1; if (beaconT <= 0) setBeacon(null); }
    if (markerT > 0) { markerT -= dt; marker.scale.setScalar(1 + Math.sin(time * 8) * 0.15); if (markerT <= 0 || !auto) marker.visible = false; }
    if (mode === 'play') { zoneLogic(); hintT += dt; if (hintT > 0.25) { hintT = 0; areaHint(); } }
    mmT += dt; if (mmT > 0.08 && mode === 'play') { mmT = 0; minimap.draw(player, world.npcs, 0.08); }
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(frame);
  window.__m3d = { renderer, scene, camera, player, get world() { return world; }, input, cart, ui, THREE, setMode: (m) => { mode = m; resize(); }, frame };
}

boot().catch((err) => {
  console.error(err);
  const l = document.getElementById('loading');
  if (l) l.innerHTML = `<p style="max-width:520px;text-align:center">Xatolik: ${String(err.message || err)}<br><small>WebGL yoqilganini tekshiring.</small></p>`;
});
