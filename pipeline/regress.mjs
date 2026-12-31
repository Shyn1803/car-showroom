// node regress.mjs <distDir>: one check per defect found in review
import { chromium } from 'playwright-core';
import path from 'path';
import sharp from 'sharp';
import { serve } from './server.mjs';

const s = await serve(path.resolve(process.argv[2])), url = `http://127.0.0.1:${s.port}/index.html`;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let pass = 0, fail = 0; const errs = [];
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(c ? '  ok  ' : ' FAIL ', n, c ? '' : JSON.stringify(x)); };
const open = async (o = {}, q = '') => {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 }, ...o })).newPage();
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.text().slice(0, 300)); });
  await p.goto(url + q); await p.waitForFunction(() => window.__app?.state().running, null, { timeout: 40000 }); await p.waitForTimeout(2300); return p;
};
const st = (p) => p.evaluate(() => __app.state()), W = (p, ms) => p.waitForTimeout(ms);
const focus = (p) => p.evaluate(() => document.activeElement?.id || document.activeElement?.innerText?.split('\n')[0] || document.activeElement?.tagName);
const tabs = async (p, n) => { const r = []; for (let i = 0; i < n; i++) { await p.keyboard.press('Tab'); r.push(await focus(p)); } return r; };

const desktop = async () => {
  const p = await open();
  const t1 = await tabs(p, 14); ok('slider: no hidden control in tab order', !t1.some((x) => ['gauge', 'again', 'cred', 'hprev', 'hnext', 'back'].includes(x)), t1);
  // idle really sleeps
  await p.mouse.move(640, 10); await W(p, 900); let a = await p.evaluate(() => __app.stats().ticks); await W(p, 700); let c = await p.evaluate(() => __app.stats().ticks); ok('slider asleep when idle', c === a, [a, c]);
  await p.evaluate(() => scrollTo(0, 3000)); await W(p, 2600); ok('scroll wakes it and it arrives', Math.abs((await st(p)).p - (await st(p)).target) < 1e-9, await st(p));
  a = await p.evaluate(() => __app.stats().ticks); await W(p, 700); c = await p.evaluate(() => __app.stats().ticks); ok('drive asleep when idle', c === a, [a, c]);
  // hide and show the tab several times: still one loop
  await p.evaluate(async () => { let h = false; Object.defineProperty(document, 'hidden', { get: () => h, configurable: true }); for (let i = 0; i < 6; i++) { h = !h; document.dispatchEvent(new Event('visibilitychange')); await new Promise((r) => setTimeout(r, 15)); } });
  const rate = await p.evaluate(async () => { const t0 = __app.stats().ticks; let n = 0; const e = performance.now() + 600; let y = 3000; while (performance.now() < e) { scrollTo(0, y += 14); await new Promise(requestAnimationFrame); n++; } return [__app.stats().ticks - t0, n]; }); ok('one loop after hide and show', rate[0] <= rate[1] + 2 && rate[0] > rate[1] * 0.7, rate);
  // gear change abandoned halfway
  await p.evaluate(() => __app.goto(0)); await W(p, 300); await p.evaluate(() => __app.slide(4, true)); await p.evaluate(() => __app.slide(5)); await W(p, 250); await p.evaluate(() => __app.goto(0.2)); await W(p, 200); await p.evaluate(() => __app.goto(0)); await W(p, 60); ok('abandoned gear change is finished on return', !(await st(p)).busy && (await st(p)).slide === 5, await st(p));
  // the same gear twice does not snap
  await p.evaluate(() => { __app.slide(2); }); await W(p, 150); await p.evaluate(() => __app.slide(2)); await W(p, 40); ok('same gear twice keeps animating', (await st(p)).busy); await W(p, 1400);
  // sound stops with the drive
  await p.click('#snd'); await p.evaluate(() => __app.goto(0.64)); await W(p, 300); await p.click('.revbtn'); await W(p, 150); const loud = (await st(p)).sounding; await p.evaluate(() => __app.goto(1)); await W(p, 750); ok('engine is quiet in the showroom', loud > 0.4 && (await st(p)).sounding < 0.02, [loud, (await st(p)).sounding]); await p.click('#snd');
  // focus follows
  await W(p, 500); await p.locator('#labels button', { hasText: 'Porsche' }).focus(); await p.keyboard.press('Enter'); await W(p, 1500); ok('open moves focus to Back', await focus(p) === 'back', await focus(p));
  await p.keyboard.press('ArrowRight'); await W(p, 400); ok('focus survives switching car', await focus(p) === 'back', await focus(p)); await p.keyboard.press('ArrowLeft'); await W(p, 300);
  const t2 = await tabs(p, 9); ok('car: labels and links not tabbable', !t2.some((x) => ['again', 'cred', 'gauge'].includes(x) || /Ferrari|BMW/.test(x)), t2);
  // resize with a car open
  await p.setViewportSize({ width: 1280, height: 960 }); await W(p, 500); let q = await st(p); ok('taller window keeps the car open and in place', q.act === 'car' && q.target > 0.999 && q.p > 0.985, q); await p.setViewportSize({ width: 1100, height: 600 }); await W(p, 500); q = await st(p); ok('shorter window too', q.act === 'car' && q.target > 0.999, q);
  await p.keyboard.press('Escape'); await W(p, 1500); ok('close returns focus to the label', /Porsche/.test(await focus(p)), await focus(p));
  await p.evaluate(() => __app.goto(0.5)); await W(p, 400); await p.setViewportSize({ width: 1280, height: 720 }); await W(p, 500); q = await st(p); ok('resize mid-drive keeps the place', Math.abs(q.target - 0.5) < 0.004, q.target);
  // sound switched off mid-roar does not come back when switched on again
  await p.evaluate(() => __app.goto(0.64)); await W(p, 300); await p.click('#snd'); await p.click('.revbtn'); await W(p, 200); await p.click('#snd'); await W(p, 1900); await p.click('#snd'); await W(p, 2600); ok('sound back on settles to a tick-over', (await st(p)).sounding < 0.02, (await st(p)).sounding); await p.click('#snd');
  // drag, hold still, release: no leftover spin; a flick keeps turning, then the loop sleeps
  await p.evaluate(() => __app.goto(1)); await W(p, 300); await p.evaluate(() => __app.open('audi-r8')); await W(p, 1500);
  await p.mouse.move(800, 400); await p.mouse.down(); await p.mouse.move(700, 400, { steps: 4 }); await W(p, 400); await p.mouse.up(); ok('held drag leaves no spin', (await st(p)).spin === 0, await st(p));
  await p.mouse.move(800, 400); await p.mouse.down(); await p.mouse.move(700, 400, { steps: 4 }); await p.mouse.up(); const v = Math.abs((await st(p)).spin); await W(p, 2600); const k1 = await p.evaluate(() => __app.stats().ticks); await W(p, 500); const k2 = await p.evaluate(() => __app.stats().ticks); ok('flick spins, then sleeps', v > 0 && k1 === k2, [v, k1, k2]);
  await p.context().close();
};
const trip = async () => {
  const p = await open(); await p.evaluate(() => { __app.goto(0); __app.slide(4, true); });
  // the exhaust does not follow the car back to the first screen
  await p.evaluate(() => __app.goto(0.64)); await W(p, 300); await p.click('.revbtn'); await W(p, 150); const on = (await st(p)).fuming; await p.evaluate(() => __app.goto(0)); await W(p, 200); ok('no smoke left on the first screen', on && !(await st(p)).fuming, [on, (await st(p)).fuming]);
  // scrolling away during a gear change: the change ends first, then the car leaves
  await p.evaluate(() => __app.slide(2)); await W(p, 150); await p.evaluate(() => scrollTo(0, 1500)); await W(p, 120); let q = await st(p); const held = q.busy && q.act === 'slider'; await W(p, 2400); q = await st(p); ok('gear change is finished before the car leaves', held && !q.busy && q.act === 'drive' && q.hero === 'amg-gt' && q.p === q.target, [held, q]);
  // resizing while the car leaves keeps the name on the wall in place
  await p.evaluate(() => __app.goto(0.02)); await W(p, 200); await p.setViewportSize({ width: 700, height: 900 }); await W(p, 500); q = await st(p); ok('name keeps its place after a resize', Math.abs(q.letter - 1) < 1e-6 && q.act === 'drive', q.letter); await p.setViewportSize({ width: 1280, height: 720 }); await W(p, 400);
  // the room fades out before it is taken away: look at the far end of the tunnel, just before and after
  await p.evaluate(() => { __app.goto(0); __app.slide(3, true); }); const grab = async (v) => { await p.evaluate((v) => __app.goto(v), v); await W(p, 500); return (await sharp(await p.screenshot({ clip: { x: 1180, y: 120, width: 70, height: 90 } })).stats()).channels.slice(0, 3).map((c) => c.mean); };
  const a = await grab(0.1494), b2 = await grab(0.1503); let worst = 0; for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i] - b2[i])); ok('the room does not pop out of the picture', worst < 8, [a, b2]);
  await p.context().close();
};
const voice = async () => { // what reaches the speakers, not what the code believes
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); await p.addInitScript(() => { const C = AudioNode.prototype.connect; AudioNode.prototype.connect = function (d, ...a) { if (d === this.context.destination) { const n = window.__an = this.context.createAnalyser(); n.fftSize = 8192; C.call(this, n); } return C.call(this, d, ...a); }; });
  await p.goto(url); await p.waitForFunction(() => window.__app?.state().running, null, { timeout: 40000 }); await p.waitForTimeout(2300);
  const db = () => p.evaluate(async () => { let m = 0; for (let i = 0; i < 16; i++) { await new Promise((r) => setTimeout(r, 60)); if (!window.__an) continue; const d = new Float32Array(8192); __an.getFloatTimeDomainData(d); m = Math.max(m, Math.sqrt(d.reduce((s, x) => s + x * x, 0) / 8192)); } return Math.round(20 * Math.log10(m || 1e-9)); }), says = () => p.textContent('#snd span');
  const r = [await db(), await says()]; await p.click('#snd'); r.push(await db(), await says()); await p.waitForTimeout(2600); r.push(await db()); await p.evaluate(() => __app.goto(1)); await p.waitForTimeout(1500); r.push(await db()); await p.evaluate(() => __app.goto(0)); await p.waitForTimeout(900); r.push(await db()); await p.click('#snd'); await p.waitForTimeout(500); r.push(await db(), await says());
  ok('switching the sound on is heard at once, the parked car ticks over, the showroom is quiet', r[0] < -100 && r[2] > -30 && r[4] > -40 && r[5] < -70 && r[6] > -40 && r[7] < -70 && r[1] !== r[3] && r[8] === r[1], r);
  const ids = ['audi-r8', 'bmw-m4', 'amg-gt', 'porsche-gt3', 'ferrari-sf90', 'bugatti-chiron'], got = []; await p.click('#snd'); for (const i of [1, 2, 3, 4, 5, 0]) { await p.evaluate((i) => __app.slide(i), i); const d = await db(); got.push([(await st(p)).voice, d]); await p.waitForTimeout(500); }
  ok('every car answers with its own recording', got.every(([v, d], k) => v === ids[(k + 1) % 6] && d > -24), got); await p.context().close();
  const q = await (await b.newContext()).newPage(); await q.route('**/snd/**', (r) => r.abort()); await q.goto(url); await q.waitForFunction(() => window.__app?.state().running, null, { timeout: 40000 }); await q.waitForTimeout(600); const off = await q.textContent('#snd span'); await q.click('#snd'); await q.waitForTimeout(500);
  const s1 = [await q.getAttribute('#snd', 'aria-pressed'), await q.textContent('#snd span')]; await q.unroute('**/snd/**'); await q.click('#snd'); await q.waitForTimeout(900); const s2 = [await q.getAttribute('#snd', 'aria-pressed'), (await st(q)).voice]; ok('a recording that does not arrive switches the button back off, and the next press tries again', s1[0] === 'false' && s1[1] === off && s2[0] === 'true' && !!s2[1], [s1, s2]); await q.context().close();
};
const others = async () => {
  let p = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await p.evaluate(() => __app.goto(0.1)); await W(p, 400); const m = (await st(p)).sy; await p.evaluate(() => __app.goto(0)); await W(p, 400); ok('portrait offset cleared in the slider', m > 0.1 && (await st(p)).sy === 0, [m, (await st(p)).sy]); await p.context().close();
  p = await open({ viewport: { width: 390, height: 500 }, isMobile: true, hasTouch: true }); await p.evaluate(() => __app.goto(1)); await W(p, 500); await p.evaluate(() => __app.open('ferrari-sf90')); await W(p, 1500); await p.keyboard.press('Escape'); await W(p, 1600); const lab = await p.evaluate(() => { const e = document.activeElement, r = e.getBoundingClientRect(), h = document.querySelector('.pick h2').getBoundingClientRect(); return [e.innerText, e.style.opacity, e.tabIndex, r.bottom <= h.top + 14 || r.top >= h.bottom]; }); ok('focused label stays visible, clear of the headline', /SF90/.test(lab[0]) && lab[1] === '1' && lab[2] === 0 && lab[3], lab); await p.context().close();
  p = await open({ reducedMotion: 'reduce' }, '#xe/audi-r8'); ok('deep link focuses Back', await focus(p) === 'back', await focus(p)); await p.keyboard.press('Escape'); await W(p, 200); await p.evaluate(() => __app.open('bmw-m4')); await W(p, 120); ok('reduced motion: no camera flight', (await st(p)).glide === 1, await st(p)); await p.context().close();
  p = await open({}, '?p=abc&dpr=abc'); let q = await st(p); ok('bad parameters ignored', q.p === 0 && (await p.evaluate(() => __app.stats().dpr)) > 0.5, q); await p.context().close();
};
await Promise.all([desktop(), others(), trip(), voice()]);
{
  const b2 = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-gpu', '--disable-3d-apis'] }), p = await b2.newPage(); await p.goto(url); await W(p, 900);
  const r = await p.evaluate(() => ({ msg: document.querySelector('#plain .msg')?.textContent, n: document.querySelectorAll('#plain section').length, scrolls: document.documentElement.scrollHeight > innerHeight, cover: !!document.querySelector('#loader') })); ok('no WebGL: readable page', r.msg?.includes('WebGL') && r.n === 16 && r.scrolls && !r.cover, r); await p.screenshot({ path: path.join(process.env.SHOT || '.', 'nogl.png') }).catch(() => {}); await b2.close();
}
ok('console clean', !errs.length, [...new Set(errs)].slice(0, 5)); console.log(`${pass} passed, ${fail} failed`); await b.close(); s.close();
