import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CATEGORIES, CAT } from '../shared/categories.js';
import { CONFIG } from '../shared/config.js';
import { createSlot, createTag, createProduceBin, textSignTexture, paint } from './productMesh.js';
import { createAvatar, SKINS, SHIRTS, HAIRS } from './avatar.js';
import { createCartModel } from './cart3d.js';
import { buildKassa, buildBakery, buildSlidingDoors } from './details.js';

export const BOUNDS = { minX: -21.2, maxX: 21.2, minZ: -16.3, maxZ: 16.8 };
const W = 44, D = 34;
const Y = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);
const fxM = (x, z, rotY = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(Y, rotY), ONE);
const sub = (M, x, z, rotY = 0) => M.clone().multiply(fxM(x, z, rotY));

class Batch {
  constructor() { this.geos = []; }
  box(M, w, h, d, x, y, z, color) {
    const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); g.applyMatrix4(M); paint(g, color); this.geos.push(g);
  }
  cyl(M, r, h, x, y, z, color, seg = 12) {
    const g = new THREE.CylinderGeometry(r, r, h, seg); g.translate(x, y, z); g.applyMatrix4(M); paint(g, color); this.geos.push(g);
  }
  sphere(M, r, x, y, z, color) {
    const g = new THREE.SphereGeometry(r, 14, 10); g.translate(x, y, z); g.applyMatrix4(M); paint(g, color); this.geos.push(g);
  }
  mesh() {
    const merged = mergeGeometries(this.geos, false);
    this.geos.forEach((g) => g.dispose());
    const m = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.02 }));
    m.castShadow = true; m.receiveShadow = true; return m;
  }
}

const hitMat = new THREE.MeshBasicMaterial({ visible: false });
const glassMat = new THREE.MeshStandardMaterial({ color: '#bfe3ff', transparent: true, opacity: 0.14, roughness: 0.1, metalness: 0.1, depthWrite: false });

function floorTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#eef3f7'; x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#e4ebf1'; x.fillRect(0, 0, 64, 64); x.fillRect(64, 64, 64, 64);
  x.strokeStyle = '#d3dce5'; x.lineWidth = 2; x.strokeRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W / 2, D / 2); t.anisotropy = 8;
  return t;
}

function planeSign(tex, w, h, double = false) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, side: double ? THREE.DoubleSide : THREE.FrontSide }));
  return m;
}

export function buildWorld(products, { brand = CONFIG.brandColor } = {}) {
  const root = new THREE.Group();
  const batch = new Batch();
  const colliders = [];
  const hitboxes = [];
  const kassas = [];
  const animated = []; // {update(dt,t)}
  const walls = [];
  const fridgeDoors = [];
  let lidAnim = null;
  let lastCam = new THREE.Vector3(-14, 1.6, 14);
  const byCat = {};
  for (const p of products) if (p.active !== false) (byCat[p.category] ||= []).push(p);
  const ctx = { root, batch, colliders, hitboxes, byCat };

  /* ---------------- yer ---------------- */
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.2, metalness: 0.0, envMapIntensity: 1.1 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; root.add(floor);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: '#cfdbe6', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.06; root.add(ground);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(400, 10), new THREE.MeshStandardMaterial({ color: '#8b97a5', roughness: 1 }));
  road.rotation.x = -Math.PI / 2; road.position.set(0, -0.05, 28); root.add(road);
  const curb = new THREE.Mesh(new THREE.BoxGeometry(W + 0.8, 0.12, 0.5), new THREE.MeshStandardMaterial({ color: '#b8c3ce' }));
  curb.position.set(0, 0.0, D / 2 + 0.25); root.add(curb);

  /* ---------------- devorlar (kamera orqada bo'lsa shaffoflashadi) ---------------- */
  const wallMat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 });
  const mkWall = (w, h, d, x, y, z, nx, nz) => {
    const g = new THREE.Group(); const mats = [];
    const parts = [[w, h, d, 0, 0, 0, '#f7f1e6'], [nx ? 0.42 : w, 0.9, nz ? 0.42 : d, 0, -h / 2 + 0.45, 0, '#d9d2c3'], [nx ? 0.42 : w, 0.35, nz ? 0.42 : d, 0, h / 2 - 0.17, 0, brand]];
    for (const [pw, ph, pd, px, py, pz, col] of parts) {
      const mt = wallMat(col); mats.push(mt);
      const m = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), mt); m.position.set(px, py, pz); m.receiveShadow = true; g.add(m);
    }
    g.position.set(x, y, z); root.add(g);
    walls.push({ mats, point: new THREE.Vector3(x, 0, z), normal: new THREE.Vector3(nx, 0, nz), alpha: 1 });
    return g;
  };
  mkWall(W + 0.8, 5, 0.4, 0, 2.5, -D / 2 - 0.2, 0, 1);
  mkWall(0.4, 5, D + 0.8, -W / 2 - 0.2, 2.5, 0, 1, 0);
  mkWall(0.4, 5, D + 0.8, W / 2 + 0.2, 2.5, 0, -1, 0);

  // orqa devordagi katta logo
  const logo = planeSign(textSignTexture(CONFIG.storeName.toUpperCase(), brand, '#ffffff', 1024, 200, 'Online 3D supermarket'), 11, 2.15);
  logo.position.set(0, 3.9, -D / 2 + 0.03); root.add(logo);

  /* ---------------- yordamchi: kollider va yozuvlar ---------------- */
  const addCollider = (M, x0, x1, z0, z1, color = '#888', label = '') => {
    const pts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => new THREE.Vector3(x, 0, z).applyMatrix4(M));
    colliders.push({ minX: Math.min(...pts.map((p) => p.x)), maxX: Math.max(...pts.map((p) => p.x)), minZ: Math.min(...pts.map((p) => p.z)), maxZ: Math.max(...pts.map((p) => p.z)), color, label });
  };
  const unitGroup = (M) => { const g = new THREE.Group(); M.decompose(g.position, g.quaternion, g.scale); root.add(g); return g; };
  const sign = (g, cat, x, y, w, h, rotY = 0, double = false) => {
    const c = CAT[cat];
    const s = planeSign(textSignTexture(c.name, c.color, '#ffffff', 640, Math.round(640 * h / w)), w, h, double);
    s.position.set(x, y, 0.05); s.rotation.y = rotY; g.add(s); return s;
  };
  const addHit = (g, prod, w, h, d, x, y, z) => {
    const hb = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hitMat); hb.visible = false; hb.position.set(x, y, z); hb.userData.product = prod; g.add(hb); hitboxes.push(hb); return hb;
  };
  const addTag = (g, prod, x, y, z, tilt = -0.22, w = 0.62) => { const t = createTag(prod, w); t.position.set(x, y, z); t.rotation.x = tilt; g.add(t); };

  /* ---------------- javon bloki (bir tomonlama) ---------------- */
  const LEVELS = [0.34, 0.96, 1.58]; const H = 2.25;
  function shelfUnit(M, { len, cat, depth = 0.62, glass = false, accent = CAT[cat].color, backColor = '#f4f1ea', mode = 'upright' }) {
    const g = unitGroup(M); const list = byCat[cat] || [];
    batch.box(M, len, H, 0.06, 0, H / 2, 0.03, glass ? '#dbe9f3' : backColor);
    batch.box(M, len + 0.1, 0.2, depth, 0, 0.1, depth / 2, '#cfc9bb');
    batch.box(M, len + 0.12, 0.14, depth + 0.05, 0, H + 0.07, depth / 2, accent);
    for (const sx of [-1, 1]) batch.box(M, 0.07, H, depth, sx * (len / 2 + 0.035), H / 2, depth / 2, '#e4dfd3');
    for (const y of LEVELS) {
      batch.box(M, len, 0.04, depth - 0.02, 0, y, depth / 2, '#fbfbfb');
      batch.box(M, len, 0.07, 0.03, 0, y + 0.03, depth - 0.01, accent);
    }
    if (glass) {
      const n = Math.max(1, Math.round(len / 1.5)); const dw = len / n;
      batch.box(M, len, 0.06, 0.06, 0, H - 0.02, depth + 0.07, '#c5d3de'); batch.box(M, len, 0.06, 0.06, 0, 0.14, depth + 0.07, '#c5d3de');
      for (let i = 0; i < n; i++) {
        const pivot = new THREE.Group(); pivot.position.set(-len / 2 + i * dw, 0, depth + 0.07); g.add(pivot);
        const gl = new THREE.Mesh(new THREE.BoxGeometry(dw - 0.03, H - 0.3, 0.025), glassMat); gl.position.set(dw / 2, H / 2 + 0.02, 0); pivot.add(gl);
        const fm = new THREE.MeshStandardMaterial({ color: '#c5d3de', metalness: 0.5, roughness: 0.4 });
        for (const [bw, bh, bx, by] of [[0.04, H - 0.28, 0.02, H / 2 + 0.02], [0.04, H - 0.28, dw - 0.02, H / 2 + 0.02], [dw, 0.04, dw / 2, H - 0.14], [dw, 0.04, dw / 2, 0.16]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.04), fm); b.position.set(bx, by, 0); pivot.add(b); }
        const hd = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.8, 0.05), new THREE.MeshStandardMaterial({ color: '#8a95a1', metalness: 0.7, roughness: 0.3 })); hd.position.set(dw - 0.1, H / 2, 0.05); pivot.add(hd);
        fridgeDoors.push({ pivot, dw, open: 0, center: new THREE.Vector3(dw / 2, H / 2, 0.4), normal: new THREE.Vector3(0, 0, 1), wc: new THREE.Vector3(), wn: new THREE.Vector3() });
      }
    }
    if (list.length) {
      const cols = Math.max(1, Math.floor(len / 1.0)); const sw = len / cols;
      LEVELS.forEach((ly, li) => {
        for (let i = 0; i < cols; i++) {
          const prod = list[(i + li * 3) % list.length];
          const slot = createSlot(prod, sw, mode);
          const x = -len / 2 + sw * (i + 0.5);
          slot.position.set(x, ly + 0.02, depth - 0.09 - slot.userData.depth / 2);
          g.add(slot);
          addTag(g, prod, x, ly - 0.175, depth + 0.012, -0.18);
          addHit(g, prod, sw, 0.58, depth, x, ly + 0.31, depth / 2);
        }
      });
    }
    return g;
  }

  const wallFixture = (cat, x, z, rotY, len, opts = {}) => {
    const M = fxM(x, z, rotY);
    const g = shelfUnit(M, { len, cat, ...opts });
    addCollider(M, -len / 2 - 0.1, len / 2 + 0.1, 0, 0.75, CAT[cat].color, CAT[cat].name);
    // devorga o'rnatilgan katta yozuv
    sign(g, cat, 0, 3.55, Math.min(5.2, len * 0.8), 0.95);
    return g;
  };
  const gondola = (x, z, len, catFront, catBack) => {
    const M = fxM(x, z, 0);
    const g1 = shelfUnit(M, { len, cat: catFront });
    const g2 = shelfUnit(sub(M, 0, 0, Math.PI), { len, cat: catBack });
    addCollider(M, -len / 2 - 0.1, len / 2 + 0.1, -0.75, 0.75, CAT[catFront].color, CAT[catFront].name);
    // osma yozuvlar
    const gs = unitGroup(M);
    const n = len > 12 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const sx = n === 1 ? 0 : (i === 0 ? -len / 4 : len / 4);
      for (const px of [-1.6, 1.6]) batch.box(M, 0.06, 0.9, 0.06, sx + px, H + 0.55, 0, '#c9c3b5');
      sign(gs, catFront, sx, H + 0.95, 3.0, 0.62);
      const back = sign(gs, catBack, sx, H + 0.95, 3.0, 0.62, Math.PI); back.position.z = -0.05;
    }
    return [g1, g2];
  };

  /* ---------------- fixtures ---------------- */
  // Chap devor: ichimliklar muzlatgichlari (+x ga qaragan)
  wallFixture('drinks', -W / 2 + 0.05, 0.5, Math.PI / 2, 18, { glass: true });
  // Orqa devor: dairy muzlatgichlar, bakery javon
  wallFixture('dairy', 2, -D / 2 + 0.05, 0, 14, { glass: true });
  wallFixture('bakery', 15.6, -D / 2 + 0.05, 0, 11.4);
  // O'ng devor
  wallFixture('household', W / 2 - 0.05, 3.5, -Math.PI / 2, 12);
  // Markaziy gondolalar
  gondola(-6, -5.8, 18, 'grocery', 'snacks');
  gondola(-6, 0.4, 18, 'snacks', 'household');

  /* ---------------- go'sht vitrinasi ---------------- */
  {
    const len = 9.2; const M = fxM(-14, -15.4, 0); const g = unitGroup(M); const list = byCat.meat || [];
    batch.box(M, len, 0.95, 1.3, 0, 0.475, 0.65, '#f6f7f8');
    batch.box(M, len + 0.06, 0.06, 1.36, 0, 0.97, 0.65, CAT.meat.color);
    batch.box(M, len, 0.04, 1.2, 0, 0.99, 0.62, '#e9eef2');
    const gl = new THREE.Mesh(new THREE.BoxGeometry(len, 0.42, 1.22), glassMat); gl.position.set(0, 1.22, 0.62); g.add(gl);
    if (list.length) {
      const cols = Math.floor(len / 1.15); const sw = len / cols;
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < cols; i++) {
          const prod = list[(i + row * 4) % list.length];
          const slot = createSlot(prod, sw, 'upright');
          const x = -len / 2 + sw * (i + 0.5); const z = row === 0 ? 0.95 : 0.35;
          slot.position.set(x, 1.0, z); g.add(slot);
          addHit(g, prod, sw, 0.45, 0.55, x, 1.22, z);
          if (row === 0) addTag(g, prod, x, 1.03, 1.36, -1.15, 0.6);
        }
      }
    }
    addCollider(M, -len / 2, len / 2, -0.4, 1.5, CAT.meat.color, CAT.meat.name);
    const gs = unitGroup(M); sign(gs, 'meat', 0, 3.55, 5.2, 0.95); gs.children[0].position.z = -1.55;
    const butcher = createAvatar({ skin: SKINS[1], shirt: '#ffffff', hair: HAIRS[1], style: 'cap', pants: '#3b3b3b' });
    butcher.group.position.set(-14 + 1.6, 0, -15.4 - 0.7); butcher.group.rotation.y = 0; root.add(butcher.group);
    animated.push({ update: (dt, t) => { butcher.wave = Math.sin(t * 0.5) > 0.9 ? 0.2 : butcher.wave; butcher.update(dt, 0); } });
  }

  /* ---------------- meva-sabzavot oroli ---------------- */
  {
    const len = 7.5; const M = fxM(14.8, -8.6, 0); const g = unitGroup(M); const list = byCat.produce || [];
    const nb = Math.floor(len / 1.5); const bw = len / nb;
    for (const [side, rot] of [[0, 0], [1, Math.PI]]) {
      const Ms = sub(M, 0, 0, rot);
      batch.box(Ms, len, 0.5, 1.02, 0, 0.25, 0.51, '#efe7d6');
      batch.box(Ms, len + 0.04, 0.05, 1.06, 0, 0.52, 0.51, CAT.produce.color);
      const sg = unitGroup(Ms);
      for (let i = 0; i < nb; i++) {
        const prod = list.length ? list[(i + side * nb) % list.length] : null; if (!prod) continue;
        const x = -len / 2 + bw * (i + 0.5);
        const bin = createProduceBin(prod, bw - 0.1, 0.92); bin.position.set(x, 0.53, 0.5); sg.add(bin);
        addTag(sg, prod, x, 0.27, 1.025, -0.1, 0.66);
        const hb = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.05, 1.2, 1.0), hitMat); hb.visible = false; hb.position.set(x, 1.0, 0.5); hb.userData.product = prod; sg.add(hb); hitboxes.push(hb);
      }
    }
    for (const sx of [-1, 1]) batch.box(M, 0.07, 2.7, 0.07, sx * (len / 2 + 0.05), 1.35, 0, '#c9c3b5');
    const gs = unitGroup(M);
    sign(gs, 'produce', 0, 2.75, 4.2, 0.85, 0, true);
    addCollider(M, -len / 2 - 0.1, len / 2 + 0.1, -1.1, 1.1, CAT.produce.color, CAT.produce.name);
  }

  /* ---------------- muzlatgich oroli ---------------- */
  {
    const len = 7.0; const M = fxM(14.8, 0.6, 0); const g = unitGroup(M); const list = byCat.frozen || [];
    batch.box(M, len, 0.82, 1.2, 0, 0.41, 0.6, '#f3f6f8');
    batch.box(M, len + 0.05, 0.08, 1.26, 0, 0.86, 0.6, CAT.frozen.color);
    batch.box(M, len - 0.12, 0.02, 1.06, 0, 0.84, 0.6, '#cfe9f5');
    const lidPivot = new THREE.Group(); lidPivot.position.set(0, 1.1, 0.02); g.add(lidPivot); const lid = new THREE.Mesh(new THREE.BoxGeometry(len - 0.06, 0.03, 1.16), glassMat); lid.position.set(0, 0, 0.58); lidPivot.add(lid); lidAnim = { pivot: lidPivot, open: 0, center: new THREE.Vector3(), len };
    if (list.length) {
      const cols = Math.floor(len / 1.15); const sw = len / cols;
      for (let i = 0; i < cols; i++) {
        const prod = list[i % list.length];
        const slot = createSlot(prod, sw, 'flat');
        const x = -len / 2 + sw * (i + 0.5);
        slot.position.set(x, 0.86, 0.6 + slot.userData.rowGap * 0.98); g.add(slot);
        addTag(g, prod, x, 0.43, 1.215, -0.05, 0.6);
        addHit(g, prod, sw, 0.3, 1.1, x, 0.98, 0.6);
      }
    }
    for (const sx of [-1, 1]) batch.box(M, 0.07, 1.9, 0.07, sx * (len / 2 - 0.1), 0.95 + 0.9, -0.05, '#c9c3b5');
    const gs = unitGroup(M); sign(gs, 'frozen', 0, 2.25, 3.4, 0.7); gs.children[0].position.z = -0.1;
    addCollider(M, -len / 2, len / 2, -0.1, 1.3, CAT.frozen.color, CAT.frozen.name);
  }

  /* ---------------- kassalar ---------------- */
  const cashierPos = [];
  for (let i = 0; i < 3; i++) {
    const x = 8.6 + i * 5.4; const z = 11.2; const M = fxM(x, z, 0); const g = unitGroup(M);
    batch.box(M, 3.0, 0.95, 1.1, 0, 0.475, 0, '#f4f4f6');
    batch.box(M, 3.04, 0.07, 1.14, 0, 0.96, 0, brand);
    batch.box(M, 1.9, 0.04, 0.82, -0.5, 1.0, 0, '#2b2f36');
    batch.box(M, 0.6, 0.22, 0.45, 1.0, 1.1, -0.15, '#3b4252');
    batch.box(M, 0.5, 0.32, 0.04, 1.0, 1.36, -0.28, '#0f172a');
    batch.box(M, 0.5, 0.3, 0.3, 1.0, 1.0, 0.45, '#c8cdd4');
    batch.box(M, 0.06, 2.7, 0.06, -1.35, 1.35, 0.3, '#a9b2bd');
    const num = planeSign(textSignTexture(String(i + 1), '#e11d48', '#ffffff', 160, 160), 0.8, 0.8, true); num.position.set(-1.35, 2.95, 0.3); g.add(num);
    const lab = planeSign(textSignTexture('KASSA', brand, '#ffffff', 256, 80), 1.2, 0.38, true); lab.position.set(-1.35, 2.38, 0.3); g.add(lab);
    // to'lov zonasi (polda)
    const zone = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.4), new THREE.MeshBasicMaterial({ color: brand, transparent: true, opacity: 0.22, depthWrite: false }));
    zone.rotation.x = -Math.PI / 2; zone.position.set(0, 0.025, 2.0); g.add(zone);
    const arrow = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.34, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false }));
    arrow.rotation.x = -Math.PI / 2; arrow.position.set(0, 0.03, 2.0); g.add(arrow);
    animated.push({ update: (dt, t) => { zone.material.opacity = 0.18 + Math.sin(t * 2.2 + i) * 0.07; arrow.scale.setScalar(1 + Math.sin(t * 3 + i) * 0.15); } });
    addCollider(M, -1.5, 1.5, -1.5, 0.6, '#9aa5b1', `Kassa ${i + 1}`);
    const cashier = createAvatar({ skin: SKINS[i % 3], shirt: '#e11d48', hair: HAIRS[i % 4], style: i === 1 ? 'long' : 'short', pants: '#222' });
    cashier.group.position.set(x + 0.9, 0, z - 0.95); root.add(cashier.group);
    animated.push({ update: (dt) => cashier.update(dt, 0) });
    buildKassa({ root, g, animated, products, cashier, index: i, brand, onScan: (k) => world.onScan?.(k) });
    kassas.push({ index: i + 1, x, z, zoneX: x, zoneZ: z + 2.0, w: 3.2, d: 2.4, cashier });
    cashierPos.push([x, z]);
  }

  /* ---------------- kirish va bezaklar ---------------- */
  {
    const M = fxM(-14, D / 2 - 0.1, 0); const g = unitGroup(M);
    for (const sx of [-2.4, 2.4]) batch.box(M, 0.25, 3.4, 0.25, sx, 1.7, 0, brand);
    batch.box(M, 5.05, 0.5, 0.3, 0, 3.45, 0, brand);
    const s = planeSign(textSignTexture('KIRISH', '#ffffff', brand, 512, 128, 'Xush kelibsiz!'), 4.2, 1.05); s.position.set(0, 3.45, 0.2); g.add(s);
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.2), new THREE.MeshStandardMaterial({ color: '#3b4252', roughness: 1 })); mat.rotation.x = -Math.PI / 2; mat.position.set(0, 0.02, -1.2); g.add(mat);
    buildSlidingDoors({ g, animated, getPlayer: () => lastCam, doorX: -14, doorZ: D / 2 - 0.1, glassMat });
  }
  // savat to'plami
  {
    const M = fxM(-19.3, 14.6, 0);
    for (let i = 0; i < 5; i++) {
      const c = createCartModel({ withItems: false, accent: brand });
      c.group.position.set(-19.3 + i * 0.12, 0, 14.0 + i * 0.55); c.group.rotation.y = Math.PI / 2; c.group.scale.setScalar(0.95); root.add(c.group);
    }
    addCollider(M, -0.8, 1.2, -1.2, 2.2, '#9aa5b1', 'Savatlar');
  }
  // o'simliklar
  for (const [px, pz] of [[-20.4, 15.4], [20.4, 15.4], [-3, 15.6], [3.5, 15.6]]) {
    const M = fxM(px, pz, 0);
    batch.cyl(M, 0.4, 0.55, 0, 0.275, 0, '#c2623f'); batch.sphere(M, 0.62, 0, 1.15, 0, '#3f9e5a'); batch.sphere(M, 0.42, 0.3, 1.55, 0.1, '#52b06b');
    addCollider(M, -0.45, 0.45, -0.45, 0.45, '#3f9e5a', '');
  }


  /* ---------------- shift, yoritgichlar, vitrina (birinchi shaxs uchun yopiq interyer) ---------------- */
  {
    const ID = new THREE.Matrix4(); const top = new Batch();
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.8, D + 0.8), new THREE.MeshStandardMaterial({ color: '#f4f3ef', roughness: 0.95 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = 5; root.add(ceil);
    for (let z = -14; z <= 14; z += 7) top.box(ID, W, 0.22, 0.35, 0, 4.88, z, '#dcdcd6');
    for (let x = -18; x <= 18; x += 9) top.box(ID, 0.3, 0.2, D, x, 4.9, 0, '#e4e4de');
    const pts = []; for (let x = -18; x <= 18; x += 6) for (let z = -13; z <= 13; z += 6.5) pts.push([x, z]);
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 0.06, 2.6), new THREE.MeshBasicMaterial({ color: '#fff8ec' }), pts.length);
    const m4 = new THREE.Matrix4(); pts.forEach(([x, z], i) => { m4.makeTranslation(x, 4.93, z); inst.setMatrixAt(i, m4); }); root.add(inst);
    // old devor (vitrina) + shisha
    for (const [x0, x1] of [[-22.4, -16.4], [-11.6, 22.4]]) {
      const w = x1 - x0, mid = (x0 + x1) / 2;
      batch.box(ID, w, 1.0, 0.4, mid, 0.5, D / 2 + 0.2, '#d9d2c3'); batch.box(ID, w, 0.8, 0.4, mid, 4.6, D / 2 + 0.2, brand);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.2), glassMat); gl.position.set(mid, 2.6, D / 2 + 0.2); root.add(gl);
    }
    batch.box(ID, 4.8, 0.8, 0.4, -14, 4.6, D / 2 + 0.2, brand);
    for (const x of [-22, -16.4, -11.6, -4, 4, 12, 18.5, 22]) batch.box(ID, 0.5, 5, 0.5, x, 2.5, D / 2 + 0.2, '#e8e4da');
    // tashqi binolar (chuqurlik uchun)
    const cols = ['#c9d6e2', '#e3d5c4', '#d4dccb', '#dcc9d6', '#cfd8dc'];
    for (let i = -9; i <= 9; i++) { const h = 9 + ((i * 37) % 11 + 11) % 11 * 1.4; top.box(ID, 17, h, 10, i * 21, h / 2, 52, cols[(i + 9) % cols.length]); }
    const tm = top.mesh(); tm.castShadow = false; tm.receiveShadow = false; root.add(tm);
  }

  buildBakery({ root, batch, colliders, animated, fxM, unitGroup, x: -7.2, z: -16.9, brand });

  const solid = batch.mesh(); root.add(solid);

  /* ---------------- yoritgichlar ---------------- */
  root.add(new THREE.HemisphereLight('#ffffff', '#b9c4cf', 0.9));
  const sun = new THREE.DirectionalLight('#fff6e8', 1.25);
  sun.position.set(-16, 30, 22); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 26; sc.bottom = -26; sc.near = 5; sc.far = 90; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  root.add(sun, sun.target);

  /* ---------------- NPC xaridorlar ---------------- */
  const N = { a: [-18, -11], b: [6.8, -11], c: [19.4, -11], d: [-18, -2.9], e: [6.8, -2.9], f: [-18, 6], g: [6.8, 6], h: [19.4, 6] };
  const edges = { a: ['b', 'd'], b: ['a', 'c', 'e'], c: ['b', 'h'], d: ['a', 'e', 'f'], e: ['b', 'd', 'g'], f: ['d', 'g'], g: ['e', 'f', 'h'], h: ['c', 'g'] };
  const npcs = [];
  const keys = Object.keys(N);
  // yo'l topish grafi (avto-yurish uchun): NPC tugunlari + old tomondagi yo'lak
  const PN = { ...N, q1: [-18, 13.4], q2: [5.2, 13.4], q3: [11.3, 13.4], q4: [16.7, 13.4], q5: [20.2, 13.4], q0: [-14, 13.4] };
  const PE = { a: ['b', 'd'], b: ['a', 'c', 'e'], c: ['b', 'h'], d: ['a', 'e', 'f'], e: ['b', 'd', 'g'], f: ['d', 'g', 'q1'], g: ['e', 'f', 'h', 'q2'], h: ['c', 'g', 'q5'], q1: ['f', 'q0'], q0: ['q1', 'q2'], q2: ['q0', 'g', 'q3'], q3: ['q2', 'q4'], q4: ['q3', 'q5'], q5: ['q4', 'h'] };
  const findPath = (from, to) => {
    const nearest = (x, z) => Object.keys(PN).reduce((b, k) => (Math.hypot(PN[k][0] - x, PN[k][1] - z) < Math.hypot(PN[b][0] - x, PN[b][1] - z) ? k : b));
    const a = nearest(from.x, from.z); const b = nearest(to.x, to.z);
    const prev = { [a]: null }; const q = [a];
    while (q.length) { const c = q.shift(); if (c === b) break; for (const n of PE[c]) if (!(n in prev)) { prev[n] = c; q.push(n); } }
    const nodes = []; for (let c = b; c; c = prev[c]) nodes.unshift(c);
    const pts = nodes.map((k) => ({ x: PN[k][0], z: PN[k][1] }));
    // keraksiz birinchi tugunni olib tashlash (odam allaqachon shu yo'nalishda)
    if (pts.length > 1) {
      const d0 = Math.hypot(pts[0].x - from.x, pts[0].z - from.z); const d01 = Math.hypot(pts[1].x - pts[0].x, pts[1].z - pts[0].z); const d1 = Math.hypot(pts[1].x - from.x, pts[1].z - from.z);
      if (d1 < d0 + d01 * 0.5 && d1 < d0) pts.shift();
    }
    pts.push({ x: to.x, z: to.z }); return pts;
  };
  for (let i = 0; i < 5; i++) {
    const av = createAvatar({ skin: SKINS[i % SKINS.length], shirt: SHIRTS[(i * 3 + 1) % SHIRTS.length], hair: HAIRS[i % HAIRS.length], style: ['short', 'long', 'cap', 'short', 'long'][i], pants: ['#2f3a56', '#4b5563', '#1f2937', '#3f3f46', '#334155'][i] });
    av.pushing = true;
    const holder = new THREE.Group(); holder.add(av.group);
    const cart = createCartModel({ accent: '#2563eb', withItems: false }); cart.group.position.set(0, 0, 1.15); holder.add(cart.group);
    const start = keys[(i * 2) % keys.length]; holder.position.set(N[start][0], 0, N[start][1]);
    root.add(holder);
    npcs.push({ holder, av, at: start, to: null, wait: Math.random() * 3, speed: 1.3 + Math.random() * 0.4 });
  }
  animated.push({
    update: (dt) => {
      for (const n of npcs) {
        if (n.wait > 0) { n.wait -= dt; n.av.update(dt, 0); continue; }
        if (!n.to) { const opts = edges[n.at]; n.to = opts[Math.floor(Math.random() * opts.length)]; }
        const tx = N[n.to][0], tz = N[n.to][1]; const dx = tx - n.holder.position.x, dz = tz - n.holder.position.z; const dist = Math.hypot(dx, dz);
        if (dist < 0.15) { n.at = n.to; n.to = null; n.wait = 1.5 + Math.random() * 4; continue; }
        n.holder.position.x += (dx / dist) * n.speed * dt; n.holder.position.z += (dz / dist) * n.speed * dt;
        const target = Math.atan2(dx, dz); let da = target - n.holder.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); n.holder.rotation.y += da * Math.min(1, dt * 4);
        n.av.update(dt, n.speed * 1.6);
      }
    },
  });

  /* ---------------- statik obyektlar uchun matritsani qotirish ---------------- */
  root.updateMatrixWorld(true);

  let time = 0; const tmpV = new THREE.Vector3();
  for (const d of fridgeDoors) { d.pivot.localToWorld(d.wc.copy(d.center)); d.wn.copy(d.normal).transformDirection(d.pivot.matrixWorld); }
  if (lidAnim) lidAnim.pivot.getWorldPosition(lidAnim.center).add(new THREE.Vector3(0, 0, 0.6));
  const world = {
    group: root, solid, colliders, hitboxes, kassas, bounds: BOUNDS, size: { W, D }, npcs,
    update(dt, camPos) {
      time += dt; lastCam.copy(camPos);
      for (const a of animated) a.update(dt, time);
      for (const d of fridgeDoors) {
        const v = tmpV.subVectors(camPos, d.wc); const front = v.dot(d.wn); const side = Math.hypot(v.x - d.wn.x * front, v.z - d.wn.z * front);
        const tgt = front > 0.2 && front < 2.4 && side < 1.5 ? 1 : 0; d.open += (tgt - d.open) * Math.min(1, dt * (tgt ? 6 : 3)); d.pivot.rotation.y = -d.open * 1.5;
      }
      if (lidAnim) { const v = tmpV.subVectors(camPos, lidAnim.center); const tgt = Math.abs(v.x) < lidAnim.len / 2 && v.z > -0.5 && v.z < 3.2 && Math.abs(v.y) < 3 ? 1 : 0; lidAnim.open += (tgt - lidAnim.open) * Math.min(1, dt * 4); lidAnim.pivot.rotation.x = -lidAnim.open * 1.2; }
      for (const w of walls) {
        const out = camPos.clone().sub(w.point).dot(w.normal) < -0.3;
        const target = out ? 0.07 : 1; w.alpha += (target - w.alpha) * Math.min(1, dt * 6);
        for (const m of w.mats) { m.opacity = w.alpha; m.depthWrite = w.alpha > 0.6; }
      }
    },
    /** mahsulotning dunyodagi joyi (beacon/qidiruv uchun) */
    locate(productId) {
      const hits = hitboxes.filter((h) => h.userData.product.id === productId);
      if (!hits.length) return null;
      const h = hits[Math.floor(hits.length / 2)]; return h.getWorldPosition(new THREE.Vector3());
    },
    findPath,
    /** mahsulot oldida turish nuqtasi */
    approach(productId, catId) {
      const hits = hitboxes.filter((h) => (productId ? h.userData.product.id === productId : h.userData.product.category === catId));
      if (!hits.length) return null;
      const h = hits[Math.floor(hits.length / 2)]; const p = h.getWorldPosition(new THREE.Vector3()); const f = h.parent.getWorldDirection(new THREE.Vector3()); f.y = 0; f.normalize();
      return { x: p.x + f.x * 2.3, z: p.z + f.z * 2.3 };
    },
    categoryPosition(catId) {
      const hits = hitboxes.filter((h) => h.userData.product.category === catId);
      if (!hits.length) return null;
      const v = new THREE.Vector3(); hits.forEach((h) => v.add(h.getWorldPosition(new THREE.Vector3()))); return v.multiplyScalar(1 / hits.length);
    },
    dispose() {
      root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      root.parent?.remove(root);
    },
  };
  return world;
}
