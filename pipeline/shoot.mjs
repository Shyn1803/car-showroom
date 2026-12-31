// node shoot.mjs <distDir> <outDir> <WxH> <spec...>   spec: p:0.1 | s:3 (slide) | s:3@400 (mid transition, ms) | r:0.645 (rev) | h (hall) | o:id | m:x,y (pointer)
import {chromium} from 'playwright-core';import fs from 'fs';import path from 'path';import {serve} from './server.mjs';
const [,,dist,out,wh,...specs]=process.argv,[W,H]=wh.split('x').map(Number);fs.mkdirSync(out,{recursive:true});const s=await serve(path.resolve(dist));const t0=Date.now();
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']});const pg=await b.newPage({viewport:{width:W,height:H}});
const errs=[];pg.on('console',m=>{if(['error','warning'].includes(m.type()))errs.push(m.text().slice(0,900))});pg.on('pageerror',e=>errs.push('PAGEERROR '+e.message+' '+(e.stack||'').split('\n').slice(1,4).join(' | ')));
await pg.goto(`http://127.0.0.1:${s.port}/index.html${process.env.Q||''}`);
try{await pg.waitForFunction(()=>window.__app?.state().running,null,{timeout:35000})}catch{console.log('NOT READY');}
console.log('ready in',Date.now()-t0,'ms');if(process.env.EN)await pg.click('#lng');await pg.waitForTimeout(1900);
let n=0;for(const q of specs){const [k,v]=q.split(':');
 if(k==='p')await pg.evaluate(v=>__app.goto(v),+v);else if(k==='s'){const [i,ms]=v.split('@');await pg.evaluate(()=>__app.goto(0));if(ms){await pg.evaluate(i=>__app.slide(i),+i);await pg.waitForTimeout(+ms)}else await pg.evaluate(i=>__app.slide(i,true),+i)}else if(k==='r'){await pg.evaluate(v=>__app.goto(v),+v);await pg.waitForTimeout(800);await pg.click('.revbtn');await pg.waitForTimeout(90)}else if(k==='h')await pg.evaluate(()=>__app.goto(1));else if(k==='o'){await pg.evaluate(()=>__app.goto(1));await pg.waitForTimeout(200);await pg.evaluate(v=>__app.open(v),v);await pg.waitForTimeout(1500)}else if(k==='m'){const [x,y]=v.split(',');await pg.mouse.move(x*W,y*H);await pg.waitForTimeout(900)}
 if(!q.includes('@'))await pg.waitForTimeout(k==='p'?950:k==='h'?700:k==='r'?20:350);
 await pg.screenshot({path:`${out}/${String(n).padStart(2,'0')}.jpg`,type:'jpeg',quality:86});console.log(String(n++).padStart(2,'0'),q,JSON.stringify(await pg.evaluate(()=>__app.stats())))}
console.log('total',Date.now()-t0,'ms');if(errs.length)console.log('ERRORS\n'+[...new Set(errs)].slice(0,8).join('\n---\n'));await b.close();s.close();
