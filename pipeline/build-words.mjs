// Extruded 3D wordmarks: one node per word, one child node per letter so they can rise separately.
// Units are metres, each word is 1 m tall (cap height), centred on x, standing on y=0, facing +Z.
import opentype from 'opentype.js';import * as THREE from 'three';import {Document,NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import {weld,meshopt,transformMesh,prune,dedup} from '@gltf-transform/functions';import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer';import fs from 'fs';import path from 'path';import wawoff2 from 'wawoff2';
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready]);
const F=async(p,w,st='normal')=>{const t=await wawoff2.decompress(fs.readFileSync(path.join(import.meta.dirname,`node_modules/@fontsource/${p}/files/${p}-latin-${w}-${st}.woff2`)));return opentype.parse(t.buffer.slice(t.byteOffset,t.byteOffset+t.byteLength))};
const W=[['audi-r8','R8 V10',await F('unbounded',800),.02],['bmw-m4','M4',await F('exo-2',900,'italic'),.02],['amg-gt','AMG GT',await F('russo-one',400),.03],['porsche-gt3','911 GT3',await F('orbitron',900),.02],['ferrari-sf90','SF90',await F('montserrat',800),.03],['bugatti-chiron','CHIRON',await F('oswald',700),.09]];
const doc=new Document(),buf=doc.createBuffer(),scene=doc.createScene(),mat=doc.createMaterial('word').setBaseColorFactor([1,1,1,1]).setRoughnessFactor(.35).setMetallicFactor(.2);
for(const [id,text,font,track] of W){const cap=font.charToGlyph('H').getBoundingBox().y2,k=1/cap;const word=doc.createNode('word_'+id);scene.addChild(word);let x=0;const L=[];
  for(const [i,ch] of [...text].entries()){const g=font.charToGlyph(ch);if(ch!==' '){const sp=new THREE.ShapePath();for(const c of g.getPath(0,0,font.unitsPerEm).commands){const y=v=>-v;if(c.type==='M')sp.moveTo(c.x*k,y(c.y)*k);else if(c.type==='L')sp.lineTo(c.x*k,y(c.y)*k);else if(c.type==='Q')sp.quadraticCurveTo(c.x1*k,y(c.y1)*k,c.x*k,y(c.y)*k);else if(c.type==='C')sp.bezierCurveTo(c.x1*k,y(c.y1)*k,c.x2*k,y(c.y2)*k,c.x*k,y(c.y)*k)}
      // y was flipped back up, so outer contours wind the TrueType way
      const shapes=sp.toShapes(sp.subPaths.map(q=>THREE.ShapeUtils.area(q.getPoints())).reduce((a,b)=>Math.abs(b)>Math.abs(a)?b:a)>0);
      const geo=new THREE.ExtrudeGeometry(shapes,{depth:.16,curveSegments:10,bevelEnabled:true,bevelThickness:.018,bevelSize:.012,bevelSegments:2});geo.computeBoundingBox();const bb=geo.boundingBox;L.push({geo,x:x+0,i,bb})}
    x+=(g.advanceWidth*k)+track}
  const x0=Math.min(...L.map(l=>l.x+l.bb.min.x)),x1=Math.max(...L.map(l=>l.x+l.bb.max.x)),mid=(x0+x1)/2;
  for(const l of L){const cx=(l.bb.min.x+l.bb.max.x)/2;l.geo.translate(-cx,0,0);const A=(n,t)=>doc.createAccessor().setType(t).setArray(new Float32Array(l.geo.attributes[n].array)).setBuffer(buf);
    const pr=doc.createPrimitive().setAttribute('POSITION',A('position','VEC3')).setAttribute('NORMAL',A('normal','VEC3')).setMaterial(mat);word.addChild(doc.createNode(`${id}_${l.i}`).setMesh(doc.createMesh().addPrimitive(pr)).setTranslation([l.x+cx-mid,0,0]))}
  console.log(id,text,'width',(x1-x0).toFixed(2),'m per 1 m cap height, letters',L.length)}
await doc.transform(weld(),dedup(),meshopt({encoder:MeshoptEncoder,quantizePosition:14,quantizeNormal:10}));
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder}).write('../public/models/words.glb',doc);console.log('words.glb',fs.statSync('../public/models/words.glb').size/1000|0,'KB');
