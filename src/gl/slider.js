import * as THREE from 'three';
import { MirrorFloor } from './floor.js';
import { NOISE, both, clamp, inOut, outExpo, smooth } from './core.js';
import { Car, words } from './cars.js';
import { CARS } from '../data.js';
import { FLAT, HALF, HOME_X, HOME_Z, PX, ROOM, SHOULDER, TO_ROOM, TOP, TURN, YAW, ZR } from './stage.js';
import { bar, lightMat, mergeBoxes } from './build.js';

const DUR = 1250;
// style: 0 plaster, 1 timber boards. strip: ceiling light. shaft: window light falling across the wall.
const ROOMS = [
  { top: 0x767d7f, bot: 0x4c5254, flo: 0x4a5053, p: [0, 0, 0.3, 0.75], word: [0xf3f6f7, 0x6c7276], tone: 'dark-bg' },
  { top: 0x8f9698, bot: 0x636a6c, flo: 0x656c6f, p: [0, 0, 0.4, 0.8], word: [0x3a63e8, 0x0a1a55], tone: 'dark-bg' },
  { top: 0x1d1f22, bot: 0x0f1012, flo: 0x111214, p: [1, 1, 0, 0.55], word: [0xffcf4a, 0x7a4c00], tone: 'dark-bg' },
  { top: 0xf1efeb, bot: 0xd2cdc8, flo: 0xb9b4ae, p: [0, 0, 0.8, 1], word: [0x30353d, 0x0a2036], tone: 'light-bg' },
  { top: 0xecceae, bot: 0xcba27b, flo: 0xa98a70, p: [0, 0, 0.55, 1], word: [0xd8142c, 0x46040e], tone: 'light-bg' },
  { top: 0x17191a, bot: 0x0b0c0c, flo: 0x0d0e10, p: [1, 1, 0, 0.55], word: [0xffb27a, 0xc84a12], tone: 'dark-bg' },
];

const ROOM_GLSL = /* glsl */`
uniform vec3 uTop[2],uBot[2],uFlo[2];uniform vec4 uP[2];uniform float uSplit,uEdge,uLit;`;

export function createSlider(core, env) {
  const group = new THREE.Group(); group.position.set(PX, 0, ZR); group.rotation.y = TURN; core.scene.add(group);
  const u = {
    uTop: { value: [new THREE.Color(), new THREE.Color()] }, uBot: { value: [new THREE.Color(), new THREE.Color()] }, uFlo: { value: [new THREE.Color(), new THREE.Color()] },
    uP: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uSplit: { value: -99 }, uEdge: { value: 0 }, uLit: { value: 1 }, uShy: { value: 0 }, uHead: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
  // Five walls in one mesh. u runs along each wall so one material covers them all; the way out is an opening in the right-hand wall.
  const P = [], U = [], I = [], { left, mouth, back, front, high } = ROOM, quad = (a, b, c, d, ua, ub) => { const k = P.length / 3; P.push(...a, ...b, ...c, ...d); U.push(ua, ub, ub, ua); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  quad([left, 0, back], [mouth, 0, back], [mouth, high, back], [left, high, back], left, mouth);
  quad([left, 0, front], [left, 0, back], [left, high, back], [left, high, front], left - 18.6, left);
  quad([mouth, 0, front], [left, 0, front], [left, high, front], [mouth, high, front], 60, 96);
  quad([left, high, back], [mouth, high, back], [mouth, high, front], [left, high, front], -999, -999);
  const door = new THREE.Shape([[back, 0], [PX - HALF, 0], [PX - HALF, SHOULDER], [PX - FLAT, TOP], [PX + FLAT, TOP], [PX + HALF, SHOULDER], [PX + HALF, 0], [front, 0], [front, high], [back, high]].map(([x, y]) => new THREE.Vector2(x, y)));
  { const g = new THREE.ShapeGeometry(door), q = g.attributes.position, k = P.length / 3; for (let i = 0; i < q.count; i++) { P.push(mouth, q.getY(i), q.getX(i)); U.push(mouth + q.getX(i) - back); } for (let i = 0; i < g.index.count; i += 3) I.push(k + g.index.getX(i), k + g.index.getX(i + 1), k + g.index.getX(i + 2)); }
  const shell = new THREE.BufferGeometry(); shell.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); shell.setAttribute('aU', new THREE.Float32BufferAttribute(U, 1)); shell.setIndex(I);
  const wall = both(new THREE.Mesh(shell, new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: 'attribute float aU;varying vec3 vW;void main(){vW=vec3(aU,position.y,0.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: /* glsl */`varying vec3 vW;${NOISE}${ROOM_GLSL}
vec3 room(vec3 top,vec3 bot,vec4 p,float wx){
  vec3 c=mix(bot,top,smoothstep(-.5,6.5,vW.y));
  if(p.x>.5){
    float cx=vW.x/.46,id=floor(cx),f=fract(cx),w=wx/.46;
    float grain=fbm(vec2(vW.x*11.,vW.y*.55+id*9.));
    c*=(.45+1.1*hash1(id))*(.45+1.1*grain);
    c*=.35+.65*smoothstep(0.,.05+w,f)*smoothstep(0.,.05+w,1.-f);
    float knot=smoothstep(.72,.9,vnoise(vec2(vW.x*3.,vW.y*1.7)));c*=1.-.5*knot;
    c+=p.y*vec3(.72,.86,.94)*exp(-max(5.15-vW.y,0.)*1.15)*(.12+.4*grain*(.4+.6*hash1(id+3.)));
    c+=p.y*vec3(.8,.92,1.)*(1.-smoothstep(.05,.11,abs(vW.y-5.2)))*3.4;
  }else{
    c*=.9+.2*fbm(vW.xy*.38);c*=.965+.07*fbm(vW.xy*vec2(2.6,2.1)+9.);
    c*=.985+.03*vnoise(vW.xy*42.);
    float d=vW.x*.62-vW.y*1.05;
    float s=smoothstep(-1.2,.6,d+2.2)*(1.-smoothstep(1.6,3.6,d+2.2))+.6*smoothstep(4.6,5.6,d+2.2)*(1.-smoothstep(6.2,8.,d+2.2));
    c*=1.+p.z*.34*s-.05;
    c*=1.-.22*smoothstep(4.,13.,abs(vW.x));
  }
  c*=.72+.28*smoothstep(0.,1.6,vW.y);
  return c;
}
void main(){
  float k=step(uSplit,vW.x);
  float wx=fwidth(vW.x); // taken before the rooms branch: derivatives are undefined inside
  vec3 c=k>.5?room(uTop[0],uBot[0],uP[0],wx):room(uTop[1],uBot[1],uP[1],wx);
  float d=vW.x-uSplit;
  c+=uEdge*(vec3(.72,.9,1.)*exp(-abs(d)*1.1)*.55+vec3(1.)*(1.-smoothstep(.03,.09,abs(d)))*3.);
  float wy=fwidth(vW.y);c+=vec3(1.)*(1.-smoothstep(.012,.03+wy*1.5,abs(vW.y-.03)))*.25*(.03/(.03+wy));
  if(vW.x<-500.)c=mix(uTop[1],uBot[1],.4)*.55;
  gl_FragColor=vec4(c*uLit,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` })));
  wall.renderOrder = 4; group.add(wall);
  // the edge of the way out, lit like the ribs that follow
  const e = [[-HALF, 0], [-HALF, SHOULDER], [-FLAT, TOP], [FLAT, TOP], [HALF, SHOULDER], [HALF, 0]], rim = []; for (let i = 0; i < 5; i++) rim.push(bar(...e[i], ...e[i + 1], 0, 0.1, 0.1));
  const frame = both(new THREE.Mesh(mergeBoxes(rim), lightMat(0xf2f7ff, 2.6))); frame.rotation.y = -TURN; frame.position.set(mouth - 0.05, 0, PX); group.add(frame);
  const floor = new MirrorFloor({
    width: ROOM.mouth - ROOM.left, depth: 57, r0: 0.16, strength: 0.95, blur: 0.0042, lod: 1.5, uniforms: u,
    glsl: /* glsl */`${ROOM_GLSL}uniform vec4 uHead;uniform float uShy;
${TO_ROOM}
vec4 floorBase(vec3 w){
  w=toRoom(w);
  float k=step(uSplit,w.x);vec3 c=k>.5?uFlo[0]:uFlo[1];vec4 p=k>.5?uP[0]:uP[1];
  c*=.93+.14*fbm(w.xz*.5);
  c*=1.-.3*smoothstep(3.,12.,length(w.xz-vec2(0.,1.)));
  float dark=p.x;
  // painted lane lines in the dark rooms
  float l1=w.z-2.15+w.x*.10,l2=w.z+1.7+w.x*.02,f1=fwidth(l1),f2=fwidth(l2);
  c+=dark*vec3(.85,.9,1.)*((1.-smoothstep(.016,.034+f1*1.5,abs(l1)))*(.03/(.03+f1))*smoothstep(-3.4,-1.6,w.x)*step(w.x,2.9)*.9+(1.-smoothstep(.01,.024+f2*1.5,abs(l2)))*(.02/(.02+f2))*step(1.,w.x)*.55);
  // headlight spill
  vec2 q=w.xz-uHead.xy;c+=uHead.w*vec3(.8,.9,1.)*exp(-dot(q,q)*.22)*.32;
  float d=w.x-uSplit;c+=uEdge*vec3(.72,.9,1.)*exp(-abs(d)*1.4)*.5;
  return vec4(c*uLit,mix(.62,1.15,dark)*(1.-uShy*dark*smoothstep(11.5,14.,w.z)));
}` });
  floor.position.set((ROOM.left + ROOM.mouth) / 2, 0, ROOM.back + 28.5); floor.renderOrder = 4; group.add(floor);

  // cars and extruded names
  const slots = CARS.map((c, i) => {
    const car = new Car(c.id, { paint: c.paint.slider, accent: c.paint.sliderAccent, reveal: c.id === 'bugatti-chiron' });
    car.addFlares(...c.flare); car.group.visible = false; core.scene.add(car.group); // in the world, not in the room: it leaves
    const w = words[c.id]; const box = new THREE.Box3().setFromObject(w), width = box.max.x - box.min.x;
    const r = ROOMS[i], a = { value: new THREE.Color(r.word[0]) }, b = { value: new THREE.Color(r.word[1]) };
    const mat = new THREE.MeshStandardMaterial({ metalness: 0.35, roughness: 0.32, envMapIntensity: 0.85 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uA = a; s.uniforms.uB = b; s.uniforms.uLit = u.uLit;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vL;varying float vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position.xy;vF=step(.5,normal.z);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uA,uB;uniform float uLit;varying vec2 vL;varying float vF;').replace('#include <color_fragment>', 'float st=fract(sin(floor(vL.x*46.)*91.7)*4375.5);float vg=smoothstep(-.05,1.02,vL.y+st*.16-.08);diffuseColor.rgb=mix(uB,uA,vg)*mix(1.5,1.,vF);').replace('#include <opaque_fragment>', 'outgoingLight=(outgoingLight+diffuseColor.rgb*.22)*uLit;\n#include <opaque_fragment>');
    };
    mat.customProgramCacheKey = () => 'word';
    const letters = []; w.traverse((o) => { if (o.isMesh) { o.material = mat; both(o); letters.push(o); } });
    letters.sort((p, q) => p.position.x - q.position.x);
    group.add(w); w.visible = false;
    return { car, word: w, width, letters, room: r, prevX: 0, lx: 0, yaw: YAW, pitch: 0 };
  });

  // three thin bars trailing the car, in its own colour: scaleX 1 to 0, 0.08 s apart
  const streaks = [[0.3, 7.5, 0.05], [0.55, 6.2, 0.028], [0.84, 7, 0.038]].map(([y, len, h]) => {
    const g = new THREE.PlaneGeometry(1, h); g.translate(-0.5, 0, 0);
    const m = both(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })));
    m.position.y = y; m.userData.len = len; m.visible = false; group.add(m); return m;
  });

  const setRoom = (slot, i) => { const r = ROOMS[i]; u.uTop.value[slot].set(r.top); u.uBot.value[slot].set(r.bot); u.uFlo.value[slot].set(r.flo); u.uP.value[slot].set(...r.p); };

  const NONE = { x: 0, z: 0, yaw: 0, pitch: 0 };
  const EYE = 1.62, lookY = () => (core.portrait ? 1.35 : 1.42);
  slots.forEach((s) => { s.rise = Math.max(...s.letters.map((l) => { l.geometry.computeBoundingBox(); return l.geometry.boundingBox.max.y * l.scale.y; })); });
  const scaleWords = () => slots.forEach((s) => { const k = Math.min(S.view * 0.86 / s.width, core.portrait ? 2.2 : 2.25); s.word.scale.setScalar(k); s.word.position.set(0, 0, -2.7); s.k = k; s.base = (core.portrait ? 1.7 : 1.62 + (2.25 - k) * 0.42) / k; });
  const S = {
    group, floor, index: 5, from: -1, t: 1, busy: false, reduced: false, view: 10, free: null, lift: 0, mid: 0, off: { x: 0, z: 0, yaw: 0, pitch: 0 }, lit: u.uLit, shy: u.uShy, tone: () => ROOMS[S.index].tone, slots,
    layout() {
      const a = core.width / core.height, half = Math.tan(THREE.MathUtils.degToRad(15));
      S.dist = Math.max(9.3, 6.4 / (2 * half * a)); S.lift = 0; S.mid = core.height / 2;
      // Small screens: the words take a fixed number of pixels at the bottom, so the car and its name are fitted into what is left above them.
      const fit = S.free && (core.portrait || core.height < 620), H = core.height, down = (d) => Math.atan((EYE - lookY()) / d);
      const py = (d, y, z) => { const f = down(d), c = Math.cos(f), s = Math.sin(f), h = d - z, v = y - EYE; return H / 2 * (1 - (h * s + v * c) / (h * c - v * s) / half); };
      const size = (d) => { S.view = 2 * half * (d + 3) * a; scaleWords(); return [Math.min(...slots.map((s) => py(d, (s.base + s.rise) * s.k, -2.7))), py(d, 0, HOME_Z + 2)]; };
      let [top, foot] = size(S.dist);
      if (fit) {
        const room = S.free.bottom - S.free.top, most = S.dist * 1.9;
        while (foot - top > room && S.dist < most) { S.dist *= 1.04; [top, foot] = size(S.dist); }
        S.lift = Math.max(0, foot - S.free.bottom) / H; S.mid = (top + foot) / 2 - S.lift * H;
      }
    },
    pose(cam) { cam.position.set(PX - S.dist, EYE, ZR); cam.look.set(PX, lookY(), ZR); cam.fov = 30; cam.sx = 0; cam.sy = S.lift; },
    show(i) {
      S.index = i; S.t = 1; S.busy = false; S.from = -1;
      setRoom(0, i); setRoom(1, i); u.uSplit.value = 99; u.uEdge.value = 0;
      slots.forEach((s, k) => { const on = k === i; s.car.group.visible = s.word.visible = on; if (on) { place(s, HOME_X, 0, 1); s.letters.forEach((l) => { l.position.y = s.base; }); s.car.head = -1; s.car.setLights(1, 0.5); if (s.car.reveal) s.car.reveal.value = 1; } });
      streaks.forEach((m) => { m.visible = false; });
      core.dirty = true;
    },
    // the drive pushes the car on show along its lane; the gear change it may still be finishing carries on underneath
    move(o) { Object.assign(S.off, o); put(slots[S.index]); },
    rest() { S.off.x = S.off.z = S.off.yaw = S.off.pitch = 0; slots[S.index].car.steer(0); if (!S.busy) S.show(S.index); },
    get hero() { return slots[S.index]; },
    go(i) {
      if (i === S.index) return false;
      if (S.busy) S.show(S.index);
      if (S.reduced) { S.show(i); return true; }
      S.from = S.index; S.index = i; S.t = 0; S.busy = true; S.fired = false; S.blink = 0;
      setRoom(0, S.from); setRoom(1, i);
      const s = slots[i]; s.car.group.visible = s.word.visible = true; s.prevX = -12; s.letters.forEach((l) => { l.position.y = -1.4; }); s.car.setLights(0.05, 0.9);
      slots[S.from].prevX = HOME_X;
      const m = streaks; const light = s.room.tone === 'light-bg';
      m.forEach((k) => { k.material.color.set(CARS[i].paint.slider).multiplyScalar(light ? 1 : 2.4); k.material.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending; k.material.needsUpdate = true; });
      return true;
    },
    update(dt) {
      if (!S.busy) return false;
      S.t = Math.min(1, S.t + (dt * 1000) / DUR); const ms = S.t * DUR;
      const edge = S.view * 0.5 + 2.5, sp = inOut(clamp((ms - 40) / 760));
      u.uSplit.value = -edge + sp * edge * 2; u.uEdge.value = smooth(0, 0.08, sp) * (1 - smooth(0.92, 1, sp));
      const out = slots[S.from], inc = slots[S.index];
      // leaving car
      const a = clamp(ms / 560), ox = HOME_X + a * a * a * (edge + 5);
      place(out, ox, 0, 1 - smooth(0, 0.5, a)); out.car.setLights(1 - a, 0.5 + a * 0.5);
      if (a >= 1) out.car.group.visible = false;
      out.letters.forEach((l, k) => { const q = clamp((ms - k * 18) / 260); l.position.y = out.base - q * q * (out.base + 1.4); });
      if (ms > 420) out.word.visible = false;
      // arriving car: brakes hard, nose dips, body settles
      const b = clamp((ms - 170) / 900), e = outExpo(b), start = -edge - 3.5, ix = start + (HOME_X - start) * e;
      const settle = Math.max(0, ms - 560) / 1000, pitch = b < 1 || settle < 0.7 ? 0.03 * Math.exp(-settle * 5) * Math.cos(settle * 15) * smooth(0.18, 0.5, b) : 0;
      place(inc, ix, pitch * (1 - smooth(0.9, 1, S.t)), smooth(0.25, 0.95, b));
      inc.letters.forEach((l, k) => { const q = clamp((ms - 330 - k * 48) / 720); l.position.y = -1.4 + outExpo(q) * (inc.base + 1.4); });
      // headlights double-flick once parked
      const h = ms - 960; inc.car.setLights(h < 0 ? 0.05 : h < 60 ? 0.8 : h < 120 ? 0.15 : clamp((h - 120) / 110), 0.9 - 0.4 * S.t);
      streaks.forEach((m, k) => { const q = clamp((ms - 360 - k * 80) / 620); m.visible = q > 0 && q < 1; m.scale.x = Math.max(1e-4, (1 - outExpo(q)) * m.userData.len); m.position.x = ix - 1.5; m.position.z = HOME_Z - 0.6 + k * 0.35; });
      if (S.t >= 1) S.show(S.index);
      return true;
    },
  };
  function place(s, x, pitch, turn) {
    s.car.spin(x - s.prevX); s.prevX = s.lx = x; s.yaw = THREE.MathUtils.lerp(Math.PI / 2 - 0.12, YAW, turn); s.pitch = pitch; put(s);
  }
  function put(s) {
    const g = s.car.group, o = s === slots[S.index] ? S.off : NONE;
    g.position.set(PX - HOME_Z + o.x, 0, ZR + s.lx + o.z); g.rotation.y = s.yaw + TURN + o.yaw; if (s.car.body) s.car.body.rotation.x = s.pitch + o.pitch;
  }
  S.shadows = () => { const l = []; slots.forEach((s) => { if (s.car.group.visible) l.push({ x: s.car.group.position.x, z: s.car.group.position.z, yaw: s.car.group.rotation.y, s: 1 }); }); floor.shade(l); const c = slots[S.index].car, g = c.group, a = g.rotation.y - TURN; u.uHead.value.set(g.position.z - ZR + 3.7 * Math.sin(a), PX - g.position.x + 3.7 * Math.cos(a), 0, c.head * (ROOMS[S.index].p[0] ? 1 : 0.25)); };
  S.env = () => (ROOMS[S.index].p[0] ? env.dark : env.studio);
  return S;
}
