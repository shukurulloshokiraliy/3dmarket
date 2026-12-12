import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CAT } from '../shared/categories.js';
import { money } from '../shared/format.js';

export const PRODUCT_SCALE = 1.4;
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

/* ------------------------------------------------------------------ textures */
const texCache = new Map();
const cacheKey = (kind, p) => `${kind}|${p.id}|${p.name}|${p.price}|${p.color}|${p.emoji}|${p.stock > 0}`;

function lum(hex) {
  const c = new THREE.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}
function shade(hex, d) {
  const c = new THREE.Color(hex);
  const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.min(0.92, Math.max(0.08, hsl.l + d)));
  return '#' + c.getHexString();
}
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function wrap(ctx, text, maxW, maxLines) {
  const words = text.split(' '); const lines = []; let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines);
}
function toTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.needsUpdate = true;
  return t;
}

/** Mahsulot yorlig'i (qadoqdagi etiketka): emoji + nom + narx */
export function labelTexture(p) {
  const k = cacheKey('label', p);
  if (texCache.has(k)) return texCache.get(k);
  const w = 256, h = 352;
  const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2;
  const ctx = c.getContext('2d'); ctx.scale(2, 2);
  const base = p.color || '#888888';
  const dark = lum(base) < 0.5;
  const fg = dark ? '#ffffff' : '#1c1c1c';
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, shade(base, 0.1)); g.addColorStop(1, shade(base, -0.14));
  rr(ctx, 2, 2, w - 4, h - 4, 26); ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.stroke();
  // kategoriya lentasi
  const cat = CAT[p.category];
  rr(ctx, 16, 16, w - 32, 38, 14); ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fill();
  ctx.fillStyle = cat ? cat.color : '#333'; ctx.font = 'bold 22px system-ui,Arial,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText((cat ? cat.name : '').toUpperCase(), w / 2, 36);
  // emoji
  ctx.font = `104px ${EMOJI_FONT}`; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#000'; ctx.fillText(p.emoji || '🛒', w / 2, 172);
  // nom
  ctx.fillStyle = fg; ctx.font = 'bold 31px system-ui,Arial,sans-serif'; ctx.textBaseline = 'middle';
  const lines = wrap(ctx, p.name, w - 36, 3);
  const y0 = 212 + (3 - lines.length) * 15;
  lines.forEach((l, i) => ctx.fillText(l, w / 2, y0 + i * 36));
  // narx
  rr(ctx, 22, h - 72, w - 44, 52, 26); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.fillStyle = '#d00000'; ctx.font = 'bold 30px system-ui,Arial,sans-serif';
  ctx.fillText(Math.round(p.price).toLocaleString('en').replace(/,/g, ' '), w / 2, h - 45);
  if (!(p.stock > 0)) {
    ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(-0.5);
    ctx.fillStyle = 'rgba(20,20,20,.82)'; ctx.fillRect(-w, -34, w * 2, 68);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 40px system-ui,Arial,sans-serif'; ctx.fillText('TUGAGAN', 0, 2); ctx.restore();
  }
  const t = toTexture(c); texCache.set(k, t); return t;
}

/** Javon chetidagi narx yorlig'i */
export function tagTexture(p) {
  const k = cacheKey('tag', p);
  if (texCache.has(k)) return texCache.get(k);
  const w = 320, h = 140;
  const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2;
  const ctx = c.getContext('2d'); ctx.scale(2, 2);
  rr(ctx, 2, 2, w - 4, h - 4, 14); ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#dddddd'; ctx.stroke();
  const cat = CAT[p.category];
  ctx.fillStyle = cat ? cat.color : '#444'; ctx.fillRect(2, 2, w - 4, 12);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#222';
  ctx.font = 'bold 25px system-ui,Arial,sans-serif';
  const lines = wrap(ctx, p.name, w - 28, 1);
  let nm = lines[0] || '';
  while (ctx.measureText(nm).width > w - 28 && nm.length > 3) nm = nm.slice(0, -2);
  ctx.fillText(nm + (nm !== p.name ? '…' : ''), 14, 40);
  ctx.fillStyle = p.stock > 0 ? '#c00000' : '#888'; ctx.font = 'bold 46px system-ui,Arial,sans-serif';
  ctx.fillText(p.stock > 0 ? Math.round(p.price).toLocaleString('en').replace(/,/g, ' ') : 'Tugagan', 14, 92);
  ctx.fillStyle = '#666'; ctx.font = '22px system-ui,Arial,sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(`so'm / ${p.unit || 'dona'}`, w - 14, 118);
  const t = toTexture(c); texCache.set(k, t); return t;
}

export function textSignTexture(text, bg, fg = '#fff', w = 512, h = 128, sub = '') {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(0, h - 10, w, 10);
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let size = Math.floor(h * 0.52);
  ctx.font = `800 ${size}px system-ui,Arial,sans-serif`;
  while (ctx.measureText(text).width > w - 40 && size > 14) { size -= 2; ctx.font = `800 ${size}px system-ui,Arial,sans-serif`; }
  ctx.fillText(text, w / 2, sub ? h * 0.42 : h / 2);
  if (sub) { ctx.font = `600 ${Math.floor(h * 0.2)}px system-ui,Arial,sans-serif`; ctx.globalAlpha = 0.85; ctx.fillText(sub, w / 2, h * 0.8); }
  return toTexture(c);
}



/* ----------------------------------------------------------------- materials */
export const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.04 });
const labelMats = new Map();
export function labelMaterial(p) {
  const k = cacheKey('lm', p);
  if (!labelMats.has(k)) labelMats.set(k, new THREE.MeshStandardMaterial({ map: labelTexture(p), roughness: 0.38, alphaTest: 0.5 }));
  return labelMats.get(k);
}
const tagMats = new Map();
export function tagMaterial(p) {
  const k = cacheKey('tm', p);
  if (!tagMats.has(k)) tagMats.set(k, new THREE.MeshBasicMaterial({ map: tagTexture(p), transparent: false }));
  return tagMats.get(k);
}

/* ------------------------------------------------------------------ geometry */
export function paint(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
const box = (w, h, d, x, y, z, color) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
const cyl = (rt, rb, h, x, y, z, color, seg = 14) => paint(new THREE.CylinderGeometry(rt, rb, h, seg).translate(x, y, z), color);
const labelPlane = (w, y, z, tilt = 0) => {
  const h = w * (352 / 256);
  const g = new THREE.PlaneGeometry(w, h);
  if (tilt) g.rotateX(tilt);
  return g.translate(0, y, z);
};
const curvedLabel = (r, arcW, y) => { const h = arcW * (352 / 256); const th = arcW / r; return new THREE.CylinderGeometry(r, r, h, 24, 1, true, -th / 2, th).translate(0, y, 0); };
const mix = (hex, other, t) => '#' + new THREE.Color(hex).lerp(new THREE.Color(other), t).getHexString();

/** Bitta nusxa. Old tomoni +Z, pastki markazi y=0. */
function singleParts(p) {
  const col = p.color || '#888';
  const body = []; let label; let w, h, d;
  switch (p.shape) {
    case 'bottle': {
      const big = 1;
      body.push(cyl(0.062 * big, 0.062 * big, 0.24 * big, 0, 0.12 * big, 0, mix(col, '#ffffff', 0.35)));
      body.push(cyl(0.03, 0.062 * big, 0.07, 0, 0.275 * big, 0, mix(col, '#ffffff', 0.35)));
      body.push(cyl(0.03, 0.03, 0.05, 0, 0.335 * big, 0, mix(col, '#ffffff', 0.4)));
      body.push(cyl(0.036, 0.036, 0.035, 0, 0.375 * big, 0, '#f4f4f4'));
      label = curvedLabel(0.064 * big, 0.118 * big, 0.135 * big);
      w = 0.14 * big; h = 0.4 * big; d = 0.14 * big; break;
    }
    case 'can': {
      body.push(cyl(0.045, 0.045, 0.14, 0, 0.07, 0, '#c9ced6'));
      body.push(cyl(0.04, 0.045, 0.012, 0, 0.146, 0, '#9aa1ab'));
      label = curvedLabel(0.0465, 0.082, 0.075);
      w = 0.1; h = 0.155; d = 0.1; break;
    }
    case 'carton': {
      body.push(box(0.1, 0.22, 0.07, 0, 0.11, 0, mix(col, '#ffffff', 0.6)));
      body.push(box(0.1, 0.05, 0.07, 0, 0.245, 0, mix(col, '#ffffff', 0.7)));
      body.push(box(0.1, 0.02, 0.02, 0, 0.28, 0, mix(col, '#ffffff', 0.5)));
      label = labelPlane(0.092, 0.115, 0.0355);
      w = 0.11; h = 0.29; d = 0.08; break;
    }
    case 'jar': {
      body.push(cyl(0.05, 0.05, 0.11, 0, 0.055, 0, mix(col, '#ffffff', 0.5)));
      body.push(cyl(0.053, 0.053, 0.025, 0, 0.123, 0, '#2b2b2b'));
      label = curvedLabel(0.0505, 0.078, 0.06);
      w = 0.11; h = 0.14; d = 0.11; break;
    }
    case 'tub': {
      body.push(cyl(0.066, 0.056, 0.12, 0, 0.06, 0, mix(col, '#ffffff', 0.6)));
      body.push(cyl(0.07, 0.07, 0.018, 0, 0.129, 0, '#ffffff'));
      label = curvedLabel(0.0625, 0.082, 0.062);
      w = 0.14; h = 0.14; d = 0.14; break;
    }
    case 'bag': {
      body.push(box(0.2, 0.3, 0.05, 0, 0.15, 0, mix(col, '#ffffff', 0.55)));
      body.push(box(0.2, 0.025, 0.06, 0, 0.3, 0, mix(col, '#000000', 0.2)));
      label = labelPlane(0.17, 0.155, 0.0255);
      w = 0.21; h = 0.33; d = 0.06; break;
    }
    case 'tray': {
      body.push(box(0.34, 0.03, 0.24, 0, 0.015, 0, '#f2f2f2'));
      body.push(box(0.3, 0.045, 0.2, 0, 0.05, 0, col));
      body.push(box(0.32, 0.012, 0.22, 0, 0.078, 0, '#e6f2ff'));
      label = labelPlane(0.15, 0.17, -0.02, -0.18);
      w = 0.35; h = 0.3; d = 0.25; break;
    }
    case 'loaf': {
      const g = paint(new THREE.SphereGeometry(1, 14, 10).scale(0.15, 0.075, 0.08).translate(0, 0.075, 0), col);
      body.push(g);
      body.push(box(0.34, 0.01, 0.2, 0, 0.005, 0, '#e8d3a8'));
      label = labelPlane(0.13, 0.12, 0.11, -0.25);
      w = 0.34; h = 0.24; d = 0.22; break;
    }
    case 'box':
    default: {
      body.push(box(0.2, 0.28, 0.07, 0, 0.14, 0, mix(col, '#ffffff', 0.45)));
      label = labelPlane(0.185, 0.14, 0.0355);
      w = 0.21; h = 0.29; d = 0.08;
    }
  }
  return { body, label, w, h, d };
}

/** Bir nechta nusxadan iborat to'plam; body+label alohida merge qilingan (2 draw call) */
function packCopies(p, count, spacing, rows = 1, rowGap = 0, flat = false) {
  const bodies = []; const labels = [];
  const base = singleParts(p);
  const m = new THREE.Matrix4(); const q = new THREE.Quaternion();
  if (flat) q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  const s = new THREE.Vector3(PRODUCT_SCALE, PRODUCT_SCALE, PRODUCT_SCALE);
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * spacing;
      const z = -r * rowGap;
      const pos = flat ? new THREE.Vector3(x, 0, z + rowGap * 0) : new THREE.Vector3(x, 0, z);
      m.compose(pos, q, s);
      base.body.forEach((g) => bodies.push(g.clone().applyMatrix4(m)));
      labels.push(base.label.clone().applyMatrix4(m));
    }
  }
  const bodyGeo = mergeGeometries(bodies, false);
  const labelGeo = mergeGeometries(labels, false);
  bodies.forEach((g) => g.dispose()); labels.forEach((g) => g.dispose());
  base.body.forEach((g) => g.dispose()); base.label.dispose();
  return { bodyGeo, labelGeo, dims: base };
}

/**
 * Javon uyasi (slot): bir xil mahsulotning bir nechta nusxasi.
 * mode: 'upright' | 'flat'
 */
export function createSlot(p, slotW, mode = 'upright') {
  const g = new THREE.Group();
  const base = singleParts(p); const w = base.w * PRODUCT_SCALE; const dd = base.d * PRODUCT_SCALE;
  base.body.forEach((x) => x.dispose()); base.label.dispose();
  let count; let rows = 1; let rowGap = 0;
  if (mode === 'flat') {
    const fw = base.w * PRODUCT_SCALE; const fh = base.h * PRODUCT_SCALE;
    count = Math.max(1, Math.floor((slotW - 0.04) / fw)); rows = 2; rowGap = fh * 1.04;
  } else {
    count = Math.max(1, Math.floor((slotW - 0.04) / w));
  }
  const spacing = slotW / count;
  const { bodyGeo, labelGeo } = packCopies(p, count, spacing, rows, rowGap, mode === 'flat');
  const bm = new THREE.Mesh(bodyGeo, bodyMat); const lm = new THREE.Mesh(labelGeo, labelMaterial(p));
  g.add(bm, lm);
  const height = base.h * PRODUCT_SCALE;
  g.userData = { height, depth: dd, dims: base, rowGap, width: w };
  return g;
}

/** Narx yorlig'i mesh (shelf lip uchun) */
export function createTag(p, w = 0.66) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * (140 / 320)), tagMaterial(p));
  return m;
}

/** Bitta mahsulot (savat ichi / uchib ketish animatsiyasi uchun) */
export function createSingleProduct(p, scale = 1) {
  const pp = p.shape === 'fruit' ? { ...p, shape: 'bag' } : p;
  const { bodyGeo, labelGeo } = packCopies(pp, 1, 1, 1, 0, false);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(bodyGeo, bodyMat), new THREE.Mesh(labelGeo, labelMaterial(pp)));
  g.scale.setScalar(scale / PRODUCT_SCALE * PRODUCT_SCALE);
  return g;
}

/** Meva-sabzavot savati: yog'och quti + ustma-ust meva sharlar */
export function createProduceBin(p, w = 1.4, d = 0.95) {
  const g = new THREE.Group();
  const geos = [];
  const wood = '#b98b55'; const dark = '#8a6234';
  geos.push(box(w, 0.06, d, 0, 0.03, 0, dark));
  geos.push(box(w, 0.3, 0.05, 0, 0.18, d / 2 - 0.025, wood));       // old
  geos.push(box(w, 0.42, 0.05, 0, 0.24, -d / 2 + 0.025, wood));     // orqa
  geos.push(box(0.05, 0.36, d, -w / 2 + 0.025, 0.2, 0, wood));
  geos.push(box(0.05, 0.36, d, w / 2 - 0.025, 0.2, 0, wood));
  const fruits = []; const col = new THREE.Color(p.color || '#e63946');
  const kind = p.kind || 'round';
  const rnd = mulberry(hash(p.id));
  const nx = kind === 'small' ? 11 : 7; const nz = kind === 'small' ? 7 : 4;
  const r = kind === 'small' ? 0.062 : kind === 'long' ? 0.055 : 0.1;
  for (let layer = 0; layer < 2; layer++) {
    for (let ix = 0; ix < nx; ix++) {
      for (let iz = 0; iz < nz; iz++) {
        const x = (ix - (nx - 1) / 2) * ((w - 0.2) / (nx - 1)) + (rnd() - 0.5) * 0.05;
        const z = (iz - (nz - 1) / 2) * ((d - 0.25) / (nz - 1)) + (rnd() - 0.5) * 0.05;
        const y = 0.2 + layer * r * 1.5 + (1 - Math.abs(z) / (d / 2)) * 0.05;
        let geo;
        if (kind === 'long') geo = new THREE.CapsuleGeometry(r, 0.2, 4, 8).rotateZ(Math.PI / 2 + (rnd() - 0.5) * 0.5);
        else geo = new THREE.SphereGeometry(r * (0.92 + rnd() * 0.16), 10, 8);
        geo.translate(x, y, z);
        const c = col.clone().offsetHSL((rnd() - 0.5) * 0.02, 0, (rnd() - 0.5) * 0.1);
        paint(geo, '#' + c.getHexString());
        fruits.push(geo);
      }
    }
  }
  const body = mergeGeometries([...geos, ...fruits], false);
  geos.concat(fruits).forEach((x) => x.dispose());
  g.add(new THREE.Mesh(body, bodyMat));
  // tik etiketka (orqada, biroz egilgan)
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46 * 352 / 256), labelMaterial(p));
  lab.position.set(0, 0.86, -d / 2 + 0.02); lab.rotation.x = -0.18;
  g.add(lab);
  g.userData = { height: 1.2, depth: d };
  return g;
}

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function resetCaches() {
  texCache.forEach((t) => t.dispose()); texCache.clear();
  labelMats.forEach((m) => m.dispose()); labelMats.clear();
  tagMats.forEach((m) => m.dispose()); tagMats.clear();
}
