// node hitch.mjs <distDir> <WxH> <from> <to>: pass the same stretch several times and list every long frame with its long tasks
import { chromium } from 'playwright-core';
import path from 'path';
import { serve } from './server.mjs';

const [, , dist, wh, a = '0.66', z = '0.8'] = process.argv;
const [W, H] = wh.split('x').map(Number);
const s = await serve(path.resolve(dist));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
const pg = await b.newPage({ viewport: { width: W, height: H } });
await pg.goto(`http://127.0.0.1:${s.port}/index.html`);
await pg.waitForFunction(() => window.__app?.state().running, null, { timeout: 40000 });
await pg.waitForTimeout(2200);
const out = await pg.evaluate(async ([a, z]) => {
  const tasks = [];
  new PerformanceObserver((l) => l.getEntries().forEach((e) => tasks.push([Math.round(e.startTime), Math.round(e.duration), e.entryType]))).observe({ entryTypes: ['longtask'] });
  const max = document.documentElement.scrollHeight - innerHeight, res = [];
  for (let pass = 0; pass < 4; pass++) {
    __app.goto(a); await new Promise((r) => setTimeout(r, 400));
    await new Promise((done) => {
      const t0 = performance.now(); let last = t0;
      const f = (n) => {
        if (n - last > 24) res.push(`pass ${pass} p=${__app.state().p.toFixed(3)} frame ${(n - last).toFixed(0)}ms at ${Math.round(n)} calls ${__app.stats().calls} prog ${__app.stats().programs} tex ${__app.stats().textures} dpr ${__app.stats().dpr}`);
        last = n; const t = (n - t0) / 2600; scrollTo(0, (a + (z - a) * Math.min(1, t)) * max); t < 1.15 ? requestAnimationFrame(f) : done();
      };
      requestAnimationFrame(f);
    });
  }
  return { res, tasks };
}, [+a, +z]);
console.log(out.res.join('\n') || 'no long frames');
console.log('long tasks', JSON.stringify(out.tasks));
await b.close();
s.close();
