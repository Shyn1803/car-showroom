// Boxes and bars merged into single draw calls.
import * as THREE from 'three';

export const lightMat = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) });

export function mergeBoxes(list) {
  const P = [], Nn = [], I = [], v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const [w, h, d, m] of list) {
    const g = new THREE.BoxGeometry(w, h, d), b = P.length / 3; nm.getNormalMatrix(m);
    for (let i = 0; i < g.attributes.position.count; i++) { v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize(); Nn.push(v.x, v.y, v.z); }
    for (const i of g.index.array) I.push(b + i);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setIndex(I); return g;
}
export const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
// a bar from a to b in the plane z
export const bar = (ax, ay, bx, by, z, w, d) => { const L = Math.hypot(bx - ax, by - ay); return [L, w, d, at((ax + bx) / 2, (ay + by) / 2, z, 0, 0, Math.atan2(by - ay, bx - ax))]; };
