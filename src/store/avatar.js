import * as THREE from 'three';

export const SKINS = ['#f6d3b3', '#e8b98d', '#c68b59', '#8d5a3b', '#5b3a29'];
export const SHIRTS = ['#e63946', '#2b8cff', '#16a34a', '#f59e0b', '#8b5cf6', '#111827', '#ec4899', '#0ea5e9'];
export const HAIRS = ['#1f1308', '#5a3825', '#d4a017', '#b5532a', '#9ca3af', '#111111'];
export const STYLES = [
  { id: 'short', name: 'Qisqa' },
  { id: 'long', name: 'Uzun' },
  { id: 'cap', name: 'Kepka' },
  { id: 'bald', name: 'Sochsiz' },
];
export const DEFAULT_LOOK = { skin: SKINS[1], shirt: SHIRTS[1], hair: HAIRS[1], style: 'short', pants: '#2f3a56' };

const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 });

export function nameSprite(text, color = '#ffffff') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(15,23,42,.78)';
  ctx.beginPath(); ctx.roundRect(6, 8, 244, 48, 24); ctx.fill();
  ctx.fillStyle = color; ctx.font = 'bold 28px system-ui,Arial,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 14), 128, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(1.5, 0.375, 1); s.renderOrder = 10;
  return s;
}

export function createAvatar(look = DEFAULT_LOOK, opts = {}) {
  const root = new THREE.Group();
  const m = { skin: mat(look.skin), shirt: mat(look.shirt), pants: mat(look.pants || '#2f3a56'), hair: mat(look.hair), shoe: mat('#1b1b1b'), eye: mat('#111111') };
  const body = new THREE.Group(); root.add(body);

  const cast = (o) => { o.castShadow = true; return o; };
  const torso = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.2, 0.62, 16).scale(1, 1, 0.62), m.shirt));
  torso.position.y = 1.15; body.add(torso);

  const head = new THREE.Group(); head.position.y = 1.68; body.add(head);
  const skull = cast(new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 16), m.skin)); head.add(skull);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), m.eye); eyeL.position.set(-0.065, 0.02, 0.16);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.065; head.add(eyeL, eyeR);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), m.skin); nose.position.set(0, -0.02, 0.18); head.add(nose);
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 6, 12, Math.PI), m.eye); smile.position.set(0, -0.07, 0.16); smile.rotation.z = Math.PI; head.add(smile);

  const hairShort = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), m.hair); hairShort.position.y = 0.01; hairShort.rotation.x = -0.15;
  const hairLong = new THREE.Group();
  { const top = hairShort.clone(); const back = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.12), m.hair); back.position.set(0, -0.12, -0.12); hairLong.add(top, back); }
  const cap = new THREE.Group();
  { const dome = new THREE.Mesh(new THREE.SphereGeometry(0.195, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), m.shirt); dome.position.y = 0.03;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 0.2), m.shirt); visor.position.set(0, 0.04, 0.2); cap.add(dome, visor); }
  head.add(hairShort, hairLong, cap);

  const limb = (len, r, material, x, y, foot) => {
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0);
    const mesh = cast(new THREE.Mesh(new THREE.CapsuleGeometry(r, len - r * 2, 4, 10), material)); mesh.position.y = -len / 2; pivot.add(mesh);
    if (foot) { const f = cast(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.26), m.shoe)); f.position.set(0, -len + 0.02, 0.05); pivot.add(f); }
    body.add(pivot); return pivot;
  };
  const legL = limb(0.85, 0.09, m.pants, -0.11, 0.86, true);
  const legR = limb(0.85, 0.09, m.pants, 0.11, 0.86, true);
  const armL = limb(0.6, 0.065, m.shirt, -0.3, 1.42, false);
  const armR = limb(0.6, 0.065, m.shirt, 0.3, 1.42, false);
  for (const a of [armL, armR]) { const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), m.skin); hand.position.y = -0.6; a.add(hand); }

  let tag = null;
  if (opts.name) { tag = nameSprite(opts.name, opts.nameColor); tag.position.y = 2.2; root.add(tag); }

  const api = {
    group: root, phase: Math.random() * 6, pushing: false, wave: 0, jump: 0, work: null, head, armL, armR,
    setLook(l) {
      m.skin.color.set(l.skin); m.shirt.color.set(l.shirt); m.hair.color.set(l.hair); if (l.pants) m.pants.color.set(l.pants);
      hairShort.visible = l.style === 'short'; hairLong.visible = l.style === 'long'; cap.visible = l.style === 'cap';
      hairLong.children.forEach((c) => (c.visible = true));
    },
    setName(name) {
      if (tag) { root.remove(tag); tag.material.map.dispose(); tag.material.dispose(); }
      tag = nameSprite(name || 'Mehmon'); tag.position.y = 2.2; root.add(tag);
    },
    update(dt, speed) {
      const k = Math.min(1, speed / 3.5);
      api.phase += dt * (3 + speed * 1.3);
      const sw = Math.sin(api.phase) * 0.75 * k;
      legL.rotation.x = sw; legR.rotation.x = -sw;
      if (api.pushing) { armL.rotation.x = armR.rotation.x = -1.15; armL.rotation.z = 0.05; armR.rotation.z = -0.05; }
      else { armL.rotation.x = -sw * 0.8; armR.rotation.x = sw * 0.8; armL.rotation.z = 0.04; armR.rotation.z = -0.04; }
      if (api.wave > 0) { api.wave -= dt; armR.rotation.x = -2.6; armR.rotation.z = -0.3 + Math.sin(api.phase * 3) * 0.5; }
      let y = Math.abs(Math.sin(api.phase)) * 0.045 * k;
      if (api.jump > 0) { api.jump -= dt; y += Math.sin(Math.min(1, (0.6 - api.jump) / 0.6) * Math.PI) * 0.45; armL.rotation.x = armR.rotation.x = -2.8; }
      if (api.work === 'scan') { const q = Math.sin(api.phase * 0.7); armL.rotation.x = -0.85; armL.rotation.z = 0.15; armR.rotation.x = -1.0 + q * 0.5; armR.rotation.z = -0.12 - q * 0.18; head.rotation.x = 0.22; }
      else if (api.work === 'knead') { const q = Math.sin(api.phase * 1.6); armL.rotation.x = -1.05 + q * 0.38; armR.rotation.x = -1.05 - q * 0.38; armL.rotation.z = 0.12; armR.rotation.z = -0.12; head.rotation.x = 0.3; y += Math.abs(q) * 0.012; }
      else if (api.work === 'peel') { const q = Math.sin(api.phase * 0.5); armL.rotation.x = -1.2 + q * 0.5; armR.rotation.x = -1.3 + q * 0.5; armL.rotation.z = 0.1; armR.rotation.z = -0.1; head.rotation.x = 0.1; }
      else head.rotation.x = 0;
      body.position.y = y;
      head.rotation.y = Math.sin(api.phase * 0.5) * 0.05 * (1 - k);
      if (k < 0.05 && !api.pushing && api.wave <= 0 && api.jump <= 0 && !api.work) { body.position.y = Math.sin(performance.now() / 700 + api.phase) * 0.008; }
    },
  };
  api.setLook(look);
  return api;
}
