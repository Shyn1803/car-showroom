// node bench.mjs <distDir> <WxH>: GPU ms per act, with layers switched off one at a time
import {chromium} from 'playwright-core';import path from 'path';import {serve} from './server.mjs';
const [,,dist,wh]=process.argv,[W,H]=wh.split('x').map(Number);const s=await serve(path.resolve(dist));
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']});const pg=await b.newPage({viewport:{width:W,height:H}});
await pg.goto(`http://127.0.0.1:${s.port}/index.html`);await pg.waitForFunction(()=>window.__app?.state().running,null,{timeout:40000});await pg.waitForTimeout(2200);
for(const [n,p,skips] of [['slider',0,['mirror','floor']],['tunnel front',.12,['mirror','floor','tube','hero']],['tunnel close',.27,['mirror','floor','tube','hero']],['tunnel rear',.6,['mirror','tube','hero']],['exit',.8,['mirror','floor','tube','outside','building','hero']],['top',.86,['mirror','floor','outside','hero']],['roof',.93,['mirror','floor','outside','building','hall']],['entrance',.97,['mirror','floor','outside','building','hall']],['hall',1,['mirror','floor','hall']]]){
 const r=await pg.evaluate(async([p,skips])=>{__app.goto(p);await new Promise(r=>setTimeout(r,500));__app.setDpr(1);await new Promise(r=>setTimeout(r,120));const o={all:__app.bench(24)};for(const k of skips)o['-'+k]=__app.bench(14,k);return o},[p,skips]);
 console.log(n.padEnd(13),Object.entries(r).map(([k,v])=>k==='all'?`ALL ${v}`:`${k} ${v}`).join('  '))}
await b.close();s.close();
