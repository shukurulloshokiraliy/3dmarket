import * as THREE from 'three';
const UP = new THREE.Vector3(0, 1, 0);

/** Birinchi shaxs qo'llari: yelkadan qo'lgacha yengli bilak + musht. Dunyo koordinatalarida joylashadi. */
export function createHands({ skin = '#e8b98d', sleeve = '#2f6fdd' } = {}) {
  const sk = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.55 });
  const sl = new THREE.MeshStandardMaterial({ color: sleeve, roughness: 0.85 });
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 14).translate(0, 0.5, 0);
  const sph = new THREE.SphereGeometry(1, 16, 12);
  const q = new THREE.Quaternion(); const dir = new THREE.Vector3(); const mid = new THREE.Vector3();
  const group = new THREE.Group();
  const mk = () => {
    const sleeveM = new THREE.Mesh(cyl, sl); const skinM = new THREE.Mesh(cyl, sk); const fist = new THREE.Mesh(sph, sk); const cuff = new THREE.Mesh(cyl, sl);
    for (const m of [sleeveM, skinM, fist, cuff]) { m.castShadow = true; group.add(m); }
    return {
      set(from, to) {
        dir.subVectors(to, from); const len = Math.max(0.05, dir.length()); dir.normalize(); q.setFromUnitVectors(UP, dir);
        const skinLen = Math.min(0.2, len * 0.35); const slLen = len - skinLen;
        sleeveM.position.copy(from); sleeveM.quaternion.copy(q); sleeveM.scale.set(0.038, slLen, 0.038);
        mid.copy(from).addScaledVector(dir, slLen); cuff.position.copy(mid).addScaledVector(dir, -0.04); cuff.quaternion.copy(q); cuff.scale.set(0.042, 0.05, 0.042);
        skinM.position.copy(mid); skinM.quaternion.copy(q); skinM.scale.set(0.03, skinLen, 0.03);
        fist.position.copy(to).addScaledVector(dir, 0.01); fist.scale.set(0.046, 0.04, 0.052);
      },
    };
  };
  return { group, left: mk(), right: mk(), setColors(s, c) { sk.color.set(s); sl.color.set(c); } };
}
