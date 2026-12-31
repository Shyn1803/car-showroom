import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { REFLECT } from './core.js';
import { CARS } from '../data.js';

const lib = {};
export const words = {};
export let helicopter = null;

export async function loadAssets(onProgress) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const jobs = [];
  for (const c of CARS) { jobs.push([c.id, 'full', `models/${c.id}.glb`, 5], [c.id, 'lod', `models/${c.id}-lod.glb`, 1]); lib[c.id] = {}; }
  jobs.push(['words', '', 'models/words.glb', 1], ['heli', '', 'models/helicopter.glb', 0.3]);
  const total = jobs.reduce((a, j) => a + j[3], 0); let done = 0;
  await Promise.all(jobs.map(async ([id, kind, url, w]) => {
    const g = await loader.loadAsync(import.meta.env.BASE_URL + url);
    if (id === 'words') g.scene.children.slice().forEach((n) => { words[n.name.replace('word_', '')] = n; });
    else if (id === 'heli') helicopter = g.scene;
    else lib[id][kind] = g.scene;
    done += w; onProgress(done / total);
  }));
}

// Shared by every glossy material. The reflection of the tunnel's light ribs is solved analytically per pixel
// (ray against a cylinder), so highlights slide over the bodywork correctly while the car or camera moves.
export const tunnel = { uTun: { value: 0 }, uGap: { value: 4 }, uTunR: { value: 5.6 }, uRibW: { value: 0.1 } };
const TUN_PARS = /* glsl */`uniform float uTun,uGap,uTunR,uRibW;varying vec3 vWP;`;
const TUN = (k) => /* glsl */`
if(uTun>.001){
  vec3 tV=normalize(cameraPosition-vWP),tN=inverseTransformDirection(normal,viewMatrix),tR=reflect(-tV,tN);
  vec2 tO=vWP.xy-vec2(0.,1.5),tD=tR.xy;float tA=max(dot(tD,tD),2e-3),tB=dot(tO,tD),tC=dot(tO,tO)-uTunR*uTunR;
  float tT=(-tB+sqrt(max(tB*tB-tA*tC,0.)))/tA;vec3 tH=vWP+tR*tT;
  float tZ=abs(fract(tH.z/uGap+.5)-.5)*uGap,tW=fwidth(tH.z);
  float tRib=mix(1.-smoothstep(uRibW,uRibW+max(tW*1.2,.07),tZ),uRibW*2./uGap,smoothstep(uGap*.35,uGap*.9,tW));
  float tFar=exp(-abs(tH.z-vWP.z)*.04),tUp=smoothstep(.9,1.7,tH.y);
  float tRail=(1.-smoothstep(.05,.28,abs(tH.y-.95)))*step(.25,abs(tR.x));
  float tF=.12+.88*pow(1.-max(dot(tN,tV),0.),4.);
  outgoingLight+=(vec3(.95,.98,1.)*tRib*tUp*3.4+vec3(1.,.33,.08)*tRail*1.6)*tFar*tF*uTun*float(${k.toFixed(2)})*mix(vec3(1.),diffuseColor.rgb*2.4+.08,.5);
}`;

function patch(m, { tun = 0, accent = null } = {}) {
  m.onBeforeCompile = (s) => {
    if (tun) {
      Object.assign(s.uniforms, tunnel);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${TUN_PARS}`).replace('#include <opaque_fragment>', `${TUN(tun)}\n#include <opaque_fragment>`);
    }
    if (accent) {
      s.uniforms.uAccent = accent;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uAccent;').replace('#include <map_fragment>', '#include <map_fragment>\n{float mx=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));float st=mx-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));diffuseColor.rgb=mix(diffuseColor.rgb,uAccent*mx*1.8,smoothstep(.1,.3,st));accentK=smoothstep(.1,.3,st)*mx;}').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=uAccent*accentK*.5;').replace('void main() {', 'float accentK=0.;\nvoid main() {');
    }
  };
  m.customProgramCacheKey = () => `p${tun}${accent ? 'a' : ''}`;
  return m;
}

const PAINT = { 'audi-r8': /mm_ext1/, 'ferrari-sf90': /ROSSO_CORSA/ };
const DEF = /Paint_Material/;

export class Car {
  constructor(id, { paint, accent, full = true, lod = true, lodVisible = false, reveal = false }) {
    this.id = id; this.reveal = reveal ? { value: 1 } : null; this.group = new THREE.Group(); this.wheels = []; this.lights = []; this.tails = []; this.paints = [];
    this.accent = { value: new THREE.Color(accent || paint) };
    this.head = 0; this.tail = 0;
    if (full) this.addFull(paint);
    if (lod) this.addLod(paint, lodVisible);
    this.setLights(0.1, 0.1);
  }
  addFull(paint) {
    const root = lib[this.id].full.clone(true), cache = new Map(), isPaint = PAINT[this.id] || DEF;
    root.traverse((o) => {
      if (!o.isMesh) return;
      const src = o.material; let m = cache.get(src.uuid);
      if (!m) { m = this.dress(src, isPaint, paint); cache.set(src.uuid, m); }
      // skin first, cabin and engine last: what the bodywork hides is then rejected before it is shaded
      o.material = m; o.renderOrder = m.transparent ? 2 : isPaint.test(src.name) ? 0 : /interior|int_color|details_int|base_mat|calliper|light/i.test(src.name) ? 2 : 1;
    });
    for (const n of ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']) { const w = root.getObjectByName(n); if (w) { w.rotation.order = 'YXZ'; this.wheels.push(w); } }
    this.full = root; this.body = root.getObjectByName('body'); this.group.add(root);
  }
  dress(src, isPaint, paint) {
    const n = src.name, m = src.clone();
    m.envMapIntensity = 1.1;
    if (isPaint.test(n)) {
      m.map = null; m.metalnessMap = m.roughnessMap = null; m.color.set(paint); m.metalness = 0.42; m.roughness = 0.2; m.envMapIntensity = 1.25;
      this.paints.push(m); return patch(m, { tun: 1 });
    }
    if (/red_gl/i.test(n)) { m.color.set(0x5a0000); m.emissive = new THREE.Color(0xff0205); m.roughness = 0.08; m.opacity = 0.88; m.transparent = true; m.depthWrite = false; this.tails.push(m); return m; }
    if (/window|black_glass|glass1|glass_light|light_glass/i.test(n)) {
      const lens = /glass_light|light_glass/i.test(n);
      m.map = null; m.color.set(0x05070a); m.metalness = 0; m.roughness = 0.02; m.transparent = true; m.opacity = lens ? 0.1 : 0.74; m.depthWrite = false; m.envMapIntensity = 1.5;
      return patch(m, { tun: 1.3 });
    }
    if (/LightA|Lights1|mm_lights1/.test(n)) { m.emissiveMap = m.map; m.emissive = new THREE.Color(0xffffff); m.metalness = 0.4; m.roughness = 0.25; this.lights.push(m);
      if (this.reveal) { // the four squares switch on one by one, from the inside out
        m.onBeforeCompile = (s) => {
          s.uniforms.uRev = this.reveal;
          s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
          s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRev;varying vec3 vWP;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{totalEmissiveRadiance*=.35+3.4*dot(totalEmissiveRadiance,vec3(.16));float c=.5+floor((abs(vWP.x)-.5)/.125)*.125;float k=.5+uRev*.62;totalEmissiveRadiance*=mix(.05,1.,max(step(.999,uRev),1.-smoothstep(k-.09,k,c)));}');
        };
        m.customProgramCacheKey = () => 'lamp';
      }
      return m; }
    if (/badge|plate|manufacture/i.test(n)) { m.transparent = false; m.alphaTest = 0.4; m.depthWrite = true; return m; }
    if (/Coloured|Wheel1A/i.test(n) && !PAINT[this.id]) { m.metalness = Math.min(m.metalness, 0.5); return patch(m, { tun: /Wheel/i.test(n) ? 0 : 0.22, accent: this.accent }); }
    if (/carbon|textured2/i.test(n)) { m.roughness = 0.34; return patch(m, { tun: 0.22 }); }
    if (/interior|int_color|details_int/i.test(n)) m.envMapIntensity = 0.7;
    return m;
  }
  addLod(paint, visible) {
    const mesh = lib[this.id].lod.children[0].clone(); const tint = { value: new THREE.Color(paint) };
    const m = mesh.material.clone(); m.vertexColors = true; m.metalness = 0.3; m.roughness = 0.35; m.envMapIntensity = 1.2; m.transparent = false;
    const glow = { value: 0 };
    m.onBeforeCompile = (s) => {
      s.uniforms.uTint = tint; s.uniforms.uGlow = glow;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint;uniform float uGlow;')
        .replace('#include <color_fragment>', 'float pk=step(.5,vColor.a);diffuseColor.rgb=mix(vColor.rgb,uTint*vColor.rgb,pk);diffuseColor.a=1.;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.5,.2,pk);')
        .replace('#include <opaque_fragment>', 'outgoingLight+=vec3(1.,.04,.02)*uGlow*(1.-pk)*step(.25,vColor.r-vColor.g*4.);\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'lod';
    mesh.material = m; this.lod = mesh; this.lodTint = tint; this.lodGlow = glow;
    if (visible) mesh.layers.enable(REFLECT); else mesh.layers.set(REFLECT);
    this.group.add(mesh);
  }
  setPaint(hex, accent) { this.paints.forEach((m) => m.color.set(hex)); this.lodTint?.value.set(hex); this.accent.value.set(accent || hex); }
  setLights(head, tail) {
    if (head === this.head && tail === this.tail) return;
    this.head = head; this.tail = tail;
    for (const m of this.lights) m.emissiveIntensity = 0.12 + head * 2.4;
    for (const m of this.tails) m.emissiveIntensity = 0.1 + tail * 1.25;
    if (this.lodGlow) this.lodGlow.value = tail * 1.6;
    if (this.flares) for (const f of this.flares) { f.material.opacity = head * 0.95; f.visible = head > 0.02; }
  }
  addFlares(x = 0.72, y = 0.68, z = 1.98, size = 2.1) {
    this.flares = [-1, 1].map((s) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, color: 0xdcebff }));
      sp.position.set(s * x, y, z); sp.scale.set(size, size, 1); sp.renderOrder = 5; this.group.add(sp); return sp;
    });
  }
  steer(a) { for (const w of this.wheels) if (/_f/.test(w.name)) w.rotation.y = a; }
  // distant cars are one mesh each: showing another model is a change of geometry
  setModel(id) { if (id === this.id) return; this.id = id; const m = lib[id].lod.children[0]; this.lod.geometry = m.geometry; this.lod.position.copy(m.position); this.lod.quaternion.copy(m.quaternion); this.lod.scale.copy(m.scale); }
  spin(dist) { const a = dist / 0.35; for (const w of this.wheels) w.rotation.x += a; }
}

let flare;
export function flareTexture() {
  if (flare) return flare;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  let r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.05, 'rgba(235,245,255,.85)'); r.addColorStop(0.16, 'rgba(170,205,255,.22)'); r.addColorStop(0.5, 'rgba(120,170,255,.05)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  g.globalCompositeOperation = 'lighter'; g.translate(128, 128); g.scale(1, 0.022);
  r = g.createRadialGradient(0, 0, 0, 0, 0, 128); r.addColorStop(0, 'rgba(220,235,255,.9)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(-128, -6000, 256, 12000);
  flare = new THREE.CanvasTexture(c); flare.colorSpace = THREE.SRGBColorSpace; return flare;
}
