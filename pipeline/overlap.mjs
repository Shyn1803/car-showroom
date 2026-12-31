// node overlap.mjs <distDir> <outDir|-> <WxH[+bar][/en]...>: visit every screen and list texts and buttons that cover each other, cover the car or leave the screen.
// +bar: height of the browser's address bar. The 3D picture reaches behind it, the page does not, exactly as on a real phone.
import { chromium } from 'playwright-core';
import fs from 'fs';
import path from 'path';
import { serve } from './server.mjs';

const [, , dist, out, ...sizes] = process.argv, s = await serve(path.resolve(dist)), shots = out !== '-';
if (shots) fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const IDS = ['audi-r8', 'bmw-m4', 'amg-gt', 'porsche-gt3', 'ferrari-sf90', 'bugatti-chiron'], STOPS = [0.13, 0.19, 0.27, 0.34, 0.41, 0.5, 0.57, 0.65, 0.735, 0.92];
const scan = () => {
  const seen = (e) => { for (let x = e; x && x !== document.documentElement; x = x.parentElement) { const c = getComputedStyle(x); if (c.visibility === 'hidden' || c.display === 'none' || +c.opacity < 0.15) return false; } return true; };
  const items = [], W = innerWidth, H = innerHeight, w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const e = n.parentElement; if (!n.data.trim() || !seen(e) || e.closest('script,style,#loader')) continue; const r = document.createRange(); r.selectNodeContents(n);
    for (const q of r.getClientRects()) if (q.width > 1 && q.height > 1 && q.bottom > 0 && q.top < H && q.right > 0 && q.left < W) { const cut = q.height * 0.18; items.push({ t: n.data.trim().slice(0, 26), e, x: q.left, y: q.top + cut, r: q.right, b: q.bottom - cut }); }
  }
  for (const e of document.querySelectorAll('.chev,#gauge,.revbtn')) if (seen(e)) { const q = e.getBoundingClientRect(); if (q.width) items.push({ t: `<${e.id || e.className}>`, e, x: q.left, y: q.top, r: q.right, b: q.bottom }); }
  const bad = [], st = __app.state(), car = st.act === 'slider' ? st.rect : null;
  for (let i = 0; i < items.length; i++) {
    const a = items[i]; if (car && a.e.closest('.who,#s-stats,#gate') && Math.min(a.r, car[2]) - Math.max(a.x, car[0]) > 1 && Math.min(a.b, car[3]) - Math.max(a.y, car[1]) > 1) bad.push(`ON CAR ${a.t} (${Math.round(car[3] - a.y)}px)`); if (car && i === 0 && car[1] < 60) bad.push('CAR under the header'); if (a.x < -1 || a.r > W + 1 || a.b > H + 1) bad.push(`OUT ${a.t} [${[a.x, a.y, a.r, a.b].map(Math.round)}]`);
    for (let j = i + 1; j < items.length; j++) { const c = items[j]; if (a.e === c.e || a.e.contains(c.e) || c.e.contains(a.e)) continue; const ox = Math.min(a.r, c.r) - Math.max(a.x, c.x), oy = Math.min(a.b, c.b) - Math.max(a.y, c.y); if (ox > 1 && oy > 1) bad.push(`${a.t} x ${c.t} (${Math.round(ox)}x${Math.round(oy)})`); }
  }
  return [...new Set(bad)];
};
let total = 0;
const run = async (size, lang) => {
  const [wh, bar = 0] = size.split('+'), [W, H] = wh.split('x').map(Number), c = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, reducedMotion: process.env.FULL ? 'no-preference' : 'reduce' }), p = await c.newPage(), found = {};
  await p.addInitScript((l) => { try { localStorage.setItem('dinh-lang', l); } catch { /* same */ } }, lang);
  if (+bar) await p.route('**/*.css', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: `${await q.text()}\n#gl{height:calc(100vh + ${bar}px)!important}` }); });
  await p.goto(`http://127.0.0.1:${s.port}/index.html`); await p.waitForFunction(() => window.__app?.state().running, null, { timeout: 40000 }); await p.waitForTimeout(2300);
  const wait = (ms) => p.waitForTimeout(process.env.FULL ? ms : 130);
  const look = async (name) => { const r = await p.evaluate(scan); if (process.env.ALL && shots) await p.screenshot({ path: `${out}/${size}-${lang}-${name}.jpg`, type: 'jpeg', quality: 80 }); if (r.length) { total += r.length; for (const k of r) (found[k] ||= []).push(name); if (shots) await p.screenshot({ path: `${out}/${size}-${lang}-${name}.jpg`, type: 'jpeg', quality: 80 }); } };
  for (let i = process.env.HALL ? 6 : 0; i < 6; i++) {
    await p.evaluate((i) => { __app.open(null); __app.goto(0); __app.slide(i, true); }, i); await wait(950); await look(`slider-${IDS[i]}`);
    for (const v of STOPS) { await p.evaluate((v) => __app.goto(v), v); await wait(v === 0.13 ? 1000 : 750); await look(`road-${IDS[i]}-${v}`); }
  }
  await p.evaluate(() => __app.goto(1)); await wait(900); await look('hall');
  for (const id of IDS) { await p.evaluate((id) => __app.open(id), id); await wait(1300); await look(`car-${id}`); }
  await p.evaluate(() => __app.open(null)); await p.waitForTimeout(900); await c.close();
  console.log(`== ${size} ${lang}: ${Object.keys(found).length} kinds`); for (const [k, v] of Object.entries(found)) console.log(`  ${k}   @ ${v.slice(0, 3).join(', ')}${v.length > 3 ? ` +${v.length - 3}` : ''}`);
};
for (let i = 0; i < sizes.length; i += 2) await Promise.all(sizes.slice(i, i + 2).map((x) => run(x.split('/')[0], x.split('/')[1] || 'vi')));
await b.close(); s.close(); console.log(total ? `${total} overlaps` : 'no overlaps'); process.exitCode = total ? 1 : 0;
