import * as THREE from 'three';
import { MirrorFloor } from './floor.js';
import { both, clamp, damp, smooth } from './core.js';
import { Car } from './cars.js';
import { CARS } from '../data.js';
import { shaderMat } from './drive.js';
import { at, lightMat, mergeBoxes } from './build.js';

const R = Math.PI / 180, F0 = 349.7, Z0 = 351.2, Z1 = 392, X = 30, H = 7.1;
// Looking into the hall means looking along +Z, so screen right is -X. yaw 180 = nose towards the door.
const SPOTS = {
  'ferrari-sf90': { p: [0, 0.27, 370], yaw: 146, cam: 184, below: true },
  'bmw-m4': { p: [7.6, 0, 378.5], yaw: 208, cam: 172 },
  'porsche-gt3': { p: [-7.6, 0, 378.5], yaw: 150, cam: 190 },
  'audi-r8': { p: [11.6, 0, 366.8], yaw: 214, cam: 178 },
  'amg-gt': { p: [-11.6, 0, 366.8], yaw: 146, cam: 182 },
  'bugatti-chiron': { p: [0, 4.05, 389.1], yaw: 90, cam: 180, bank: -38, r: 8.4, el: 7 },
};
export const ORDER = ['audi-r8', 'bmw-m4', 'ferrari-sf90', 'bugatti-chiron', 'porsche-gt3', 'amg-gt'];

export function createShowroom(core) {
  const group = new THREE.Group(); core.scene.add(group); group.visible = false;
  const uRing = { value: new THREE.Vector4(0, 0, 0, 3) };
  const floor = new MirrorFloor({
    width: X * 2, depth: Z1 - F0, r0: 0.17, strength: 0.85, blur: 0.0048, lod: 1.5, uniforms: { uRing },
    glsl: /* glsl */`uniform vec4 uRing;
vec4 floorBase(vec3 w){
  vec3 c=vec3(.235,.238,.245)*(.92+.16*tfbm(w.xz*.6));
  vec2 f=abs(fract(w.xz/vec2(5.,5.)+.5)-.5);float a=max(fwidth(w.x),fwidth(w.z))*.2;float j=1.-smoothstep(.0025,.0025+a+.001,min(f.x,f.y));c*=1.-.3*j;
  float e=1.-smoothstep(12.,30.,length(vec2(w.x*.9,(w.z-372.)*1.15)));c*=.32+.68*e;
  c+=vec3(1.,.42,.14)*exp(-(392.-w.z)*.5)*.16;
  float d=length(w.xz-uRing.xy),k=fwidth(d);
  c+=uRing.z*vec3(1.,.2,.09)*((1.-smoothstep(.03,.03+k*1.4,abs(d-uRing.w)))*2.4+exp(-abs(d-uRing.w)*2.1)*.42+(1.-smoothstep(uRing.w-.3,uRing.w,d))*.07);
  return vec4(c,1.);
}` });
  floor.position.set(0, 0.015, (F0 + Z1) / 2); floor.renderOrder = 4; group.add(floor);

  // back wall: walnut slats under an ember-coloured light line
  const back = both(new THREE.Mesh(new THREE.PlaneGeometry(X * 2, H), shaderMat(/* glsl */`
void main(){float s=vW.x/.2,w=fwidth(s),f=abs(fract(s)-.5)*2.;float sl=mix(smoothstep(.12,.45,f)*(.7+.3*f),.62,smoothstep(.35,1.1,w));
  float id=floor(s);vec3 c=vec3(.30,.115,.045)*(.72+.5*mix(hash1(id),.5,smoothstep(.35,1.1,w)))*(.8+.4*tfbm(vec2(id*3.1,vW.y*1.6)));
  c*=sl;float y=6.0-vW.y;c*=.10+1.35*exp(-max(y,0.)*.42);
  c+=vec3(1.,.33,.08)*((1.-smoothstep(.03,.07,abs(y)))*3.2+exp(-abs(y)*2.6)*.34);
  c*=step(vW.y,6.08)*.96+.04;gl_FragColor=vec4(c,1.);//OUT
}`))); back.rotation.y = Math.PI; back.position.set(0, H / 2, Z1); back.renderOrder = 5; group.add(back);
  // lit alcove, a low dune shape
  const sh = new THREE.Shape(); sh.moveTo(-17.5, 0.9); sh.bezierCurveTo(-13, 1.6, -11, 5.1, -6.4, 5.15); sh.bezierCurveTo(-3.6, 5.15, -2.6, 4.55, 0, 4.55); sh.bezierCurveTo(2.6, 4.55, 3.6, 5.15, 6.4, 5.15); sh.bezierCurveTo(11, 5.1, 13, 1.6, 17.5, 0.9); sh.lineTo(-17.5, 0.9);
  const alc = both(new THREE.Mesh(new THREE.ShapeGeometry(sh, 24), shaderMat(/* glsl */`
void main(){vec2 q=vec2(abs(vW.x),vW.y);float side=exp(-sq((q.x-13.2)/3.1))*1.15+exp(-sq((q.y-4.9)/.9))*.55;
  vec3 c=vec3(.95,.76,.48)*(.035+.72*side*smoothstep(6.,12.,q.x)+.14*side);c*=.94+.12*sin(vW.x*14.)*step(fwidth(vW.x),.12);c*=.9+.2*tfbm(vW.xy*1.2);
  gl_FragColor=vec4(c,1.);//OUT
}`, {}, { side: THREE.DoubleSide }))); alc.position.z = Z1 - 0.25; alc.renderOrder = 4; group.add(alc);
  const curve = (pts, r, hex, k) => { const m = both(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v))), 90, r, 5), lightMat(hex, k))); group.add(m); };
  curve([[-24, 1.0, 390], [-14, 2.1, 389.4], [-5, 2.5, 388.6], [5, 2.5, 388.6], [14, 2.1, 389.4], [24, 1.0, 390]], 0.025, 0xff4a16, 2.2);
  curve([[-24, 1.5, 390.6], [-14, 3.0, 390.4], [-5, 5.5, 390.8], [5, 5.5, 390.8], [14, 3.0, 390.4], [24, 1.5, 390.6]], 0.02, 0xff6a30, 1.4);
  // banked plinth that carries the wall car
  const plinth = both(new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.16, 3), new THREE.MeshBasicMaterial({ color: 0x060607 }))); plinth.position.set(0, 3.9, 389.35); plinth.rotation.x = -38 * R; group.add(plinth);

  // ceiling: black, with the mark drawn in light
  const ceil = both(new THREE.Mesh(new THREE.PlaneGeometry(X * 2, Z1 - Z0), new THREE.MeshBasicMaterial({ color: 0x050506 }))); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, (Z0 + Z1) / 2); ceil.renderOrder = 5; group.add(ceil);
  const bars = []; for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const ax = s * (27 - i * 1.7), az = 354 + i * 0.2, bx = s * 0.5, bz = 389 - i * 2.1, L = Math.hypot(bx - ax, bz - az); bars.push([0.1, 0.06, L, at((ax + bx) / 2, H - 0.06, (az + bz) / 2, 0, Math.atan2(bx - ax, bz - az), 0)]); }
  group.add(both(new THREE.Mesh(mergeBoxes(bars), lightMat(0xf6f8ff, 2.8))));

  // sides: one wall of glass over the sea, one of raw concrete with the wheels
  const glassWall = (x, z0, z1) => { const m = both(new THREE.Mesh(new THREE.PlaneGeometry(z1 - z0, H), shaderMat(/* glsl */`
void main(){float y=vW.y;vec3 c=mix(vec3(.10,.26,.62),vec3(.02,.09,.32),smoothstep(2.6,7.,y));c=mix(vec3(.012,.05,.15)*(.8+.6*tfbm(vec2(vW.z*.5,y*7.))),c,smoothstep(2.35,2.42,y));
  c+=vec3(.9,.45,.25)*exp(-abs(y-2.6)*2.2)*.22;float m=abs(fract(vW.z/4.)-.5)*4.;c*=smoothstep(.05,.05+fwidth(vW.z)+.01,m);gl_FragColor=vec4(c,1.);//OUT
}`, {}, { side: THREE.DoubleSide }))); m.rotation.y = Math.PI / 2; m.position.set(x, H / 2, (z0 + z1) / 2); m.renderOrder = 5; group.add(m); };
  const rawWall = (x, z0, z1) => { const m = both(new THREE.Mesh(new THREE.PlaneGeometry(z1 - z0, H), shaderMat(/* glsl */`
void main(){vec3 c=vec3(.30,.275,.25)*(.8+.35*tfbm(vW.zy*.7))*(.95+.1*tnoise(vW.zy*18.));c*=.3+.75*exp(-sq((vW.y-3.2)/2.6));vec2 f=abs(fract(vW.zy/vec2(4.4,3.55))-.5);c*=1.-.35*smoothstep(.495,.499,max(f.x,f.y));
  for(int i=0;i<6;i++){float d=length(vW.zy-vec2(367.5+float(i)*4.2,2.9));c+=vec3(1.,.93,.82)*((1.-smoothstep(.02,.05,abs(d-1.02)))*1.3+exp(-max(d-1.,0.)*2.4)*step(1.,d)*.35);c*=mix(.16,1.,smoothstep(.98,1.,d));}
  gl_FragColor=vec4(c,1.);//OUT
}`, {}, { side: THREE.DoubleSide }))); m.rotation.y = Math.PI / 2; m.position.set(x, H / 2, (z0 + z1) / 2); m.renderOrder = 5; group.add(m); };
  glassWall(X, Z0, 364.6); rawWall(X, 364.6, Z1); glassWall(-X, Z0, Z1);
  const cols = []; for (const s of [-1, 1]) for (const z of [364.6, 380]) cols.push([0.5, H, 0.5, at(s * (X - 1.6), H / 2, z)]); group.add(both(new THREE.Mesh(mergeBoxes(cols), new THREE.MeshBasicMaterial({ color: 0x040405 }))));

  // turntable
  const table = new THREE.Group(); table.position.set(0, 0, 370); group.add(table);
  const disc = both(new THREE.Mesh(new THREE.CylinderGeometry(3.7, 3.78, 0.26, 72), new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.32, metalness: 0.3 }))); disc.position.y = 0.13; table.add(disc);
  const ringU = { value: 0.5 };
  const glowTop = both(new THREE.Mesh(new THREE.CircleGeometry(3.68, 72).rotateX(-Math.PI / 2), shaderMat(/* glsl */`uniform float uK;
void main(){float d=length(vW.xz-vec2(0.,370.)),k=fwidth(d);float sh=1.-smoothstep(1.,2.1,length((vW.xz-vec2(0.,370.))*vec2(1.,1.)));vec3 c=vec3(1.,.2,.09)*((1.-smoothstep(.035,.035+k*1.4,abs(d-3.12)))*2.8+exp(-abs(d-3.12)*1.5)*.5)*uK*(1.-.5*sh);gl_FragColor=vec4(c,1.);//OUT
}`, { uK: ringU }, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))); glowTop.position.y = 0.268; glowTop.renderOrder = 1; table.add(glowTop);

  // cars
  const cars = ORDER.map((id) => {
    const c = CARS.find((x) => x.id === id), s = SPOTS[id], car = new Car(id, { paint: c.paint.hall, accent: c.paint.hallAccent }), g = car.group;
    g.position.set(...s.p); g.rotation.set(0, s.yaw * R, 0);
    if (s.bank) g.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), s.bank * R));
    car.setLights(0.35, 0.4); group.add(g);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.5, 4.9)); hit.position.y = 0.7; hit.visible = false; hit.userData.id = id; g.add(hit);
    if (id !== 'bugatti-chiron') { // its wheel on the wall
      const i = ORDER.indexOf(id) - (id === 'porsche-gt3' || id === 'amg-gt' ? 1 : 0), w = car.wheels[0].clone(true); w.position.set(X - 0.16, 2.9, 367.5 + i * 4.2); w.rotation.set(0, Math.PI, 0); w.scale.setScalar(2.1); group.add(w);
    }
    return { id, car, g, s, hit, anchor: new THREE.Vector3(s.p[0], s.below ? 0.1 : s.p[1] + (s.bank ? 1.75 : 1.62), s.below ? s.p[2] - 3.5 : s.p[2] - (s.bank ? 0.8 : 0)), base: g.rotation.y, hover: 0 };
  });
  {
    const w = cars[3].car.wheels[0].clone(true); w.position.set(X - 0.16, 2.9, 367.5 + 5 * 4.2); w.rotation.set(0, Math.PI, 0); w.scale.setScalar(2.1); group.add(w);
  }
  const hits = cars.map((c) => c.hit), ray = new THREE.Raycaster(), ndc = new THREE.Vector2();

  const S = {
    group, floor, cars, live: false, open: null, mix: 0, hover: null,
    yaw: 0, pitch: 0, tyaw: 0, tpitch: 0, drag: 0, orbit: { az: 0, el: 17, taz: 0, tel: 17, vaz: 0 }, from: null,
    pointer(x, y, onCanvas) { S.px = x; S.py = y; if (onCanvas) S.moved = true; },
    release() { S.dragging = false; if (S.reduced || performance.now() - S.movedAt > 90) S.orbit.vaz = 0; core.dirty = true; }, // only a flick keeps turning
    dragBy(dx, dy) {
      S.movedAt = performance.now();
      if (S.open) { S.orbit.taz -= dx * 0.28; S.orbit.tel = clamp(S.orbit.tel + dy * 0.18, 5, 42); S.orbit.vaz = -dx * 0.28; } else { const m = core.portrait ? 50 : 36; S.drag = clamp(S.drag + dx * (core.portrait ? 0.16 : 0.055), -m, m); }
      core.dirty = true;
    },
    pickAt(x, y) {
      ndc.set(x * 2 - 1, -(y * 2 - 1)); ray.setFromCamera(ndc, core.camera); const h = ray.intersectObjects(hits, false)[0]; return h ? h.object.userData.id : null;
    },
    openCar(id) {
      const c = id ? cars.find((k) => k.id === id) : null;
      if (c && S.k > 0.02 && !S.reduced) S.blend = { p: S.lp.clone(), l: S.ll.clone(), t: 0 };
      if (c) S.cur = c; S.open = c;
      if (c) { S.orbit.az = S.orbit.taz = c.s.cam; S.orbit.el = S.orbit.tel = c.s.el ?? 17; S.orbit.vaz = 0; }
      core.dirty = true;
    },
    pose(cam) { // cam arrives holding the end-of-drive pose
      const dx = cam.look.x - cam.position.x, dy = cam.look.y - cam.position.y, dz = cam.look.z - cam.position.z, L = Math.hypot(dx, dz);
      const a = Math.atan2(dx, dz) + S.yaw * R, k = S.k; const pt = Math.atan2(dy, L) + S.pitch * R;
      cam.look.set(cam.position.x + Math.sin(a) * L, cam.position.y + Math.tan(pt) * L, cam.position.z + Math.cos(a) * L);
      if (k > 0) {
        const c = S.cur, o = S.orbit, r = (c.s.r ?? 7.3) * (core.portrait ? 1.65 * core.view.carFar : 1), e = o.el * R, z = o.az * R, ty = c.s.p[1] + (core.portrait ? 0.4 : 0.55);
        v1.set(c.s.p[0] + r * Math.sin(z) * Math.cos(e), Math.min(6.4, ty + r * Math.sin(e)), c.s.p[2] + r * Math.cos(z) * Math.cos(e));
        v1.z = Math.min(Z1 - 1, v1.z); v1.x = clamp(v1.x, -X + 1, X - 1);
        v2.set(c.s.p[0], ty, c.s.p[2]);
        const b = S.blend; if (b) { const q = b.t < 0.5 ? 4 * b.t ** 3 : 1 - (-2 * b.t + 2) ** 3 / 2; v1.lerpVectors(b.p, v1, q); v2.lerpVectors(b.l, v2, q); v1.z -= Math.sin(q * Math.PI) * 1.6; }
        S.lp.copy(v1); S.ll.copy(v2);
        cam.position.lerp(v1, k); cam.look.lerp(v2, k); cam.fov += (36 - cam.fov) * k; cam.sx += ((core.portrait ? 0 : 0.17) - cam.sx) * k; cam.sy += ((core.portrait ? core.view.car : 0) - (cam.sy || 0)) * k;
      }
    },
    k: 0, cur: cars[2], blend: null, lp: new THREE.Vector3(), ll: new THREE.Vector3(),
    update(dt, active) {
      S.live = active; let live = false;
      // look around
      if (active && !S.open) { S.tyaw = -(((S.px ?? 0.5) - 0.5) * 2) * 22 * (1 - Math.abs(S.drag) / 90) + S.drag; S.tpitch = -(((S.py ?? 0.5) - 0.5) * 2) * 4; } else if (!active) { S.tyaw = S.tpitch = 0; S.drag = 0; }
      const y0 = S.yaw, p0 = S.pitch; S.yaw = damp(S.yaw, S.tyaw, 4.5, dt); S.pitch = damp(S.pitch, S.tpitch, 4.5, dt);
      if (Math.abs(S.yaw - y0) + Math.abs(S.pitch - p0) > 2e-3) live = true;
      // glide between the hall and a car; switching car to car blends the target too
      if (S.blend) { S.blend.t += dt / 1.15; live = true; if (S.blend.t >= 1) S.blend = null; }
      const target = S.open ? 1 : 0, k0 = S.kt ?? 0; S.kt = S.reduced ? target : clamp(k0 + Math.sign(target - k0) * dt / 1.25);
      if (Math.abs(target - S.kt) < 1e-4) S.kt = target; const t = S.kt; S.k = t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2;
      if (S.kt !== k0) live = true;
      const o = S.orbit; if (!S.dragging) { o.taz += o.vaz * dt * 18; o.vaz *= Math.exp(-dt * 4); } const oa = o.az, oe = o.el; o.az = damp(o.az, o.taz, 7, dt); o.el = damp(o.el, o.tel, 7, dt); if (Math.abs(o.az - oa) + Math.abs(o.el - oe) > 2e-3) live = true;
      // one hover test per frame at most
      if (active && !S.open && S.moved && !S.dragging) { S.hover = S.pickAt(S.px ?? 0.5, S.py ?? 0.5); S.moved = false; }
      if (!active || S.open) S.hover = null;
      const lit = S.open || cars.find((c) => c.id === S.hover) || null;
      for (const c of cars) { const h0 = c.hover; c.hover = damp(c.hover, c === lit ? 1 : 0, 6, dt); if (Math.abs(c.hover - h0) > 2e-3) { live = true; c.car.setLights(0.3 + 0.7 * c.hover, 0.4 + 0.6 * c.hover); } }
      const sf = cars[2]; ringU.value = 0.42 + 0.58 * sf.hover;
      const other = cars.reduce((a, c) => (c !== sf && !c.s.bank && c.hover > (a?.hover ?? 0.01) ? c : a), null);
      if (other) uRing.value.set(other.s.p[0], other.s.p[2], other.hover, 3.05); else uRing.value.z = 0;
      return live;
    },
    // through the glass, from outside, the light twins are enough
    near(v) { if (v === S.isNear) return; S.isNear = v; for (const c of cars) { c.car.full.visible = v; v ? c.car.lod.layers.disable(0) : c.car.lod.layers.enable(0); } },
    shades: cars.filter((c) => !c.s.bank && !c.s.below).map((c) => ({ x: c.s.p[0], z: c.s.p[2], yaw: c.s.yaw * R, s: 1 })),
  };
  floor.shade(S.shades);
  return S;
}
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
