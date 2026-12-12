import * as THREE from 'three';
import { createSingleProduct } from './productMesh.js';

const metal = new THREE.MeshStandardMaterial({ color: '#aab4c0', roughness: 0.35, metalness: 0.7 });
const red = new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.5 });
const dark = new THREE.MeshStandardMaterial({ color: '#2a2f38', roughness: 0.8 });
const glass = new THREE.MeshStandardMaterial({ color: '#cfe3f3', transparent: true, opacity: 0.22, roughness: 0.2, depthWrite: false });
const wire = new THREE.LineBasicMaterial({ color: '#8793a1' });

/** Do'kon savati. Old tomoni +Z, dasta -Z tomonda (odam orqada turib itaradi). */
export function createCartModel({ accent = '#e11d48', withItems = true } = {}) {
  const g = new THREE.Group();
  const w = 0.62, l = 0.98, h = 0.44;
  const basket = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), glass); basket.position.y = 0.62; g.add(basket);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, l)), wire); edges.position.y = 0.62; g.add(edges);
  // simli to'r (yon tomonlar)
  const grid = [];
  for (let i = 1; i < 6; i++) { const z = -l / 2 + (l / 6) * i; grid.push(new THREE.Vector3(-w / 2, 0.4, z), new THREE.Vector3(-w / 2, 0.84, z), new THREE.Vector3(w / 2, 0.4, z), new THREE.Vector3(w / 2, 0.84, z)); }
  const gridMesh = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(grid), wire); g.add(gridMesh);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 0.025, l - 0.02), metal); floor.position.y = 0.4; floor.castShadow = true; g.add(floor);
  // ramka
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, l + 0.1), metal); frame.position.set(0, 0.2, 0);
  const fr2 = frame.clone(); frame.position.x = -0.24; fr2.position.x = 0.24; g.add(frame, fr2);
  // g'ildiraklar
  for (const [x, z] of [[-0.24, 0.42], [0.24, 0.42], [-0.24, -0.4], [0.24, -0.4]]) {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 12), dark); wh.rotation.z = Math.PI / 2; wh.position.set(x, 0.09, z); wh.castShadow = true; g.add(wh);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.1, 6), metal); post.position.set(x, 0.16, z); g.add(post);
  }
  // dasta
  const handleY = 0.98;
  for (const x of [-0.27, 0.27]) {
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.6, 6), metal); up.position.set(x, 0.68, -l / 2 - 0.02); up.rotation.x = -0.35; g.add(up);
  }
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 10), new THREE.MeshStandardMaterial({ color: accent, roughness: 0.5 }));
  grip.rotation.z = Math.PI / 2; grip.position.set(0, handleY, -l / 2 - 0.17); grip.castShadow = true; g.add(grip);
  // bolalar o'rindig'i belgisi
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.01), red); badge.position.set(0, 0.86, l / 2); g.add(badge);

  const items = new THREE.Group(); items.position.y = 0.42; g.add(items);
  const api = {
    group: g, items, basketTop: new THREE.Vector3(0, 0.8, 0.05),
    setItems(list) {
      while (items.children.length) { const c = items.children.pop(); c.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
      if (!withItems) return;
      const flat = [];
      for (const { product, qty } of list) for (let i = 0; i < Math.min(qty, 3); i++) flat.push(product);
      const cols = 3, rows = 4;
      flat.slice(0, cols * rows * 2).forEach((p, i) => {
        const layer = Math.floor(i / (cols * rows)); const j = i % (cols * rows);
        const cx = (j % cols - 1) * 0.185; const cz = (Math.floor(j / cols) - 1.5) * 0.225;
        const it = createSingleProduct(p, 0.72);
        it.position.set(cx + (layer ? 0.04 : 0), layer * 0.32, cz + (layer ? 0.05 : 0));
        it.rotation.y = Math.PI + (Math.sin(i * 12.3) * 0.25);
        it.rotation.x = layer ? -0.15 : 0;
        items.add(it);
      });
    },
  };
  return api;
}
