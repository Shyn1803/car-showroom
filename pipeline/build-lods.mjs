// Bakes each *-lod.glb into ONE primitive: texture colour goes to COLOR_0 (linear rgb), alpha=1 marks body paint
// so it can be tinted at runtime. One draw call per car for floor reflections and parked cars.
import {NodeIO,Document} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import {dequantize,meshopt,transformPrimitive} from '@gltf-transform/functions';
import {MeshoptDecoder,MeshoptEncoder} from 'meshoptimizer';import sharp from 'sharp';import fs from 'fs';await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
const PAINT={'audi-r8':/mm_ext1/,'ferrari-sf90':/ROSSO_CORSA/},DEF=/Paint_Material/,lin=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
for(const id of process.argv.slice(2)){const f=`../public/models/${id}-lod.glb`,d=await io.read(f);await d.transform(dequantize());const P=[],N=[],C=[],I=[];const tex=new Map();
  for(const n of d.getRoot().listNodes()){if(!n.getMesh())continue;const w=n.getWorldMatrix();for(const p of n.getMesh().listPrimitives()){const m=p.getMaterial(),nm=m.getName(),bc=m.getBaseColorFactor();transformPrimitive(p,w);
    const pos=p.getAttribute('POSITION'),nor=p.getAttribute('NORMAL'),uv=p.getAttribute('TEXCOORD_0'),t=m.getBaseColorTexture();let im=null;if(t&&uv){im=tex.get(t);if(!im){const {data,info}=await sharp(Buffer.from(t.getImage())).ensureAlpha().raw().toBuffer({resolveWithObject:true});im={data,w:info.width,h:info.height};tex.set(t,im)}}
    const paint=(PAINT[id]||DEF).test(nm),glass=/window|gl(a|aa)ss|badge/i.test(nm),red=/red_gl/i.test(nm),base=P.length/3,a=[],b=[],u=[];
    for(let i=0;i<pos.getCount();i++){pos.getElement(i,a);nor.getElement(i,b);P.push(...a);N.push(...b);let r=bc[0],g=bc[1],B=bc[2],k=paint?1:0;
      if(paint){r=g=B=1}else if(red){r=.35;g=.01;B=.008}else if(glass){r=g=B=.006}else if(im){uv.getElement(i,u);const x=Math.min(im.w-1,Math.floor((u[0]-Math.floor(u[0]))*im.w)),y=Math.min(im.h-1,Math.floor((u[1]-Math.floor(u[1]))*im.h)),o=(y*im.w+x)*4,q=[im.data[o]/255,im.data[o+1]/255,im.data[o+2]/255];const mx=Math.max(...q),mn=Math.min(...q);if(mx-mn>.3&&/coloured|wheel/i.test(nm)){k=1;r=g=B=1}else{r*=lin(q[0]);g*=lin(q[1]);B*=lin(q[2])}}
      C.push(Math.round(Math.min(1,r)*255),Math.round(Math.min(1,g)*255),Math.round(Math.min(1,B)*255),k*255)}
    const ix=p.getIndices();for(let i=0;i<ix.getCount();i++)I.push(base+ix.getScalar(i))}}
  const o=new Document(),buf=o.createBuffer(),A=(t,arr,n=false)=>o.createAccessor().setType(t).setArray(arr).setNormalized(n).setBuffer(buf);
  o.createScene().addChild(o.createNode('car').setMesh(o.createMesh('car').addPrimitive(o.createPrimitive().setAttribute('POSITION',A('VEC3',new Float32Array(P))).setAttribute('NORMAL',A('VEC3',new Float32Array(N))).setAttribute('COLOR_0',A('VEC4',new Uint8Array(C),true)).setIndices(A('SCALAR',new Uint32Array(I))).setMaterial(o.createMaterial('lod').setMetallicFactor(.3).setRoughnessFactor(.4)))));
  o.setLogger({debug(){},info(){},warn(){},error:console.error});await o.transform(meshopt({encoder:MeshoptEncoder,quantizePosition:13,quantizeNormal:8}));await io.write(f,o);console.log(id,'1 primitive,',I.length/3,'tris,',P.length/3,'verts,',(fs.statSync(f).size/1000|0),'KB')}
