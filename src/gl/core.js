import * as THREE from 'three';

const TURN = -Math.PI / 2; // the gear-lever room stands at a right angle to the road

// Layer 0: what the camera sees. Layer 1: what the wet floor sees.
export const REFLECT = 1;
export const both = (o) => { o.layers.enable(REFLECT); return o; };

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const outExpo = (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));
export const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export function createCore(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x050506, 1);
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 1400);
  let dirty = true;
  const core = {
    get dirty() { return dirty; }, set dirty(v) { dirty = v; if (v) core.wake?.(); },
    renderer, scene, camera, width: 1, height: 1, portrait: false, scale: 1, maxScale: 1, hold: 0, fps: 60, ema: 16.7,
    // Phones: how far to raise the picture (share of its height) and how far to step back, so the subject sits above the words.
    view: { road: 0.13, roadFar: 1, car: 0.2, carFar: 1, hall: 0 },
    invalidate() { core.dirty = true; },
  };

  // Resolution governor: trades pixels for frame rate, never the other way round.
  let slow = 0, fast = 0, skip = 40;
  const applyScale = (s) => { core.scale = s; renderer.setPixelRatio(s); core.onscale?.(); core.dirty = true; };
  core.setScale = (s) => { core.maxScale = Math.max(core.maxScale, s); applyScale(s); core.locked = true; };
  core.setBase = (s) => { applyScale(s); core.failed = s + 0.05; };
  core.measure = (ms, busy) => {
    if (ms > 250) return;
    core.ema += (ms - core.ema) * 0.1;
    core.fps = 1000 / core.ema;
    if (core.locked || !busy || core.hold > 0) { slow = fast = 0; return; }
    if (skip-- > 0) return;
    if (core.ema > 19) { slow++; fast = 0; } else if (core.ema < 17.4) { fast++; slow = 0; } else { slow = fast = 0; }
    const floor = 0.6 * Math.min(1, core.maxScale);
    if (slow > 70 && core.scale > floor) { applyScale(Math.max(floor, core.scale - 0.12)); slow = 0; skip = 60; core.failed = core.scale + 0.12; }
    // do not climb back to a resolution that already proved too heavy
    if (fast > 240 && core.scale < core.maxScale && core.scale + 0.06 < (core.failed ?? 9)) { applyScale(Math.min(core.maxScale, core.scale + 0.06)); fast = 0; skip = 24; }
  };

  core.resize = () => {
    core.width = canvas.clientWidth || innerWidth; core.height = canvas.clientHeight || innerHeight; core.portrait = core.width / core.height < 0.85;
    core.maxScale = Math.min(devicePixelRatio || 1, 1.5);
    core.scale = Math.min(core.scale || 1, core.maxScale);
    if (!core.booted) { core.scale = core.maxScale; core.booted = true; }
    renderer.setPixelRatio(core.scale);
    renderer.setSize(core.width, core.height, false);
    camera.aspect = core.width / core.height;
    core.onscale?.(); core.dirty = true;
  };
  return core;
}

const glow = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide });
function panel(scene, w, h, x, y, z, mat, look = [0, 0, 0]) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.lookAt(...look); scene.add(m); return m;
}
const shell = (scene, hex, r = 30) => scene.add(new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshBasicMaterial({ color: hex, side: THREE.BackSide })));

// Small light rigs baked to PMREM once: image-based light costs one texture lookup, real lights cost far more.
export function buildEnvironments(renderer) {
  const pm = new THREE.PMREMGenerator(renderer), out = {};
  const bake = (name, fn, turn = 0, blur = 0.015) => {
    const s = new THREE.Scene(); fn(s); s.rotation.y = turn; out[name] = pm.fromScene(s, blur, 0.1, 100);
    s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  };
  bake('studio', (s) => {
    shell(s, 0x26282b);
    panel(s, 12, 4.5, 0, 9, 1.5, glow(0xffffff, 8));
    panel(s, 20, 0.7, 0, 5, 12, glow(0xeaf2ff, 7), [0, 1, 0]);
    panel(s, 0.8, 8, -12, 4, 4, glow(0xffffff, 6), [0, 2, 0]);
    panel(s, 1.6, 9, 13, 5, 3, glow(0xfff0e0, 5), [0, 2, 0]);
    panel(s, 60, 60, 0, -3, 0, glow(0x8d8f92, 0.55), [0, 10, 0]);
  }, TURN);
  bake('dark', (s) => {
    shell(s, 0x1a1c20);
    panel(s, 26, 0.6, 0, 7, -7, glow(0xcfe2ff, 16), [0, 0, 0]);
    panel(s, 14, 2.2, 0, 9, 3, glow(0xffffff, 5));
    panel(s, 0.5, 7, -11, 4, 5, glow(0xffffff, 9), [0, 1, 0]);
    panel(s, 0.7, 7, 12, 4, 6, glow(0xffe6d0, 7), [0, 1, 0]);
    panel(s, 60, 60, 0, -3, 0, glow(0x1a1b1e, 0.8), [0, 10, 0]);
  }, TURN);
  bake('tunnel', (s) => {
    shell(s, 0x3a3c40);
    for (let i = -4; i <= 4; i++) { if (i) { panel(s, 9, 0.3, 0, 6.5, i * 4, glow(0xffffff, 7), [0, 0, i * 4]); for (const x of [-7, 7]) panel(s, 0.3, 4, x, 2.5, i * 4, glow(0xffffff, 6), [0, 2.5, i * 4]); } }
    for (const x of [-7, 7]) panel(s, 60, 0.35, x, 0.4, 0, glow(0xff5a14, 6), [0, 0.4, 0]);
    panel(s, 60, 60, 0, -3, 0, glow(0x3c3e44, 0.9), [0, 10, 0]);
  });
  bake('dusk', (s) => {
    s.add(new THREE.Mesh(new THREE.SphereGeometry(40, 24, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;void main(){float y=normalize(d).y;vec3 c=mix(vec3(1.5,.62,.32),vec3(.12,.24,.62),smoothstep(-.02,.45,y));c=mix(c,vec3(.02,.05,.14),step(y,-.02));gl_FragColor=vec4(c*1.1,1.);}' })));
    panel(s, 7, 14, 0, 2, 26, glow(0xffffff, 5), [0, 0, 0]);
  });
  bake('hall', (s) => {
    shell(s, 0x15120f);
    for (let i = 0; i < 5; i++) for (const k of [-1, 1]) { const m = panel(s, 26, 0.28, k * (7 + i * 0.2), 7, i * 1.5 - 1, glow(0xffffff, 13), [k * (7 + i * 0.2), 0, i * 1.5 - 1.01]); m.rotation.z += k * 0.5; }
    panel(s, 50, 6, 0, 3, 19, glow(0xa8532a, 0.9), [0, 3, 0]);
    panel(s, 50, 0.4, 0, 6.2, 18.6, glow(0xff6a20, 7), [0, 3, 0]);
    panel(s, 30, 5, -22, 3, 0, glow(0x5a5753, 0.7), [0, 3, 0]);
    panel(s, 30, 5, 22, 3, 0, glow(0x365c9c, 1.1), [0, 3, 0]);
    panel(s, 60, 60, 0, -3, 0, glow(0x909296, 0.6), [0, 10, 0]);
  });
  pm.dispose();
  return out;
}

// Cross-fade of two light rigs, so reflections on the bodywork flow from one place to the next instead of switching.
// A baked rig is a cube map with one level per roughness: 36 tiny draws blend all of it, and only while the mix changes.
export function createEnvMixer(renderer) {
  const u = { a: { value: null }, b: { value: null }, t: { value: 0 }, lod: { value: 0 }, face: { value: new THREE.Matrix3() } }, cam = new THREE.Camera(), scene = new THREE.Scene(); let rt = null, key = '';
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'uniform mat3 face;varying vec3 v;void main(){v=face*vec3(position.xy,1.);gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform samplerCube a,b;uniform float t,lod;varying vec3 v;void main(){gl_FragColor=vec4(mix(textureLod(a,v,lod).rgb,textureLod(b,v,lod).rgb,t),1.);}' }));
  quad.frustumCulled = false; scene.add(quad);
  // rows: x, y, z of the direction as a function of (s, t, 1), in the order +x -x +y -y +z -z
  const faces = [[0, 0, 1, 0, -1, 0, -1, 0, 0], [0, 0, -1, 0, -1, 0, 1, 0, 0], [1, 0, 0, 0, 0, 1, 0, 1, 0], [1, 0, 0, 0, 0, -1, 0, -1, 0], [1, 0, 0, 0, -1, 0, 0, 0, 1], [-1, 0, 0, 0, -1, 0, 0, 0, -1]].map((m) => new THREE.Matrix3().set(...m));
  return (from, to, k) => {
    k = Math.round(k * 64) / 64; if (k <= 0) return from; if (k >= 1) return to;
    const a = from.texture, b = to.texture, id = `${a.uuid}${b.uuid}${k}`;
    if (!rt) {
      rt = new THREE.WebGLCubeRenderTarget(from.width, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false, depthBuffer: false });
      a.mipmaps.forEach((m) => rt.texture.mipmaps.push({ width: m.width, height: m.height })); rt.texture.isPMREMTexture = true;
    }
    if (id === key) return rt; key = id; u.a.value = a; u.b.value = b; u.t.value = k;
    const auto = renderer.autoClear; renderer.autoClear = false;
    for (let lod = 0; lod < a.mipmaps.length; lod++) { rt.viewport.set(0, 0, from.width >> lod, from.width >> lod); u.lod.value = lod; for (let f = 0; f < 6; f++) { u.face.value.copy(faces[f]); renderer.setRenderTarget(rt, f, lod); renderer.render(scene, cam); } }
    renderer.setRenderTarget(null); renderer.autoClear = auto; return rt;
  };
}

// Value noise (r) and 4-octave fbm (g) baked once into a tiling texture: two fetches replace ~60 hash evaluations per pixel,
// and mipmaps keep the far field calm. One unit of p is one noise cell; the tile repeats every 64 cells.
export const noise = { value: null };
export function bakeNoise() {
  const N = 512, d = new Float32Array(N * N * 4), lat = new Map();
  const grid = (n) => { if (!lat.has(n)) { const a = new Float32Array(n * n); let s = n * 7919 + 1; for (let i = 0; i < a.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; a[i] = s / 4294967296; } lat.set(n, a); } return lat.get(n); };
  const val = (n, x, y) => { const g = grid(n), i = Math.floor(x), j = Math.floor(y); let fx = x - i, fy = y - j; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); const a = i % n, b = (i + 1) % n, c = (j % n) * n, e = ((j + 1) % n) * n; return (g[c + a] * (1 - fx) + g[c + b] * fx) * (1 - fy) + (g[e + a] * (1 - fx) + g[e + b] * fx) * fy; };
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k += 4) { let amp = 0.5, sum = 0; for (let n = 64; n <= 512; n *= 2) { sum += amp * val(n, x * n / N, y * n / N); amp *= 0.5; } d[k] = val(64, x / 8, y / 8); d[k + 1] = sum; d[k + 3] = 1; }
  const half = new Uint16Array(d.length); for (let i = 0; i < d.length; i++) half[i] = THREE.DataUtils.toHalfFloat(d[i]);
  const t = new THREE.DataTexture(half, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; noise.value = t;
}
export const NOISE = /* glsl */`
uniform sampler2D tNoise;
float sq(float x){return x*x;}
float tnoise(vec2 p){return texture2D(tNoise,p/64.).r;}
float tfbm(vec2 p){return texture2D(tNoise,p/64.).g;}
float hash1(float n){return fract(sin(n*127.1)*43758.5453);}
float hash2(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vnoise(p);p=p*2.03+17.;a*=.5;}return s;}`;
