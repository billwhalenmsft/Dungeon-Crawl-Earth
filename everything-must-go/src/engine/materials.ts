import * as THREE from 'three';

/** Uniforms shared by everything outdoors. */
export const shared = {
  uTime: { value: 0 }, uWind: { value: new THREE.Vector2(0.8, 0.45) }, uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.3) }, uSunCol: { value: new THREE.Color(1, 0.8, 0.5) },
  uHm: { value: null as THREE.Texture | null }, uHmN: { value: 1 }, uHmS: { value: 1 }, uMe: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() },
  uGrassA: { value: new THREE.Color() }, uGrassB: { value: new THREE.Color() }, uGrassC: { value: new THREE.Color() }, uDirt: { value: new THREE.Color() }, uCrop: { value: new THREE.Color() }, uSnow: { value: 0 }, uLm: { value: null as THREE.Texture | null }, uVein: { value: new THREE.Color() }, uRock: { value: new THREE.Color() }, uAlarm: { value: 0 }, uBend: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0)) },
};
export const NOISE = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
/** One colour field for ground and blades, so the grass grows out of the ground it matches. */
export const FIELD = `uniform sampler2D uHm; uniform float uHmN,uHmS,uSnow; uniform vec3 uGrassA,uGrassB,uGrassC,uDirt,uCrop;
vec4 hm(vec2 p){ vec2 q=(p/uHmS+.5)*(uHmN-1.); ivec2 i=ivec2(clamp(floor(q),vec2(0.),vec2(uHmN-2.))); vec2 f=clamp(q-vec2(i),0.,1.); return mix(mix(texelFetch(uHm,i,0),texelFetch(uHm,i+ivec2(1,0),0),f.x),mix(texelFetch(uHm,i+ivec2(0,1),0),texelFetch(uHm,i+ivec2(1,1),0),f.x),f.y); }
vec3 field(vec2 p,float crop){ float a=n2(p*.035),b=n2(p*.11+7.); vec3 c=mix(uGrassA,uGrassB,smoothstep(.25,.75,a)); c=mix(c,uGrassC,smoothstep(.55,.85,b)*.75); return mix(c,uCrop*(.8+.4*b),crop); }`;

/** Lamplight, baked once per floor into a map of the whole place: colour, and the height of the ground under it. */
export const LIGHT = `uniform sampler2D uLm; uniform float uAlarm; vec3 lamplit(vec3 p,vec3 n){ vec2 q=p.xz/320.+.5; vec4 a=texture2D(uLm,q); float e=1.4/320.; vec3 x=texture2D(uLm,q+vec2(e,0.)).rgb,z=texture2D(uLm,q+vec2(0.,e)).rgb; float l=dot(a.rgb,vec3(.33))+.002; vec3 d=normalize(vec3((dot(x,vec3(.33))-l)/l*2.4,.45,(dot(z,vec3(.33))-l)/l*2.4)); float h=max(0.,p.y-a.a-2.5); return a.rgb*mix(vec3(1.),vec3(1.,.35,.28),uAlarm*.7)*(.45+.55*max(0.,dot(n,d)*.75+.25))/(1.+h*.11); }`;

export interface UberOpts { side?: THREE.Side; vertex?: string; vertexPars?: string; frag?: string; fragPars?: string; key?: string; field?: boolean }
/** Vertex-coloured physical material: `mre` holds metal, roughness and glow, so one draw call can be paint, chrome, cloth and lamplight. */
export const uber = (o: UberOpts = {}) => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: o.side ?? THREE.FrontSide }); m.userData.uniforms = { uFlash: { value: new THREE.Color(0, 0, 0) }, uRim: { value: new THREE.Color(0.1, 0.1, 0.12) }, uFade: { value: 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, m.userData.uniforms as object);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 mre; varying vec3 vMre; varying vec3 vObj; varying vec3 vW; uniform float uTime; uniform vec2 uWind; ${o.vertexPars ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvMre=mre; vObj=position;\n${o.vertex ?? ''}`)
      .replace('#include <fog_vertex>', `vec4 w_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nw_=instanceMatrix*w_;\n#endif\nvW=(modelMatrix*w_).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMre; varying vec3 vObj; varying vec3 vW; uniform vec3 uFlash,uRim,uSunDir,uSunCol; uniform float uTime,uFade; ${NOISE}\n${LIGHT}\n${o.field ? FIELD : ''}\n${o.fragPars ?? ''}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif(uFade>0. && h21(floor(gl_FragCoord.xy))<uFade) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat w1_=n3(vObj*7.),w2_=n3(vObj*31.); diffuseColor.rgb*=.84+.22*w1_+.08*w2_; float rough_=clamp(vMre.y*(.8+.35*w1_+.12*w2_),.05,1.); float metal_=vMre.x; vec3 glow_=vColor.rgb*vMre.z;\n${o.frag ?? ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=rough_;`).replace('#include <metalnessmap_fragment>', `float metalnessFactor=metal_;`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=glow_+uFlash+diffuseColor.rgb*(1.-metal_*.55)*lamplit(vW,inverseTransformDirection(normal,viewMatrix));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n{ vec3 wv=normalize(cameraPosition-vW); float back=pow(saturate(dot(-wv,uSunDir)*.5+.5),2.); vec3 wn=inverseTransformDirection(normal,viewMatrix); totalEmissiveRadiance+=(uRim+uSunCol*back*.16)*pow(1.-saturate(dot(geometryNormal,geometryViewDir)),3.)*(.4+.6*saturate(wn.y+.5))*(diffuseColor.rgb*.7+.3); }`);
  };
  m.customProgramCacheKey = () => 'uber' + (o.key ?? '') + (o.field ? 'f' : ''); return m;
};
type U = { uFlash: { value: THREE.Color }; uRim: { value: THREE.Color }; uFade: { value: number } };
export const uni = (m: THREE.Material) => m.userData.uniforms as U;
/** Everything that does not flash or fade shares these. */
export const solid = uber(); export const twoSided = uber({ side: THREE.DoubleSide, key: 'ds' });
export const swaying = uber({ side: THREE.DoubleSide, key: 'sway', frag: `{ float nd_=length(cameraPosition-vW); if(nd_<4.5 && h21(floor(gl_FragCoord.xy))>smoothstep(1.4,4.5,nd_)) discard; }`, vertex: `vec3 o_=(modelMatrix*\n#ifdef USE_INSTANCING\ninstanceMatrix*\n#endif\nvec4(0.,0.,0.,1.)).xyz; float sw_=max(0.,position.y-.4)*max(0.,position.y-.4)*.006; transformed.xz+=uWind*(sin(uTime*1.3+o_.x*.3+o_.z*.2)+.4*sin(uTime*3.1+position.x*2.+o_.x))*sw_;` });
