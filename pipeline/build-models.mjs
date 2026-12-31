// Turns raw Sketchfab GLBs into web-ready ones: baked transforms, one mesh per material,
// four spinnable wheel nodes, metres as units, y=0 on the ground, nose towards +Z.
// usage: node build-models.mjs <id> [...ids]
import {NodeIO,Document} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dedup,flatten,joinPrimitives,prune,resample,textureCompress,transformPrimitive,weld,compactPrimitive,meshopt,convertPrimitiveToTriangles,dequantize} from '@gltf-transform/functions';
import {MeshoptDecoder,MeshoptEncoder,MeshoptSimplifier} from 'meshoptimizer';import sharp from 'sharp';import draco3d from 'draco3dgltf';import fs from 'fs';import path from 'path';
await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready,MeshoptSimplifier.ready]);
const root=path.resolve(import.meta.dirname,'..'),out=path.join(root,'public/models');fs.mkdirSync(out,{recursive:true});
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder,'draco3d.decoder':await draco3d.createDecoderModule()});
const WHEEL=/wheel|tire|tyre|_hub|rim/i,STATIC=/calliper|caliper|brake/i,INTERIOR=/interior|details_int|carpet|seat/i,GLASS=/window|glass/i,PLATE=/plate/i;
const HERO=new Set(['bugatti-chiron']);
const tris=p=>p.getIndices()?p.getIndices().getCount()/3:p.getAttribute('POSITION').getCount()/3;
function bounds(p){const a=p.getAttribute('POSITION'),mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9],v=[];for(let i=0;i<a.getCount();i++){a.getElement(i,v);for(let k=0;k<3;k++){if(v[k]<mn[k])mn[k]=v[k];if(v[k]>mx[k])mx[k]=v[k]}}return{mn,mx,c:mn.map((x,k)=>(x+mx[k])/2),s:mn.map((x,k)=>mx[k]-x)}}
const T=(x,y,z,s=1)=>[s,0,0,0,0,s,0,0,0,0,s,0,x,y,z,1];

// normal-aware simplification: plain edge collapse smears highlights across car paint
function shrink(doc,buf,g,ratio,error,wn){const P=g.getAttribute('POSITION'),N=g.getAttribute('NORMAL'),n=P.getCount(),pos=Float32Array.from(P.getArray()),nor=N?Float32Array.from(N.getArray()):new Float32Array(n*3),idx=Uint32Array.from(g.getIndices().getArray());
  const [ix]=MeshoptSimplifier.simplifyWithAttributes(idx,pos,3,nor,3,[wn,wn,wn],null,Math.floor(idx.length*ratio/3)*3,error,[]);
  g.setIndices(doc.createAccessor().setType('SCALAR').setArray(ix).setBuffer(buf));compactPrimitive(g)}

async function build(id,lod){
  const t0=Date.now(),doc=await io.read(path.join(root,'assets-src/raw',id+'.glb')),R=doc.getRoot();
  doc.setLogger({debug(){},info(){},warn(){},error:console.error});
  await doc.transform(dequantize(),dedup());
  const buf=R.listBuffers()[0]||doc.createBuffer();
  // 1. bake every primitive into world space
  const items=[];
  for(const n of R.listNodes()){const m=n.getMesh();if(!m)continue;const w=n.getWorldMatrix();
    for(const p of m.listPrimitives()){if(p.getMode()!==4)continue;const q=p.clone();
      for(const s of q.listSemantics()){if(!['POSITION','NORMAL','TEXCOORD_0'].includes(s))q.setAttribute(s,null);else q.setAttribute(s,q.getAttribute(s).clone())}
      if(q.getIndices())q.setIndices(q.getIndices().clone());transformPrimitive(q,w);items.push(q)}}
  // 2. metres, ground, centre
  let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];for(const p of items){const b=bounds(p);p._b=b;for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],b.mn[k]);mx[k]=Math.max(mx[k],b.mx[k])}}
  const len=mx[2]-mn[2],s=100,tr=T(-(mn[0]+mx[0])/2*s,-mn[1]*s,-(mn[2]+mx[2])/2*s,s);
  for(const p of items){transformPrimitive(p,tr);p._b=bounds(p)}
  // 2b. headlight lenses share the window glass material: give them their own so windows can be dark and lenses clear
  const split=[];for(const p of items){const m=p.getMaterial();if(!m||!/Window_Material/.test(m.getName()))continue;
    const P=p.getAttribute('POSITION'),ix=p.getIndices(),n=ix.getCount(),A=[],B=[],a=[],c=[0,0,0];
    for(let i=0;i<n;i+=3){c[0]=c[1]=c[2]=0;for(let k=0;k<3;k++){P.getElement(ix.getScalar(i+k),a);for(let j=0;j<3;j++)c[j]+=a[j]/3}
      const lens=c[1]<.98&&(c[2]>1.05||c[2]<-1.5)&&Math.abs(c[0])>.25;(lens?B:A).push(ix.getScalar(i),ix.getScalar(i+1),ix.getScalar(i+2))}
    if(!B.length)continue;let lm=R.listMaterials().find(x=>x.getName()==='glass_light');if(!lm)lm=m.clone().setName('glass_light').setRoughnessFactor(.031).setBaseColorFactor([.05,.05,.06,.2]);
    const q=p.clone();for(const s of q.listSemantics())q.setAttribute(s,q.getAttribute(s).clone());const mk=v=>doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(v)).setBuffer(buf);
    q.setIndices(mk(B)).setMaterial(lm);q._b=p._b;p.setIndices(mk(A));split.push(q)}
  items.push(...split);
  // 3. bucket by part + material
  const buckets=new Map();
  for(const p of items){const m=p.getMaterial(),name=m?.getName()||'';let part='body';
    if(PLATE.test(name))continue;
    if(WHEEL.test(name)&&!STATIC.test(name))part='wheel_'+(p._b.c[2]>0?'f':'r')+(p._b.c[0]>0?'l':'r');
    if(lod&&INTERIOR.test(name))continue;
    const sem=p.listSemantics().sort().join();const k=part+'|'+name+'|'+sem;(buckets.get(k)||buckets.set(k,{part,m,ps:[]}).get(k)).ps.push(p)}
  // 4. rebuild the scene
  for(const sc of R.listScenes())sc.listChildren().forEach(c=>sc.removeChild(c));
  const scene=R.listScenes()[0]||doc.createScene();R.setDefaultScene(scene);for(const n of R.listNodes())n.dispose();for(const m of R.listMeshes())m.dispose();for(const a of R.listAnimations())a.dispose();
  const parts={};let before=0,after=0;const total=[...buckets.values()].reduce((a,b)=>a+b.ps.reduce((x,p)=>x+tris(p),0),0);
  const budget=lod?20000:HERO.has(id)?190000:120000,ratio=Math.min(1,budget/total);
  for(const b of buckets.values()){
    b.ps.forEach(p=>{if(!p.getIndices()){const n=p.getAttribute('POSITION').getCount();p.setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint32Array.from({length:n},(_,i)=>i)).setBuffer(buf))}});
    let g=b.ps.length>1?joinPrimitives(b.ps):b.ps[0];before+=tris(g);
    const nm=b.m?.getName()||'',int=INTERIOR.test(nm);
    const r=int?ratio*.35:ratio;
    const {weldPrimitive}=await import('@gltf-transform/functions');weldPrimitive(g);
    if(r<.98)shrink(doc,buf,g,r,lod?.03:int?.01:.004,/paint|coloured/i.test(nm)?1.2:.5);
    if(tris(g)<1)continue; // simplified away entirely
    after+=tris(g);
    (parts[b.part]||(parts[b.part]=[])).push(g)}
  for(const [part,ps] of Object.entries(parts)){const node=doc.createNode(part);let c=[0,0,0];
    if(part!=='body'){const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(const p of ps){const b=bounds(p);for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],b.mn[k]);hi[k]=Math.max(hi[k],b.mx[k])}}c=lo.map((v,k)=>(v+hi[k])/2);for(const p of ps)transformPrimitive(p,T(-c[0],-c[1],-c[2]))}
    const mesh=doc.createMesh(part);ps.forEach(p=>mesh.addPrimitive(p));node.setMesh(mesh).setTranslation(c);scene.addChild(node)}
  // 5. plain metal/rough materials: no transmission or clearcoat passes on the GPU
  for(const m of R.listMaterials()){const n=m.getName();for(const e of m.listExtensions())m.setExtension(e.extensionName,null);m.setNormalTexture(lod?null:m.getNormalTexture());m.setOcclusionTexture(null);
    if(GLASS.test(n)){m.setAlphaMode('BLEND')}else if(m.getAlphaMode()==='BLEND'&&!/badge/i.test(n))m.setAlphaMode('OPAQUE')}
  await doc.transform(prune(),dedup(),textureCompress({encoder:sharp,targetFormat:'webp',resize:lod?[256,256]:HERO.has(id)?[2048,2048]:[1024,1024],quality:84,effort:4}),prune(),meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:14,quantizeNormal:10,quantizeTexcoord:14}));
  for(const e of R.listExtensionsUsed())if(/clearcoat|transmission|specular|emissive_strength/.test(e.extensionName))e.dispose();
  const f=path.join(out,id+(lod?'-lod':'')+'.glb');await io.write(f,doc);
  const prims=R.listMeshes().reduce((a,m)=>a+m.listPrimitives().length,0);
  console.log(`${id}${lod?' LOD':''}: ${items.length} prims -> ${prims}, tris ${Math.round(before)} -> ${Math.round(after)}, ${(fs.statSync(f).size/1e6).toFixed(2)} MB, len ${(len*100).toFixed(2)} m, wheels ${Object.keys(parts).filter(p=>p!=='body').join(',')} ${Date.now()-t0}ms`);
}
for(const id of process.argv.slice(2)){await build(id,false);await build(id,true)}
