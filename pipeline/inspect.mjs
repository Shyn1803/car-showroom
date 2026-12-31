import {chromium} from 'playwright-core';import fs from 'fs';import path from 'path';import {serve} from './server.mjs';
const [,,out,...files]=process.argv;const root=path.resolve(import.meta.dirname,'..');const s=await serve(root);fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']});const pg=await b.newPage({viewport:{width:640,height:400}});pg.on('console',m=>m.type()==='error'&&console.log('ERR',m.text()));pg.on('pageerror',e=>console.log('PE',e.message));
await pg.goto(`http://127.0.0.1:${s.port}/pipeline/inspect.html`);await pg.waitForFunction('window.ready');
const V=[[.8,.35,1,1.5],[-.8,.35,-1,1.5],[1,.12,0,1.7],[0.001,1,0,1.7]];
for(const f of files){try{const n=path.basename(f,'.glb');const d=await pg.evaluate(([u,v])=>shot(u,v),['/'+f,V]);d.o.forEach((x,i)=>fs.writeFileSync(`${out}/${n}-${i}.jpg`,Buffer.from(x.split(',')[1],'base64')));fs.writeFileSync(`${out}/${n}.txt`,d.nodes.join('\n'));console.log(n,'size',d.size,'min',d.min,'calls',d.calls,'tri',d.tri)}catch(e){console.log(f,'FAIL',e.message.slice(0,200))}}
await b.close();s.close();
