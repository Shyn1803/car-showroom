import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import './styles.css';
import * as THREE from 'three';
import { bakeNoise, buildEnvironments, clamp, createCore, createEnvMixer, smooth } from './gl/core.js';
import { loadAssets } from './gl/cars.js';
import { createSlider } from './gl/slider.js';
import { GONE, START, createDrive } from './gl/drive.js';
import { createShowroom, ORDER } from './gl/showroom.js';
import { createUI } from './ui.js';
import { getLang, setLang, t } from './i18n.js';
import { sound } from './audio.js';
import { CARS } from './data.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, query = new URLSearchParams(location.search);
history.scrollRestoration = 'manual';
let core, slider, drive, hall, env, mixEnv, p = 0, target = 0, act = 'slider', running = false, prev = 0, raf = 0, ticks = 0, keep = false, resizing = null, drag = null, wasSlider = null;
const cam = { position: new THREE.Vector3(), look: new THREE.Vector3(), fov: 32, sx: 0, sy: 0, top: 0 };
const range = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
const HALL = 0.985;
// Pulling out of the room gets more scroll than its share of the drive, so one flick of the wheel does not throw the car into the tunnel.
const A = 0.066, B = 0.1044, toP = (s) => (s < B ? s / B * A : A + (s - B) / (1 - B) * (1 - A)), toS = (v) => (v < A ? v / A * B : B + (v - A) / (1 - A) * (1 - B));

const ui = createUI({
  gear: (i) => change(i), step: (d) => change((slider.index + d + 6) % 6), rev: () => { drive.rev(); sound.rev(); core.dirty = true; },
  seek: (v) => scrollTo({ top: toS(v) * range(), behavior: reduced ? 'auto' : 'smooth' }), open: (id) => open(id), hover: (id) => { if (hall.live && !hall.open) { hall.hover = id; core.dirty = true; } },
  car: (d) => { if (hall.open) open(ORDER[(ORDER.indexOf(hall.open.id) + d + ORDER.length) % ORDER.length]); },
  lang: () => { setLang(getLang() === 'vi' ? 'en' : 'vi'); ui.lang(); ui.chapters(p); fit(); if (p < GONE && !slider.busy) slider.show(slider.index); core.dirty = true; }, sound: () => { sound.car(CARS[slider.index].id); const v = sound.toggle(); core.dirty = true; return v; },
  again: () => { if (hall?.open) open(null); scrollTo({ top: 0, behavior: 'auto' }); },
});

sound.onfail = () => ui.sound(false); sound.onwake = () => wake();

function change(i) {
  if (act !== 'slider' || !slider.go(i)) return;
  ui.shift(i, reduced); ui.slide(i, !reduced); sound.car(CARS[i].id); sound.shift(); core.dirty = true;
  setTimeout(() => ui.tone(slider.tone()), reduced ? 0 : 330);
}
function open(id) {
  if (id && !hall.live) return;
  hall.openCar(id); document.documentElement.classList.toggle('lock', !!id); if (id) ui.sheet(id);
  history.replaceState(null, '', id ? `#xe/${id}` : location.pathname + location.search); core.dirty = true;
}

// the words are measured, the car is fitted above them
function fit() {
  const f = slider.free = ui.free(), H = core.height, above = (y) => 0.5 - (60 + y) / 2 / H, v = core.view; slider.layout();
  v.road = clamp(above(f.talk), 0.1, 0.27); v.roadFar = 1 + clamp((350 - f.talk + 60) / 350, 0, 0.3);
  v.car = clamp(above(f.sheet), 0.16, 0.32); v.carFar = clamp(250 / (f.sheet - 60), 1, 1.5); v.hall = clamp((0.64 * H + 84 - f.pick) / H, 0, 0.2);
  document.documentElement.style.setProperty('--mid', `${Math.round(slider.mid)}px`); }

function apply() {
  const c = core.camera; c.position.copy(cam.position); c.up.set(0, 1, 0); c.lookAt(cam.look); c.fov = cam.fov;
  c.near = clamp((cam.position.y - 8) * 0.12, 0.1, 6); // from the air nothing is close: spend the depth range on the roof instead
  if (Math.abs(cam.sx) > 1e-4 || Math.abs(cam.sy) > 1e-4) c.setViewOffset(core.width, core.height, -cam.sx * core.width, cam.sy * core.height, core.width, core.height); else if (c.view) c.clearViewOffset(); else c.updateProjectionMatrix();
}

// Every visual is a function of p plus a few damped values, so scrubbing backwards is always exact.
function step(dt) {
  let live = false;
  // scrolling away in the middle of a gear change: the change hurries up, then the car sets off
  const wait = slider.busy && p < START && target >= START, q = wait ? START * 0.9 : clamp(target), p0 = p; p = reduced ? q : p + (q - p) * (1 - Math.exp(-dt * 5.2)); if (Math.abs(q - p) < 1.2e-5) p = q; if (p !== p0) live = true;
  const inSlider = p < START, inHall = p > HALL, room = p < GONE;
  if (inSlider !== wasSlider) {
    wasSlider = inSlider; drive.setVisible(!inSlider); if (inSlider) slider.rest(); live = true;
  }
  if (!inSlider && drive.index !== slider.index) drive.setHero(slider.index); // the car on show is the car that drives
  if (!room && slider.busy) slider.show(slider.index); // nobody can see the rest of the gear change any more
  slider.group.visible = room; if (slider.update(wait ? dt * 2.5 : dt)) live = true;
  const act0 = act; act = inSlider ? 'slider' : hall.open ? 'car' : inHall ? 'hall' : 'drive'; ui.act(act); if (act0 === 'drive' && act !== 'drive') sound.rest(); sound.idle(act === 'slider' || act === 'drive');
  slider.shy.value = core.portrait ? 1 - smooth(START, 0.02, p) : 0; ui.room(p < 0.03); keep = ui.tick(dt);
  if (inSlider) {
    slider.pose(cam); cam.top = 0; slider.lit.value = 1; slider.shadows(); core.scene.environment = slider.env().texture; core.scene.environmentIntensity = 1; hall.group.visible = false;
  } else {
    if (drive.update(p, dt)) live = true;
    const inside = p > 0.925; hall.group.visible = inside; drive.pose(p, cam, slider.pose); if (room) { slider.lit.value = 1 - smooth(0.05, 0.145, p); slider.shadows(); } if (hall.update(dt, inHall)) live = true;
    if (inside) { hall.pose(cam); hall.near(p > 0.965 && cam.position.z > 350.5); }
    const night = p > 0.79, away = smooth(0.026, 0.044, p); core.scene.environment = (p > 0.955 ? env.hall : night ? env.dusk : mixEnv(slider.env(), env.tunnel, away)).texture;
    core.scene.environmentIntensity = p > 0.955 ? 0.25 + 0.8 * smooth(0.955, 0.975, p) : night ? 0.3 + 0.7 * smooth(0.79, 0.82, p) - 0.75 * smooth(0.94, 0.955, p) : 1 + 0.25 * away - 0.9 * smooth(0.77, 0.79, p);
    ui.gauge(p); if (act === 'drive') sound.drive(Math.abs(p - p0) / Math.max(dt, 1e-3) * (p < A ? 22 : 9));
  }
  ui.chapters(p); apply();
  return live;
}
function draw() {
  core.renderer.info.reset();
  if (act === 'slider') slider.floor.render(core);
  else {
    // one mirror pass per frame: the road outside, the polished floor inside
    const inside = cam.position.z > 349.5; hall.floor.u.uOn.value = inside ? 1 : 0;
    if (inside) hall.floor.render(core); else { drive.floor.u.uOn.value = 1 - cam.top; drive.floor.render(core); if (slider.group.visible) slider.floor.borrow(drive.floor); }
  }
  core.renderer.render(core.scene, core.camera);
  if (act === 'hall') ui.project(core, hall.hover);
}
// The loop runs only while something moves. Anything that needs a frame calls wake(), directly or by setting core.dirty.
function wake() { if (!running || raf) return; prev = 0; core.wasLive = false; raf = requestAnimationFrame(frame); }
function halt() { running = false; cancelAnimationFrame(raf); raf = 0; }
function resume() { if (running) return; running = true; core.dirty = true; wake(); }
function frame(now) {
  if (!running) { raf = 0; return; }
  const ms = prev ? Math.max(0, now - prev) : 16; prev = now; ticks++;
  const live = step(Math.min(0.05, ms / 1000)); core.hold = Math.max(0, core.hold - ms);
  const audible = sound.tick(ms / 1000); core.measure(ms, live && core.wasLive); core.wasLive = live;
  const redraw = live || core.dirty; if (redraw) { core.dirty = false; draw(); core.frames = (core.frames || 0) + 1; }
  raf = running && (redraw || audible || keep || core.dirty) ? requestAnimationFrame(frame) : 0;
}
const jump = (v) => { scrollTo(0, toS(clamp(v)) * range()); target = p = clamp(v); core.dirty = true; };

// True GPU cost of the current view: draw it n times, then read a pixel back so the queue has to finish.
const px = new Uint8Array(4);
function gpuMs(n, one = draw) {
  const gl = core.renderer.getContext(), fin = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  one(); fin(); const t = performance.now(); for (let i = 0; i < n; i++) one(); fin(); return (performance.now() - t) / n;
}
// Pick the resolution before the curtain opens: resizing the canvas mid-scroll is itself a visible hitch.
async function calibrate() {
  const ticks = []; let last = 0; for (let i = 0; i < 14; i++) { const t = await new Promise(requestAnimationFrame); if (last) ticks.push(t - last); last = t; }
  const T = Math.min(17, Math.max(6.5, ticks.sort((a, b) => a - b)[ticks.length >> 1])); let worst = 0;
  for (const v of [0.035, 0.27, 0.8, 0.955, 1]) { p = target = v; wasSlider = null; step(0.016); worst = Math.max(worst, gpuMs(6)); }
  const fit = (b) => Math.sqrt(Math.max(0.05, (b / worst - 0.2) / 0.8)); // about a fifth of the cost does not depend on pixels
  let k = fit(T * 0.84); if (k < 0.72 && T < 12.5) k = fit(T * 2 * 0.8); // a fast display that cannot be fed every refresh runs at every second one
  k = Math.min(1, Math.max(0.6, k)); core.cal = { T: +T.toFixed(1), worst: +worst.toFixed(1), k: +k.toFixed(2) };
  if (k < 0.97) core.setBase(k * core.maxScale);
}

async function boot() {
  const canvas = document.getElementById('gl');
  try { core = createCore(canvas); } catch { ui.fail(t('nogl')); return; }
  core.wake = wake; core.resize(); ui.load(0.02);
  const fonts = Promise.all([document.fonts.load('800 40px "Archivo Variable"', 'ĐỈNH'), document.fonts.load('400 15px "Be Vietnam Pro"', 'Đỉnh')]).catch(() => {});
  try { await loadAssets((f) => ui.load(0.02 + f * 0.78)); } catch (e) { console.error(e); ui.fail(String(e.message || e)); return; }
  await fonts; bakeNoise(); env = buildEnvironments(core.renderer); mixEnv = createEnvMixer(core.renderer);
  slider = createSlider(core, env); drive = createDrive(core, slider); drive.setHero(5); hall = createShowroom(core); slider.reduced = hall.reduced = reduced; drive.calm = reduced;
  const floors = [slider.floor, drive.floor, hall.floor]; core.onscale = () => { floors.forEach((f) => f.setSize(core)); }; core.onscale(); fit(); ui.labels(hall.cars); ui.measure();
  // Warm-up behind the loader: compile every shader variant and upload every texture now, so nothing hitches later.
  slider.show(4); ui.load(0.84);
  core.scene.environment = env.studio.texture; [slider.group, hall.group].forEach((g) => { g.visible = true; }); drive.setVisible(true); drive.update(0.95, 0); slider.slots.forEach((s) => { s.car.group.visible = s.word.visible = true; });
  await core.renderer.compileAsync(core.scene, core.camera); ui.load(0.9);
  const seen = new Set(); core.scene.traverse((o) => { for (const m of [o.material].flat()) if (m) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) if (m[k] && !seen.has(m[k])) { seen.add(m[k]); core.renderer.initTexture(m[k]); } });
  slider.slots.forEach((s) => { s.car.group.traverse((o) => { o.frustumCulled = false; }); }); core.camera.position.set(0, 2, 12); core.camera.lookAt(0, 1, 0); core.camera.updateProjectionMatrix(); slider.floor.render(core); core.renderer.render(core.scene, core.camera);
  slider.slots.forEach((s) => { s.car.group.traverse((o) => { if (o.isMesh) o.frustumCulled = true; }); });
  let i = 0; for (const v of [0.02, 0.035, 0.1, 0.3, 0.64, 0.75, 0.84, 0.92, 0.97, 1]) { p = target = v; wasSlider = null; step(0.016); draw(); ui.load(0.9 + 0.1 * (++i / 10)); await new Promise(requestAnimationFrame); }
  const dpr = Number(query.get('dpr')); if (dpr > 0 && dpr < 9) core.setScale(clamp(dpr, 0.25, 2)); else await calibrate();
  const hash = location.hash.match(/^#xe\/([\w-]+)/)?.[1], at = query.get('p') ? Number(query.get('p')) : NaN, first = Number.isFinite(at) || ORDER.includes(hash) ? 5 : 4; // the intro shifts from 5th to 6th
  drive.revT = 9; p = target = 0; wasSlider = null; slider.show(first); ui.shift(first, true); ui.slide(first, false); ui.tone(slider.tone()); step(0.016); draw();

  bind(); resume();
  if (hash && ORDER.includes(hash)) { jump(1); step(0.016); hall.live = true; open(hash); } else if (Number.isFinite(at)) jump(clamp(at));
  setTimeout(() => { ui.ready(); if (act === 'slider' && first === 4) setTimeout(() => change(5), reduced ? 0 : 260); }, 120);
}

function bind() {
  const cv = core.renderer.domElement;
  addEventListener('scroll', () => { if (resizing !== null) return; target = toP(scrollY / range()); wake(); }, { passive: true });
  let rz; addEventListener('resize', () => {
    // A phone hiding its address bar changes the window, not the canvas (100lvh): nothing to rebuild, and touching the scroll would fight the finger.
    if (cv.clientWidth === core.width && cv.clientHeight === core.height) { ui.measure(); core.dirty = true; return; }
    resizing ??= target; clearTimeout(rz); // the track is measured in vh: keep the place in the drive, not the pixel offset
    rz = setTimeout(() => { core.resize(); ui.measure(); fit(); if (p < GONE) { slider.show(slider.index); ui.shift(slider.index, true); } target = resizing; scrollTo(0, toS(target) * range()); resizing = null; core.dirty = true; }, 60);
  });
  document.addEventListener('visibilitychange', () => { sound.mute(document.hidden); if (document.hidden) halt(); else resume(); });
  cv.addEventListener('pointerdown', (e) => { if (e.button) return; drag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: 0 }; cv.setPointerCapture(e.pointerId); hall.dragging = act === 'hall' || act === 'car'; });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) { if (act === 'hall') cv.style.cursor = hall.hover ? 'pointer' : 'grab'; else cv.style.cursor = act === 'car' ? 'grab' : ''; return; }
    const dx = e.clientX - drag.lx, dy = e.clientY - drag.ly; drag.lx = e.clientX; drag.ly = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (act === 'hall' || act === 'car') { cv.style.cursor = 'grabbing'; hall.dragBy(dx, dy); }
    if (act === 'slider' && Math.abs(e.clientX - drag.x) > 60 && !drag.used) { drag.used = true; change((slider.index + (e.clientX < drag.x ? 1 : -1) + 6) % 6); }
  });
  // On the window, not the canvas: the view must keep following the mouse while it is over a car label.
  addEventListener('pointermove', (e) => { if (act === 'hall' && e.pointerType === 'mouse') { hall.pointer(e.clientX / core.width, e.clientY / core.height, e.target === cv); wake(); } }, { passive: true });
  const end = (e) => { if (!drag) return; const click = e.type === 'pointerup' && drag.moved < 8; drag = null; hall.release(); if (click && act === 'hall') { const id = hall.pickAt(e.clientX / core.width, e.clientY / core.height); if (id) open(id); } };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (act === 'slider') { if (e.key >= '1' && e.key <= '6') change(+e.key - 1); else if (e.key === 'ArrowRight') change((slider.index + 1) % 6); else if (e.key === 'ArrowLeft') change((slider.index + 5) % 6); } else if (act === 'car') { const i = ORDER.indexOf(hall.open.id), n = ORDER.length; if (e.key === 'Escape') open(null); else if (e.key === 'ArrowRight') open(ORDER[(i + 1) % n]); else if (e.key === 'ArrowLeft') open(ORDER[(i + n - 1) % n]); }
  });
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); halt(); }); cv.addEventListener('webglcontextrestored', () => location.reload());
}
// Where the car on show is on the screen, in pixels: used by the layout checks.
const carRect = (g) => { const v = new THREE.Vector3(), q = [Infinity, Infinity, -Infinity, -Infinity]; for (const x of [-0.95, 0.95]) for (const y of [0, 1.2]) for (const z of [-2.2, 2.2]) { v.set(x, y, z); g.localToWorld(v).project(core.camera); const X = (v.x + 1) / 2 * core.width, Y = (1 - v.y) / 2 * core.height; q[0] = Math.min(q[0], X); q[1] = Math.min(q[1], Y); q[2] = Math.max(q[2], X); q[3] = Math.max(q[3], Y); } return q; };
window.__app = {
  goto: jump, slide: (i, now) => { if (now) { slider.show(i); ui.shift(i, true); ui.slide(i, false); ui.tone(slider.tone()); } else change(i); }, open, state: () => ({ act, p, target, slide: slider?.index, hero: slider?.hero.car.id ?? null, z: slider?.hero.car.group.position.z, eye: core?.camera.position.toArray(), seen: slider?.hero.car.group.position.clone().setY(0.6).project(core.camera).toArray(), rect: slider && slider.hero.car.group.visible ? carRect(slider.hero.car.group) : null, busy: slider?.busy, open: hall?.open?.id ?? null, sy: cam.sy, glide: hall?.k, spin: hall?.orbit.vaz, sounding: sound.level, voice: sound.voice, running, revving: (drive?.revT ?? 9) < 1.6, fuming: !!drive?.fuming, letter: slider?.hero.letters[0].position.y / slider?.hero.base }),
  stats: () => ({ calls: core.renderer.info.render.calls, triangles: core.renderer.info.render.triangles, dpr: +core.scale.toFixed(2), cal: core.cal, fps: Math.round(core.fps), frames: core.frames, ticks, programs: core.renderer.info.programs.length, textures: core.renderer.info.memory.textures }), setDpr: (n) => core.setScale(n), draw: () => { core.dirty = true; },
  // GPU cost of the current view in ms: draw it n times, then force the queue to finish. `skip` leaves out the mirror pass or named groups.
  bench: (n = 24, skip = '') => {
    const hide = skip.split(',').filter(Boolean), was = running; halt();
    const map = { floor: act === 'slider' ? slider.floor : cam.position.z > 349.5 ? hall.floor : drive.floor, outside: drive.outside, building: drive.building, tube: drive.tube, hero: drive.hero.group, hall: hall.group };
    const off = hide.map((k) => map[k]).filter((o) => o?.visible), mirror = !hide.includes('mirror') && !hide.includes('floor'); off.forEach((o) => { o.visible = false; });
    const ms = gpuMs(n, mirror ? draw : () => core.renderer.render(core.scene, core.camera)); off.forEach((o) => { o.visible = true; });
    if (was) resume(); return +ms.toFixed(2);
  },
};
boot();
