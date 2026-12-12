import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { VRButton } from 'three/examples/jsm/webxr/VRButton.js';
import { db } from '../shared/db.js';
import { CONFIG } from '../shared/config.js';
import { CAT } from '../shared/categories.js';
import { buildWorld, BOUNDS } from './world.js';
import { createCartModel } from './cart3d.js';
import { createHands } from './hands.js';
import { createInput } from './input.js';
import { createCart } from './cartState.js';
import { createUI } from './ui.js';
import { createMinimap } from './minimap.js';
import { createSingleProduct, resetCaches } from './productMesh.js';
import { sfx } from './sfx.js';
import './store.css';

document.documentElement.style.setProperty('--brand', CONFIG.brandColor);
document.title = `${CONFIG.storeName} — 3D supermarket`;

const EYE = 1.62; const CART_AHEAD = 1.5; const REACH = 3.2;
const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);

async function boot() {
  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = false;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.xr.enabled = true; try { renderer.xr.setReferenceSpaceType('local-floor'); } catch {}
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#bcd6ea'); scene.fog = new THREE.Fog('#bcd6ea', 70, 190);
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(74, 1, 0.05, 260); camera.rotation.order = 'YXZ';
  const rig = new THREE.Group(); rig.add(camera); scene.add(rig);

  /* -------------------------------------------------- holat */
  let products = await db.listProducts();
  const cart = createCart();
  let world = buildWorld(products); scene.add(world.group);
  let minimap;
  const player = { pos: new THREE.Vector3(-8, 0, 10.6), speed: 0, bob: 0, lastStep: 0 };
  const cartModel = createCartModel({ accent: CONFIG.brandColor }); scene.add(cartModel.group);
  const hands = createHands(); scene.add(hands.group);
  let mode = 'intro'; let auto = null; let beacon = null; let beaconT = 0; let pick = null; let target = null;

  const ui = createUI({
    cart,
    hooks: {
      getProducts: () => products,
      focusCategory: (id) => { const c = CAT[id]; const pos = world.categoryPosition(id); const ap = world.approach(null, id); if (!ap) return ui.toast("Bu bo'limda hozircha mahsulot yo'q", 'warn'); setBeacon(pos); ui.setHint(`${c.name} bo'limiga yo'l`); lockOff(); walkTo(ap, () => setBeacon(null)); },
      focusProduct: (p) => { const pos = world.locate(p.id); const ap = world.approach(p.id); if (!ap) return ui.openProduct(p); setBeacon(pos); ui.setHint(`${p.name} tomon yurilmoqda…`); walkTo(ap, () => { setBeacon(null); }); },
      walkToKassa: () => {
        if (!cart.count()) return ui.toast("Savat bo'sh. Avval mahsulot tanlang.", 'warn');
        const k = world.kassas.reduce((b, c) => (Math.hypot(c.zoneX - player.pos.x, c.zoneZ - player.pos.z) < Math.hypot(b.zoneX - player.pos.x, b.zoneZ - player.pos.z) ? c : b));
        ui.setHint(`Kassa ${k.index} tomon yurilmoqda…`); walkTo({ x: k.zoneX, z: k.zoneZ }, null);
      },
      onAdd: (p, q) => { sfx.thud(); ui.toast(`${p.name} savatga qo'shildi${q > 1 ? ' × ' + q : ''}`, 'ok', 1800); },
      onOrderPlaced: (o) => { sfx.success(); const k = nearestKassa(); k.cashier.wave = 1.6; confetti(); ui.toast(`Buyurtma ${o.code} qabul qilindi`, 'ok', 4000); },
      onModal: (open) => { if (open) { ui.hideTooltip(); lockOff(); } },
    },
  });
  const input = createInput(canvas, ui.joyEl);
  input.blockLock = () => mode !== 'play' || ui.modalOpen || ui.cartOpen;
  const lockOff = () => { if (document.pointerLockElement) document.exitPointerLock?.(); };
  minimap = createMinimap(ui.minimapCanvas, world);
  cart.restore(products);
  const refreshCartItems = () => cartModel.setItems(cart.list());
  cart.subscribe(() => setTimeout(refreshCartItems, 0)); refreshCartItems();

  ui.showIntro((profile) => {
    mode = 'play'; input.yaw = Math.PI; input.pitch = -0.05; sfx.startAmbient(); sfx.success();
    ui.setHint('WASD — yurish · Shift — yugurish · chap tugma / E — savatga olish · F — batafsil · C — savat');
    ui.toast(`Xush kelibsiz, ${profile.name}!`, 'ok');
    if (!input.coarse) input.lock();
  });
  ui.hideLoading();

  /* -------------------------------------------------- yordamchilar */
  const nearestKassa = () => world.kassas.reduce((b, c) => (Math.hypot(c.x - player.pos.x, c.z - player.pos.z) < Math.hypot(b.x - player.pos.x, b.z - player.pos.z) ? c : b));
  function walkTo(t, onArrive) { const pts = world.findPath(player.pos, t); auto = pts.length ? { pts, i: 0, onArrive, last: player.pos.clone(), stuck: 0 } : null; }
  function setBeacon(pos) {
    if (beacon) { scene.remove(beacon); beacon.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); beacon = null; }
    minimap.setPin(pos); if (!pos) return;
    beacon = new THREE.Group(); const col = new THREE.Color('#f59e0b');
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 4.6, 20, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    beam.position.y = 2.3; const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.7, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; beacon.add(beam, ring); beacon.userData = { ring, beam };
    beacon.position.set(pos.x, 0, pos.z); scene.add(beacon); beaconT = 16;
  }
  function confetti() {
    const colors = ['#f43f5e', '#f59e0b', '#10b981', '#3b82f6', '#a855f7'];
    for (let i = 0; i < 70; i++) { const d = document.createElement('i'); d.className = 'confetti'; d.style.left = Math.random() * 100 + 'vw'; d.style.background = colors[i % colors.length]; d.style.animationDuration = 1.8 + Math.random() * 1.6 + 's'; d.style.animationDelay = Math.random() * 0.4 + 's'; document.body.appendChild(d); setTimeout(() => d.remove(), 4200); }
  }

  /* -------------------------------------------------- nishonga olish (ko'z markazi) */
  const ray = new THREE.Raycaster(); const CENTER = new THREE.Vector2(0, 0);
  const bmin = new THREE.Vector3(); const bmax = new THREE.Vector3(); const bb = new THREE.Box3(); const hitP = new THREE.Vector3();
  function pickFrom(far) {
    ray.far = far; const hits = ray.intersectObjects(world.hitboxes, false); if (!hits.length) return null;
    const h = hits[0];
    // to'siq: mahsulotdan oldin boshqa javon/jihoz kirib kelsa ko'rinmaydi (arzon AABB testi)
    for (const c of world.colliders) {
      bmin.set(c.minX, 0, c.minZ); bmax.set(c.maxX, 2.4, c.maxZ); bb.set(bmin, bmax);
      if (!ray.ray.intersectBox(bb, hitP)) continue;
      const tEnter = hitP.distanceTo(ray.ray.origin);
      if (h.distance - tEnter > 0.95 && tEnter < h.distance) return null;
    }
    return { product: h.object.userData.product, object: h.object, point: h.point };
  }
  const highlight = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.16, depthWrite: false })); highlight.visible = false; highlight.renderOrder = 5;
  highlight.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#ffffff' }))); scene.add(highlight);
  const box3 = new THREE.Box3(); const sz = new THREE.Vector3(); const ctr = new THREE.Vector3();
  let aimT = 0;
  function updateAim(dt) {
    aimT += dt; if (aimT < 0.05) return; aimT = 0;
    if (mode !== 'play' || ui.modalOpen || renderer.xr.isPresenting || (!input.locked && !input.coarse)) { target = null; highlight.visible = false; ui.setTarget(null); return; }
    ray.setFromCamera(CENTER, camera); target = pickFrom(REACH);
    if (target) { box3.setFromObject(target.object); box3.getSize(sz); box3.getCenter(ctr); highlight.position.copy(ctr); highlight.scale.copy(sz).addScalar(0.03); highlight.visible = true; ui.setTarget(target.product); }
    else { highlight.visible = false; ui.setTarget(null); }
  }
  input.onAction = () => { if (mode === 'play' && !ui.modalOpen && target) startPick(target.product, target.point); };
  input.onDetails = () => { if (mode === 'play' && !ui.modalOpen && target) { lockOff(); ui.openProduct(target.product); } };
  input.onTap = (e) => {
    if (mode !== 'play' || ui.modalOpen) return; const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const h = pickFrom(4.8); if (h) { if (h.product.stock > 0) startPick(h.product, h.point); else ui.toast('Bu mahsulot tugagan', 'warn'); }
  };
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyC' && mode === 'play' && !(e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) { if (ui.cartOpen) ui.closeCart(); else { lockOff(); ui.openCart(); } } });

  /* -------------------------------------------------- mahsulotni qo'l bilan olish animatsiyasi */
  const DUR = [0.2, 0.22, 0.32, 0.2, 0.22];
  function startPick(p, point) {
    if (pick) return;
    const inCart = cart.items.get(p.id)?.qty || 0;
    if (!(p.stock > 0)) { ui.toast('Bu mahsulot tugagan', 'warn'); return; }
    if (inCart >= cart.max(p)) { ui.toast("Zaxirada boshqa qolmagan", 'warn'); return; }
    const mesh = createSingleProduct(p, 1.0); mesh.position.copy(point); scene.add(mesh);
    pick = { p, mesh, phase: 0, t: 0, point: point.clone(), added: false }; sfx.click();
  }
  function endPick() { if (!pick) return; scene.remove(pick.mesh); pick.mesh.traverse((o) => o.geometry?.dispose()); pick = null; }

  /* -------------------------------------------------- fizika */
  function pushOut(pos, r) {
    for (const c of world.colliders) {
      const nx = Math.max(c.minX, Math.min(pos.x, c.maxX)); const nz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const dx = pos.x - nx; const dz = pos.z - nz; const d2 = dx * dx + dz * dz; if (d2 >= r * r) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); pos.x += (dx / d) * (r - d); pos.z += (dz / d) * (r - d); }
      else { const l = pos.x - c.minX, rr = c.maxX - pos.x, t = pos.z - c.minZ, b = c.maxZ - pos.z; const m = Math.min(l, rr, t, b); if (m === l) pos.x = c.minX - r; else if (m === rr) pos.x = c.maxX + r; else if (m === t) pos.z = c.minZ - r; else pos.z = c.maxZ + r; }
    }
  }
  const tmp = new THREE.Vector3(); const head = new THREE.Vector3();
  function heading() { return input.yaw; }
  function updatePlayer(dt) {
    let dirX = 0, dirZ = 0, targetSpeed = 0; const mv = input.move(); const h = heading(); const sh = Math.sin(h), ch = Math.cos(h);
    let xr = null; if (renderer.xr.isPresenting) xr = readXR(dt);
    if (mode === 'play') {
      if (xr && xr.len > 0.08) { dirX = xr.x; dirZ = xr.z; targetSpeed = 3.0 * xr.len; }
      else if (mv.len > 0.05) { dirX = sh * mv.y - ch * mv.x; dirZ = ch * mv.y + sh * mv.x; const l = Math.hypot(dirX, dirZ) || 1; dirX /= l; dirZ /= l; targetSpeed = (mv.run ? 5.6 : 3.2) * Math.max(0.4, mv.len); if (auto) { auto = null; ui.setHint(defaultHint); } }
      else if (auto) {
        const p = auto.pts[auto.i]; const dx = p.x - player.pos.x, dz = p.z - player.pos.z; const d = Math.hypot(dx, dz); const last = auto.i === auto.pts.length - 1;
        if (d < (last ? 0.3 : 0.7)) { auto.i++; if (auto.i >= auto.pts.length) { const cb = auto.onArrive; auto = null; ui.setHint(defaultHint); cb && cb(); } }
        else {
          dirX = dx / d; dirZ = dz / d; targetSpeed = 3.8;
          const want = Math.atan2(dirX, dirZ); let da = want - input.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); input.yaw += da * Math.min(1, dt * 4); input.pitch += (-0.08 - input.pitch) * Math.min(1, dt * 3);
          auto.stuck += dt; if (auto.stuck > 0.7) { if (player.pos.distanceTo(auto.last) < 0.5) { auto = null; ui.setHint(defaultHint); ui.toast("Yo'l to'sildi — qo'lda yuring", 'warn', 1800); } else { auto.last.copy(player.pos); auto.stuck = 0; } }
        }
      }
    }
    player.speed += (targetSpeed - player.speed) * Math.min(1, dt * 9);
    if (player.speed > 0.03 && (dirX || dirZ)) { player.pos.x += dirX * player.speed * dt; player.pos.z += dirZ * player.speed * dt; }
    const hh = heading();
    for (let k = 0; k < 2; k++) {
      pushOut(player.pos, 0.45);
      tmp.set(player.pos.x + Math.sin(hh) * CART_AHEAD, 0, player.pos.z + Math.cos(hh) * CART_AHEAD); const before = tmp.clone(); pushOut(tmp, 0.4); player.pos.x += tmp.x - before.x; player.pos.z += tmp.z - before.z;
    }
    player.pos.x = THREE.MathUtils.clamp(player.pos.x, BOUNDS.minX, BOUNDS.maxX); player.pos.z = THREE.MathUtils.clamp(player.pos.z, BOUNDS.minZ, BOUNDS.maxZ);
    // bosh tebranishi va qadam ovozi
    const k = Math.min(1, player.speed / 3.2);
    player.bob += dt * player.speed * 2.1;
    const s = Math.sin(player.bob);
    if (k > 0.2 && Math.sign(s) !== Math.sign(player.lastStep || s) ) sfx.step();
    player.lastStep = s || player.lastStep;
    sfx.cartRoll(player.speed);
    return { bobY: Math.abs(s) * 0.035 * k, roll: s * 0.004 * k };
  }

  /* -------------------------------------------------- kamera, savat, qo'llar */
  const fwd = new THREE.Vector3(); const rgt = new THREE.Vector3(); const camPos = new THREE.Vector3();
  const SL = new THREE.Vector3(), SR = new THREE.Vector3(), HL = new THREE.Vector3(), HR = new THREE.Vector3(), tgt = new THREE.Vector3(), basket = new THREE.Vector3(), above = new THREE.Vector3(), reach = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  function updateView(dt, t, bob) {
    const h = heading(); rig.position.set(player.pos.x, 0, player.pos.z);
    if (!renderer.xr.isPresenting) {
      if (mode === 'intro') { const a = Math.PI + Math.sin(t * 0.22) * 0.55; camera.position.set(0, EYE, 0); camera.rotation.set(-0.04, a + Math.PI, 0); input.yaw = a; }
      else { camera.position.set(0, EYE + bob.bobY, 0); camera.rotation.set(input.pitch, h + Math.PI, bob.roll); }
    }
    camera.updateMatrixWorld(true); camera.getWorldPosition(camPos);
    const hh = renderer.xr.isPresenting ? Math.atan2(camera.getWorldDirection(head).x, head.z) : h;
    fwd.set(Math.sin(hh), 0, Math.cos(hh)); rgt.set(-Math.cos(hh), 0, Math.sin(hh));
    cartModel.group.position.set(player.pos.x + fwd.x * CART_AHEAD, bob.bobY * 0.3, player.pos.z + fwd.z * CART_AHEAD); cartModel.group.rotation.set(0, hh, bob.roll * 0.5);
    cartModel.group.updateMatrixWorld(true);
    cartModel.group.localToWorld(HL.set(0.2, 0.98, -0.83)); cartModel.group.localToWorld(HR.set(-0.2, 0.98, -0.83));
    hands.group.visible = !renderer.xr.isPresenting && mode === 'play';
    const camBase = renderer.xr.isPresenting ? camPos : camPos;
    SL.copy(camBase).addScaledVector(rgt, -0.2).addScaledVector(fwd, -0.06); SL.y -= 0.34;
    SR.copy(camBase).addScaledVector(rgt, 0.2).addScaledVector(fwd, -0.06); SR.y -= 0.34;
    tgt.copy(HR);
    if (pick) animatePick(dt, hh);
    hands.left.set(SL, HL); hands.right.set(SR, tgt);
  }
  function animatePick(dt, hh) {
    pick.t += dt; const dur = DUR[pick.phase]; const u = Math.min(1, pick.t / dur); const e = ease(u);
    tmp2.subVectors(pick.point, SR); const dist = tmp2.length(); tmp2.normalize(); reach.copy(SR).addScaledVector(tmp2, Math.min(0.74, dist));
    cartModel.group.localToWorld(basket.set(0, 0.95, 0.05)); above.copy(basket); above.y += 0.3;
    const m = pick.mesh; m.rotation.y = hh + Math.PI;
    switch (pick.phase) {
      case 0: tgt.copy(HR).lerp(reach, e); break;
      case 1: tgt.copy(reach); m.position.copy(pick.point).lerp(tmp2.copy(reach).setY(reach.y - 0.1), e); break;
      case 2: tgt.copy(reach).lerp(above, e); tgt.y += Math.sin(e * Math.PI) * 0.08; m.position.copy(tgt); m.position.y -= 0.1; break;
      case 3: { tgt.copy(above); const drop = e * e; m.position.set(above.x, THREE.MathUtils.lerp(above.y - 0.1, basket.y - 0.22, drop), above.z); m.scale.setScalar(THREE.MathUtils.lerp(1, 0.72, e)); break; }
      case 4: tgt.copy(above).lerp(HR, e); break;
    }
    if (u >= 1) {
      pick.phase++; pick.t = 0;
      if (pick.phase === 4 && !pick.added) { pick.added = true; cart.add(pick.p, 1); sfx.thud(); sfx.add(); ui.toast(`${pick.p.name} savatga qo'shildi`, 'ok', 1500); scene.remove(pick.mesh); }
      if (pick.phase > 4) endPick();
    }
  }

  /* -------------------------------------------------- kassa zonasi va hint */
  const defaultHint = 'WASD — yurish · Shift — yugurish · chap tugma / E — savatga olish · F — batafsil · C — savat';
  let inZone = false; let hintT = 0; let areaName = '';
  function zoneLogic() {
    const z = world.kassas.find((k) => Math.abs(player.pos.x - k.zoneX) < k.w / 2 && Math.abs(player.pos.z - k.zoneZ) < k.d / 2);
    if (z && !inZone) {
      inZone = true;
      if (cart.count() && !ui.modalOpen && mode === 'play') { sfx.scan(); z.cashier.wave = 1.2; lockOff(); if (renderer.xr.isPresenting) renderer.xr.getSession()?.end(); ui.openCheckout(); }
      else if (!cart.count()) ui.toast("Kassa: savat bo'sh. Avval mahsulot tanlang", 'info', 2500);
    }
    if (!z) inZone = false;
  }
  function areaHint() {
    if (auto || ui.modalOpen || target) return; let best = null; let bd = 3.8;
    for (const hb of world.hitboxes) { const p = hb.matrixWorld.elements; const d = Math.hypot(p[12] - player.pos.x, p[14] - player.pos.z); if (d < bd) { bd = d; best = hb.userData.product.category; } }
    const nm = best ? `${CAT[best].name} bo'limi` : ''; if (nm !== areaName) { areaName = nm; ui.setHint(nm ? `<b>${nm}</b> · mahsulotga qarang va chap tugmani bosing` : defaultHint); }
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
      minimap = createMinimap(ui.minimapCanvas, world); cart.sync(products); refreshCartItems(); setBeacon(null); endPick();
      ui.toast("Katalog yangilandi (CRM'dan)", 'info', 2500);
    }, 1000);
  });

  /* -------------------------------------------------- WebXR (Meta Quest) */
  const ctrls = [0, 1].map((i) => {
    const c = renderer.xr.getController(i); const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -REACH)]), new THREE.LineBasicMaterial({ color: '#ffffff' })); c.add(line);
    c.addEventListener('selectstart', () => {
      if (!renderer.xr.isPresenting || mode !== 'play') return;
      const o = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld); const d = new THREE.Vector3(0, 0, -1).transformDirection(c.matrixWorld);
      ray.set(o, d); const h = pickFrom(REACH); if (h) startPick(h.product, h.point);
    });
    rig.add(c); return c;
  });
  let snap = 0;
  function readXR(dt) {
    const s = renderer.xr.getSession(); let mx = 0, mz = 0, len = 0; snap -= dt; if (!s) return null;
    camera.getWorldDirection(head); const hh = Math.atan2(head.x, head.z);
    for (const src of s.inputSources) {
      const ax = src.gamepad?.axes; if (!ax || ax.length < 4) continue;
      if (src.handedness === 'left') { const x = ax[2], y = ax[3]; len = Math.min(1, Math.hypot(x, y)); mx = Math.sin(hh) * -y - Math.cos(hh) * x; mz = Math.cos(hh) * -y + Math.sin(hh) * x; }
      if (src.handedness === 'right' && Math.abs(ax[2]) > 0.7 && snap <= 0) { rig.rotation.y += -Math.sign(ax[2]) * 0.52; snap = 0.3; }
    }
    const l = Math.hypot(mx, mz) || 1; return { x: mx / l, z: mz / l, len };
  }
  if (navigator.xr?.isSessionSupported) navigator.xr.isSessionSupported('immersive-vr').then((ok) => { if (ok) { const b = VRButton.createButton(renderer); b.classList.add('vrbtn'); document.body.appendChild(b); ui.showVrNote(); } }).catch(() => {});

  /* -------------------------------------------------- tsikl */
  let pr = renderer.getPixelRatio(); const prMax = pr; let slow = 0; let fast = 0; let fovT = 74;
  function adapt(dt) {
    if (dt > 0.026) { slow += dt; fast = 0; } else if (dt < 0.015) { fast += dt; slow = Math.max(0, slow - dt); } else { slow = Math.max(0, slow - dt * 0.5); fast = 0; }
    if (slow > 1.5 && pr > 0.6) { pr = Math.max(0.6, pr - 0.2); renderer.setPixelRatio(pr); resize(); slow = 0; }
    else if (fast > 6 && pr < prMax) { pr = Math.min(prMax, pr + 0.15); renderer.setPixelRatio(pr); resize(); fast = 0; }
  }
  function resize() { const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  window.addEventListener('resize', resize); resize();
  const clock = new THREE.Clock(); let time = 0; let mmT = 0; let lockT = 0;
  function frame() {
    const dt = Math.min(0.05, clock.getDelta()); time += dt;
    adapt(dt); fovT = 74 + Math.min(1, player.speed / 5.6) * 7; if (Math.abs(camera.fov - fovT) > 0.05) { camera.fov += (fovT - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix(); }
    input.enabled = !ui.modalOpen && !ui.cartOpen;
    const bob = updatePlayer(dt); updateView(dt, time, bob); world.update(dt, camera.position); updateAim(dt);
    if (beacon) { beaconT -= dt; beacon.userData.ring.scale.setScalar(1 + (time % 1) * 0.6); beacon.userData.ring.material.opacity = 0.9 - (time % 1) * 0.7; beacon.userData.beam.material.opacity = 0.24 + Math.sin(time * 3) * 0.08; if (beaconT <= 0) setBeacon(null); }
    if (mode === 'play') { zoneLogic(); hintT += dt; if (hintT > 0.3) { hintT = 0; areaHint(); } }
    mmT += dt; if (mmT > 0.1 && mode === 'play') { mmT = 0; minimap.draw({ pos: player.pos, ang: input.yaw }, world.npcs, 0.1); }
    lockT += dt; if (lockT > 0.2) { lockT = 0; ui.setLockHint(mode === 'play' && !input.coarse && !input.locked && !ui.modalOpen && !ui.cartOpen && !renderer.xr.isPresenting); }
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(frame);
  window.__m3d = { renderer, scene, camera, player, get world() { return world; }, input, cart, ui, THREE, startPick, get pick() { return pick; }, setMode: (m) => { mode = m; }, frame };
}

boot().catch((err) => {
  console.error(err);
  const l = document.getElementById('loading');
  if (l) l.innerHTML = `<p style="max-width:520px;text-align:center">Xatolik: ${String(err.message || err)}<br><small>WebGL yoqilganini tekshiring.</small></p>`;
});
