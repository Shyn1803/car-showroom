// node perf.mjs <distDir> <WxH> [seconds]: scrub the whole page with real wheel-like scrolling, record frame intervals per act
import {chromium} from 'playwright-core';import path from 'path';import {serve} from './server.mjs';
const [,,dist,wh,secs='14']=process.argv,[W,H]=wh.split('x').map(Number);const s=await serve(path.resolve(dist));
const b=await chromium.launch({channel:'chrome',headless:!process.env.HEADED,args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--hide-scrollbars']});const pg=await b.newPage({viewport:{width:W,height:H},deviceScaleFactor:+(process.env.DSF||1)});
const cdp=await pg.context().newCDPSession(pg);if(process.env.CPU)await cdp.send('Emulation.setCPUThrottlingRate',{rate:+process.env.CPU});
const t0=Date.now();await pg.goto(`http://127.0.0.1:${s.port}/index.html`);await pg.waitForFunction(()=>window.__app?.state().running,null,{timeout:40000});console.log('ready',Date.now()-t0,'ms');await pg.waitForTimeout(2600);if(process.env.SND){await pg.click('#snd');await pg.waitForTimeout(2500)}
const R=await pg.evaluate(async secs=>{
  const run=(dur,fn)=>new Promise(res=>{const d=[];let t0=performance.now(),l=t0;const f=n=>{d.push([n-l,fn((n-t0)/dur),__app.stats().calls,__app.stats().triangles]);l=n;n-t0<dur?requestAnimationFrame(f):res(d.slice(2))};requestAnimationFrame(f)});
  const gl=document.createElement('canvas').getContext('webgl2'),e=gl.getExtension('WEBGL_debug_renderer_info');const gpu=gl.getParameter(e.UNMASKED_RENDERER_WEBGL);
  let k=0;const slides=await run(7600,t=>{const i=Math.floor(t*5);if(i>k){k=i;__app.slide([5,0,1,2,3,4][i%6])}return 0});
  const max=document.documentElement.scrollHeight-innerHeight;const scr=await run(secs*1000,t=>{scrollTo(0,t*max);return __app.state().p});
  const hall=await run(2500,t=>{dispatchEvent(new PointerEvent('pointermove',{clientX:innerWidth*(.5+.45*Math.sin(t*9)),clientY:innerHeight*.5,pointerType:'mouse'}));return 1});
  __app.open('ferrari-sf90');const car=await run(2200,()=>1);__app.open('porsche-gt3');const car2=await run(1800,()=>1);return{gpu,slides,scr,hall,car:[...car,...car2],st:__app.stats()}
},+secs);
const rep=(n,a)=>{const d=a.map(x=>x[0]).sort((x,y)=>x-y);if(!d.length)return;const q=f=>d[Math.min(d.length-1,Math.floor(d.length*f))].toFixed(1);console.log(n.padEnd(15),`fps ${(1000*d.length/d.reduce((x,y)=>x+y,0)).toFixed(0)}`.padEnd(8),`p50 ${q(.5)} p95 ${q(.95)} p99 ${q(.99)} max ${q(1)}`.padEnd(44),`>25ms: ${d.filter(x=>x>25).length}/${d.length}`.padEnd(16),`calls ${Math.max(...a.map(x=>x[2]))} tris ${(Math.max(...a.map(x=>x[3]))/1e3).toFixed(0)}k`)};
console.log(R.gpu);rep('slider',R.slides);for(const [n,a,z] of [['way out',.003,.06],['tunnel',.06,.69],['tunnel exit',.69,.83],['top view',.83,.9],['roof',.9,.965],['entrance',.965,1.01]])rep(n,R.scr.filter(x=>x[1]>=a&&x[1]<z));rep('hall look',R.hall);rep('car detail',R.car);console.log(JSON.stringify(R.st));
const slow=R.scr.filter(x=>x[0]>25).map(x=>`${x[1].toFixed(3)}:${x[0].toFixed(0)}`);if(slow.length)console.log('slow at',slow.join(' '));await b.close();s.close();
