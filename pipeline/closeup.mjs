import {chromium} from 'playwright-core';import fs from 'fs';import path from 'path';import {serve} from './server.mjs';
const [,,out,file,...views]=process.argv;const root=path.resolve(import.meta.dirname,'..');const s=await serve(root);fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']});const pg=await b.newPage({viewport:{width:640,height:400}});pg.on('pageerror',e=>console.log('PE',e.message));
await pg.goto(`http://127.0.0.1:${s.port}/pipeline/inspect.html`);await pg.waitForFunction('window.ready');
const o=await pg.evaluate(([u,v])=>close(u,v),['/'+file,views.map(v=>v.split(',').map(Number))]);o.forEach((x,i)=>fs.writeFileSync(`${out}/c${i}.jpg`,Buffer.from(x.split(',')[1],'base64')));await b.close();s.close();
