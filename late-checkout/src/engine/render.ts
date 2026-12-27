import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { shared } from './materials';
import { uberMat } from '../game/build';

const VS = `varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const pass = (fragmentShader: string, uniforms: Record<string, { value: unknown }>, o: THREE.ShaderMaterialParameters = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...o }));
type Q = FullScreenQuad; const U = (q: Q) => (q.material as THREE.ShaderMaterial).uniforms;
export const LAYER_FX = 1; // hidden from reflections
export interface DynLight { p: THREE.Vector3; c: THREE.Color; i: number; life: number; max: number; r: number }

export class Renderer {
  gl: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(78, 1, 0.03, 260); private rcam = new THREE.PerspectiveCamera();
  private hdr!: THREE.WebGLRenderTarget; private refl!: THREE.WebGLRenderTarget; private fog!: THREE.WebGLRenderTarget; private down: THREE.WebGLRenderTarget[] = []; private up: THREE.WebGLRenderTarget[] = [];
  private qFog: Q; private qDown: Q; private qUp: Q; private qOut: Q; private pts: THREE.PointLight[] = []; dyn: DynLight[] = [];
  quality = 2; scale = 1; private w = 1; private h = 1; private ema = 16; private cool = 3; auto = true;
  fx = { hurt: 0, ca: 0, flash: 0, desat: 0, fade: 1, fog: 0.02, fogC: new THREE.Color(), pulse: 0 };
  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); this.gl.autoClear = false; this.gl.toneMapping = THREE.NoToneMapping; this.gl.info.autoReset = false;
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffffff, 0, 14, 1.6); this.pts.push(l); this.scene.add(l); }
    this.cam.layers.enable(LAYER_FX);
    this.qFog = pass(`precision highp sampler3D; varying vec2 vUv; uniform sampler2D tD; uniform sampler3D uVolL; uniform vec3 uVolMin,uVolSize,uTint,uCam,uFogC; uniform mat4 uInv; uniform float uGain,uTime,uDen,uSteps; uniform vec3 uLP[4]; uniform vec3 uLC[4];
     float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
     float h(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);} float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
     void main(){ float d=texture2D(tD,vUv).r; vec4 q=uInv*vec4(vUv*2.-1.,d*2.-1.,1.); vec3 e=q.xyz/q.w-uCam; float L=min(length(e),46.); vec3 r=normalize(e); float st=L/uSteps, t=st*ign(gl_FragCoord.xy+fract(uTime)*61.); vec3 a=vec3(0.); float tr=1.;
      for(int i=0;i<28;i++){ if(float(i)>=uSteps)break; vec3 p=uCam+r*t; float de=uDen*(.45+1.1*n(p*.55+vec3(uTime*.12,-uTime*.05,uTime*.08)))*(1.+.9*exp(-max(p.y,0.)*.8)); vec3 l=texture(uVolL,(p-uVolMin)/uVolSize).rgb*uGain*uTint; for(int k=0;k<4;k++){vec3 v=uLP[k]-p; l+=uLC[k]/(1.+dot(v,v)*.8);} a+=tr*(l*.42+uFogC)*de*st; tr*=exp(-de*st*.55); t+=st; }
      gl_FragColor=vec4(a,tr); }`, { tD: { value: null }, uVolL: shared.uVolL, uVolMin: shared.uVolMin, uVolSize: shared.uVolSize, uTint: shared.uTint, uGain: shared.uGain, uTime: shared.uTime, uCam: { value: new THREE.Vector3() }, uInv: { value: new THREE.Matrix4() }, uDen: { value: 0.02 }, uFogC: { value: this.fx.fogC }, uSteps: { value: 18 }, uLP: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uLC: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) } });
    this.qDown = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 o){vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(60.)); return first>.5?c/(1.+max(c.r,max(c.g,c.b))*.12):c;} void main(){ vec3 c=s(vec2(0.))*.25+(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125+(s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2)))*.0625; if(first>.5){float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.55,1.9,l);} gl_FragColor=vec4(c,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.qUp = pass(`varying vec2 vUv; uniform sampler2D t,b; uniform vec2 px; vec3 s(vec2 o){return texture2D(t,vUv+o*px).rgb;} void main(){ vec3 c=s(vec2(0))*4.+(s(vec2(-1,0))+s(vec2(1,0))+s(vec2(0,-1))+s(vec2(0,1)))*2.+s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)); gl_FragColor=vec4(texture2D(b,vUv).rgb+c/16.*.92,1.);}`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() } });
    this.qOut = pass(`varying vec2 vUv; uniform sampler2D tC,tF,tB; uniform vec2 fpx; uniform float uTime,hurt,ca,flash,desat,fade,pulse,asp;
     vec3 aces(vec3 x){ const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=a*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(b*x,0.,1.); }
     vec3 sc(vec2 u){ vec4 f=(texture2D(tF,u+vec2(fpx.x,0))+texture2D(tF,u-vec2(fpx.x,0))+texture2D(tF,u+vec2(0,fpx.y))+texture2D(tF,u-vec2(0,fpx.y))+texture2D(tF,u+fpx)+texture2D(tF,u-fpx)+texture2D(tF,u+vec2(fpx.x,-fpx.y))+texture2D(tF,u+vec2(-fpx.x,fpx.y)))*.125; return min(texture2D(tC,u).rgb,vec3(60.))*f.a+f.rgb; }
     float r2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
     void main(){ vec2 c=vUv-.5; float rr=dot(c,c); float k=.0005+ca*.011; vec2 o=c*rr*k*8.; vec3 col=vec3(sc(vUv+o).r,sc(vUv).g,sc(vUv-o).b); col+=texture2D(tB,vUv).rgb*.085; col*=1.42; col=aces(col); 
      float l=dot(col,vec3(.3,.59,.11)); col=mix(vec3(l),col,1.13-desat*.95); col=mix(col*vec3(.93,.98,1.07),col*vec3(1.05,1.,.94),smoothstep(.04,.6,l)); col=pow(col,vec3(1./2.2)); 
      vec2 v=c*vec2(mix(1.,asp,.35),1.); float vg=smoothstep(.95,.28,length(v)); col*=mix(.42,1.,vg); col=mix(col,vec3(.62,.02,.03)*(.35+l),hurt*(1.-vg*.75)*.95); col=mix(col,vec3(1.,.82,.45),pulse*(1.-vg)*.5); col+=flash*vec3(1.,.93,.8); 
      col+=(r2(vUv+fract(uTime))-.5)*.03*(1.-l*.6); gl_FragColor=vec4(col*(1.-fade),1.); }`, { tC: { value: null }, tF: { value: null }, tB: { value: null }, fpx: { value: new THREE.Vector2() }, uTime: shared.uTime, hurt: { value: 0 }, ca: { value: 0 }, flash: { value: 0 }, desat: { value: 0 }, fade: { value: 1 }, pulse: { value: 0 }, asp: { value: 1.7 } });
    const env = new THREE.Scene(); env.background = new THREE.Color(0x0a0806); const add = (c: number, i: number, x: number, y: number, z: number, w: number, h: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    add(0xffc27a, 9, 0, 7, 0, 5, 5); for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.283; add(k % 3 ? 0xffa860 : 0x7ac8ff, k % 3 ? 5 : 2.6, Math.cos(a) * 7, 1.2 + (k % 2) * 2, Math.sin(a) * 7, 0.8, 4.2); } add(0x3a2616, 1, 0, -5, 0, 16, 16);
    const pm = new THREE.PMREMGenerator(this.gl); this.scene.environment = pm.fromScene(env, 0.02).texture; this.scene.environmentIntensity = 0.85; pm.dispose(); void uberMat;
    this.resize();
  }
  setQuality(q: number) { this.quality = q; this.resize(); }
  resize() {
    const pr = Math.min(window.devicePixelRatio || 1, this.quality > 1 ? 1.5 : 1) * this.scale; const W = Math.max(2, window.innerWidth), H = Math.max(2, window.innerHeight); this.gl.setPixelRatio(1); this.gl.setSize(W, H, false);
    const w = (this.w = Math.max(2, Math.round(W * pr))), h = (this.h = Math.max(2, Math.round(H * pr))); this.gl.setSize(w, h, false); this.cam.aspect = W / H; this.cam.updateProjectionMatrix();
    for (const t of [this.hdr, this.refl, this.fog, ...this.down, ...this.up]) t?.dispose();
    const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const, dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.hdr = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, depthTexture: dt, samples: this.quality > 1 ? 4 : 0 }); this.refl = new THREE.WebGLRenderTarget(w >> 1, h >> 1, { ...o, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.fog = new THREE.WebGLRenderTarget(w >> 1, h >> 1, o);
    this.down = []; this.up = []; let a = w >> 1, b = h >> 1; for (let i = 0; i < 6; i++) { this.down.push(new THREE.WebGLRenderTarget(Math.max(2, a), Math.max(2, b), o)); this.up.push(new THREE.WebGLRenderTarget(Math.max(2, a), Math.max(2, b), o)); a >>= 1; b >>= 1; }
  }
  light(p: THREE.Vector3, c: number | THREE.Color, i: number, life = 0.12, r = 12) { this.dyn.push({ p: p.clone(), c: new THREE.Color(c), i, life, max: life, r }); if (this.dyn.length > 24) this.dyn.shift(); }
  /** Trade resolution, then features, to hold frame rate. */
  private adapt(dt: number) { if (!this.auto) return; this.ema += (dt * 1000 - this.ema) * 0.04; this.cool -= dt; if (this.cool > 0) return; if (this.ema > 21.5) { if (this.scale > 0.62) this.scale = Math.max(0.6, this.scale - 0.12); else if (this.quality > 0) { this.quality--; this.scale = 0.85; } else return; this.cool = 2.5; this.ema = 16; this.resize(); } }
  render(dt: number, reflect: boolean) {
    this.adapt(dt); const { gl, scene, cam } = this; shared.uTime.value += dt; gl.info.reset();
    for (let i = this.dyn.length - 1; i >= 0; i--) if ((this.dyn[i].life -= dt) <= 0) this.dyn.splice(i, 1);
    const near = [...this.dyn].sort((a, b) => b.i * (b.life / b.max) / (4 + b.p.distanceToSquared(cam.position)) - a.i * (a.life / a.max) / (4 + a.p.distanceToSquared(cam.position))), F = U(this.qFog), LP = F.uLP.value as THREE.Vector3[], LC = F.uLC.value as THREE.Vector3[];
    for (let i = 0; i < 4; i++) { const l = this.pts[i], d = near[i], k = d ? d.i * (d.life / d.max) : 0; l.intensity = k; if (d) { l.position.copy(d.p); l.color.copy(d.c); l.distance = d.r; LP[i].copy(d.p); } LC[i].set(d ? d.c.r : 0, d ? d.c.g : 0, d ? d.c.b : 0).multiplyScalar(k * 0.09); }
    cam.updateMatrixWorld(); scene.updateMatrixWorld();
    const on = reflect && this.quality > 0; shared.uReflOn.value = 0;
    if (on) { const r = this.rcam; r.projectionMatrix.copy(cam.projectionMatrix); r.projectionMatrixInverse.copy(cam.projectionMatrixInverse); const e = cam.position, dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); r.position.set(e.x, -e.y, e.z); r.up.set(up.x, -up.y, up.z); r.lookAt(e.x + dir.x, -e.y - dir.y, e.z + dir.z); r.updateMatrixWorld(); r.matrixWorldInverse.copy(r.matrixWorld).invert(); shared.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(r.projectionMatrix).multiply(r.matrixWorldInverse); shared.uRefl.value = null; const ae = scene.matrixWorldAutoUpdate; scene.matrixWorldAutoUpdate = false; const cu = r.matrixWorldAutoUpdate; r.matrixWorldAutoUpdate = false; gl.setRenderTarget(this.refl); gl.clear(); gl.render(scene, r); r.matrixWorldAutoUpdate = cu; scene.matrixWorldAutoUpdate = ae; shared.uRefl.value = this.refl.texture; shared.uReflOn.value = 1; }
    gl.setRenderTarget(this.hdr); gl.clear(); gl.render(scene, cam); shared.uRefl.value = null;
    F.tD.value = this.hdr.depthTexture; (F.uCam.value as THREE.Vector3).copy(cam.position); (F.uInv.value as THREE.Matrix4).multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); F.uDen.value = this.fx.fog; F.uSteps.value = [9, 14, 20][this.quality]; gl.setRenderTarget(this.fog); this.qFog.render(gl);
    const d = U(this.qDown); let src: THREE.Texture = this.hdr.texture, sw = this.w, sh = this.h; this.down.forEach((t, i) => { d.t.value = src; (d.px.value as THREE.Vector2).set(1 / sw, 1 / sh); d.first.value = i ? 0 : 1; gl.setRenderTarget(t); this.qDown.render(gl); src = t.texture; sw = t.width; sh = t.height; });
    const u = U(this.qUp); let lo = this.down[5]; for (let i = 4; i >= 0; i--) { u.t.value = lo.texture; u.b.value = this.down[i].texture; (u.px.value as THREE.Vector2).set(1 / lo.width, 1 / lo.height); gl.setRenderTarget(this.up[i]); this.qUp.render(gl); lo = this.up[i]; }
    const o = U(this.qOut), x = this.fx; o.tC.value = this.hdr.texture; o.tF.value = this.fog.texture; o.tB.value = lo.texture; (o.fpx.value as THREE.Vector2).set(1 / this.fog.width, 1 / this.fog.height); o.hurt.value = x.hurt; o.ca.value = x.ca; o.flash.value = x.flash; o.desat.value = x.desat; o.fade.value = x.fade; o.pulse.value = x.pulse; o.asp.value = this.w / this.h; gl.setRenderTarget(null); this.qOut.render(gl);
  }
}
