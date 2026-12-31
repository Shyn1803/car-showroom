import * as THREE from 'three';
import { NOISE, REFLECT, noise } from './core.js';

// Polished floor with a real planar reflection. Differs from three's Reflector where it matters for speed and looks:
// the mirror pass renders layer 1 only (single-draw-call car twins), at half resolution, with mips for a wet blur,
// and all lines, light spill and contact shadows are painted in this one shader instead of stacked transparent quads.
const mirror = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
const pos = new THREE.Vector3(), look = new THREE.Vector3(), rot = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class MirrorFloor extends THREE.Mesh {
  constructor({ width, depth, glsl, uniforms = {}, r0 = 0.2, strength = 0.9, blur = 0.004, lod = 1.6 }) {
    const rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    const cars = Array.from({ length: 8 }, () => new THREE.Vector4());
    const u = { tRefl: { value: rt.texture }, uTex: { value: new THREE.Matrix4() }, uR0: { value: r0 }, uStrength: { value: strength }, uBlur: { value: blur }, uLod: { value: lod }, uCars: { value: cars }, uCarN: { value: 0 }, uOn: { value: 1 }, tNoise: noise, ...uniforms };
    super(new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: /* glsl */`uniform mat4 uTex;varying vec4 vR;varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vR=uTex*w;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: /* glsl */`
uniform sampler2D tRefl;uniform float uR0,uStrength,uBlur,uLod,uOn;uniform vec4 uCars[8];uniform int uCarN;varying vec4 vR;varying vec3 vW;
${NOISE}
// xz, yaw, strength: soft contact shadow from an oriented box
float carShade(vec2 p){float s=0.;for(int i=0;i<8;i++){if(i>=uCarN)break;vec4 c=uCars[i];vec2 d=p-c.xy;if(dot(d,d)>16.)continue;float a=cos(c.z),b=sin(c.z);d=vec2(a*d.x-b*d.y,b*d.x+a*d.y);vec2 e=abs(d)-vec2(.72,1.95);float k=length(max(e,0.))+min(max(e.x,e.y),0.);s=max(s,(1.-smoothstep(-.42,.62,k))*c.w);}return s;}
${glsl}
void main(){
  vec3 V=normalize(cameraPosition-vW);
  vec4 b=floorBase(vW);
  float sh=carShade(vW.xz);
  vec2 uv=vR.xy/vR.w;uv+=(tnoise(vW.xz*7.)-.5)*.0035;
  vec3 r=vec3(0.);float ws=1.;
  if(uOn>.004){ws=0.;for(int i=-2;i<=3;i++){float w=1.-abs(float(i))*.2;r+=textureLod(tRefl,uv+vec2(0.,float(i)*uBlur),uLod).rgb*w;ws+=w;}}
  float F=uR0+(1.-uR0)*pow(1.-max(V.y,0.),4.);
  gl_FragColor=vec4(b.rgb*(1.-.93*sh)+r/ws*F*uStrength*b.a*uOn*(1.-.45*sh),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` }));
    this.u = u; this.rt = rt; this.cars = cars; this.active = true; this.res = 0.5; this.tick = 0;
  }
  setSize(core) { const k = core.scale * this.res; this.rt.setSize(Math.max(64, Math.round(core.width * k)), Math.max(64, Math.round(core.height * k))); }
  shade(list) { list.forEach((c, i) => this.cars[i].set(c.x, c.z, c.yaw, c.s ?? 1)); this.u.uCarN.value = list.length; }
  borrow(other) { this.u.tRefl.value = other.rt.texture; this.u.uTex.value.copy(other.u.uTex.value); this.u.uOn.value = other.u.uOn.value; }
  render(core) {
    this.u.tRefl.value = this.rt.texture;
    if (this.u.uOn.value < 0.004) return;
    const { renderer, scene, camera } = core;
    camera.updateMatrixWorld();
    pos.setFromMatrixPosition(camera.matrixWorld);
    if (pos.y < 0.02) return;
    rot.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rot).add(pos); look.y *= -1;
    mirror.up.set(0, 1, 0).applyMatrix4(rot); mirror.up.y *= -1;
    mirror.position.set(pos.x, -pos.y, pos.z);
    mirror.lookAt(look);
    mirror.near = camera.near; mirror.far = camera.far;
    mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    this.u.uTex.value.copy(BIAS).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
    // oblique near plane at the floor: nothing below ground leaks into the mirror
    plane.set(up, 0).applyMatrix4(mirror.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const m = mirror.projectionMatrix, e = m.elements;
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
    mirror.projectionMatrixInverse.copy(m).invert();
    mirror.layers.set(REFLECT);
    const was = this.visible; this.visible = false;
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, mirror); renderer.setRenderTarget(null);
    this.visible = was;
  }
}
