import * as THREE from 'three';
import { createAvatar, SKINS, HAIRS } from './avatar.js';
import { createSingleProduct, textSignTexture, paint } from './productMesh.js';

const rnd = (seed) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { tex: t, ctx: x, canvas: c, redraw: (fn) => { fn(x, w, h); t.needsUpdate = true; } };
}

/** Kassa: harakatlanuvchi tasma, mahsulotlar, skaner, ekran, chek printeri, kassir ishlaydi */
export function buildKassa({ root, g, animated, products, cashier, index, brand, onScan }) {
  cashier.work = 'scan';
  // tasma
  const beltTex = canvasTex(64, 64, (x) => { x.fillStyle = '#252a31'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#313843'; for (let i = 0; i < 64; i += 16) x.fillRect(i, 0, 7, 64); });
  beltTex.tex.wrapS = beltTex.tex.wrapT = THREE.RepeatWrapping; beltTex.tex.repeat.set(8, 1);
  const belt = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.8), new THREE.MeshStandardMaterial({ map: beltTex.tex, roughness: 0.9 }));
  belt.rotation.x = -Math.PI / 2; belt.position.set(-0.5, 1.025, 0); g.add(belt);
  for (const sz of [-0.43, 0.43]) { const r = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.05, 0.04), std('#a9b2bd', { metalness: 0.6, roughness: 0.35 })); r.position.set(-0.5, 1.03, sz); g.add(r); }
  // skaner nuri
  const laser = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.8), new THREE.MeshBasicMaterial({ color: '#ff2a2a', transparent: true, opacity: 0, depthWrite: false }));
  laser.rotation.x = -Math.PI / 2; laser.position.set(0.28, 1.04, 0); g.add(laser);
  // ekran
  const scr = canvasTex(256, 128, () => {});
  const drawScr = (txt, sub) => scr.redraw((x, w, h) => { x.fillStyle = '#0b1220'; x.fillRect(0, 0, w, h); x.fillStyle = '#34d399'; x.font = '600 20px Inter, sans-serif'; x.fillText('KASSA ' + (index + 1), 14, 30); x.fillStyle = '#e2e8f0'; x.font = '700 34px Inter, sans-serif'; x.fillText(txt, 14, 78); x.fillStyle = '#94a3b8'; x.font = '500 16px Inter, sans-serif'; x.fillText(sub, 14, 108); });
  drawScr('0', "so'm");
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.28), new THREE.MeshBasicMaterial({ map: scr.tex })); screen.position.set(1.0, 1.37, -0.255); g.add(screen);
  // terminal chirog'i
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), new THREE.MeshBasicMaterial({ color: '#22c55e' })); led.position.set(1.12, 1.16, 0.6); g.add(led);
  // chek printeri va qog'oz
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.0, 0.22), std('#ffffff')); paper.position.set(1.25, 1.24, -0.18); g.add(paper);
  // qop
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.18), std('#c9a679', { roughness: 0.9 })); bag.position.set(1.38, 1.17, 0.18); g.add(bag);
  // mahsulotlar
  const pool = products.filter((p) => p.active !== false); const r = rnd(7 + index * 13);
  const items = [];
  const N = Math.min(4, pool.length);
  for (let i = 0; i < N; i++) {
    const p = pool[Math.floor(r() * pool.length)]; const m = createSingleProduct(p, 0.75); m.traverse((o) => { o.castShadow = false; });
    const wrap = new THREE.Group(); wrap.add(m); wrap.rotation.y = r() * 1.2 - 0.6; g.add(wrap); items.push({ wrap, p, off: i / N, scanned: false });
  }
  let total = 0; let t = 0; let lastBeep = 0;
  const tmp = new THREE.Vector3();
  animated.push({
    update: (dt) => {
      t += dt; beltTex.tex.offset.x -= dt * 0.35;
      let scanning = false;
      for (const it of items) {
        const u = ((t / 8) + it.off) % 1; const w = it.wrap;
        if (u < 0.5) { const k = u / 0.5; w.visible = true; w.position.set(-1.35 + 1.62 * k, 1.03, (it.off - 0.4) * 0.3); w.scale.setScalar(1); it.scanned = false; }
        else if (u < 0.72) { w.visible = true; w.position.set(0.27, 1.03, 0); scanning = true; if (!it.scanned && u > 0.56) { it.scanned = true; total += it.p.price; drawScr(new Intl.NumberFormat('ru-RU').format(total), it.p.name.slice(0, 22)); if (t - lastBeep > 0.3) { lastBeep = t; onScan?.(index); } } }
        else if (u < 0.84) { const k = (u - 0.72) / 0.12; w.visible = true; w.position.set(0.27 + 1.11 * k, 1.03 + Math.sin(k * Math.PI) * 0.4, 0.18 * k); w.scale.setScalar(1 - k * 0.55); if (total > 200000) total = 0; }
        else w.visible = false;
      }
      laser.material.opacity = scanning ? 0.5 + Math.sin(t * 40) * 0.3 : 0;
      led.material.color.set(Math.sin(t * 3) > 0 ? '#22c55e' : '#14532d');
      paper.scale.z = 1 + (Math.sin(t * 0.8) > 0.92 ? 1.6 : 0);
    },
  });
}

/** Nonvoyxona: g'isht pech, yonayotgan olov, bug', novvoy, non javoni va vitrina */
export function buildBakery({ root, batch, colliders, animated, fxM, unitGroup, x = -7.2, z = -17, brand }) {
  const M = fxM(x, z, 0); const g = unitGroup(M);
  const accent = '#d9902f';
  const geo = (geometry, color, px, py, pz) => { geometry.translate(px, py, pz); geometry.applyMatrix4(M); paint(geometry, color); batch.geos.push(geometry); };
  // pech tanasi (g'isht)
  batch.box(M, 2.5, 1.9, 1.45, 0, 0.95, 0.73, '#9c4f33');
  for (let y = 0.2; y < 1.9; y += 0.2) batch.box(M, 2.52, 0.015, 1.47, 0, y, 0.73, '#7c3d27');
  batch.box(M, 2.7, 0.12, 1.55, 0, 1.96, 0.78, '#4b4540');
  batch.box(M, 0.7, 3.1, 0.7, -0.5, 3.4, 0.55, '#8a4a31'); // mo'ri
  batch.box(M, 0.8, 0.1, 0.8, -0.5, 4.95, 0.55, '#4b4540');
  // arka (olov oynasi)
  batch.box(M, 1.45, 0.95, 0.12, 0, 0.8, 1.48, '#2a2320');
  batch.box(M, 1.2, 0.7, 0.05, 0, 0.8, 1.55, '#1a1412');
  const fire = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.62), new THREE.MeshBasicMaterial({ color: '#ff7a1a' })); fire.position.set(0, 0.78, 1.6); g.add(fire);
  const fire2 = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.4), new THREE.MeshBasicMaterial({ color: '#ffd24a', transparent: true, opacity: 0.8 })); fire2.position.set(0, 0.7, 1.61); g.add(fire2);
  const light = new THREE.PointLight('#ff8a3d', 6, 7, 1.6); light.position.set(0, 1.0, 2.1); g.add(light);
  // yozuv
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.6), new THREE.MeshBasicMaterial({ map: textSignTexture('NONVOYXONA', accent, '#ffffff', 640, 150, 'Issiq non har kuni') })); sg.position.set(0, 2.5, 1.51); g.add(sg);
  // stol va vitrina
  batch.box(M, 2.9, 0.95, 0.8, 0.2, 0.475, 3.0, '#f6f7f8'); batch.box(M, 2.96, 0.06, 0.86, 0.2, 0.97, 3.0, accent);
  const gl = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.4, 0.7), new THREE.MeshStandardMaterial({ color: '#bfe3ff', transparent: true, opacity: 0.14, roughness: 0.1, depthWrite: false })); gl.position.set(0.2, 1.22, 3.0); g.add(gl);
  // non: yassi tandir noni, baget, bulochka
  const nonGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.045, 24);
  for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(nonGeo, std(i % 2 ? '#d9a35a' : '#cf9648', { roughness: 0.8 })); m.position.set(-0.9 + (i % 3) * 0.42, 1.03 + Math.floor(i / 3) * 0.05, 3.0 - 0.1 + Math.floor(i / 3) * 0.04); g.add(m); }
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.5, 4, 10), std('#cc8e45', { roughness: 0.8 })); m.rotation.z = Math.PI / 2; m.position.set(0.55 + (i % 2) * 0.05, 1.04 + i * 0.001, 2.85 + i * 0.09); g.add(m); }
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10).scale(1, 0.75, 1), std('#d29b50', { roughness: 0.75 })); m.position.set(0.95 + (i % 3) * 0.26, 1.07, 2.9 + Math.floor(i / 3) * 0.28); g.add(m); }
  // non javoni (g'ishtchi yonida) va yog'och reja
  batch.box(M, 0.06, 1.9, 0.5, 1.85, 0.95, 0.4, '#8b6b4a'); batch.box(M, 0.06, 1.9, 0.5, 2.7, 0.95, 0.4, '#8b6b4a');
  for (const y of [0.35, 0.8, 1.25, 1.7]) batch.box(M, 0.9, 0.04, 0.5, 2.28, y, 0.4, '#a98763');
  for (const y of [0.35, 0.8, 1.25]) for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10).scale(1.5, 0.7, 1), std('#cf9648', { roughness: 0.8 })); m.position.set(1.98 + i * 0.3, y + 0.14, 0.4); g.add(m); }
  // un qopi
  batch.box(M, 0.4, 0.55, 0.28, -1.6, 0.27, 2.4, '#f1ebe0');
  colliders.push({ minX: x - 1.45, maxX: x + 3.1, minZ: z, maxZ: z + 3.5, color: accent, label: 'Nonvoyxona' });
  // novvoy
  const baker = createAvatar({ skin: SKINS[1], shirt: '#ffffff', hair: HAIRS[0], style: 'cap', pants: '#374151' });
  baker.work = 'knead'; baker.group.position.set(x + 0.2, 0, z + 2.45); baker.group.rotation.y = Math.PI; root.add(baker.group);
  const baker2 = createAvatar({ skin: SKINS[2], shirt: '#ffffff', hair: HAIRS[1], style: 'cap', pants: '#374151' });
  baker2.work = 'peel'; baker2.group.position.set(x - 0.4, 0, z + 2.0); baker2.group.rotation.y = 0; root.add(baker2.group);
  // bug'
  const puffTex = canvasTex(64, 64, (c) => { const gr = c.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); }).tex;
  const puffs = []; const mkPuff = (px, py, pz, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 })); root.add(s); puffs.push({ s, px, py, pz, ph: i / 7 }); };
  for (let i = 0; i < 7; i++) mkPuff(x - 0.5, 5.0, z + 0.55, i);
  for (let i = 0; i < 5; i++) mkPuff(x + 0.2, 1.1, z + 3.0, i);
  let t = 0;
  animated.push({
    update: (dt) => {
      t += dt; baker.update(dt, 0); baker2.update(dt, 0);
      const f = 0.85 + Math.sin(t * 17) * 0.06 + Math.sin(t * 7.3) * 0.06; light.intensity = 6 * f; fire.material.color.setRGB(1, 0.42 + Math.sin(t * 9) * 0.06, 0.1); fire2.scale.set(0.9 + Math.sin(t * 11) * 0.1, 0.9 + Math.sin(t * 13) * 0.15, 1);
      for (const p of puffs) { const u = (t * 0.18 + p.ph) % 1; p.s.position.set(p.px + Math.sin(u * 7 + p.ph * 9) * 0.1, p.py + u * (p.py > 2 ? 1.2 : 0.7), p.pz); p.s.scale.setScalar(0.3 + u * 0.7); p.s.material.opacity = Math.sin(u * Math.PI) * (p.py > 2 ? 0.0 : 0.35); }
    },
  });
}

/** Avtomatik shisha eshik (odam yaqinlashganda ochiladi) */
export function buildSlidingDoors({ g, animated, getPlayer, doorX, doorZ, glassMat }) {
  const frame = std('#9aa5b1', { metalness: 0.6, roughness: 0.35 });
  const mk = (dir) => {
    const p = new THREE.Group();
    const gl = new THREE.Mesh(new THREE.BoxGeometry(2.3, 3.0, 0.03), new THREE.MeshStandardMaterial({ color: '#bfe3ff', transparent: true, opacity: 0.2, roughness: 0.08, metalness: 0.1, depthWrite: false })); gl.position.y = 1.55; p.add(gl);
    for (const [w, h, x, y] of [[2.3, 0.07, 0, 3.05], [2.3, 0.07, 0, 0.05], [0.07, 3.0, -1.15, 1.55], [0.07, 3.0, 1.15, 1.55]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), frame); b.position.set(x, y, 0); p.add(b); }
    const hnd = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.7, 0.04), frame); hnd.position.set(-dir * 1.0, 1.3, 0.06); p.add(hnd);
    p.position.set(dir * 1.2, 0, 0.0); g.add(p); return p;
  };
  const L = mk(-1), R = mk(1); let open = 0;
  const sensor = new THREE.Vector3(doorX, 0, doorZ);
  animated.push({ update: (dt) => { const pl = getPlayer(); const d = pl ? Math.hypot(pl.x - sensor.x, pl.z - sensor.z) : 99; const target = d < 4.6 ? 1 : 0; open += (target - open) * Math.min(1, dt * (target ? 5 : 2.5)); L.position.x = -1.2 - open * 1.05; R.position.x = 1.2 + open * 1.05; } });
}
