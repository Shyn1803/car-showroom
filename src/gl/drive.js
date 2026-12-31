import * as THREE from 'three';
import { MirrorFloor } from './floor.js';
import { NOISE, both, clamp, smooth, noise } from './core.js';
import * as assets from './cars.js';
import { Car, tunnel, flareTexture } from './cars.js';
import { CARS } from '../data.js';
import { at, bar, lightMat, mergeBoxes } from './build.js';
import { T0, T1, X0, YAW, TURN, ZH, lane } from './stage.js';

export const START = 0.003, GONE = 0.15; // the car starts to roll; the room is out of sight

// p, azimuth (0 = in front of the nose), elevation, radius, target x y z, follow car, fov, screen shift, car z.
// The car pulls out of the room, then keeps rolling through the chapters until the open road. What the camera stops at depends on the car.
const rows = ({ flare, rig: { wheel: [wx, wy, wz], deck: [dy, dz, dr], pipe: [px, py, pz] } }) => {
  const lx = flare[0] - 0.24, ly = flare[1] - 0.02, lz = flare[2] - 0.28;
  return [
    [START, -50, 7, 8.6, 0, 0.62, 0, 1, 31, 0, ZH],
    [0.018, -37, 6, 9.6, 0, 0.62, 0, 1, 31, 0, -95],
    [0.032, -16, 5, 10.4, 0, 0.62, 0, 1, 32, 0.02, -86.5],
    [0.048, 14, 6, 9.6, 0, 0.62, 0, 1, 32, 0.09, -66],
    [0.066, 37, 7, 8.4, 0, 0.62, 0, 1, 32, 0.16, -46],
    [0.08, 33, 7, 7.4, 0, 0.62, 0, 1, 32, 0.17, -43.6],
    [0.13, 28, 7, 7.0, 0, 0.62, 0, 1, 32, 0.17, -39.5],
    [0.165, 9, 6, 4.9, 0, 0.55, 1.1, 1, 32, 0.17, -37],
    [0.215, 5, 6, 4.6, 0, 0.55, 1.1, 1, 32, 0.17, -33.4],
    [0.247, 30, 12, 3.3, lx, ly, lz, 1, 30, 0.14, -31],
    [0.29, 37, 13, 3.05, lx, ly, lz, 1, 30, 0.14, -27.8],
    [0.322, 60, 15, 5.3, 0.2, 0.6, 0.35, 1, 32, 0.13, -25.4],
    [0.36, 67, 15, 5.0, 0.2, 0.6, 0.35, 1, 32, 0.13, -22.6],
    [0.392, 80, 5, 3.0, wx, wy, wz, 1, 30, 0.16, -20.3],
    [0.43, 85, 5, 2.8, wx, wy, wz, 1, 30, 0.16, -17.5],
    [0.45, 140, 32, 4.4, 0.2, 0.8, dz > 0 ? 0.4 : -0.2, 1, 32, 0.14, -16],
    [0.472, 199, 50, 3.3 * dr, 0, dy, dz, 1, 32, 0.14, -14.4],
    [0.515, 207, 54, 3.0 * dr, 0, dy, dz, 1, 32, 0.14, -11.2],
    [0.55, 180, 10, 5.7, 0, 0.6, -1.5, 1, 32, 0, -8.7],
    [0.592, 180, 9, 5.3, 0, 0.6, -1.5, 1, 32, 0, -5.6],
    [0.622, 188, 6, 3.3, px, py, pz, 1, 32, 0.14, -3.4],
    [0.668, 191, 6, 3.1, px, py, pz, 1, 32, 0.14, 0],
    [0.702, 180, 9, 9.5, 0, 0.9, 0, 1, 36, 0, 6],
    [0.762, 180, 11, 13, 0, 0.9, 0, 1, 42, 0, 95],
    [0.806, 180, 15, 16, 0, 0.9, 4, 1, 42, 0, 182],
    [0.85, 180, 72, 34, 0, 0, 6, 1, 36, 0, 246],
    [0.88, 180, 82, 50, 0, 0, 12, 1, 36, 0, 300],
    [0.906, 180, 87, 122, 0, 0, 366, 0, 36, 0.09, 334],
    [0.936, 180, 87, 122, 0, 0, 366, 0, 36, 0.09, 334],
    [0.966, 180, 12, 27, 0, 2.6, 346, 0, 40, 0, 334],
    [1, 180, 3.2, 16.4, 0, 1.75, 372.5, 0, 44, 0, 334],
  ];
};
// monotone cubic (PCHIP): never overshoots, so the camera cannot swing through the car; equal keys become holds
function path(KEYS) {
  const N = KEYS.length, W = KEYS[0].length, SL = KEYS.map(() => new Float64Array(W)), out = new Float64Array(W);
  for (let c = 1; c < W; c++) {
    const h = [], d = [];
    for (let i = 0; i < N - 1; i++) { h[i] = KEYS[i + 1][0] - KEYS[i][0]; d[i] = (KEYS[i + 1][c] - KEYS[i][c]) / h[i]; }
    for (let i = 1; i < N - 1; i++) if (d[i - 1] * d[i] > 0) { const a = 2 * h[i] + h[i - 1], b = h[i] + 2 * h[i - 1]; SL[i][c] = (a + b) / (a / d[i - 1] + b / d[i]); }
  }
  return (p) => {
    p = clamp(p, KEYS[0][0], 1); let i = 0; while (i < N - 2 && p > KEYS[i + 1][0]) i++;
    const h = KEYS[i + 1][0] - KEYS[i][0], t = (p - KEYS[i][0]) / h, t2 = t * t, t3 = t2 * t;
    for (let c = 1; c < W; c++) out[c] = (2 * t3 - 3 * t2 + 1) * KEYS[i][c] + (t3 - 2 * t2 + t) * h * SL[i][c] + (-2 * t3 + 3 * t2) * KEYS[i + 1][c] + (t3 - t2) * h * SL[i + 1][c];
    return out;
  };
}

const BZ = 350, BD = 52; // building front and depth
const VW = 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export const shaderMat = (fragmentShader, uniforms = {}, extra = {}) => new THREE.ShaderMaterial({ uniforms: { tNoise: noise, ...uniforms }, vertexShader: VW, fragmentShader: `varying vec3 vW;${NOISE}${fragmentShader}`.replace('//OUT', OUT), ...extra });

export function createDrive(core, slider) {
  const { scene } = core;
  const time = { value: 0 }, wide = { value: 0.1 }, bright = { value: 1 };
  const D = { p: 0, active: false };

  // ---------------------------------------------------------------- tunnel: one draw call, antialiased in the shader
  const prof = [[-6.2, 0], [-6.2, 2.7], [-2.5, 6.4], [2.5, 6.4], [6.2, 2.7], [6.2, 0]], P = [], I = [];
  for (let i = 0; i < 5; i++) { const [a, b] = [prof[i], prof[i + 1]], k = P.length / 3; P.push(a[0], a[1], T0, b[0], b[1], T0, b[0], b[1], T1, a[0], a[1], T1); I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); tg.setIndex(I);
  const tube = both(new THREE.Mesh(tg, shaderMat(/* glsl */`uniform float uW,uB;
void main(){
  float z=vW.z,w=fwidth(z),d=abs(fract(z/4.+.5)-.5)*4.,dist=length(cameraPosition-vW);
  float side=step(6.15,abs(vW.x));
  float cor=mix(.5+.5*sin(z*39.27),.5,smoothstep(.03,.11,w));
  float lit=exp(-max(d-uW,0.)*1.25);lit=mix(lit,.42,smoothstep(1.4,4.,w));
  vec3 c=vec3(.105,.11,.12)*(.32+.68*cor)*(.12+1.9*lit)*uB;
  c+=vec3(.8,.9,1.)*exp(-max(d-uW,0.)*7.)*.16*(1.-smoothstep(1.,3.,w));
  float rib=mix(1.-smoothstep(uW-w*.5,uW+w*.9+.004,d),uW*.5,smoothstep(1.4,3.6,w));
  c+=vec3(.96,.985,1.)*rib*2.7*mix(1.,.72,step(vW.y,.7));
  // skirting and the orange rail
  float y=vW.y,wy=fwidth(y);
  c=mix(c,vec3(.012),side*(1.-smoothstep(.98,1.,y)));
  float rail=side*(1.-smoothstep(.028,.028+wy*1.2+.004,abs(y-.93)));
  c+=vec3(1.,.21,.02)*(rail*2.1+side*exp(-max(y-.93,0.)*3.2)*step(.93,y)*.11+side*exp(-abs(y-.93)*9.)*.09);
  c*=exp(-dist*.0045);
  gl_FragColor=vec4(c,1.);//OUT
}`, { uW: wide, uB: bright }, { side: THREE.DoubleSide })));
  tube.frustumCulled = false; tube.renderOrder = 4; scene.add(tube);
  const cap = both(new THREE.Mesh(new THREE.PlaneGeometry(13, 7), new THREE.MeshBasicMaterial({ color: 0x050507 }))); cap.position.set(0, 3.2, T0 + 0.05); scene.add(cap);

  // ---------------------------------------------------------------- sky, sea
  const outside = new THREE.Group(); scene.add(outside);
  const sky = both(new THREE.Mesh(new THREE.SphereGeometry(900, 32, 24), shaderMat(/* glsl */`
void main(){vec3 d=normalize(vW-vec3(0.,0.,300.));float y=d.y;
  vec3 c=mix(vec3(.62,.25,.15),vec3(.17,.13,.30),smoothstep(-.01,.12,y));c=mix(c,vec3(.014,.06,.22),smoothstep(.07,.36,y));
  c+=vec3(1.,.5,.22)*exp(-sq(length(d-normalize(vec3(.42,.02,1.)))*2.6))*.3;
  float cl=tfbm(vec2(d.x*5.+2.,y*26.));c=mix(c,vec3(.45,.22,.24),smoothstep(.55,.85,cl)*(1.-smoothstep(.04,.24,y))*.5);
  gl_FragColor=vec4(c,1.);//OUT
}`, {}, { side: THREE.BackSide, depthWrite: false })));
  sky.position.z = 300; sky.frustumCulled = false; sky.renderOrder = 6; outside.add(sky);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1500, 1300).rotateX(-Math.PI / 2), shaderMat(/* glsl */`uniform float uT;
void main(){vec2 q=vW.xz;float dist=length(cameraPosition-vW);
  float a=tfbm(q*.16+vec2(uT*.10,uT*.06)),b=tfbm(q*.42-vec2(uT*.13,-uT*.05));float n=a*.6+b*.4;
  vec3 V=normalize(cameraPosition-vW);float fr=pow(1.-max(V.y,0.),3.);
  vec3 c=mix(vec3(.004,.018,.055),vec3(.02,.085,.2),smoothstep(.35,.7,n));
  c+=vec3(.5,.36,.4)*fr*.55*smoothstep(.2,.8,n);
  c+=vec3(.5,.7,1.)*pow(smoothstep(.55,.82,n),3.)*.25;
  float e=max(abs(vW.x)-42.,0.);c+=vec3(.05,.85,1.)*exp(-e*.42)*.55*step(170.,vW.z)*(.55+.9*n);
  gl_FragColor=vec4(mix(c,vec3(.36,.25,.36),smoothstep(180.,800.,dist)*.8),1.);//OUT
}`, { uT: time }));
  sea.position.set(0, -1.2, 330); sea.renderOrder = 5; outside.add(sea);

  // ---------------------------------------------------------------- road deck, tunnel floor: one mirror
  const uCar = { value: new THREE.Vector4(0, 0, 0, 0) }, uDoor = { value: 1 };
  const floor = new MirrorFloor({
    width: 84, depth: 456 - T0, r0: 0.22, strength: 1, blur: 0.0045, lod: 1.4, uniforms: { uCar, uW: wide, uDoor },
    glsl: /* glsl */`uniform vec4 uCar;uniform float uW,uDoor;
float gF; // pixel footprint along x, taken once outside every branch
float ln(float d,float w){float f=gF;return 1.-smoothstep(w,w+f*1.3+.004,abs(d));}
vec4 floorBase(vec3 w){
  gF=fwidth(w.x);float gZ=fwidth(w.z);
  float nA=tnoise(w.xz*3.),nB=tfbm(w.xz*.25);vec3 c;float g=1.;float dist=length(cameraPosition-w);
  if(w.z<176.){
    c=vec3(.013,.014,.016)*(.8+.5*nA);
    c+=vec3(1.,.23,.03)*exp(-(6.2-abs(w.x))*1.9)*.4;
    float o=smoothstep(60.,110.,w.z);
    c+=vec3(.9,.94,1.)*ln(abs(w.x)-3.1,.028)*.75*mix(.35,1.,o);
    c+=vec3(1.,.3,.05)*ln(w.x,.05)*1.1*o;
  }else{
    vec2 t=w.xz/3.,id=floor(t),f=abs(fract(t)-.5);float fw=max(gF,gZ)/3.;
    float seam=smoothstep(.485-fw,.497,max(f.x,f.y))*(1.-smoothstep(.12,.4,fw));
    c=vec3(.0052,.017,.062)*(.62+.8*mix(hash2(id),.5,smoothstep(.2,.7,fw)))*(1.-.6*seam)*(.85+.3*nB);
    g=.36;
    c+=vec3(.9,.94,1.)*ln(abs(w.x)-3.1,.05)*1.3*step(w.z,331.);
    c+=vec3(1.,.36,.08)*ln(w.x,.055)*1.5*step(w.z,331.);
    c+=vec3(.06,.9,1.)*(ln(abs(w.x)-41.2,.16)*2.6+exp(-abs(abs(w.x)-41.2)*.5)*.32);
    // light spilled by the chevron posts
    vec2 q=vec2(abs(w.x)-8.7,(fract((w.z-180.)/16.)-.5)*16.);if(w.z<324.)c+=vec3(.62,.78,1.)*exp(-dot(q,q)*.2)*.2;
    // parking bays
    if(w.z>330.5&&w.z<337.5){float bx=abs(w.x);float b=0.;for(int i=0;i<4;i++)b=max(b,ln(bx-(3.4*float(i)+1.7),.05));c+=vec3(.9)*b*step(bx,12.1);}
    // light pouring out of the building
    vec2 d=vec2(max(abs(w.x)-7.,0.),350.-w.z);
    c+=uDoor*(vec3(1.,.9,.78)*exp(-d.x*.22-max(d.y,0.)*.14)*.6+vec3(1.,.5,.22)*exp(-max(abs(w.x)-40.,0.)*.3-max(d.y,0.)*.24)*.3)*step(w.z,350.5);
  }
  // the car's own light: two merging beams ahead, a red pool behind
  float zf=w.z-(uCar.x+2.2);
  if(uCar.y>0.&&zf>0.){float s=.42+zf*.17;float b=exp(-sq((w.x-.7)/s))+exp(-sq((w.x+.7)/s));c+=vec3(.86,.93,1.)*b*uCar.y*exp(-zf*.075)*smoothstep(0.,1.4,zf)*.85;}
  vec2 r=vec2(w.x/1.9,(w.z-(uCar.x-3.9))/2.3);float rd=exp(-dot(r,r))*uCar.z;c=mix(c,vec3(.62,.0,.004),min(1.,rd*1.15));g*=1.-.6*rd;
  return vec4(c,g);
}` });
  floor.position.set(0, 0, (456 + T0) / 2); floor.renderOrder = 4; scene.add(floor);

  // light posts: chevrons lying along the road
  const post = mergeBoxes([[0.16, 0.16, 3.1, at(0.62, 0.55, 1.35, -0.3, 0.42, 0)], [0.16, 0.16, 3.1, at(0.62, 0.12, -1.35, 0, -0.42, 0)]]);
  const posts = both(new THREE.InstancedMesh(post, lightMat(0xeaf4ff, 2.3), 20)), M = new THREE.Matrix4();
  posts.count = 18;
  for (let i = 0; i < 9; i++) { const z = 188 + i * 16; posts.setMatrixAt(i, M.makeTranslation(8, 0, z)); posts.setMatrixAt(i + 9, M.makeRotationZ(0).makeScale(-1, 1, 1).setPosition(-8, 0, z)); }
  posts.material.side = THREE.DoubleSide; posts.frustumCulled = false; outside.add(posts);

  // ---------------------------------------------------------------- the dealership
  const building = new THREE.Group(); building.position.z = BZ; scene.add(building);
  const roofShape = new THREE.Shape(); const RX = 40, C = 6; roofShape.moveTo(-RX + C, 0); [[RX - C, 0], [RX, C], [RX, BD - C], [RX - C, BD], [-RX + C, BD], [-RX, BD - C], [-RX, C]].forEach(([x, y]) => roofShape.lineTo(x, y));
  const slab = both(new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 1, bevelEnabled: false }).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x030406 }))); slab.position.y = 8.2; building.add(slab);
  const tex = new THREE.CanvasTexture(drawRoof()); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; D.roofTexture = tex;
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(80, 52), new THREE.MeshBasicMaterial({ map: tex, transparent: true, color: new THREE.Color(1.5, 1.5, 1.5), depthWrite: false })); roof.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0))); roof.position.set(0, 8.23, 26); roof.renderOrder = 1; building.add(roof); D.roof = roof;
  if (assets.helicopter) { const h = assets.helicopter.clone(true); const b = new THREE.Box3().setFromObject(h), c = b.getCenter(new THREE.Vector3()), s = 12 / (b.max.x - b.min.x); h.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.envMapIntensity = 1.4; } }); h.position.set(-c.x * s, -b.min.y * s, -c.z * s); h.scale.setScalar(s); const g = new THREE.Group(); g.add(h); g.position.set(-26, 8.25, 37); g.rotation.y = 0.7; building.add(g); }
  // front: copper fascia, mullions, glass, and the lit portal in the shape of the mark
  const fascia = both(new THREE.Mesh(new THREE.PlaneGeometry(72, 1.7), shaderMat('void main(){float g=.8+.35*tfbm(vec2(vW.x*.7,vW.y*6.));vec3 c=vec3(.15,.055,.02)*g*(.5+.8*(1.-smoothstep(5.6,7.2,vW.y)));c+=vec3(1.,.36,.08)*exp(-(vW.y-5.5)*8.)*.8;gl_FragColor=vec4(c,1.);//OUT\n}')));
  fascia.rotation.y = Math.PI; fascia.position.set(0, 6.35, 0.1); building.add(fascia);
  const mull = []; for (let i = -9; i <= 9; i++) if (Math.abs(i) > 1) mull.push([0.12, 5.5, 0.18, at(i * 4, 2.75, 0.15)]); mull.push([72, 0.1, 0.18, at(0, 5.5, 0.15)]); for (const s of [-1, 1]) mull.push([1.2, 8, 1.2, at(s * 36.4, 3.6, 0.4)]);
  building.add(both(new THREE.Mesh(mergeBoxes(mull), new THREE.MeshBasicMaterial({ color: 0x050506 }))));
  const port = []; for (let i = 0; i < 5; i++) { const o = i * 0.62, z = -0.75; for (const s of [-1, 1]) port.push(bar(s * (9.6 - o), 0, s * (0.9 - Math.min(o, 0.86)), 8.55 - o * 0.72, z, 0.24, 0.24)); }
  const portal = both(new THREE.Mesh(mergeBoxes(port), lightMat(0xf4f8ff, 2.4))); building.add(portal);
  const crest = both(new THREE.Mesh(mergeBoxes([bar(-1.5, 9.4, 0, 10.9, -0.75, 0.6, 0.3), bar(0, 10.9, 1.5, 9.4, -0.75, 0.6, 0.3)]), lightMat(0xff4d12, 1.5))); building.add(crest);

  // parked cars: one draw call each
  const bays = [-3, -2, -1, 1, 2, 3], order = [5, 2, 3, 1, 4, 0], parkPaint = ['#3f6fb5', '#15171b', '#0f5a35', '#4f86c9', '#e0a106', '#dfe3e6'];
  D.parked = bays.map((b, i) => { const car = new Car(CARS[order[i]].id, { paint: parkPaint[i], full: false, lodVisible: true }); car.group.position.set(b * 3.4, 0, 334); building.parent.add(car.group); return car; });

  // ---------------------------------------------------------------- hero car
  // Not a copy: it is the car from the gear-lever room, so whichever one is on show makes the whole trip.
  const paths = CARS.map((c) => path(rows(c))), PSI = YAW + TURN; let hero = null, sample = paths[0], pipes = CARS[0].rig.pipes, lastZ = null;
  // exhaust: two flames and a puff of smoke, handed over with the car
  const fx = new THREE.Group();
  const flames = [0, 1].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareTexture(), blending: THREE.AdditiveBlending, depthWrite: false, color: 0xbfd8ff })); s.visible = false; s.renderOrder = 6; fx.add(s); return s; });
  const SM = 28, sp = new Float32Array(SM * 3), sa = new Float32Array(SM), smoke = [];
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('a', new THREE.BufferAttribute(sa, 1));
  const smokePts = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 900 } }, vertexShader: 'attribute float a;varying float vA;uniform float uH;void main(){vA=a;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=uH*(.28+1.1*(1.-a))/-m.z;gl_Position=projectionMatrix*m;}', fragmentShader: 'varying float vA;void main(){float d=length(gl_PointCoord-.5);float s=1.-smoothstep(.05,.5,d);gl_FragColor=vec4(vec3(.62,.68,.78),s*vA*.2);}' }));
  smokePts.visible = false; smokePts.frustumCulled = false; smokePts.renderOrder = 4; fx.add(smokePts);
  D.revT = 9;
  D.rev = () => { D.revT = 0; smoke.length = 0; for (let i = 0; i < SM; i++) smoke.push({ d: Math.random() * 0.35, o: pipes[i % 2], v: [(Math.random() - 0.5) * 0.7, 0.15 + Math.random() * 0.5, -1.1 - Math.random() * 1.6] }); };

  const from = { position: new THREE.Vector3(), look: new THREE.Vector3() };
  const D2 = {
    get hero() { return hero; }, get fuming() { return smokePts.visible || flames.some((f) => f.visible); }, index: -1, floor, outside, building, tube, portal,
    setHero(i) {
      D.index = i; hero = slider.slots[i].car; sample = paths[i]; pipes = CARS[i].rig.pipes; lastZ = null; hero.group.add(fx); flames.forEach((f, k) => f.position.set(...pipes[k])); smoke.length = 0; D.revT = 9;
      // the car that just arrived is not already standing in one of the other bays
      let k = 0; const rest = order.filter((o) => o !== i); rest.push(rest[0]); D.parked.forEach((c) => c.setModel(CARS[rest[k++]].id));
    },
    // p drives everything; returns true while something still moves on its own
    update(p, dt) {
      const k = sample(p), z = k[10]; D.p = p;
      if (lastZ === null) lastZ = z;
      const l = lane(z), v = Math.abs(z - lastZ); hero.spin((z - lastZ) / Math.cos(l.yaw)); hero.steer(l.steer); lastZ = z;
      // weight goes to the back under power and to the front when it eases off
      const pitch = -0.02 * smooth(START, 0.012, p) * (1 - smooth(0.036, 0.052, p)) + 0.012 * smooth(0.048, 0.06, p) * (1 - smooth(0.064, 0.09, p)) - 0.013 * smooth(0.69, 0.705, p) * (1 - smooth(0.76, 0.8, p));
      slider.move({ x: l.x - X0, z: z - ZH, yaw: l.yaw - PSI, pitch });
      const drive = smooth(0.69, 0.72, p), lamps = smooth(0.232, 0.275, p), early = 1 - smooth(0.1, 0.15, p);
      if (hero.reveal) hero.reveal.value = Math.max(early, lamps);
      hero.setLights(Math.max(early, 0.45 + 0.55 * lamps, drive), Math.max(0.35, 0.5 * early, smooth(0.5, 0.55, p)));
      if (hero.flares) for (const f of hero.flares) { const front = p < 0.44 ? Math.max(0.95 * early, 0.5 * lamps) : 0; f.material.opacity = front; f.visible = front > 0.02; }
      uCar.value.set(z, Math.max(drive * (1 - 0.6 * smooth(0.89, 0.92, p)), 0.3 * smooth(0.02, 0.034, p) * (1 - smooth(0.07, 0.12, p))), drive * (1 - smooth(0.89, 0.92, p)) , 0);
      wide.value = 0.055 + 0.21 * smooth(0.68, 0.76, p); bright.value = 1 + 0.7 * smooth(0.7, 0.78, p);
      tunnel.uRibW.value = wide.value + 0.03;
      tunnel.uTun.value = smooth(T0 - 5, T0 + 7, z) * (1 - smooth(150, 178, z));
      time.value += dt * (p > 0.78 && p < 0.97 ? 1 : 0);
      const near = p < 0.985, out = p > 0.69 && near; outside.visible = out; building.visible = p > 0.72 && near; floor.visible = hero.group.visible = near; tube.visible = p < 0.87; cap.visible = p < 0.87 && p >= GONE;
      D.parked.forEach((c) => { c.group.visible = p > 0.8 && p < 0.976; }); D.roof.visible = p < 0.962; posts.visible = p < 0.95;
      floor.shade([{ x: l.x, z, yaw: l.yaw, s: 1 }, ...(p > 0.8 ? D.parkShade : [])]);
      let live = v > 1e-5;
      if (D.revT < 1.6) {
        D.revT += dt; live = true; const f = D.revT < 0.75 ? (0.35 + Math.random() * 0.9) * (1 - D.revT / 0.8) : 0;
        flames.forEach((s) => { s.visible = f > 0.02; const q = 0.7 + f * 1.4; s.scale.set(q, q, 1); s.material.opacity = Math.min(1, f * 1.5); s.material.color.set(Math.random() > 0.45 ? 0xbcd6ff : 0xffa050); });
        smokePts.visible = D.revT < 1.55; smoke.forEach((s, i) => { const t = Math.max(0, D.revT - s.d), l = clamp(1 - t / 1.15); sp[i * 3] = s.o[0] + s.v[0] * t; sp[i * 3 + 1] = s.o[1] + 0.02 + s.v[1] * t; sp[i * 3 + 2] = s.o[2] + s.v[2] * t * (1 - t * 0.3); sa[i] = t > 0 ? l : 0; });
        sg.attributes.position.needsUpdate = sg.attributes.a.needsUpdate = true; smokePts.material.uniforms.uH.value = core.height * core.scale;
      } else { smokePts.visible = false; }
      return live;
    },
    // room: writes the gear-lever camera. Leaving it, the camera first closes in on the lane, then runs ahead of the car.
    pose(p, cam, room) {
      const k = sample(p), az = k[1] * Math.PI / 180, el = k[2] * Math.PI / 180, port = core.portrait;
      const top = smooth(40, 80, k[2]), r = k[3] * (port ? 1.5 * (1 + (core.view.roadFar - 1) * (1 - smooth(0.68, 0.73, p))) + 0.55 * smooth(0.5, 0.56, p) * (1 - smooth(0.69, 0.74, p)) + 1.05 * smooth(0.86, 0.9, p) * (1 - smooth(0.945, 0.97, p)) : 1), tz = k[6] + k[7] * k[10];
      cam.look.set(k[4], k[5], tz);
      cam.position.set(k[4] + r * Math.sin(az) * Math.cos(el), Math.max(0.34, k[5] + r * Math.sin(el)), tz + r * Math.cos(az) * Math.cos(el));
      // a phone needs more distance than the tunnel is wide: slide along the wall instead of going through it
      const walls = (x) => (port ? x / (1 + (x / 5.7) ** 6) ** (1 / 6) : x); if (p >= 0.075 && p < 0.7) cam.position.x = walls(cam.position.x);
      cam.fov = k[8]; cam.sx = port ? 0 : k[9] + (p < 0.69 ? Math.max(0, 1.78 - core.width / core.height) * 0.3 : 0); cam.sy = port ? core.view.road * (1 - smooth(0.68, 0.73, p)) + core.view.hall * smooth(0.95, 0.985, p) : 0; cam.top = top;
      if (p < 0.075) {
        const l = lane(k[10]); cam.position.x = walls(cam.position.x + l.x); cam.look.x += l.x; room(from);
        const side = smooth(START, port ? 0.021 : 0.027, p), along = smooth(port ? 0.006 : START, port ? 0.032 : 0.034, p), eye = smooth(START, 0.024, p), mix = THREE.MathUtils.lerp;
        cam.position.set(mix(from.position.x, cam.position.x, side), mix(from.position.y, cam.position.y, side), mix(from.position.z, cam.position.z, along));
        cam.look.lerpVectors(from.look, cam.look, eye); cam.fov = mix(from.fov, cam.fov, along); cam.sx *= along; cam.sy = mix(from.sy, cam.sy, smooth(0.02, 0.066, p));
      }
      if (D.revT < 0.6 && !D.calm) { const s = 0.006 * (1 - D.revT / 0.6); cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; }
    },
    setVisible(v) { D.active = v; floor.visible = v; if (!v) { D.revT = 9; smokePts.visible = false; flames.forEach((f) => { f.visible = false; }); tube.visible = cap.visible = outside.visible = building.visible = false; D.parked.forEach((c) => { c.group.visible = false; }); tunnel.uTun.value = 0; } },
  };
  Object.defineProperties(D, Object.getOwnPropertyDescriptors(D2));
  D.parkShade = bays.map((b) => ({ x: b * 3.4, z: 334, yaw: 0, s: 1 }));
  return D;
}

// Everything on the roof is one texture: mark, name, helipad, skylight.
export function drawRoof(c = document.createElement('canvas')) {
  c.width = 2048; c.height = 1331; const g = c.getContext('2d'), k = 2048 / 80; g.clearRect(0, 0, c.width, c.height);
  g.save(); g.scale(k, k); g.lineCap = 'butt'; g.lineJoin = 'miter';
  const line = (pts, w, col, blur = 0) => { g.strokeStyle = col; g.lineWidth = w; g.shadowColor = col; g.shadowBlur = blur * k; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  // the mark: nested peaks, the summit in orange. canvas top = far edge of the roof
  const cx = 33; line([[cx - 4.2, 9.6], [cx, 5.4], [cx + 4.2, 9.6]], 1.5, '#ff5a1f', 0.5);
  for (let i = 0; i < 4; i++) { const o = i * 1.75; line([[cx - 13.5 + o, 34.4], [cx, 11.2 + o * 1.72], [cx + 13.5 - o, 34.4]], 0.62, '#f6f9ff', 0.55); }
  g.fillStyle = '#fff'; g.shadowColor = '#cfe0ff'; g.shadowBlur = 0.9 * k; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = '800 10.5px "Archivo Variable", Archivo, sans-serif'; g.fontStretch = 'expanded'; try { g.letterSpacing = '-0.2px'; } catch { /* optional */ }
  g.fillText('ĐỈNH', cx, 47.2);
  // helipad
  const hx = 66, hy = 15; g.shadowBlur = 0.4 * k; g.strokeStyle = '#f3f6fb'; g.lineWidth = 0.35; g.beginPath(); g.arc(hx, hy, 9.4, 0, 7); g.stroke();
  for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, r = i % 6 ? 8.6 : 8; line([[hx + Math.cos(a) * r, hy + Math.sin(a) * r], [hx + Math.cos(a) * 9, hy + Math.sin(a) * 9]], 0.16, '#cfd8e6'); }
  g.strokeStyle = '#ff5a1f'; g.lineWidth = 0.7; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(hx, hy, 5, i * Math.PI / 2 + 0.2, (i + 1) * Math.PI / 2 - 0.2); g.stroke(); }
  // round skylight with a red car under it
  const sx = 66, sy = 36; g.strokeStyle = '#eef2f8'; g.lineWidth = 0.3; g.beginPath(); g.arc(sx, sy, 5, 0, 7); g.stroke(); g.save(); g.translate(sx, sy); g.rotate(1.1); g.fillStyle = '#d0121a'; g.shadowColor = '#ff2a2a'; g.beginPath(); g.roundRect(-1.35, -3, 2.7, 6, 1); g.fill(); g.fillStyle = '#12060a'; g.shadowBlur = 0; g.beginPath(); g.roundRect(-1, -1.5, 2, 1.3, 0.4); g.roundRect(-1, 1, 2, 0.9, 0.3); g.fill(); g.restore();
  // stair void and vents
  g.shadowBlur = 0.3 * k; line([[4, 7], [10, 7], [10, 12]], 0.4, '#ffe2c4', 0.4); g.fillStyle = '#0a0d12'; g.fillRect(4, 18, 9, 24); g.shadowBlur = 0; g.fillStyle = '#29303c'; for (let i = 0; i < 24; i++) g.fillRect(12.4, 18.3 + i, 0.18, 0.35);
  g.restore(); return c;
}
