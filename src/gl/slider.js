import * as THREE from 'three';
import { MirrorFloor } from './floor.js';
import { NOISE, both, clamp, inOut, outExpo, smooth } from './core.js';
import { Car, words } from './cars.js';
import { CARS } from '../data.js';

const YAW = THREE.MathUtils.degToRad(57), HOME_X = 0.3, HOME_Z = 0.7, DUR = 1250;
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
uniform vec3 uTop[2],uBot[2],uFlo[2];uniform vec4 uP[2];uniform float uSplit,uEdge;`;

export function createSlider(core, env) {
  const group = new THREE.Group(); core.scene.add(group);
  const u = {
    uTop: { value: [new THREE.Color(), new THREE.Color()] }, uBot: { value: [new THREE.Color(), new THREE.Color()] }, uFlo: { value: [new THREE.Color(), new THREE.Color()] },
    uP: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uSplit: { value: -99 }, uEdge: { value: 0 }, uHead: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
  const wall = both(new THREE.Mesh(new THREE.PlaneGeometry(64, 18), new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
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
  c+=vec3(1.)*(1.-smoothstep(.012,.03,abs(vW.y-.03)))*.25;
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` })));
  wall.position.set(0, 9, -4.6); group.add(wall);

  const floor = new MirrorFloor({
    width: 64, depth: 60, r0: 0.16, strength: 0.95, blur: 0.0042, lod: 1.5, uniforms: u,
    glsl: /* glsl */`${ROOM_GLSL}uniform vec4 uHead;
vec4 floorBase(vec3 w){
  float k=step(uSplit,w.x);vec3 c=k>.5?uFlo[0]:uFlo[1];vec4 p=k>.5?uP[0]:uP[1];
  c*=.93+.14*fbm(w.xz*.5);
  c*=1.-.3*smoothstep(3.,12.,length(w.xz-vec2(0.,1.)));
  float dark=p.x;
  // painted lane lines in the dark rooms
  float l1=w.z-2.15+w.x*.10,l2=w.z+1.7+w.x*.02;
  c+=dark*vec3(.85,.9,1.)*((1.-smoothstep(.016,.034,abs(l1)))*smoothstep(-3.4,-1.6,w.x)*step(w.x,2.9)*.9+(1.-smoothstep(.01,.024,abs(l2)))*step(1.,w.x)*.55);
  // headlight spill
  vec2 q=w.xz-uHead.xy;c+=uHead.w*vec3(.8,.9,1.)*exp(-dot(q,q)*.22)*.32;
  float d=w.x-uSplit;c+=uEdge*vec3(.72,.9,1.)*exp(-abs(d)*1.4)*.5;
  return vec4(c,mix(.62,1.15,dark));
}` });
  floor.position.set(0, 0, 22); group.add(floor);

  // cars and extruded names
  const slots = CARS.map((c, i) => {
    const car = new Car(c.id, { paint: c.paint.slider, accent: c.paint.sliderAccent });
    car.addFlares(...c.flare); car.group.visible = false; group.add(car.group);
    const w = words[c.id]; const box = new THREE.Box3().setFromObject(w), width = box.max.x - box.min.x;
    const r = ROOMS[i], a = { value: new THREE.Color(r.word[0]) }, b = { value: new THREE.Color(r.word[1]) };
    const mat = new THREE.MeshStandardMaterial({ metalness: 0.35, roughness: 0.32, envMapIntensity: 0.85 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uA = a; s.uniforms.uB = b;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vL;varying float vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position.xy;vF=step(.5,normal.z);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uA,uB;varying vec2 vL;varying float vF;').replace('#include <color_fragment>', 'float st=fract(sin(floor(vL.x*46.)*91.7)*4375.5);float vg=smoothstep(-.05,1.02,vL.y+st*.16-.08);diffuseColor.rgb=mix(uB,uA,vg)*mix(1.5,1.,vF);').replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*.22;\n#include <opaque_fragment>');
    };
    mat.customProgramCacheKey = () => 'word';
    const letters = []; w.traverse((o) => { if (o.isMesh) { o.material = mat; both(o); letters.push(o); } });
    letters.sort((p, q) => p.position.x - q.position.x);
    group.add(w); w.visible = false;
    return { car, word: w, width, letters, room: r, x: 0, prevX: 0 };
  });

  // three thin bars trailing the car, in its own colour: scaleX 1 to 0, 0.08 s apart
  const streaks = [[0.3, 7.5, 0.05], [0.55, 6.2, 0.028], [0.84, 7, 0.038]].map(([y, len, h]) => {
    const g = new THREE.PlaneGeometry(1, h); g.translate(-0.5, 0, 0);
    const m = both(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })));
    m.position.y = y; m.userData.len = len; m.visible = false; group.add(m); return m;
  });

  const setRoom = (slot, i) => { const r = ROOMS[i]; u.uTop.value[slot].set(r.top); u.uBot.value[slot].set(r.bot); u.uFlo.value[slot].set(r.flo); u.uP.value[slot].set(...r.p); };

  const S = {
    group, floor, index: 5, from: -1, t: 1, busy: false, reduced: false, view: 10, tone: () => ROOMS[S.index].tone, slots,
    layout() {
      const a = core.width / core.height, half = Math.tan(THREE.MathUtils.degToRad(15));
      S.dist = Math.max(9.3, 6.4 / (2 * half * a));
      S.view = 2 * half * (S.dist + 3) * a;
      slots.forEach((s) => { const k = Math.min(S.view * 0.86 / s.width, core.portrait ? 2.2 : 2.25); s.word.scale.setScalar(k); s.word.position.set(0, 0, -2.7); s.k = k; s.base = (core.portrait ? 1.7 : 1.62 + (2.25 - k) * 0.42) / k; });
      core.camera.up.set(0, 1, 0);
    },
    pose(cam) { cam.position.set(0, 1.62, S.dist); cam.look.set(0, core.portrait ? 1.35 : 1.42, 0); cam.fov = 30; cam.sx = cam.sy = 0; },
    show(i) {
      S.index = i; S.t = 1; S.busy = false; S.from = -1;
      setRoom(0, i); setRoom(1, i); u.uSplit.value = 99; u.uEdge.value = 0;
      slots.forEach((s, k) => { const on = k === i; s.car.group.visible = s.word.visible = on; if (on) { place(s, HOME_X, 0, 1); s.letters.forEach((l) => { l.position.y = s.base; }); s.car.setLights(1, 0.5); } });
      streaks.forEach((m) => { m.visible = false; });
      core.dirty = true;
    },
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
    const g = s.car.group, yaw = THREE.MathUtils.lerp(Math.PI / 2 - 0.12, YAW, turn);
    s.car.spin(x - s.prevX); s.prevX = x;
    g.position.set(x, 0, HOME_Z); g.rotation.y = yaw; if (s.car.body) s.car.body.rotation.x = pitch;
  }
  S.shadows = () => { const l = []; slots.forEach((s) => { if (s.car.group.visible) l.push({ x: s.car.group.position.x, z: HOME_Z, yaw: s.car.group.rotation.y, s: 1 }); }); floor.shade(l); const c = slots[S.index].car; u.uHead.value.set(c.group.position.x + 3.1, HOME_Z + 2, 0, c.head * (ROOMS[S.index].p[0] ? 1 : 0.25)); };
  S.env = () => (ROOMS[S.index].p[0] ? env.dark : env.studio);
  return S;
}
