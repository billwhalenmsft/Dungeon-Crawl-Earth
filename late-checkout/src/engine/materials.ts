import * as THREE from 'three';
import type { Surface } from './textures';

/** Uniforms shared by every lit surface in the game. */
export const shared = {
  uVolL: { value: null as THREE.Data3DTexture | null }, uVolD: { value: null as THREE.Data3DTexture | null },
  uVolMin: { value: new THREE.Vector3() }, uVolSize: { value: new THREE.Vector3(1, 1, 1) },
  uGain: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uTime: { value: 0 },
  uRefl: { value: null as THREE.Texture | null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uHype: { value: 0 },
};
const VPARS = `varying vec3 vWPos; varying vec3 vWN;`;
const VMAIN = `vec4 wp_ = vec4(transformed,1.); vec3 wn_ = objectNormal;
#ifdef USE_INSTANCING
wp_ = instanceMatrix*wp_; wn_ = mat3(instanceMatrix)*wn_;
#endif
vWPos = (modelMatrix*wp_).xyz; vWN = normalize(mat3(modelMatrix)*wn_);`;
const FPARS = `varying vec3 vWPos; varying vec3 vWN; precision highp sampler3D;
uniform sampler3D uVolL, uVolD; uniform vec3 uVolMin, uVolSize, uTint; uniform float uGain, uTime, uReflOn; uniform sampler2D uRefl; uniform mat4 uReflM;
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
/** The baked volume behaves as one directional light plus wrapped ambient, both sampled per pixel. */
const FLIGHT = `
vec3 vwn = normalize(vWN) * (gl_FrontFacing ? 1. : -1.);
vec3 vq = (vWPos + vwn*.42 - uVolMin)/uVolSize;
vec3 vL = texture(uVolL, vq).rgb * uGain * uTint; vec4 vD = texture(uVolD, vq); vD.xyz = vD.xyz*2.-1.;
float vk = clamp(length(vD.xyz),0.,1.); vec3 vdir = vD.xyz/max(vk,.001);
IncidentLight vol_; vol_.color = vL*vk*1.55; vol_.direction = normalize((viewMatrix*vec4(vdir,0.)).xyz); vol_.visible = true;
RE_Direct(vol_, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
vec3 wn2 = inverseTransformDirection(normal, viewMatrix);
RE_IndirectDiffuse(vL*(1.-vk*.55)*(.5+.22*wn2.y+.3*max(dot(wn2,vdir),0.)), geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
`;
const FSPEC = `float occ_ = clamp(dot(vL,vec3(.3,.5,.2))*.9,.015,1.6); reflectedLight.indirectSpecular *= occ_;`;
const FREFL = `
if(uReflOn>.5 && vWN.y>.9 && vWPos.y<.06){ vec4 rp = uReflM*vec4(vWPos,1.); vec2 ru = rp.xy/rp.w; vec3 dn = inverseTransformDirection(normal,viewMatrix); ru += dn.xz*.045;
 float lod = roughnessFactor*7.; vec3 rc = textureLod(uRefl,ru,lod).rgb*.5+textureLod(uRefl,ru+vec2(0.,.004+.03*roughnessFactor),lod+.5).rgb*.5;
 float fr = pow(1.-saturate(dot(geometryNormal,geometryViewDir)),4.); float gl = 1.-smoothstep(.25,.62,roughnessFactor);
 reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, rc*mix(vec3(.10+.75*fr),material.specularColor,metalnessFactor), gl); }`;

export interface LitOpts { reflect?: boolean; vertexMR?: boolean; vertex?: string; vertexPars?: string; key?: string }
/** Teach a standard material about the light volume. */
export function lit<T extends THREE.MeshStandardMaterial>(m: T, o: LitOpts = {}): T {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, (m.userData.uniforms ?? {}) as object);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VPARS}\n${o.vertexMR ? 'attribute vec3 mre; varying vec3 vMre; varying vec3 vObj;' : ''}\nuniform float uTime;\n${o.vertexPars ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vertexMR ? 'vMre = mre; vObj = position;' : ''}\n${o.vertex ?? ''}`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>\n${VMAIN}`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\n${FPARS}\n${o.vertexMR ? 'varying vec3 vMre; varying vec3 vObj; uniform vec3 uFlash; uniform vec3 uRim;' : ''}`)
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>\n${FLIGHT}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FSPEC}\n${o.reflect ? FREFL : ''}${o.vertexMR ? 'totalEmissiveRadiance += uRim*pow(1.-saturate(dot(geometryNormal,geometryViewDir)),2.6)*(.35+.65*saturate(vWN.y+.4));' : ''}`);
    if (o.vertexMR) f = f.replace('#include <roughnessmap_fragment>', `float w1_=n3(vObj*9.), w2_=n3(vObj*38.); float roughnessFactor = clamp(vMre.y*(.72+.5*w1_+.16*w2_),.05,1.); diffuseColor.rgb *= .82+.3*w1_;`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vMre.x;`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vColor.rgb*vMre.z*uGain + uFlash;`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `${o.key ?? ''}|${o.reflect}|${o.vertexMR}|${o.vertex?.length ?? 0}`;
  return m;
}
export const surfaceMat = (s: Surface, o: LitOpts & { normal?: number; env?: number } = {}) => {
  const m = lit(new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughnessMap: s.ormMap, metalnessMap: s.ormMap, roughness: 1, metalness: 1 }), o);
  m.normalScale.setScalar(o.normal ?? 1); m.envMapIntensity = o.env ?? 1; return m;
};
/** Vertex-coloured material: one draw call can hold brass, lacquer, porcelain and glowing glass. */
export const uber = (o: LitOpts & { side?: THREE.Side } = {}) => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: o.side ?? THREE.FrontSide }); m.userData.uniforms = { uFlash: { value: new THREE.Color(0, 0, 0) }, uRim: { value: new THREE.Color(0, 0, 0) } };
  return lit(m, { ...o, vertexMR: true, key: 'uber' + (o.key ?? '') });
};
export const flashOf = (m: THREE.Material) => (m.userData.uniforms as { uFlash: { value: THREE.Color } }).uFlash.value;

/** Backlight, so figures separate from dark rooms. */
export const rim = (m: THREE.Material, c: number, i: number) => (m.userData.uniforms as { uRim: { value: THREE.Color } }).uRim.value.set(c).multiplyScalar(i);
