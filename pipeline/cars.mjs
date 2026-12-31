// node cars.mjs <distDir> <WxH>: GPU ms for every car at the heaviest stops, at full resolution
import { chromium } from 'playwright-core';
import path from 'path';
import { serve } from './server.mjs';

const [, , dist, wh] = process.argv, [W, H] = wh.split('x').map(Number), s = await serve(path.resolve(dist));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), pg = await b.newPage({ viewport: { width: W, height: H } });
await pg.goto(`http://127.0.0.1:${s.port}/index.html`); await pg.waitForFunction(() => window.__app?.state().running, null, { timeout: 40000 }); await pg.waitForTimeout(2500);
const stops = [0, 0.02, 0.035, 0.05, 0.27, 0.41, 0.5, 0.64]; console.log('p'.padEnd(16), stops.join('    '));
for (let i = 0; i < 6; i++) {
  const r = await pg.evaluate(async ([i, stops]) => { const raf = () => new Promise(requestAnimationFrame), o = []; __app.goto(0); await raf(); await raf(); __app.slide(i, true); await raf(); __app.setDpr(1); for (const p of stops) { __app.goto(p); await raf(); await raf(); await raf(); o.push(__app.bench(12)); } return [__app.state().hero, o]; }, [i, stops]);
  console.log(r[0].padEnd(16), r[1].map((x) => String(x).padEnd(6)).join(' '));
}
await b.close(); s.close();
