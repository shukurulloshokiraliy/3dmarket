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



/* ----------------------------------------------------------------- atlas (draw call kamaytirish) */
class Atlas {
  constructor(cw, ch, cols, rows, pad) {
    this.cw = cw; this.ch = ch; this.cols = cols; this.rows = rows; this.pad = pad; this.W = cw * cols; this.H = ch * rows; this.map = new Map(); this.next = 0;
    this.canvas = document.createElement('canvas'); this.canvas.width = this.W; this.canvas.height = this.H; this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
  }
  cell(key, src) {
    let c = this.map.get(key);
    if (!c) {
      if (this.next >= this.cols * this.rows) return null;
      const i = this.next++; const cx = (i % this.cols) * this.cw; const cy = Math.floor(i / this.cols) * this.ch; const q = this.pad;
      this.ctx.drawImage(src, cx + q, cy + q, this.cw - q * 2, this.ch - q * 2); this.tex.needsUpdate = true;
      c = { u0: (cx + q) / this.W, u1: (cx + this.cw - q) / this.W, v0: 1 - (cy + this.ch - q) / this.H, v1: 1 - (cy + q) / this.H }; this.map.set(key, c);
    }
    return c;
  }
  remap(geo, c) {
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, c.u0 + uv.getX(i) * (c.u1 - c.u0), c.v0 + uv.getY(i) * (c.v1 - c.v0));
    uv.needsUpdate = true; return geo;
  }
  dispose() { this.tex.dispose(); this.map.clear(); this.next = 0; this.ctx.clearRect(0, 0, this.W, this.H); }
}
const labelAtlas = new Atlas(224, 308, 8, 13, 3);
const tagAtlas = new Atlas(256, 112, 8, 18, 2);
const atlasLabelMat = new THREE.MeshStandardMaterial({ map: labelAtlas.tex, roughness: 0.38, alphaTest: 0.5 });
const atlasTagMat = new THREE.MeshBasicMaterial({ map: tagAtlas.tex });
/** Etiketka geometriyasini atlas katagiga moslab, umumiy materialni qaytaradi (to'lsa - alohida material) */
function atlasLabel(geo, p) {
  const c = labelAtlas.cell(cacheKey('lm', p), labelTexture(p).image);
  if (!c) return labelMaterialSolo(p); labelAtlas.remap(geo, c); return atlasLabelMat;
}

/* ----------------------------------------------------------------- materials */
export const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.04 });
const labelMats = new Map();
function labelMaterialSolo(p) {
  const k = cacheKey('lm', p);
  if (!labelMats.has(k)) labelMats.set(k, new THREE.MeshStandardMaterial({ map: labelTexture(p), roughness: 0.38, alphaTest: 0.5 }));
  return labelMats.get(k);
}
const tagMats = new Map();
function tagMaterialSolo(p) {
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
const cyl = (rt, rb, h, x, y, z, color, seg = 10) => paint(new THREE.CylinderGeometry(rt, rb, h, seg).translate(x, y, z), color);
const labelPlane = (w, y, z, tilt = 0) => {
  const h = w * (352 / 256);
  const g = new THREE.PlaneGeometry(w, h);
  if (tilt) g.rotateX(tilt);
  return g.translate(0, y, z);
};
const curvedLabel = (r, arcW, y) => { const h = arcW * (352 / 256); const th = arcW / r; return new THREE.CylinderGeometry(r, r, h, 10, 1, true, -th / 2, th).translate(0, y, 0); };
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
      const g = paint(new THREE.SphereGeometry(1, 9, 6).scale(0.15, 0.075, 0.08).translate(0, 0.075, 0), col);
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
  const bm = new THREE.Mesh(bodyGeo, bodyMat); const lm = new THREE.Mesh(labelGeo, atlasLabel(labelGeo, p));
  bm.userData.merge = lm.userData.merge = true; g.add(bm, lm);
  const height = base.h * PRODUCT_SCALE;
  g.userData = { height, depth: dd, dims: base, rowGap, width: w };
  return g;
}

/** Narx yorlig'i mesh (shelf lip uchun) */
export function createTag(p, w = 0.66) {
  const tg = new THREE.PlaneGeometry(w, w * (140 / 320)); const tc = tagAtlas.cell(cacheKey('tm', p), tagTexture(p).image); if (tc) tagAtlas.remap(tg, tc); const m = new THREE.Mesh(tg, tc ? atlasTagMat : tagMaterialSolo(p)); m.userData.merge = true;
  return m;
}

/** Bitta mahsulot (savat ichi / uchib ketish animatsiyasi uchun) */
export function createSingleProduct(p, scale = 1) {
  if (p.shape === 'fruit') { const h = produceHandful(p); h.scale.multiplyScalar(scale); return h; }
  const pp = p.shape === 'fruit' ? { ...p, shape: 'bag' } : p;
  const { bodyGeo, labelGeo } = packCopies(pp, 1, 1, 1, 0, false);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(bodyGeo, bodyMat), new THREE.Mesh(labelGeo, atlasLabel(labelGeo, pp)));
  g.scale.setScalar(scale / PRODUCT_SCALE * PRODUCT_SCALE);
  return g;
}

/* ---------------------------------------------------------------- meva-sabzavot modellari */
const lathe = (pts, seg, color, x = 0, y = 0, z = 0) => paint(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg).translate(x, y, z), color);
const jit = (c, rnd, a = 0.05) => { const k = new THREE.Color(c); k.offsetHSL((rnd() - 0.5) * 0.02, (rnd() - 0.5) * 0.08, (rnd() - 0.5) * a * 2); return '#' + k.getHexString(); };
const tx = (g, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s)); return g.applyMatrix4(m); };

/** Bitta meva/sabzavot: [{geos}, radius]. Pastki nuqta y=0. */
function produceItem(name, col, rnd, lo = false) {
  const n = name.toLowerCase(); const g = []; let fr = 0.07; const seg = 7;
  if (lo) {
    const long = /banan|bodring|sabzi/.test(n); const rr0 = n.includes('olma') ? 0.075 : n.includes('apelsin') ? 0.082 : n.includes('limon') || n.includes('piyoz') || n.includes('kartoshka') || n.includes('pomidor') ? 0.065 : n.includes('uzum') ? 0.07 : 0.05;
    if (long) g.push(tx(paint(new THREE.CapsuleGeometry(0.03, 0.2, 1, 4), jit(col, rnd)), 0, 0.03, 0, 0, 0, Math.PI / 2));
    else g.push(paint(new THREE.SphereGeometry(rr0, 5, 3).translate(0, rr0, 0), jit(col, rnd)));
    return { geos: g, fr: long ? 0.05 : rr0 };
  }
  const green = '#4f8f2b'; const brown = '#6b4a2a';
  if (n.includes('olma')) {
    const r = 0.075; fr = r;
    g.push(lathe([[0, 0.0], [0.5, 0.02], [0.9, 0.28], [1, 0.62], [0.88, 1.0], [0.5, 1.2], [0.16, 1.12], [0, 1.0]].map(([a, b]) => [a * r, b * r * 1.0]), seg, jit(col, rnd)));
    if (!lo) { g.push(tx(paint(new THREE.CylinderGeometry(0.004, 0.004, 0.03, 4), brown), 0, r * 1.15, 0)); g.push(tx(paint(new THREE.SphereGeometry(0.014, 5, 3).scale(1.6, 0.3, 0.8), green), 0.014, r * 1.2, 0, 0, 0, 0.4)); }
  } else if (n.includes('apelsin')) {
    const r = 0.082; fr = r; g.push(paint(new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2)).scale(1, 0.92, 1).translate(0, r * 0.92, 0), jit(col, rnd)));
    if (!lo) g.push(tx(paint(new THREE.SphereGeometry(0.012, 4, 3), green), 0, r * 1.84, 0));
  } else if (n.includes('limon')) {
    const r = 0.06; fr = r; g.push(paint(new THREE.SphereGeometry(r, seg, 6).scale(1.35, 1, 1).translate(0, r, 0), jit(col, rnd)));
    if (!lo) { g.push(tx(paint(new THREE.SphereGeometry(0.014, 4, 3), '#d9c200'), r * 1.35, r, 0)); g.push(tx(paint(new THREE.SphereGeometry(0.014, 4, 3), '#d9c200'), -r * 1.35, r, 0)); }
  } else if (n.includes('pomidor')) {
    const r = 0.07; fr = r; g.push(paint(new THREE.SphereGeometry(r, seg, 6).scale(1.05, 0.82, 1.05).translate(0, r * 0.82, 0), jit(col, rnd)));
    if (!lo) g.push(tx(paint(new THREE.ConeGeometry(0.03, 0.018, 5), green), 0, r * 1.62, 0));
  } else if (n.includes('banan')) {
    fr = 0.12;
    for (let i = 0; i < 5; i++) {
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05 + i * 0.002, 0.07, 0), new THREE.Vector3(0.04, 0.16, 0.0), new THREE.Vector3(-0.03, 0.21, 0)]);
      const t = new THREE.TubeGeometry(curve, 6, 0.024, 5, false);
      g.push(tx(paint(t, jit(col, rnd, 0.03)), (i - 2) * 0.022, 0.02 + i * 0.002, (i - 2) * 0.03, 0, (i - 2) * 0.22, 1.3));
      g.push(tx(paint(new THREE.SphereGeometry(0.012, 4, 3), brown), (i - 2) * 0.022 - 0.0, 0.0, (i - 2) * 0.03));
    }
  } else if (n.includes('bodring')) {
    fr = 0.05; g.push(tx(paint(new THREE.CapsuleGeometry(0.028, 0.2, 3, 7), jit(col, rnd)), 0, 0.03, 0, 0, 0, Math.PI / 2 + (rnd() - 0.5) * 0.3));
  } else if (n.includes('sabzi')) {
    fr = 0.05; g.push(tx(paint(new THREE.ConeGeometry(0.028, 0.24, 7), jit(col, rnd)), 0, 0.03, 0, 0, 0, Math.PI / 2 + (rnd() - 0.5) * 0.3));
    if (!lo) g.push(tx(paint(new THREE.ConeGeometry(0.018, 0.05, 4), green), -0.13, 0.03, 0, 0, 0, Math.PI / 2));
  } else if (n.includes('kartoshka')) {
    const r = 0.06; fr = r; g.push(tx(paint(new THREE.SphereGeometry(r, seg, 5), jit(col, rnd)), 0, r * 0.8, 0, rnd() * 3, rnd() * 3, 0).scale(1.3, 0.85, 1));
  } else if (n.includes('piyoz')) {
    const r = 0.06; fr = r; g.push(lathe([[0, 0], [0.7, 0.05], [1, 0.45], [0.8, 0.9], [0.3, 1.25], [0.05, 1.5], [0, 1.5]].map(([a, b]) => [a * r, b * r]), seg, jit(col, rnd)));
  } else if (n.includes('uzum')) {
    fr = 0.08; const cl = jit(col, rnd, 0.04);
    for (let i = 0; i < 12; i++) { const a2 = rnd() * 6.28; const rad = Math.sqrt(rnd()) * 0.055; g.push(tx(paint(new THREE.SphereGeometry(0.022, 5, 4), cl), Math.cos(a2) * rad, 0.022 + (0.055 - rad) * 0.9 + rnd() * 0.02, Math.sin(a2) * rad)); }
  } else {
    fr = 0.07; g.push(paint(new THREE.SphereGeometry(0.07, seg, 6).translate(0, 0.07, 0), jit(col, rnd)));
  }
  return { geos: g, fr };
}

/** Meva-sabzavot qutisi: yog'och quti + to'p-to'p qilib yig'ilgan haqiqiy shakldagi mahsulotlar */
export function createProduceBin(p, w = 1.4, d = 0.95) {
  const g = new THREE.Group(); const geos = [];
  const wood = '#b98b55'; const dark = '#8a6234';
  geos.push(box(w, 0.06, d, 0, 0.03, 0, dark));
  geos.push(box(w, 0.22, 0.04, 0, 0.17, d / 2 - 0.02, wood)); geos.push(box(w, 0.4, 0.04, 0, 0.26, -d / 2 + 0.02, wood));
  geos.push(box(0.04, 0.3, d, -w / 2 + 0.02, 0.2, 0, wood)); geos.push(box(0.04, 0.3, d, w / 2 - 0.02, 0.2, 0, wood));
  for (const sz of [-0.2, 0.2]) geos.push(box(w - 0.08, 0.012, 0.012, 0, 0.17, d / 2 + 0.001 + sz * 0, mix(wood, '#000000', 0.15)));
  geos.push(box(w - 0.08, 0.2, d - 0.08, 0, 0.14, 0, '#6b8f3a'));
  const rnd = mulberry(hash(p.id)); const col = p.color || '#e63946';
  const probe = produceItem(p.name, col, rnd); const fr = probe.fr; probe.geos.forEach((x) => x.dispose());
  const long = /banan|bodring|sabzi/i.test(p.name);
  const stepX = long ? 0.22 : fr * 2.2; const stepZ = long ? 0.11 : fr * 2.2;
  const layers = long ? 3 : 3;
  for (let layer = 0; layer < layers; layer++) {
    const shrink = layer * (long ? 0.12 : fr * 1.1);
    const nx = Math.max(1, Math.floor((w - 0.12 - shrink * 2) / stepX)); const nz = Math.max(1, Math.floor((d - 0.12 - shrink * 1.6) / stepZ));
    const y0 = 0.22 + layer * (long ? 0.045 : fr * 1.35);
    for (let ix = 0; ix < nx; ix++) for (let iz = 0; iz < nz; iz++) {
      const x = (ix - (nx - 1) / 2) * stepX + (rnd() - 0.5) * 0.02; const z = (iz - (nz - 1) / 2) * stepZ - (layer * 0.02) + (rnd() - 0.5) * 0.02;
      const it = produceItem(p.name, col, rnd, layer < layers - 1);
      const grp = mergeGeometries(it.geos, false); it.geos.forEach((x2) => x2.dispose());
      tx(grp, x, y0 - 0.02, z, 0, rnd() * 6.28, 0); geos.push(grp);
    }
  }
  const body = mergeGeometries(geos, false); geos.forEach((x) => x.dispose());
  const bm = new THREE.Mesh(body, bodyMat); bm.userData.merge = true; g.add(bm);
  const lg = new THREE.PlaneGeometry(0.46, 0.46 * 352 / 256); const lab = new THREE.Mesh(lg, atlasLabel(lg, p)); lab.userData.merge = true;
  lab.position.set(0, 0.92, -d / 2 + 0.02); lab.rotation.x = -0.18; g.add(lab);
  g.userData = { height: 1.2, depth: d };
  return g;
}

/** Olib olingan meva-sabzavot: bir hovuch */
function produceHandful(p) {
  const rnd = mulberry(hash(p.id) + 7); const geos = []; const long = /banan|bodring|sabzi/i.test(p.name);
  const pos = long ? [[0, 0], [0.05, 0.03], [-0.05, 0.03]] : [[0, 0], [0.14, 0.03], [-0.07, 0.12], [0.07, -0.1]];
  pos.forEach(([x, z], i) => { const it = produceItem(p.name, p.color, rnd); const gg = mergeGeometries(it.geos, false); it.geos.forEach((q) => q.dispose()); tx(gg, x, long ? i * 0.025 : 0, z, 0, rnd() * 6, 0); geos.push(gg); });
  const body = mergeGeometries(geos, false); geos.forEach((q) => q.dispose());
  const g = new THREE.Group(); g.add(new THREE.Mesh(body, bodyMat)); g.scale.setScalar(1.5); return g;
}

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function resetCaches() {
  labelAtlas.dispose(); tagAtlas.dispose();
  texCache.forEach((t) => t.dispose()); texCache.clear();
  labelMats.forEach((m) => m.dispose()); labelMats.clear();
  tagMats.forEach((m) => m.dispose()); tagMats.clear();
}
