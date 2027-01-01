import * as THREE from 'three'
import { DRAWN } from '../types'
import type { Backdrop, CameraState, HaloDef, LightDef, Material, V3 } from '../types'
import { TONES } from '../types'
import type { Frame } from '../../core/compose'
import { DECAL_SLOT } from '../devices/library'
import type { MeshData } from '../geom/mesh'
import { caustic, leaves } from '../gobo'
/** Realtime renderer. Same scene as the path tracer; lights become a prefiltered environment plus two shadowed keys, and quality comes from averaging jittered sub-frames. */
const TONE = /* glsl */ `
vec3 neutral(vec3 c){ float x=min(c.r,min(c.g,c.b)); float o=x<0.08? x-6.25*x*x : 0.04; c-=o; float p=max(c.r,max(c.g,c.b)); if(p<0.76) return c; float d=0.24; float n=1.0-d*d/(p+d-0.76); c*=n/p; float g=1.0-1.0/(0.15*(p-n)+1.0); return mix(c,vec3(n),g); }
vec3 film1(vec3 x){ vec3 c=max(x,0.0); return (c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14); }
vec3 toneF(vec3 c,int m){ if(m==0) return clamp(neutral(c),0.0,1.0); if(m==1) return clamp(film1(c*0.72),0.0,1.0); if(m==2){ vec3 x=max(c,0.0); return clamp(x*(1.0+x/16.0)/(1.0+x*0.62),0.0,1.0);} return clamp(c,0.0,1.0); }
vec3 unNeutral(vec3 y){ float n=max(y.r,max(y.g,y.b)); if(n>=0.76){ float d=0.24; float p=d*d/(1.0-n)-d+0.76; float g=1.0-1.0/(0.15*(p-n)+1.0); y=max((y-n*g)/(1.0-g),0.0)*(p/n);} float m=min(y.r,min(y.g,y.b)); float o=m<0.04? sqrt(max(m,0.0)/6.25)-m : 0.04; return y+o; }
vec3 untone(vec3 t,int m){ if(m==3) return t; t=clamp(t,0.0,0.9985); if(m==0) return unNeutral(t); if(m==2){ vec3 k=1.0-0.62*t; return 8.0*(sqrt(k*k+t*0.25)-k);} vec3 a=2.51-2.43*t,b=0.03-0.59*t; return (-b+sqrt(max(b*b+0.56*a*t,0.0)))/(2.0*a)/0.72; }`
const FLAT = 'layout(location = 1) out highp vec4 pc_flat;'
const MRT3 = 'layout(location = 1) out highp vec4 pc_flat;\nlayout(location = 2) out highp vec4 pc_aux;'
/** Diffuse light comes from an environment without the key lights (they cast real shadows); highlights still need to see them. */
/** Mirrored geometry has reversed winding, so what counts as a front face is reversed too. */
const FACING = THREE.ShaderChunk.normal_fragment_begin.replace(
  'gl_FrontFacing ?',
  '(gl_FrontFacing==(p_clip<-1.0e8)) ?'
)
const SPEC = (() => {
  const s = THREE.ShaderChunk.envmap_physical_pars_fragment,
    i = s.indexOf('vec3 getIBLRadiance')
  return s.slice(0, i) + s.slice(i).replace('textureLod( envMap,', 'textureLod( p_spe,')
})()
/** Another part of the same device (a laptop lid, the other half of a foldable) as seen in reflections: it blocks the lights behind it and glows with its own picture. */
const PANEL = /* glsl */ `varying vec3 vWp; uniform mat4 p_pi; uniform vec4 p_pr,p_pc,p_pn; uniform sampler2D p_pt; uniform samplerCube p_spd; uniform vec3 p_kp;
vec4 pnl(vec3 d,float ro){ vec3 o=(p_pi*vec4(vWp,1.0)).xyz,r=mat3(p_pi)*d; o.z-=p_pc.w; if(abs(r.z)<1e-5) return vec4(0.0); float t=-o.z/r.z; if(t<=0.0) return vec4(0.0); vec2 q=o.xy+r.xy*t-p_pr.zw; float w=t*length(r)*ro*ro*2.2+0.12; vec2 e=abs(q)-p_pr.xy-0.6; if(q.y<0.0&&p_pr.x>12.0) e.y-=1.8; float k=smoothstep(w,-w,max(e.x,e.y)); vec3 c=vec3(0.0); if(o.z>0.0){ vec2 g=abs(q)-p_pr.xy; c=textureLod(p_pt,clamp(q/(2.0*p_pr.xy)+0.5,0.02,0.98),log2(max(1.0,w/p_pr.x*float(textureSize(p_pt,0).x)))).rgb*p_pn.w*smoothstep(w,-w,max(g.x,g.y)); } return vec4(c,k); }
float pao(vec3 n){ vec3 o=(p_pi*vec4(vWp,1.0)).xyz; float g=1.0-abs(normalize(mat3(p_pi)*n).z); return 1.0-g*(1.0-smoothstep(0.1,1.5,abs(o.z-p_pc.w)))*smoothstep(1.0,0.0,abs(o.x-p_pr.z)-p_pr.x-0.6); }
vec4 pnd(vec3 n){ vec3 v=p_pc.xyz-vWp; float d2=dot(v,v),A=p_pr.x*p_pr.y*4.0; v/=sqrt(d2); float f=clamp(A*max(dot(n,v),0.0)*max(-dot(v,p_pn.xyz),0.0)/(3.1415927*d2+A),0.0,0.8); return vec4(textureLod(p_pt,vec2(0.5),20.0).rgb*p_pn.w,f); }
`
const SPECP =
  PANEL +
  SPEC.replace(
    'return PI * envMapColor.rgb * envMapIntensity;',
    'vec4 pd=pnd(worldNormal); return PI * mix( envMapColor.rgb * envMapIntensity, pd.rgb, pd.a )*pao(worldNormal);'
  ).replace(
    /return envMapColor\.rgb \* envMapIntensity;/,
    'vec4 ps=pnl(reflectVec,roughness); float kb=pnl(normalize(p_kp-vWp),0.2).a; if(kb>0.0) envMapColor.rgb=mix(envMapColor.rgb,textureLod( p_spd, envMapRotation * reflectVec, roughnessToMip( roughness ) ).rgb,kb); return mix( envMapColor.rgb * envMapIntensity, ps.rgb, ps.a )*pao(transformNormalByInverseViewMatrix( normal, viewMatrix ));'
  )
/** Displays light what stands in front of them, each as a soft rectangle in the colours of its own picture: the exact share of the sky it fills, coloured by the nearest part of it. */
const GLOW = /* glsl */ `
uniform vec4 p_sP[2],p_sU[2],p_sV[2]; uniform sampler2D p_sA,p_sB;
float edge(vec3 a,vec3 b,vec3 n){ vec3 x=cross(a,b); return acos(clamp(dot(a,b),-0.9999,0.9999))*dot(x,n)/max(length(x),1e-5); }
vec3 lit1(sampler2D t,vec4 P,vec4 U,vec4 V,vec3 p,vec3 n){ if(P.w<=0.0) return vec3(0.0); vec3 f=normalize(cross(U.xyz,V.xyz)),d=p-P.xyz; float h=dot(d,f); if(h<0.02) return vec3(0.0);
  vec3 a=normalize(P.xyz-U.xyz-V.xyz-p),b=normalize(P.xyz+U.xyz-V.xyz-p),c=normalize(P.xyz+U.xyz+V.xyz-p),e=normalize(P.xyz-U.xyz+V.xyz-p);
  float F=max(-(edge(a,b,n)+edge(b,c,n)+edge(c,e,n)+edge(e,a,n))/6.28318,0.0)*smoothstep(0.02,0.3,h); if(F<1e-5) return vec3(0.0);
  vec2 k=clamp(vec2(dot(d,U.xyz)/dot(U.xyz,U.xyz),dot(d,V.xyz)/dot(V.xyz,V.xyz)),-0.75,0.75)*0.5+0.5; float l=log2(max(float(textureSize(t,0).x)*clamp(h/length(U.xyz),0.35,1.0),1.0));
  return textureLod(t,k,l).rgb*F*P.w; }
vec3 glowAt(vec3 p,vec3 n){ return lit1(p_sA,p_sP[0],p_sU[0],p_sV[0],p,n)+lit1(p_sB,p_sP[1],p_sU[1],p_sV[1],p,n); }`
/** The display's own pixels, same cells as the path tracer. */
const PANELPX = /* glsl */ `
float bx(float x,float h,float w){ return clamp((h-abs(x))/w+0.5,0.0,1.0); }
vec3 ppx(vec2 uv,float w0){ vec2 np=p_pp.x*vec2(1.0,p_rect.y/p_rect.x),pq=vec2(uv.x,1.0-uv.y)*np,id=floor(pq),f=pq-id-0.5; float w=max(w0,0.05); vec2 c0=(id+0.5)/np; vec3 c=textureLod(p_tex,vec2(c0.x,1.0-c0.y),0.0).rgb,k; if(p_pp.z<0.5) k=3.5*bx(f.y,0.41,w)*vec3(bx(f.x+0.33,0.125,w),bx(f.x,0.125,w),bx(f.x-0.33,0.125,w)); else { bool odd=fract((id.x+id.y)*0.5)>0.25; float g=bx(length(f+vec2(0.25,0.0)),0.18,w),q=bx(length(f-vec2(0.25,0.0)),0.25,w); k=vec3(odd?0.0:6.6*q,6.6*g,odd?6.6*q:0.0); } return c*(k+0.05); }`
const SDR = 'float sdR(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r; }'
const WORLDV = /* glsl */ `uniform mat4 p_endVP,p_endM; uniform float p_hasVel; varying vec3 vWp,vWn,vLp,vLn; varying float vVz; varying vec4 vCurr,vNext;
void main(){ vec4 wp=modelMatrix*vec4(position,1.0),mv=viewMatrix*wp; vWp=wp.xyz; vLp=position; vLn=normal; vVz=max(0.05,-mv.z); vWn=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*mv; vCurr=gl_Position; vNext=p_hasVel>0.5?p_endVP*p_endM*vec4(position,1.0):gl_Position; }`
const WORLDF =
  'varying vec3 vWp,vWn,vLp,vLn; varying float vVz; varying vec4 vCurr,vNext; vec2 speed(){ return (vNext.xy/max(abs(vNext.w),1e-4)-vCurr.xy/max(abs(vCurr.w),1e-4))*0.5; }'
/** Light round a display. Same formula as haloLight in the path tracer. */
const HALO = /* glsl */ `varying vec3 vLp; uniform sampler2D tex; uniform vec4 hA,hB,hC,hD; uniform vec3 hE,hF; uniform vec2 hG; uniform float p_fold; ${MRT3} ${SDR}
void main(){ vec2 q=vLp.xy; float sd=sdR(q,hA.xy,hA.z),reach=hE.y; if(sd>reach) discard;
  vec2 wh=max(hB.zw,vec2(0.01)); float D=sdR(q-hB.xy,wh,min(wh.x,wh.y)*0.6),x=(D-hC.x)/max(hC.y,0.01),b=exp(-x*x),a=hC.z;
  float S=hA.w*(1.0+0.5*a),ot=max(sd-a*(0.12+0.75*b)*hA.w,0.0),it=max(-sd,0.0);
  vec2 dim=vec2(textureSize(tex,0)),e=clamp(q,-hA.xy*0.82,hA.xy*0.82); float lod=max(log2(max(dim.x,dim.y))-5.0,0.0); vec3 c=vec3(0.0); for(int i=0;i<16;i++){ float f=float(i)+0.5,g=f*2.39996; c+=textureLod(tex,clamp(e+vec2(cos(g),sin(g))*sqrt(f/16.0)*hA.x*0.42,-hA.xy*0.97,hA.xy*0.97)/(2.0*hA.xy)+0.5,lod).rgb; } c*=hE.z/16.0; c=max(c-min(c.r,min(c.g,c.b))*0.72,0.0);
  float an=-hE.x*mix(2.1,0.1,clamp(0.5+0.5*(q.x+q.y*0.12)/hA.x,0.0,1.0))*exp(-ot/(S*1.6)),cs=cos(an); vec3 k=vec3(0.57735); c=max(c*cs+cross(k,c)*sin(an)+k*dot(k,c)*(1.0-cs),0.0); c=mix(c,mix(hD.rgb,hF,smoothstep(0.0,1.0,0.5+0.5*(q.x+q.y*0.3)/(hA.x+0.3*hA.y))),hD.w);
  if(hG.x>0.0){ float ph=1.15*(1.0-exp(-ot/(S*0.72)))+0.22*sin(atan(q.y/hA.y,q.x/hA.x)*2.0+0.7)+hE.x*0.16; vec3 sp=0.5+0.5*cos(6.2832*(ph+vec3(0.0,0.33,0.67))); c=mix(c,mix(sp*sp,0.5+0.5*sp,0.45*hG.y),hG.x); }
  c+=dot(c,vec3(0.3333))*0.13;
  float p=(1.15*exp(-pow(ot/(0.2*S),1.5))+0.5*exp(-ot/(0.5*S)))*exp(-pow(it/(0.13*min(hA.w,1.15)),1.05))*(1.0-smoothstep(reach*0.6,reach,sd));
  float bu=a*(0.12+0.75*b)*hA.w+1e-3; p*=1.0-0.5*min(a,1.0)*smoothstep(0.0,0.35,sd/bu)*(1.0-smoothstep(0.6,1.05,sd/bu)); float g=hC.w*(1.0+a*(0.1+0.45*b)); vec3 paint=c; c*=p*g*1.5; float pk=max(c.r,max(c.g,c.b)); c=mix(1.0-exp(-c),c*(1.0-exp(-pk))/max(pk,1e-4),0.7);
  float al=1.0-exp(-1.7*p*g); c=mix(c,min(paint,vec3(1.0))*al,hG.y); al*=hG.y;
  gl_FragColor=vec4(c*p_fold,hG.y>0.0?al:max(c.r,max(c.g,c.b))); pc_flat=vec4(c,al); pc_aux=vec4(0.0); }`
const haloMaterial = (fold: { value: number }) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
    uniforms: {
      tex: { value: null },
      hA: { value: new THREE.Vector4() },
      hB: { value: new THREE.Vector4() },
      hC: { value: new THREE.Vector4() },
      hD: { value: new THREE.Vector4() },
      hE: { value: new THREE.Vector3() },
      hF: { value: new THREE.Vector3() },
      hG: { value: new THREE.Vector2() },
      p_fold: fold,
    },
    vertexShader:
      'varying vec3 vLp; void main(){ vLp=position; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.0); }',
    fragmentShader: HALO,
  })
function setHalo(r: THREE.ShaderMaterial, h: HaloDef, tex: THREE.Texture | null) {
  const u = r.uniforms,
    w = h.wave
  u.tex.value = tex
  u.hA.value.set(h.hw, h.hh, h.r, h.size)
  u.hB.value.set(w.x, w.y, w.hw, w.hh)
  u.hC.value.set(w.front, w.width, w.amp, tex ? h.power : 0)
  u.hD.value.set(...h.color, h.mix)
  u.hE.value.set(h.hue, h.reach, h.b)
  u.hF.value.set(...h.color2)
  u.hG.value.set(h.rainbow, h.body)
  // one that paints also takes away what is behind it
  r.blendDst = r.blendDstAlpha = h.body > 0 ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor
}
/** The plane between drawn and real, and the light standing on it. */
const WIREU =
  'uniform vec4 p_wrA,p_wrL; uniform vec3 p_wrF,p_wrG; vec3 front(float d){ float e=d/p_wrL.w; return p_wrG*(exp(-e*e)+0.22*exp(-abs(e)*0.45)); }'
/** The model itself: grey, every triangle outlined, and the picture on the display traced. */
const WIRE = /* glsl */ `${WORLDF} in vec3 vB; uniform sampler2D tex; uniform vec4 rect; uniform vec2 ctr; uniform float p_fold; ${WIREU} ${MRT3} ${SDR}
void main(){ float wd=dot(vWp,p_wrA.xyz)-p_wrA.w; if(wd<0.0) discard; vec3 N=dot(vWn,vWn)>1e-12?normalize(vWn):vec3(0.0,0.0,1.0),V=normalize(cameraPosition-vWp),e=vB/max(fwidth(vB),vec3(1e-6)),g=p_wrF,ln=p_wrL.rgb; float l=smoothstep(0.2,1.3,min(e.x,min(e.y,e.z)));
  vec2 q=vLp.xy-ctr; if(rect.w<0.5||vLn.z<0.5) g=mix(ln,g,l); else if(sdR(q,rect.xy,rect.z)<0.0){ vec2 uv=q/(2.0*rect.xy)+0.5,s=vec2(0.0016,0.0016*rect.x/rect.y),c=(0.5-abs(fract(q/0.45)-0.5))*0.45/max(fwidth(q),vec2(1e-6));
    float gx=dot(textureLod(tex,uv+vec2(s.x,0),1.0).rgb-textureLod(tex,uv-vec2(s.x,0),1.0).rgb,vec3(1)),gy=dot(textureLod(tex,uv+vec2(0,s.y),1.0).rgb-textureLod(tex,uv-vec2(0,s.y),1.0).rgb,vec3(1));
    g=mix(mix(g,ln,0.48),g,smoothstep(0.2,1.3,min(c.x,c.y))); g=mix(g,dot(ln,vec3(1))>dot(p_wrF,vec3(1))?ln:ln*0.48,smoothstep(0.12,0.6,length(vec2(gx,gy)))); }
  g=g*(0.45+0.55*abs(dot(N,V)))+front(wd); gl_FragColor=vec4(g*p_fold,1.0); pc_flat=vec4(g,1.0); pc_aux=vec4(vVz,speed(),0.0); }`
interface Panel {
  id: string
  slot: number
  m: Float32Array
  r: [number, number, number, number]
  z: number
  b: number
}
const NOISE = /* glsl */ `
float h3(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb(vec3 p){ float a=0.5,s=0.0; for(int i=0;i<5;i++){ s+=a*vn(p); p=p.yzx*2.03+vec3(17.1,3.7,9.2); a*=0.5; } return s; }`
/** Same chips in the same places as the path tracer: its integer hash, cell noise and formula. */
const TRZ = /* glsl */ `
uint uh(uint x){ x^=x>>16u; x*=0x7feb352du; x^=x>>15u; x*=0x846ca68bu; x^=x>>16u; return x; }
vec3 uh3(ivec3 p){ uvec3 x=uvec3(p)*uvec3(1597334673u,3812015801u,2798796415u); uint h=x.x^x.y^x.z; return vec3(uh(h),uh(h^0x5bd1e995u),uh(h^0x1b873593u))*2.3283064365e-10; }
float cel(vec3 q,out vec3 id){ vec3 i=floor(q); float d1=9.0,d2=9.0; id=vec3(0.0); for(int k=0;k<27;k++){ vec3 g=vec3(k%3,(k/3)%3,k/9)-1.0,o=uh3(ivec3(i+g)); float d=length(i+g+o-q); if(d<d1){ d2=d1; d1=d; id=fract(o.yzx*7.31+o.zxy*3.7); } else if(d<d2) d2=d; } return d2-d1; }
vec3 trz(vec3 q,vec3 base,vec3 acc){ vec3 c=base*(0.95+0.1*vn(q*11.0)); float s=5.6; for(int l=0;l<3;l++){ vec3 id; float e=cel(q*s+float(l)*13.7,id)-0.12-0.45*id.z*id.z; if(id.x<0.5&&e>0.0){ float v=fract(id.z*7.13+id.x*3.1); vec3 k=acc*(0.6+0.6*v); if(id.y>0.34) k=vec3(0.80,0.765,0.71)*(0.86+0.2*v); if(id.y>0.60) k=vec3(0.46,0.43,0.40)*(0.7+0.6*v); if(id.y>0.86) k=vec3(0.12,0.11,0.11)*(0.7+v); c=k*(0.88+0.24*vn(q*6.0+id*9.0)); } s*=0.42; } return c; }`
const FIN: Record<string, number> = { concrete: 4, wood: 5, plaster: 6, marble: 9, terrazzo: 10, weave: 3 }
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
  quadGeo = new THREE.PlaneGeometry(2, 2)
const fsq = (frag: string, uniforms: Record<string, { value: any }>, blending: THREE.Blending = THREE.NoBlending) =>
  new THREE.Mesh(
    quadGeo,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.999999,1.0); }',
      fragmentShader: frag,
      depthTest: false,
      depthWrite: false,
      blending,
      transparent: blending !== THREE.NoBlending,
    })
  )
/** Analytical representative-point specular for up to 4 studio softboxes (rectangular or disc). */
const AREA_SPEC = /* glsl */ `
uniform vec4 p_alP[4],p_alU[4],p_alV[4],p_alN[4],p_alC[4];
vec3 areaSpec(vec3 wp,vec3 N,vec3 V,float rough,vec3 F0){
  vec3 R=reflect(-V,N); float a=max(0.02,rough*rough),a2=a*a; vec3 acc=vec3(0.0);
  for(int i=0;i<4;i++){
    if(p_alC[i].w<0.5) continue;
    vec3 lp=p_alP[i].xyz,lu=p_alU[i].xyz,lv=p_alV[i].xyz,ln=p_alN[i].xyz;
    float hw=p_alP[i].w,hh=p_alU[i].w,disc=p_alV[i].w,edge=p_alN[i].w;
    vec3 d0=lp-wp; float dn=dot(R,ln);
    vec3 pt;
    if(dn<-1e-4){
      float t=max(0.0,dot(d0,ln)/dn);
      vec3 hit=wp+R*t-lp;
      float cu=dot(hit,lu),cv=dot(hit,lv);
      if(disc>0.5){
        vec2 q=vec2(cu/max(hw,1e-4),cv/max(hh,1e-4)); float rl=length(q);
        if(rl>1.0){ cu/=rl; cv/=rl; }
      } else { cu=clamp(cu,-hw,hw); cv=clamp(cv,-hh,hh); }
      pt=lp+lu*cu+lv*cv;
    } else {
      vec3 q=-d0; float cu=clamp(dot(q,lu),-hw,hw),cv=clamp(dot(q,lv),-hh,hh);
      pt=lp+lu*cu+lv*cv;
    }
    vec3 L=pt-wp; float dist=length(L); L/=max(dist,1e-4);
    float cl=-dot(L,ln); float nl=dot(N,L);
    if(cl<=0.0||nl<=0.0) continue;
    vec3 H=normalize(V+L); float nh=max(dot(N,H),0.0),vh=max(dot(V,H),0.0),nv=max(dot(N,V),1e-4);
    float sr=sqrt(hw*hh); float ap=clamp(a+sr/(2.0*max(dist,1.0)),0.02,1.0);
    float norm=(a/ap); norm*=norm;
    float ap2=ap*ap; float den=nh*nh*(ap2-1.0)+1.0;
    float D=ap2/(3.1415927*den*den)*norm;
    float k=(ap+1.0)*(ap+1.0)*0.125;
    float G=(nv/(nv*(1.0-k)+k))*(nl/(nl*(1.0-k)+k));
    vec3 F=F0+(1.0-F0)*pow(1.0-vh,5.0);
    float soft=1.0-edge*0.35;
    float solid=clamp((4.0*hw*hh*cl)/(dist*dist+hw*hh),0.0,3.14);
    acc+=p_alC[i].rgb*F*D*G*nl*solid*soft/(4.0*nv*nl+1e-4);
  }
  return acc;
}
`
export class Raster {
  readonly gl: THREE.WebGLRenderer
  private geo = new Map<MeshData, THREE.BufferGeometry>()
  private mats = new Map<string, THREE.Material>()
  private scr: (THREE.Texture | null)[] = Array(DECAL_SLOT + 1).fill(null)
  private scene = new THREE.Scene()
  private cam = new THREE.PerspectiveCamera()
  private pool: THREE.Mesh[] = []
  private pm: THREE.PMREMGenerator
  private envKey = ''
  private envA: THREE.WebGLRenderTarget | null = null
  private envB: THREE.WebGLRenderTarget | null = null
  private spots: THREE.SpotLight[] = []
  private rt?: THREE.WebGLRenderTarget
  private sum?: THREE.WebGLRenderTarget
  private post?: THREE.WebGLRenderTarget
  private transRT?: THREE.WebGLRenderTarget
  private glassBackRT?: THREE.WebGLRenderTarget
  private bloom: THREE.WebGLRenderTarget[] = []
  private toneU = { value: 0 }
  private mirU = { value: null as THREE.Texture | null }
  private foldU = { value: 0 }
  /** the mirror pass drops everything below the floor */ private clipU = { value: -1e9 }
  private resU = { value: new THREE.Vector2(1, 1) }
  private endVPU = { value: new THREE.Matrix4() }
  private endMU = { value: new THREE.Matrix4() }
  private hasVelU = { value: 0 }
  private vpU = { value: new THREE.Matrix4() }
  private envRotU = { value: 0 }
  private transU = { value: null as THREE.Texture | null }
  private gbackU = { value: null as THREE.Texture | null }
  private alPU = { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }
  private alUU = { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }
  private alVU = { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }
  private alNU = { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }
  private alCU = { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }
  private mir?: THREE.WebGLRenderTarget
  private lights: LightDef[] = []
  private glassMeshes: THREE.Mesh[] = []
  private glassBackMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthTest: true,
    depthWrite: true,
    vertexShader: `varying vec3 vWn; varying float vVz; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vVz=max(0.05,-mv.z); vWn=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vWn; varying float vVz; void main(){ gl_FragColor=vec4(normalize(vWn)*0.5+0.5,clamp(vVz/250.0,0.0,1.0)); }`,
  })
  private transBlitU = {
    t: { value: null as THREE.Texture | null },
    f: { value: null as THREE.Texture | null },
    tone: this.toneU,
  }
  private transBlit = fsq(
    `varying vec2 vUv; uniform sampler2D t,f; uniform int tone; ${TONE} void main(){ vec3 c=texture2D(t,vUv).rgb+untone(texture2D(f,vUv).rgb,tone); gl_FragColor=vec4(c,1.0); }`,
    this.transBlitU
  )
  private mbU = {
    t: { value: null as THREE.Texture | null },
    f: { value: null as THREE.Texture | null },
    a: { value: null as THREE.Texture | null },
    res: this.resU,
  }
  private mb = fsq(
    `varying vec2 vUv; uniform sampler2D t,f,a; uniform vec2 res; ${FLAT}
    float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    void main(){
      vec4 aux=texture2D(a,vUv); vec2 v=aux.yz;
      float px=length(v*res);
      if(px<0.35){ gl_FragColor=texture2D(t,vUv); pc_flat=texture2D(f,vUv); return; }
      float sc=min(1.0,44.0/px); v*=sc;
      float j=h1(gl_FragCoord.xy)-0.5;
      vec4 s0=vec4(0.0),s1=vec4(0.0);
      const int N=10;
      for(int i=0;i<N;i++){
        float u=((float(i)+0.5+j*0.7)/float(N))-0.5;
        vec2 uv=clamp(vUv+v*u,vec2(0.001),vec2(0.999));
        s0+=texture2D(t,uv); s1+=texture2D(f,uv);
      }
      gl_FragColor=s0/float(N); pc_flat=s1/float(N);
    }`,
    this.mbU
  )
  private dofU = {
    t: { value: null as THREE.Texture | null },
    f: { value: null as THREE.Texture | null },
    a: { value: null as THREE.Texture | null },
    res: this.resU,
    cam: { value: new THREE.Vector4(50, 0, 0.5, 1) }, // focus, aperture, tanY, anamorph
    cat: { value: 0.35 },
  }
  private dof = fsq(
    `varying vec2 vUv; uniform sampler2D t,f,a; uniform vec2 res; uniform vec4 cam; uniform float cat; ${FLAT}
    float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    float cocOf(float z){
      if(z>1e4) return 0.0; // the backdrop is a flat picture with its own blur setting, sharp here as in the path tracer
      float c=(cam.y*(z-cam.x)/max(z,0.25))/(2.0*cam.x*cam.z)*res.y;
      return clamp(c,-32.0,32.0);
    }
    float near(float c,float z){ return z>1e4?abs(c):-c; } // what may spill over this pixel
    void main(){
      vec4 c0=texture2D(t,vUv),f0=texture2D(f,vUv),a0=texture2D(a,vUv);
      if(cam.y<=1e-5){ gl_FragColor=c0; pc_flat=f0; return; }
      float cZ=a0.x,cCoc=cocOf(cZ),cAbs=abs(cCoc);
      float maxR=min(30.0*(res.y/1080.0),max(cAbs,4.0));
      if(cAbs<0.45){
        // check tiny neighbourhood for foreground bleed only
        float nb=0.0;
        vec2 px=1.0/res;
        nb=max(nb,near(cocOf(textureLod(a,vUv+vec2(6.0,0.0)*px,0.0).x),cZ));
        nb=max(nb,near(cocOf(textureLod(a,vUv-vec2(6.0,0.0)*px,0.0).x),cZ));
        nb=max(nb,near(cocOf(textureLod(a,vUv+vec2(0.0,6.0)*px,0.0).x),cZ));
        nb=max(nb,near(cocOf(textureLod(a,vUv-vec2(0.0,6.0)*px,0.0).x),cZ));
        if(nb<0.7){ gl_FragColor=c0; pc_flat=f0; return; }
        maxR=min(30.0*(res.y/1080.0),nb);
      } else {
        maxR=min(30.0*(res.y/1080.0),cAbs);
      }
      float rot=h1(gl_FragCoord.xy)*6.2831853;
      vec2 invR=vec2(cam.w,1.0)/res;
      vec4 sumC=c0,sumF=f0; float wSum=1.0;
      const int TAPS=24;
      for(int i=0;i<TAPS;i++){
        float fi=float(i)+0.5;
        float r=sqrt(fi/float(TAPS))*maxR;
        float ang=fi*2.3999632+rot;
        vec2 uv=clamp(vUv+vec2(cos(ang),sin(ang))*r*invR,vec2(0.001),vec2(0.999));
        float sZ=textureLod(a,uv,0.0).x;
        float sCoc=cocOf(sZ);
        float sAbs=abs(sCoc);
        // towards the corners the barrel of the lens cuts the blur spot, on opposite sides in front of and behind the focus
        vec2 lp=vec2(cos(ang),sin(ang))*r/maxR,ce=(vUv*2.0-1.0)*cat*0.9;
        float fg=step(sZ,cZ-0.25)*(1.0-smoothstep(1.04,1.2,length(lp+ce)))*smoothstep(0.0,1.5,sAbs-r+1.5);
        float bg=step(cZ-0.25,sZ)*(1.0-smoothstep(1.04,1.2,length(ce-lp)))*smoothstep(0.0,1.5,cAbs-r+1.5)*smoothstep(0.0,1.0,sAbs+0.35);
        float w=max(fg,bg);
        if(w>0.001){ sumC+=textureLod(t,uv,0.0)*w; sumF+=textureLod(f,uv,0.0)*w; wSum+=w; }
      }
      gl_FragColor=sumC/wSum; pc_flat=sumF/wSum;
    }`,
    this.dofU
  )
  private bgU = {
    t: { value: null as THREE.Texture | null },
    tone: this.toneU,
    fold: this.foldU,
    bow: { value: new THREE.Vector2(0, 1) },
  }
  private bgMesh = fsq(
    `varying vec2 vUv; uniform sampler2D t; uniform int tone; uniform float fold; uniform vec2 bow; ${MRT3} ${TONE} void main(){ vec2 U=vUv; if(bow.x!=0.0){ vec2 k=vec2(bow.y,1.0)/sqrt(bow.y*bow.y+1.0),q=(vUv*2.0-1.0)*k*(1.0+bow.x); float R=length(q),r=R; for(int i=0;i<5;i++) r-=(r*(1.0+bow.x*r*r)-R)/max(0.1,1.0+3.0*bow.x*r*r); U=q*(R>1e-5?r/R:1.0)/k*0.5+0.5; } vec3 c=texture2D(t,U).rgb; gl_FragColor=vec4(untone(c,tone)*fold,0.0); pc_flat=vec4(c,1.0); pc_aux=vec4(1e5,0.0,0.0,0.0); }`,
    this.bgU
  )
  private addU = {
    t: { value: null as THREE.Texture | null },
    f: { value: null as THREE.Texture | null },
    k: { value: 1 },
  }
  private add = fsq(
    `varying vec2 vUv; uniform sampler2D t,f; uniform float k; ${FLAT} void main(){ gl_FragColor=texture2D(t,vUv)*k; pc_flat=texture2D(f,vUv)*k; }`,
    this.addU,
    THREE.CustomBlending
  )
  private blU = {
    t: { value: null as THREE.Texture | null },
    d: { value: new THREE.Vector2() },
    th: { value: 0 },
    fl: { value: null as THREE.Texture | null },
    aux: { value: null as THREE.Texture | null },
    bw: { value: 0 },
    gl: { value: 0 },
  }
  /** 13-tap Jimenez downsample: smooth radial energy, 8-bit safe, isolates Screen glow strictly to hero screens via aux.w. */
  private bl = fsq(
    `varying vec2 vUv; uniform sampler2D t,fl,aux; uniform vec2 d; uniform float th,bw,gl;
    vec3 tap(vec2 uv){
      uv=clamp(uv,vec2(0.001),vec2(0.999));
      vec3 c=min(texture2D(t,uv).rgb,vec3(30.0));
      vec3 outc=c;
      if(th>0.0){
        float cl=max(c.r,max(c.g,c.b));
        vec3 sp=c*smoothstep(th,th*2.4,cl)*bw;
        float hm=smoothstep(0.25,0.85,texture2D(aux,uv).w);
        vec3 fv=texture2D(fl,uv).rgb*hm;
        float flL=max(fv.r,max(fv.g,fv.b));
        // Bloom catches bright UI highlights on hero screens; Screen glow bleeds full screen colour smoothly outward.
        sp+=fv*smoothstep(0.66,1.08,flL)*bw*0.42;
        vec3 sg=fv*gl;
        outc=sp+sg;
      }
      return outc;
    }
    void main(){
      vec3 s=tap(vUv)*0.125;
      s+=(tap(vUv+vec2(-1.0,-1.0)*d)+tap(vUv+vec2(1.0,-1.0)*d)+tap(vUv+vec2(-1.0,1.0)*d)+tap(vUv+vec2(1.0,1.0)*d))*0.125;
      s+=(tap(vUv+vec2(-2.0,0.0)*d)+tap(vUv+vec2(2.0,0.0)*d)+tap(vUv+vec2(0.0,-2.0)*d)+tap(vUv+vec2(0.0,2.0)*d))*0.0625;
      s+=(tap(vUv+vec2(-2.0,-2.0)*d)+tap(vUv+vec2(2.0,-2.0)*d)+tap(vUv+vec2(-2.0,2.0)*d)+tap(vUv+vec2(2.0,2.0)*d))*0.03125;
      gl_FragColor=vec4(s,1.0);
    }`,
    this.blU
  )
  private blUpU = {
    t: { value: null as THREE.Texture | null },
    d: { value: new THREE.Vector2() },
    k: { value: 0.76 },
  }
  /** 9-tap 3x3 tent upsample with additive blending for smooth radial optical bloom with zero square block artifacts. */
  private blUp = fsq(
    `varying vec2 vUv; uniform sampler2D t; uniform vec2 d; uniform float k;
    void main(){
      vec3 s=vec3(0.0);
      for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
        float w=float((2-abs(x))*(2-abs(y)))/16.0;
        s+=texture2D(t,clamp(vUv+vec2(float(x),float(y))*d,vec2(0.001),vec2(0.999))).rgb*w;
      }
      gl_FragColor=vec4(s*k,1.0);
    }`,
    this.blUpU,
    THREE.AdditiveBlending
  )
  private fU: Record<string, { value: any }> = {
    t: { value: null },
    f: { value: null },
    b: { value: null },
    b2: { value: null },
    bg: { value: null },
    tone: this.toneU,
    hasBloom: { value: 0 },
    bloomMix: { value: 0 },
    halo: { value: 0 },
    vig: { value: 0 },
    asp: { value: 1 },
    tt: { value: new THREE.Vector2() },
    sat: { value: 1 },
    con: { value: 0 },
    lift: { value: 0 },
    grain: { value: 0 },
    seed: { value: 0 },
    expo: { value: 1 },
    ca: { value: 0 },
    tr: { value: 0 },
    streak: { value: 0 },
    aux: { value: null },
    beh: { value: null },
    hasBeh: { value: 0 },
    fade: { value: new THREE.Vector4(0.5, 0.5, 1, 1) },
    fadeCol: { value: new THREE.Vector4(0, 0, 0, 0) },
    fadeSoft: { value: 0.8 },
    fadeOn: { value: 0 },
    bow: { value: 0 },
    edges: { value: 0 },
  }
  private fin = fsq(
    `varying vec2 vUv; uniform sampler2D t,b,b2,f,bg,aux,beh; uniform int tone; uniform float hasBloom,bloomMix,halo,vig,asp,sat,con,lift,grain,seed,ca,tr,streak,hasBeh,fadeSoft,fadeOn,bow,edges; uniform vec2 tt; uniform vec4 fade,fadeCol; ${TONE} float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  // a bowed picture is enlarged in the middle, so it is read with a sharper filter
  vec3 crisp(sampler2D s,vec2 u){ vec2 n=vec2(textureSize(s,0)),p=u*n,a=floor(p-0.5)+0.5,f=p-a,w0=f*(-0.5+f*(1.0-0.5*f)),w1=1.0+f*f*(-2.5+1.5*f),w2=f*(0.5+f*(2.0-1.5*f)),w3=f*f*(-0.5+0.5*f),w=w1+w2; vec2 p0=(a-1.0)/n,p3=(a+2.0)/n,m=(a+w2/w)/n;
    vec3 c=texture2D(s,vec2(m.x,p0.y)).rgb*w.x*w0.y+texture2D(s,vec2(p0.x,m.y)).rgb*w0.x*w.y+texture2D(s,m).rgb*w.x*w.y+texture2D(s,vec2(p3.x,m.y)).rgb*w3.x*w.y+texture2D(s,vec2(m.x,p3.y)).rgb*w.x*w3.y; float k=w.x*w0.y+w0.x*w.y+w.x*w.y+w3.x*w.y+w.x*w3.y; return max(c/k,0.0); }
  vec3 take(sampler2D s,vec2 u,vec2 k,float r){ if(r<0.0004){ if(k==vec2(0.0)) return bow!=0.0?crisp(s,u):texture2D(s,u).rgb; return vec3(texture2D(s,u-k).r,bow!=0.0?crisp(s,u).g:texture2D(s,u).g,texture2D(s,u+k).b); }
    vec3 c=vec3(0.0); for(int i=0;i<20;i++){ float f=(float(i)+0.5)/20.0,a=float(i)*2.39996; vec2 o=vec2(cos(a)/asp,sin(a))*sqrt(f)*r; c+=vec3(texture2D(s,u+o-k).r,texture2D(s,u+o).g,texture2D(s,u+o+k).b); } return c/20.0; }
  void main(){ vec2 q=vUv-0.5; float r2=dot(q*vec2(asp,1.0),q*vec2(asp,1.0)),rn=r2*4.0/(asp*asp+1.0); vec2 U=q*(1.0+bow*rn)/(1.0+bow)+0.5; vec4 c0=texture2D(t,U); vec3 c=c0.rgb,fl=texture2D(f,U).rgb; if(ca>0.0||bow!=0.0||edges>0.0){ vec2 k=q*r2*ca*0.02; float r=edges*0.011*rn*sqrt(rn); c=take(t,U,k,r); fl=take(f,U,k,r); } if(fadeOn>0.5){ vec2 fq=(vUv-fade.xy)/max(fade.zw,vec2(0.01)); float ff=smoothstep(1.0,1.0+fadeSoft,length(fq)); vec3 fc=fadeCol.w>0.5?fadeCol.rgb:texture2D(bg,vUv).rgb; c*=1.0-ff; fl=mix(fl,fc,ff); } if(hasBloom>0.5){ vec3 g=texture2D(b,U).rgb; c+=g*bloomMix+g*vec3(1.0,0.22,0.04)*halo*0.95; if(streak>0.0){ vec3 sk=vec3(0.0); for(int i=-12;i<=12;i++){ float x=float(i)/12.0; sk+=texture2D(b2,clamp(U+vec2(x*0.36,0.0),vec2(0.001),vec2(0.999))).rgb*exp(-abs(x)*3.2); } sk/=6.5; c+=vec3(dot(sk,vec3(0.28,0.52,0.20)))*vec3(0.32,0.68,1.0)*streak*0.36+sk*vec3(0.55,0.82,1.0)*streak*0.16; } } if(vig>0.0){ float vg=mix(1.0,pow(1.0/(1.0+r2*1.6),2.0),vig); c*=vg; fl*=vg; } vec3 wb=vec3(1.0+tt.x*0.16,1.0+tt.y*0.06,1.0-tt.x*0.18); vec3 o=min(toneF(c*wb,tone)+fl*wb,1.0); float l=dot(o,vec3(0.2126,0.7152,0.0722)); o=clamp(mix(vec3(l),o,sat),0.0,1.0); o=mix(o*12.92,1.055*pow(max(o,1e-9),vec3(1.0/2.4))-0.055,step(0.0031308,o)); o=mix(o,o*o*(3.0-2.0*o),con); o=mix(vec3(lift),vec3(1.0),o); if(hasBeh>0.5){ vec4 bh=texture2D(beh,vUv); float hm=clamp(texture2D(aux,U).w,0.0,1.0); o=mix(o,bh.rgb,bh.a*(1.0-hm)); } if(grain>0.0){ vec2 gp=floor(gl_FragCoord.xy/max(float(textureSize(t,0).y)/1080.0,1.0)); o+=(h1(gp+seed)+h1(gp+seed+17.3)-1.0)*grain*0.09; } o+=(h1(gl_FragCoord.xy+seed*7.1)-0.5)/255.0; float a=mix(1.0,c0.a,tr); gl_FragColor=vec4(clamp(o,0.0,1.0)*a,a); }`,
    this.fU
  )
  private behTex: THREE.CanvasTexture | null = null
  private behW = 0
  private behH = 0
  private behOn = false
  private bgCanvas = new OffscreenCanvas(960, 540)
  private bgTex = new THREE.CanvasTexture(this.bgCanvas as any)
  private bgRT: THREE.WebGLRenderTarget | null = null
  private bgKey = ''
  private bgImg: CanvasImageSource | null = null
  private bgVer = 0
  private rtType: THREE.TextureDataType = THREE.HalfFloatType
  private rtSamples = 4
  private rtFilter: THREE.MagnificationTextureFilter = THREE.LinearFilter
  constructor(canvas: HTMLCanvasElement | OffscreenCanvas) {
    this.gl = new THREE.WebGLRenderer({
      canvas: canvas as any,
      antialias: false,
      alpha: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    })
    const mobile =
      typeof navigator !== 'undefined' &&
      (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
        (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches))
    const raw = this.gl.getContext() as WebGL2RenderingContext
    const hasFloatBuf = !!(
      raw.getExtension('EXT_color_buffer_float') || raw.getExtension('EXT_color_buffer_half_float')
    )
    // filtering half floats is part of WebGL2 itself, and the old WebGL1 extension for it is never reported here
    const hasHalfLin = true
    const maxSamples = raw.getParameter(raw.MAX_SAMPLES) || 0
    const probe = (type: THREE.TextureDataType, samples: number, filter: THREE.MagnificationTextureFilter) => {
      const test = new THREE.WebGLRenderTarget(4, 4, {
        type,
        samples,
        count: 3,
        minFilter: filter,
        magFilter: filter,
        generateMipmaps: false,
      })
      try {
        while (raw.getError() !== raw.NO_ERROR) {}
        this.gl.setRenderTarget(test)
        const ok =
          raw.checkFramebufferStatus(raw.FRAMEBUFFER) === raw.FRAMEBUFFER_COMPLETE && raw.getError() === raw.NO_ERROR
        this.gl.setRenderTarget(null)
        return ok
      } catch {
        this.gl.setRenderTarget(null)
        return false
      } finally {
        test.dispose()
      }
    }
    const wantSamples = mobile ? 0 : Math.min(4, maxSamples)
    const halfFilter = hasHalfLin ? THREE.LinearFilter : THREE.NearestFilter
    if (hasFloatBuf && wantSamples > 0 && probe(THREE.HalfFloatType, wantSamples, halfFilter)) {
      this.rtType = THREE.HalfFloatType
      this.rtSamples = wantSamples
      this.rtFilter = halfFilter
    } else if (hasFloatBuf && probe(THREE.HalfFloatType, 0, halfFilter)) {
      this.rtType = THREE.HalfFloatType
      this.rtSamples = 0
      this.rtFilter = halfFilter
    } else {
      this.rtType = THREE.UnsignedByteType
      this.rtSamples = 0
      this.rtFilter = THREE.LinearFilter
    }
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type =
      this.rtType === THREE.HalfFloatType && !mobile ? THREE.VSMShadowMap : THREE.PCFSoftShadowMap
    this.gl.toneMapping = THREE.NoToneMapping
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace
    this.gl.autoClear = false
    this.gl.info.autoReset = true
    this.pm = new THREE.PMREMGenerator(this.gl)
    this.bgTex.colorSpace = THREE.SRGBColorSpace
    this.bgMesh.renderOrder = -10
    this.bgMesh.frustumCulled = false
    this.bgMesh.onBeforeRender = this.fold
    this.scene.add(this.bgMesh)
    this.cam.matrixAutoUpdate = false
    this.scene.matrixWorldAutoUpdate = true
    const smSize = mobile ? 1024 : 2048
    for (let i = 0; i < 2; i++) {
      const s = new THREE.SpotLight(0xffffff, 0, 0, 0.5, 0.35, 2)
      s.castShadow = true
      s.shadow.mapSize.set(smSize, smSize)
      s.shadow.bias = -0.0004
      s.shadow.blurSamples = 16
      this.scene.add(s, s.target)
      this.spots.push(s)
    }
    const m = this.add.material
    m.blendSrc = THREE.OneFactor
    m.blendDst = THREE.OneFactor
    m.blendSrcAlpha = THREE.OneFactor
    m.blendDstAlpha = THREE.OneFactor
  }
  /** Uploading a canvas straight into an sRGB texture makes the browser convert it on the processor, about 50 ms for one display. A plain upload followed by a copy on the graphics card gives the same pixels in about 1 ms. */
  private upU = { t: { value: null as THREE.Texture | null } }
  private up = fsq(
    'varying vec2 vUv; uniform sampler2D t; void main(){ vec4 c=texture2D(t,vUv); gl_FragColor=vec4(mix(c.rgb/12.92,pow((c.rgb+0.055)/1.055,vec3(2.4)),step(0.04045,c.rgb)),c.a); }',
    this.upU
  )
  private raw = new Map<string, THREE.CanvasTexture>()
  private upload(src: OffscreenCanvas, old: THREE.WebGLRenderTarget | null | undefined) {
    const w = src.width,
      h = src.height,
      k = w + 'x' + h
    let q = this.raw.get(k)
    if (!q) {
      if (this.raw.size > 5) {
        const [n, t] = this.raw.entries().next().value!
        t.dispose()
        this.raw.delete(n)
      }
      q = new THREE.CanvasTexture(src as any)
      q.generateMipmaps = false
      q.minFilter = q.magFilter = THREE.NearestFilter
      this.raw.set(k, q)
    }
    q.image = src as any
    q.needsUpdate = true
    let o = old
    if (!o || o.width !== w || o.height !== h) {
      o?.dispose()
      o = new THREE.WebGLRenderTarget(w, h, {
        colorSpace: THREE.SRGBColorSpace,
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        anisotropy: 8,
      })
    }
    this.upU.t.value = q
    this.gl.setRenderTarget(o)
    this.gl.render(this.up, quadCam)
    this.gl.setRenderTarget(null)
    return o
  }
  private scrRT: (THREE.WebGLRenderTarget | null)[] = []
  setScreen(i: number, src: OffscreenCanvas | null) {
    const o = this.scrRT[i]
    if (!src) {
      o?.dispose()
      this.scrRT[i] = this.scr[i] = null
      return
    }
    const n = (this.scrRT[i] = this.upload(src, o))
    if (n === o) return
    this.scr[i] = n.texture
    for (const m of this.mats.values()) {
      const u = (m as any).userData.u
      if (u && u.slot === i) u.tex.value = n.texture
    }
  }
  setBehindImage(c: OffscreenCanvas | null) {
    if (!c) {
      this.behOn = false
      return
    }
    if (this.behTex && (this.behW !== c.width || this.behH !== c.height)) {
      this.behTex.dispose()
      this.behTex = null
    }
    if (!this.behTex) {
      this.behTex = new THREE.CanvasTexture(c as any)
      this.behTex.generateMipmaps = false
      this.behTex.minFilter = this.behTex.magFilter = THREE.LinearFilter
      this.behW = c.width
      this.behH = c.height
    } else if ((this.behTex.image as unknown) !== c) {
      this.behTex.image = c as any
    }
    this.behTex.needsUpdate = true
    this.behOn = true
  }
  setBackdropImage(c: CanvasImageSource | null) {
    this.bgImg = c
    this.bgVer++
  }
  private geometry(m: MeshData) {
    let g = this.geo.get(m)
    if (g) return g
    g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3))
    const n = m.mat.length,
      cnt = m.slots.map(() => 0)
    for (const s of m.mat) cnt[s]++
    const off: number[] = []
    let a = 0
    cnt.forEach((c, i) => {
      off[i] = a
      if (c) g!.addGroup(a * 3, c * 3, i)
      a += c
    })
    const idx = new Uint32Array(n * 3)
    for (let t = 0; t < n; t++) {
      const o = off[m.mat[t]]++ * 3
      idx[o] = m.idx[t * 3]
      idx[o + 1] = m.idx[t * 3 + 1]
      idx[o + 2] = m.idx[t * 3 + 2]
    }
    g.setIndex(new THREE.BufferAttribute(idx, 1))
    if (this.geo.size > 90) {
      const k = this.geo.keys().next().value!
      this.geo.get(k)!.dispose()
      this.geo.delete(k)
    }
    this.geo.set(m, g)
    return g
  }
  private keyOf = new WeakMap<Material, string>()
  private material(m: Material, catcher: boolean, bg: Backdrop, panel?: Panel, hero = true): THREE.Material {
    let k = this.keyOf.get(m)
    if (!k) this.keyOf.set(m, (k = JSON.stringify(m, (q, v) => (q === 'halo' ? undefined : v))))
    if (catcher) k = 'C' + bg.shadow + (bg.shadowTint ?? '')
    else if (!hero) k += '|S'
    if (panel) k += '|' + panel.id
    let r = this.mats.get(k)
    if (r) return r
    if (catcher) {
      // the floor is 16 m wide: shadows fade out before its edge, or the horizon shows as a line
      r = new THREE.ShadowMaterial({ color: new THREE.Color(...(bg.shadowTint ?? [0, 0, 0])), opacity: 1 })
      r.onBeforeCompile = sh => {
        sh.uniforms.p_w = this.shareU
        sh.uniforms.p_endVP = this.endVPU
        sh.uniforms.p_endM = this.endMU
        sh.uniforms.p_hasVel = this.hasVelU
        sh.vertexShader = sh.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nuniform mat4 p_endVP,p_endM; uniform float p_hasVel; varying float vVz; varying vec3 vAt; varying vec4 vCurr,vNext;'
          )
          .replace(
            '#include <project_vertex>',
            '#include <project_vertex>\nvAt=position; vVz=max(0.05,-mvPosition.z); vCurr=gl_Position; vNext=p_hasVel>0.5?p_endVP*p_endM*vec4(transformed,1.0):gl_Position;'
          )
        sh.fragmentShader = sh.fragmentShader
          .replace(
            '#include <common>',
            '#include <common>\nuniform vec2 p_w;\nvarying float vVz; varying vec3 vAt; varying vec4 vCurr,vNext;\n' +
              MRT3
          )
          .replace(
            '#include <shadowmask_pars_fragment>',
            THREE.ShaderChunk.shadowmask_pars_fragment.replace(
              /shadow \*= receiveShadow \? (getShadow\( spotShadowMap.*?\)) : 1\.0;/,
              'shadow -= p_w[ i ] * ( 1.0 - ( receiveShadow ? $1 : 1.0 ) );'
            )
          )
          .replace(
            /\}\s*$/,
            'float aw=length(vAt); gl_FragColor.a*=(1.0-smoothstep(90.0,260.0,aw))/(1.0+aw/45.0); vec2 vel=(vNext.xy/max(abs(vNext.w),1e-4)-vCurr.xy/max(abs(vCurr.w),1e-4))*0.5; pc_flat=gl_FragColor; gl_FragColor.rgb=vec3(0.0); pc_aux=vec4(vVz,vel,0.0); }'
          )
      }
    } else if (m.kind === 'halo') {
      r = haloMaterial(this.foldU)
    } else if (m.kind === 'glass') {
      const a = m.absorb ?? [0, 0, 0],
        ior = m.ior ?? 1.5,
        rough = Math.max(0.015, m.rough ?? 0.04),
        base = m.color ?? [1, 1, 1],
        u: Record<string, { value: any }> = {
          ...this.wrU,
          p_trans: this.transU,
          p_gback: this.gbackU,
          p_spe: { value: null },
          p_vp: this.vpU,
          p_endVP: this.endVPU,
          p_endM: this.endMU,
          p_hasVel: this.hasVelU,
          p_res: this.resU,
          p_clip: this.clipU,
          p_envRot: this.envRotU,
          p_expo: { value: 1 },
          p_ior: { value: ior },
          p_rough: { value: rough },
          p_abs: { value: new THREE.Vector3(a[0], a[1], a[2]) },
          p_base: { value: new THREE.Vector3(base[0], base[1], base[2]) },
          p_alP: this.alPU,
          p_alU: this.alUU,
          p_alV: this.alVU,
          p_alN: this.alNU,
          p_alC: this.alCU,
        }
      r = new THREE.ShaderMaterial({
        uniforms: u,
        side: THREE.FrontSide,
        vertexShader: /* glsl */ `
          uniform mat4 p_endVP,p_endM; uniform float p_hasVel;
          varying vec3 vWp,vWn; varying float vWy,vVz; varying vec4 vCurr,vNext;
          void main(){
            vec4 wp=modelMatrix*vec4(position,1.0);
            vec4 mv=viewMatrix*wp;
            vWp=wp.xyz; vWy=wp.y; vVz=max(0.05,-mv.z);
            vWn=normalize(mat3(modelMatrix)*normal);
            gl_Position=projectionMatrix*mv;
            vCurr=gl_Position;
            vNext=p_hasVel>0.5?p_endVP*p_endM*vec4(position,1.0):gl_Position;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D p_trans,p_gback;
          uniform samplerCube p_spe;
          uniform mat4 p_vp;
          uniform vec2 p_res;
          uniform float p_clip,p_envRot,p_expo,p_ior,p_rough;
          uniform vec3 p_abs,p_base;
          ${WIREU}
          ${MRT3}
          ${AREA_SPEC}
          varying vec3 vWp,vWn; varying float vWy,vVz; varying vec4 vCurr,vNext;
          vec3 rotY(vec3 d,float a){ float c=cos(a),s=sin(a); return vec3(d.x*c-d.z*s,d.y,d.x*s+d.z*c); }
          vec3 sampleEnv(vec3 d,float lod){ return textureLod(p_spe,rotY(normalize(d),p_envRot),lod).rgb*p_expo; }
          void main(){
            float wd=dot(vWp,p_wrA.xyz)-p_wrA.w; if(vWy<p_clip||wd>0.0) discard;
            vec3 N=normalize(vWn); if(!gl_FrontFacing) N=-N;
            vec3 V=normalize(cameraPosition-vWp);
            float nv=max(dot(N,V),0.001);
            // Screen-space normal curvature roughness broadening kills sub-pixel sparkle dots on curved glass bevels
            float nVar=clamp(length(fwidth(N)),0.0,1.0);
            float effRough=clamp(max(p_rough,nVar*0.58),0.03,0.96);
            float frostAmt=smoothstep(0.05,0.68,p_rough);
            vec2 uv=gl_FragCoord.xy/p_res;
            vec4 bk=texture2D(p_gback,uv);
            float bkZ=bk.w*250.0;
            bool hasBk=bk.w>0.002;
            vec3 bN=hasBk?normalize(bk.xyz*2.0-1.0):-N;
            float thick=hasBk&&bkZ>vVz+0.02?clamp(bkZ-vVz,0.12,24.0):1.8;
            // Snell refraction at entry
            float eta=1.0/p_ior;
            vec3 tDir=refract(-V,N,eta);
            if(length(tDir)<0.001) tDir=-V;
            // Exit refraction + Total Internal Reflection on steep bevels/sidewalls
            vec3 exitW=vWp+tDir*thick;
            vec4 exitClip=p_vp*vec4(exitW,1.0);
            vec2 rUv=clamp(exitClip.xy/max(exitClip.w,1e-4)*0.5+0.5,vec2(0.002),vec2(0.998));
            vec3 exitDir=refract(tDir,-bN,p_ior);
            float cosExit=dot(tDir,-bN);
            float crit=sqrt(max(0.0,1.0-1.0/(p_ior*p_ior)));
            float tir=(1.0-smoothstep(crit*0.72,crit*1.18,max(0.0,-cosExit)))*(1.0-frostAmt*0.65);
            if(length(exitDir)<0.001) tir=1.0-frostAmt*0.65;
            // Screen-space refraction with subtle dispersion + silky frosted mip blur
            float lod=clamp(pow(p_rough,1.15)*6.8,0.0,6.0);
            vec2 disp=(rUv-uv)*(0.14*(1.0-frostAmt*0.8));
            vec3 refrBg=vec3(
              textureLod(p_trans,clamp(rUv+disp,vec2(0.002),vec2(0.998)),lod).r,
              textureLod(p_trans,rUv,lod).g,
              textureLod(p_trans,clamp(rUv-disp,vec2(0.002),vec2(0.998)),lod).b
            );
            if(frostAmt>0.02){
              vec2 fr=vec2(1.0/p_res.x,1.0/p_res.y)*(2.5+frostAmt*12.0);
              vec3 b4=(
                textureLod(p_trans,clamp(rUv+vec2(fr.x,fr.y),vec2(0.002),vec2(0.998)),lod).rgb+
                textureLod(p_trans,clamp(rUv+vec2(-fr.x,fr.y),vec2(0.002),vec2(0.998)),lod).rgb+
                textureLod(p_trans,clamp(rUv+vec2(fr.x,-fr.y),vec2(0.002),vec2(0.998)),lod).rgb+
                textureLod(p_trans,clamp(rUv+vec2(-fr.x,-fr.y),vec2(0.002),vec2(0.998)),lod).rgb
              )*0.25;
              refrBg=mix(refrBg,b4,frostAmt*0.85);
            }
            // Internal reflection + frosted subsurface scattering so frosted glass reads luminously even in dark studios
            vec3 tirDir=reflect(tDir,-bN);
            vec3 tirEnv=min(sampleEnv(tirDir,clamp(lod+0.8+nVar*2.2,0.0,6.0))*0.95,vec3(3.0));
            vec3 attenPass=exp(-p_abs*thick*0.82)*p_base;
            vec3 attenTir=exp(-p_abs*(thick*1.85+1.2))*p_base;
            vec3 body=mix(refrBg*attenPass,tirEnv*attenTir,tir*0.78);
            if(frostAmt>0.01){
              vec3 frostDiff=min(sampleEnv(N,4.5)*0.55+sampleEnv(reflect(-V,N),4.0)*0.45,vec3(2.4))*attenPass;
              body=mix(body,mix(refrBg*attenPass,frostDiff,0.62),frostAmt*0.82);
            }
            // Grazing bevel absorption & subtle luminous rim
            float edgePath=pow(1.0-nv,2.4);
            body*=mix(vec3(1.0),exp(-p_abs*1.8),edgePath*0.55);
            // Front-face Fresnel reflection + curvature-AA studio speculars
            float f0=pow((p_ior-1.0)/(p_ior+1.0),2.0);
            float fres=(f0+(1.0-f0)*pow(1.0-nv,4.5))*(1.0-nVar*0.35);
            float envLod=clamp(max(effRough*4.8,nVar*3.2),0.0,6.0);
            vec3 refl=min(sampleEnv(reflect(-V,N),envLod)*(1.05-frostAmt*0.38),vec3(3.0));
            float sr=max(0.09,effRough);
            vec3 spec=min(areaSpec(vWp,N,V,sr,vec3(f0+0.04))*p_expo*(1.05-frostAmt*0.48),vec3(2.4));
            float edgeSafe=smoothstep(0.14,0.42,nv)*(1.0-nVar*0.65);
            vec3 backGlint=min(areaSpec(exitW,-bN,V,max(0.11,effRough*1.2),vec3(f0+0.04))*attenPass*0.75*(1.0-tir*0.35),vec3(2.0))*edgeSafe*(1.0-frostAmt*0.75);
            vec3 col=mix(body,refl,fres)+spec+backGlint;
            vec2 vel=(vNext.xy/max(abs(vNext.w),1e-4)-vCurr.xy/max(abs(vCurr.w),1e-4))*0.5;
            gl_FragColor=vec4(col,1.0);
            pc_flat=vec4(front(wd),1.0);
            pc_aux=vec4(vVz,vel,1.0);
          }`,
      })
      r.userData.glass = true
      r.userData.u = u
    } else {
      const c = (v: V3) => new THREE.Color(v[0], v[1], v[2]),
        p = new THREE.MeshPhysicalMaterial({
          color: c(m.color),
          metalness: m.metal ?? 0,
          roughness: Math.max(0.04, m.rough ?? 0.5),
          clearcoat: m.coat ?? 0,
          clearcoatRoughness: m.coatRough ?? 0.02,
          specularIntensity: Math.min(1, (m.spec ?? 0.5) * 2),
          sheen: m.sheen && m.sheen > 0 ? m.sheen : 0,
          sheenRoughness: 0.4,
        })
      r = p
      if (m.emission) {
        p.emissive = c(m.emission)
        p.emissiveIntensity = 1
      }
      if (m.aniso) p.anisotropy = Math.abs(m.aniso) * 0.6
      if (m.kind === 'thinGlass') {
        p.color.set(0)
        p.transparent = true
        p.opacity = 0.05
        p.blending = THREE.CustomBlending
        p.blendSrc = THREE.OneFactor
        p.blendDst = THREE.OneMinusSrcAlphaFactor
        p.roughness = 0.02
        p.depthWrite = false
        if (m.film) {
          p.specularIntensity = 0.45
          p.specularColor.setRGB(
            ...((m.film < 0.13 ? [0.5, 0.62, 0.9] : m.film < 0.2 ? [0.42, 0.75, 0.66] : [0.72, 0.46, 0.8]) as V3)
          )
        }
      }
      const s = m.screen,
        fin = FIN[m.finish ?? ''] ?? 0,
        dec = m.decal,
        dif = !s && (m.metal ?? 0) < 0.5 && m.kind !== 'thinGlass'
      r.userData.diffuse = dif
      const mirror = !s && (m.coat ?? 0) >= 0.24
      const u: any = (r.userData.u =
        s || dec
          ? {
              slot: s ? s.slot : DECAL_SLOT,
              tex: { value: this.scr[s ? s.slot : DECAL_SLOT] },
              rect: {
                value: s
                  ? new THREE.Vector4(s.w / 2, s.h / 2, s.r, s.cutout ? 1 : 0)
                  : new THREE.Vector4(dec!.w / 2, dec!.h / 2, dec!.channel, 0),
              },
              hole: { value: new THREE.Vector4(s?.hole?.x ?? 0, s?.hole?.y ?? 0, s?.hole?.hw ?? 0, s?.hole?.hh ?? 0) },
              ctr: { value: new THREE.Vector4(s?.cx ?? 0, s?.cy ?? 0, s?.brightness ?? 1, s?.hole?.r ?? 0) },
              pp: { value: new THREE.Vector3(...(s ? (m.color2 ?? [0, 0, 0]) : [0, 0, 0])) },
              tone: this.toneU,
            }
          : {})
      u.fold = this.foldU
      u.clip = this.clipU
      if (panel) {
        u.pi = { value: new THREE.Matrix4() }
        u.pr = { value: new THREE.Vector4() }
        u.pc = { value: new THREE.Vector4() }
        u.pn = { value: new THREE.Vector4() }
        u.pt = { value: null }
        u.spd = { value: null }
        u.kp = { value: new THREE.Vector3() }
      }
      u.mir = this.mirU
      u.mk = { value: 0 }
      u.res = this.resU
      u.spe = { value: null }
      u.endVP = this.endVPU
      u.endM = this.endMU
      u.hasVel = this.hasVelU
      u.alP = this.alPU
      u.alU = this.alUU
      u.alV = this.alVU
      u.alN = this.alNU
      u.alC = this.alCU
      u.expo = { value: 1 }
      if (s?.cutout) {
        p.transparent = true
        p.depthWrite = false
      }
      const c2 = m.color2 ?? m.color
      u.c2 = { value: new THREE.Vector3(...c2) }
      u.fs = { value: m.finishScale ?? 1 }
      const isThin = m.kind === 'thinGlass',
        glow = !s && !isThin && !panel
      p.onBeforeCompile = sh => {
        for (const q of Object.keys(u)) if (q !== 'slot') sh.uniforms['p_' + q] = u[q]
        if (hero) Object.assign(sh.uniforms, this.wrU)
        if (glow) Object.assign(sh.uniforms, this.glowU)
        sh.vertexShader = sh.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nuniform mat4 p_endVP,p_endM; uniform float p_hasVel;\nvarying vec3 vLp; varying vec3 vLn; varying float vWy; varying float vVz; varying vec3 vWp; varying vec4 vCurr,vNext;'
          )
          .replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nvLp=position; vLn=normal; vec4 _wp=modelMatrix*vec4(position,1.0); vWp=_wp.xyz; vWy=_wp.y;'
          )
          .replace(
            '#include <project_vertex>',
            '#include <project_vertex>\nvVz=max(0.05,-mvPosition.z); vCurr=gl_Position; vNext=p_hasVel>0.5?p_endVP*p_endM*vec4(transformed,1.0):gl_Position;'
          )
        let f = sh.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>\nvarying vec3 vLp; varying vec3 vLn; varying float vWy; varying float vVz; ${panel ? '' : 'varying vec3 vWp;'} varying vec4 vCurr,vNext; uniform float p_clip,p_expo; uniform vec3 p_c2; ${MRT3} uniform float p_fs,p_fold,p_mk; uniform sampler2D p_mir; uniform samplerCube p_spe; uniform vec2 p_res; ${s || dec ? 'uniform sampler2D p_tex; uniform vec4 p_rect,p_hole,p_ctr; uniform vec3 p_pp; uniform int p_tone;' : ''} ${hero ? WIREU : ''} ${s ? PANELPX : ''} ${s ? TONE : ''} ${fin ? NOISE : ''} ${fin === 10 ? TRZ : ''} ${glow ? GLOW : ''} ${AREA_SPEC} float sdR(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r; }`
          )
          .replace(
            '#include <clipping_planes_fragment>',
            'if(vWy<p_clip) discard;' + (hero ? ' float wd=dot(vWp,p_wrA.xyz)-p_wrA.w; if(wd>0.0) discard;' : '')
          )
          .replace('#include <normal_fragment_begin>', FACING)
          .replace(
            '#include <lights_fragment_end>',
            '#include <lights_fragment_end>\nreflectedLight.directSpecular=vec3(0.0);' +
              (m.coat ? ' clearcoatSpecularDirect=vec3(0.0);' : '') +
              (glow
                ? ' reflectedLight.directDiffuse+=material.diffuseColor*glowAt(vWp,normalize(transformNormalByInverseViewMatrix(normal,viewMatrix)))*p_expo;'
                : '') +
              (!s && !isThin
                ? `\n{ float _gs=1.0-smoothstep(0.06,0.34,roughnessFactor); if(_gs>0.01){ vec3 _wN=normalize(transformNormalByInverseViewMatrix(normal,viewMatrix)); vec3 _wV=normalize(cameraPosition-vWp); vec3 _f0=mix(vec3(0.04),diffuseColor.rgb,metalnessFactor); reflectedLight.directSpecular+=areaSpec(vWp,_wN,_wV,max(0.03,roughnessFactor),_f0)*p_expo*_gs*0.32; } }`
                : '')
          )
        if (s)
          f = f.replace(
            '#include <emissivemap_fragment>',
            `vec2 sq=vLp.xy-p_ctr.xy; vec2 suv=sq/(2.0*p_rect.xy)+0.5; vec4 st=texture2D(p_tex,suv,-0.4); float son=(sdR(sq,p_rect.xy,p_rect.z)<0.0&&vLn.z>0.5)?1.0:0.0; if(p_hole.w>0.0&&sdR(sq-p_hole.xy,p_hole.zw,p_ctr.w>0.0?p_ctr.w:min(p_hole.z,p_hole.w))<0.0) son=0.0; float pw=max(length(dFdx(suv)),length(dFdy(suv)))*p_pp.x,pk=p_pp.y*(1.0-smoothstep(0.3,0.75,pw)); if(p_pp.x>0.0&&pk>0.0) st.rgb=mix(st.rgb,ppx(suv,pw),pk); vec3 flt=min(st.rgb*p_ctr.z,2.6)*son; totalEmissiveRadiance+=flt*p_fold*0.9; if(p_rect.w>0.5){ diffuseColor.a=st.a; if(st.a<0.02) discard; }`
          )
        f = f.replace('#include <envmap_physical_pars_fragment>', panel ? SPECP : SPEC)
        if (mirror)
          f = f.replace(
            '#include <lights_fragment_end>',
            `#include <lights_fragment_end>
          if(p_mk>0.0){ vec4 mr=texture2D(p_mir,gl_FragCoord.xy/p_res); float fr=0.04+0.96*pow(1.0-clamp(dot(geometryNormal,geometryViewDir),0.0,1.0),5.0); clearcoatSpecularIndirect=mix(clearcoatSpecularIndirect,mr.rgb*fr,mr.a*p_mk); }`
          )
        f = f.replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>\npc_flat=vec4(${s ? 'flt' : 'vec3(0.0)'}${hero ? '+front(wd)' : ''},gl_FragColor.a);\n{ vec2 _vel=(vNext.xy/max(abs(vNext.w),1e-4)-vCurr.xy/max(abs(vCurr.w),1e-4))*0.5; pc_aux=vec4(vVz${isThin ? '*0.05' : ''},_vel${isThin ? '*0.05' : ''},${hero ? (isThin ? '0.05' : '1.0') : '0.0'}); }`
        )
        if (dec)
          f = f.replace(
            '#include <color_fragment>',
            '#include <color_fragment>\nif(vLn.z>0.7){ vec4 dt=texture2D(p_tex,vLp.xy/(2.0*p_rect.xy)+0.5); diffuseColor.rgb=mix(diffuseColor.rgb,p_c2,p_rect.z>0.5?dt.g:dt.r); }'
          )
        if (fin)
          f = f.replace(
            '#include <color_fragment>',
            `#include <color_fragment>\n{ vec3 q=vLp*p_fs; vec3 A=diffuseColor.rgb; ` +
              (
                {
                  4: 'float a=fb(q*0.12),b=fb(q*1.3); A=mix(A,p_c2,clamp((a-0.32)*2.2,0.0,1.0))*(0.86+0.28*b);',
                  5: 'float a=fb(q*vec3(0.018,0.13,0.13)),b=fb(q*vec3(0.5,11.0,11.0)); b=mix(b,0.5,smoothstep(0.05,0.3,fwidth(q.y))); float r=length(vec2(q.y*0.42+3.4*(a-0.5),q.z*0.5+1.7))*1.55+1.9*a; float t=fract(r),g=t*t*(1.0-smoothstep(0.86,1.0,t)),v=0.35+0.65*fract(sin(floor(r)*12.9898)*437.585); A=mix(A,p_c2,clamp(g*v*0.95+(b-0.5)*0.85+0.55*smoothstep(0.58,0.72,b)+(a-0.5)*0.5+0.12,0.0,1.0));',
                  6: 'A*=0.9+0.2*fb(q*0.3);',
                  9: 'float a=fb(q*0.22),b=fb(q*vec3(0.30,0.18,0.11)+a*1.5); float v0=abs(b-0.49),gt=smoothstep(0.40,0.58,a); A=mix(A*(0.95+0.1*a),p_c2,clamp((1.0-smoothstep(0.0,0.14,v0))*0.30*gt+(1.0-smoothstep(0.0,0.012+0.03*gt,v0))*(0.25+0.6*gt),0.0,1.0));',
                  10: 'A=trz(q,A,p_c2);',
                  3: 'vec2 w=fract(vec2(q.x,q.y+q.z)*0.5); A*=0.82+0.3*sin(w.x*6.283)*sin(w.y*6.283)+0.12*vn(q*3.0);',
                } as any
              )[fin] +
              ' diffuseColor.rgb=A; }'
          )
        sh.fragmentShader = f
      }
      p.customProgramCacheKey = () =>
        [
          s ? (s.cutout ? 2 : 1) : 0,
          mirror ? 1 : 0,
          dec ? 1 : 0,
          fin,
          m.coat ? 1 : 0,
          panel ? 1 : 0,
          isThin ? 1 : 0,
          hero ? 1 : 0,
        ].join()
    }
    if (this.mats.size > 260) {
      for (const o of this.mats.values()) o.dispose()
      this.mats.clear()
    }
    this.mats.set(k, r)
    return r
  }
  private envRot = 0
  private shadowSig = ''
  private environment(f: Frame) {
    const E = (l: LightDef) =>
        (((l.color[0] + l.color[1] + l.color[2]) / 3) * l.power * l.w * l.h) /
        Math.max(1, (l.pos[0] - f.center[0]) ** 2 + (l.pos[1] - f.center[1]) ** 2 + (l.pos[2] - f.center[2]) ** 2),
      above = f.scene.lights.filter(l => l.pos[1] > f.top + 0.5),
      keys = [...above].sort((a, b) => E(b) - E(a)).slice(0, 2),
      env = f.scene.env
    this.envRot = env.rotation
    this.envRotU.value = env.rotation
    // Always update live analytical studio area lights (top 4 by energy) in world space
    const topL = [...f.scene.lights]
      .filter(l => l.reflect !== false && !l.gobo)
      .sort((a, b) => E(b) - E(a))
      .slice(0, 4)
    for (let i = 0; i < 4; i++) {
      const l = topL[i]
      if (l) {
        this.alPU.value[i].set(l.pos[0], l.pos[1], l.pos[2], l.w * 0.5)
        this.alUU.value[i].set(l.u[0], l.u[1], l.u[2], l.h * 0.5)
        this.alVU.value[i].set(l.v[0], l.v[1], l.v[2], l.shape === 'disc' ? 1 : 0)
        this.alNU.value[i].set(l.n[0], l.n[1], l.n[2], l.edge ?? 0.25)
        this.alCU.value[i].set(l.color[0] * l.power, l.color[1] * l.power, l.color[2] * l.power, 1)
      } else this.alCU.value[i].set(0, 0, 0, 0)
    }
    // Un-rotate lights around f.center by -env.rotation so rig turns reuse the cached PMREM via envMapRotation
    const cr = Math.cos(env.rotation),
      sr = Math.sin(env.rotation),
      unrotV = (v: V3): V3 => [v[0] * cr - v[2] * sr, v[1], v[0] * sr + v[2] * cr],
      unrotP = (p: V3): V3 => {
        const dx = p[0] - f.center[0],
          dz = p[2] - f.center[2]
        return [f.center[0] + dx * cr - dz * sr, p[1], f.center[2] + dx * sr + dz * cr]
      },
      unrotL = (l: LightDef): LightDef => ({
        ...l,
        pos: unrotP(l.pos),
        u: unrotV(l.u),
        v: unrotV(l.v),
        n: unrotV(l.n),
      }),
      baseLights = f.scene.lights.map(unrotL),
      r3 = (n: number) => Math.round(n * 100) / 100,
      k = JSON.stringify([
        baseLights.map(l => [
          l.shape,
          l.pos.map(r3),
          l.u.map(r3),
          l.v.map(r3),
          l.w,
          l.h,
          l.color,
          l.power,
          l.edge,
          l.reflect,
          !!l.gobo,
        ]),
        r3(env.gain),
        env.w,
        f.center.map(r3),
        env.data[1],
        env.data[((env.h * 0.45) | 0) * env.w * 3 + (env.w >> 1) * 3],
        env.data[env.data.length - 1],
        f.scene.instances.filter(i => !i.id).map(i => i.materials[0].color),
      ])
    const fl = (l: LightDef) =>
        ((l.color[0] + l.color[1] + l.color[2]) / 3) *
        E({ ...l, color: [1, 1, 1] }) *
        Math.max(0, (l.pos[1] - f.center[1]) / (Math.hypot(...l.pos.map((p, i) => p - f.center[i])) || 1)),
      sky0 = (env.data.slice(-3).reduce((a, v) => a + v, 0) / 3) * env.gain * Math.PI * 0.8,
      all = Math.max(1e-6, above.reduce((a, l) => a + fl(l), 0) + sky0)
    this.shareU.value.set(keys[0] ? fl(keys[0]) / all : 0, keys[1] ? fl(keys[1]) / all : 0)
    this.lights = keys
    this.spots.forEach((s, i) => {
      const l = keys[i]
      s.visible = !!l
      if (!l) return
      const d = (this.dist[i] = Math.hypot(...l.pos.map((v, a) => v - f.center[a])))
      s.position.set(...l.pos)
      s.target.position.set(...f.center)
      s.color.setRGB(...l.color)
      s.intensity = l.power * l.w * l.h * (1 - (l.edge ?? 0.25) * 0.55)
      s.angle = Math.min(1.15, Math.atan((f.radius * 7.5) / d))
      s.penumbra = 1
      s.shadow.camera.near = d * 0.35
      s.shadow.camera.far = d * 2.6
      s.shadow.radius = Math.min(14, 1.5 + (Math.max(l.w, l.h) / d) * 14)
      const gk = l.gobo ? JSON.stringify([l.gobo, s.angle.toFixed(3)]) : ''
      if ((s as any)._gk !== gk) {
        ;(s as any)._gk = gk
        s.map?.dispose()
        s.map = l.gobo ? gobo(l, (Math.tan(s.angle) * l.gobo.distance) / l.gobo.scale) : null
      }
    })
    if (k === this.envKey) return
    this.envKey = k
    const keyIdx = new Set(keys.map(l => f.scene.lights.indexOf(l)))
    const build = (skipKeys: boolean) => {
      const s = new THREE.Scene(),
        t = new THREE.DataTexture(
          new Float32Array(env.w * env.h * 4).map((_, i) =>
            i % 4 === 3 ? 1 : env.data[(i >> 2) * 3 + (i % 4)] * env.gain
          ),
          env.w,
          env.h,
          THREE.RGBAFormat,
          THREE.FloatType
        )
      t.flipY = false
      t.magFilter = t.minFilter = THREE.LinearFilter
      t.needsUpdate = true
      const g = new THREE.SphereGeometry(900, 48, 32),
        sky = new THREE.Mesh(
          g,
          new THREE.ShaderMaterial({
            side: THREE.BackSide,
            uniforms: { t: { value: t } },
            vertexShader:
              'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
            fragmentShader:
              'varying vec3 d; uniform sampler2D t; void main(){ vec3 n=normalize(d); gl_FragColor=vec4(texture2D(t,vec2(atan(n.x,n.z)/6.2831853+0.5,acos(clamp(n.y,-1.0,1.0))/3.1415927)).rgb,1.0); }',
          })
        )
      sky.position.set(...f.center)
      s.add(sky)
      baseLights.forEach((l, li) => {
        if ((skipKeys && keyIdx.has(li)) || l.gobo || l.reflect === false) return
        const e = 1 - (l.edge ?? 0.25) * 0.42,
          q = new THREE.Mesh(
            l.shape === 'disc' ? new THREE.CircleGeometry(0.5, 40) : quadGeo,
            new THREE.MeshBasicMaterial({
              side: THREE.DoubleSide,
              color: new THREE.Color(...(l.color.map(v => v * l.power) as V3)),
            })
          ),
          h = l.shape === 'disc' ? 1 : 0.5
        q.matrixAutoUpdate = false
        q.matrix.set(
          l.u[0] * l.w * h * e,
          l.v[0] * l.h * h * e,
          -l.n[0],
          l.pos[0],
          l.u[1] * l.w * h * e,
          l.v[1] * l.h * h * e,
          -l.n[1],
          l.pos[1],
          l.u[2] * l.w * h * e,
          l.v[2] * l.h * h * e,
          -l.n[2],
          l.pos[2],
          0,
          0,
          0,
          1
        )
        s.add(q)
      })
      const ls = baseLights.slice(0, 8),
        am = [0, 1, 2].map(i => ((env.data[i] + env.data[env.data.length - 3 + i]) / 2) * env.gain * 0.62) as V3,
        v4 = (fn: (l: LightDef) => number[]) =>
          Array.from(
            { length: 8 },
            (_, i) => new THREE.Vector4(...((ls[i] ? fn(ls[i]) : [0, 0, 0, 0]) as [number, number, number, number]))
          )
      const U = {
        lp: { value: v4(l => [...l.pos, l.w * l.h * (1 - (l.edge ?? 0.25) * 0.55)]) },
        ln: { value: v4(l => [...l.n, 0]) },
        lc: { value: v4(l => [...l.color.map(v => v * l.power * (l.gobo ? 0.45 : 1)), 0]) },
        am: { value: new THREE.Vector3(...am) },
        c: { value: new THREE.Vector3(...f.center) },
      }
      for (const it of f.scene.instances) {
        if (it.id || it.flags & 8) continue
        const g2 = this.geometry(it.mesh)
        if (!g2.boundingSphere) g2.computeBoundingSphere()
        if (g2.boundingSphere!.radius < 60) continue
        const q = new THREE.Mesh(
          g2,
          new THREE.ShaderMaterial({
            side: THREE.DoubleSide,
            uniforms: { ...U, a: { value: new THREE.Vector3(...it.materials[0].color) } },
            vertexShader:
              'varying vec3 p,n; void main(){ vec4 w=modelMatrix*vec4(position,1.0); p=w.xyz; n=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }',
            fragmentShader:
              'varying vec3 p,n; uniform vec4 lp[8],ln[8],lc[8]; uniform vec3 am,a,c; void main(){ vec3 N=normalize(n); if(dot(N,c-p)<0.0) N=-N; vec3 e=am*3.1415927; for(int i=0;i<8;i++){ vec3 d=lp[i].xyz-p; float r=dot(d,d)+1.0; d/=sqrt(r); e+=lc[i].rgb*(lp[i].w*max(dot(N,d),0.0)*abs(dot(ln[i].xyz,d))/r); } gl_FragColor=vec4(a*e/3.1415927*0.72,1.0); }',
          })
        )
        q.matrixAutoUpdate = false
        q.matrix.fromArray(it.matrix)
        s.add(q)
      }
      const o = this.pm.fromScene(s, 0.012, 0.1, 2000, { size: 256, position: new THREE.Vector3(...f.center) })
      t.dispose()
      g.dispose()
      return o
    }
    this.envA?.dispose()
    this.envB?.dispose()
    this.envA = build(false)
    this.envB = build(true)
  }
  private backdrop(f: Frame, W: number, H: number) {
    const b = f.bg,
      k = JSON.stringify(b) + W + H + this.bgVer
    if (k === this.bgKey) return
    this.bgKey = k
    const c = this.bgCanvas
    // a picture keeps the detail it came with; gradients have none to keep
    const s = Math.min(1, (b.kind === 'image' ? 4096 : 1920) / Math.max(W, H))
    c.width = Math.max(2, (W * s) | 0)
    c.height = Math.max(2, (H * s) | 0)
    paintBackdrop(c.getContext('2d')!, c.width, c.height, b, this.bgImg)
    this.bgRT = this.upload(c, this.bgRT)
    this.bgU.t.value = this.bgRT.texture
  }
  private tmpCam = new THREE.PerspectiveCamera()
  private camVP(c: CameraState, W: number, H: number, out: THREE.Matrix4) {
    const t = Math.tan(c.fovY / 2),
      as = W / H,
      near = Math.max(0.12, c.focus * 0.02),
      far = c.focus * 60 + 3000,
      m = this.tmpCam.matrixWorld
    m.set(
      c.x[0],
      c.y[0],
      -c.z[0],
      c.pos[0],
      c.x[1],
      c.y[1],
      -c.z[1],
      c.pos[1],
      c.x[2],
      c.y[2],
      -c.z[2],
      c.pos[2],
      0,
      0,
      0,
      1
    )
    this.tmpCam.matrixWorldInverse.copy(m).invert()
    this.tmpCam.projectionMatrix.set(
      1 / (t * as),
      0,
      c.shift[0],
      0,
      0,
      1 / t,
      c.shift[1],
      0,
      0,
      0,
      -(far + near) / (far - near),
      (-2 * far * near) / (far - near),
      0,
      0,
      -1,
      0
    )
    out.multiplyMatrices(this.tmpCam.projectionMatrix, this.tmpCam.matrixWorldInverse)
  }
  private renderPass(W: number, H: number) {
    const gl = this.gl
    const gm = this.glassMeshes
    if (!gm.length) {
      gl.setRenderTarget(this.rt!)
      gl.clear()
      gl.render(this.scene, this.cam)
      return
    }
    // Pass 1: cast glass shadows onto floor, render opaque scene without glass pixels
    for (const m of gm) {
      const ms = Array.isArray(m.material) ? m.material : [m.material]
      for (const q of ms) {
        if ((q as any).userData?.glass) {
          q.colorWrite = false
          q.depthWrite = false
        }
      }
    }
    gl.setRenderTarget(this.rt!)
    gl.clear()
    gl.render(this.scene, this.cam)
    gl.shadowMap.autoUpdate = false
    // Blit opaque HDR + backdrop into mipmapped refraction texture (always linear mipmapped so Frost works on mobile!)
    if (!this.transRT || this.transRT.width !== W || this.transRT.height !== H) {
      this.transRT?.dispose()
      const tType = this.rtFilter === THREE.LinearFilter ? this.rtType : THREE.UnsignedByteType
      this.transRT = new THREE.WebGLRenderTarget(W, H, {
        type: tType,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        generateMipmaps: true,
        depthBuffer: false,
      })
    }
    if (!this.glassBackRT || this.glassBackRT.width !== W || this.glassBackRT.height !== H) {
      this.glassBackRT?.dispose()
      const gbType = this.rtFilter === THREE.LinearFilter ? this.rtType : THREE.UnsignedByteType
      this.glassBackRT = new THREE.WebGLRenderTarget(W, H, {
        type: gbType,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        generateMipmaps: false,
        depthBuffer: true,
      })
    }
    this.transBlitU.t.value = this.rt!.textures[0]
    this.transBlitU.f.value = this.rt!.textures[1]
    gl.setRenderTarget(this.transRT)
    gl.render(this.transBlit, quadCam)
    // Pass 2: back-face normal + depth of ONLY glass material slots for exact thickness & TIR
    const savedVis: [THREE.Object3D, boolean][] = []
    const savedMat: [THREE.Mesh, THREE.Material | THREE.Material[]][] = []
    const nonGlassState: [THREE.Material, boolean, boolean][] = []
    const gSet = new Set<THREE.Object3D>(gm)
    for (const c of this.scene.children) {
      if (!gSet.has(c) && c.visible && !(c as any).isLight) {
        savedVis.push([c, true])
        c.visible = false
      }
    }
    for (const m of gm) {
      savedMat.push([m, m.material])
      if (Array.isArray(m.material)) {
        m.material = m.material.map(q => {
          if ((q as any).userData?.glass) return this.glassBackMat
          nonGlassState.push([q, q.colorWrite, q.depthWrite])
          q.colorWrite = false
          q.depthWrite = false
          return q
        })
      } else {
        m.material = this.glassBackMat
      }
    }
    gl.setRenderTarget(this.glassBackRT)
    gl.setClearColor(0, 0)
    gl.clear()
    gl.render(this.scene, this.cam)
    // Pass 3: front-face physical crystal/frosted glass into this.rt (non-glass slots stay muted so screens/thinGlass never double-draw!)
    for (const [m, mat] of savedMat) {
      m.material = mat
      const ms = Array.isArray(mat) ? mat : [mat]
      for (const q of ms) {
        if ((q as any).userData?.glass) {
          q.colorWrite = true
          q.depthWrite = true
        }
      }
    }
    this.transU.value = this.transRT.texture
    this.gbackU.value = this.glassBackRT.texture
    gl.setRenderTarget(this.rt!)
    gl.render(this.scene, this.cam)
    for (const [q, cw, dw] of nonGlassState) {
      q.colorWrite = cw
      q.depthWrite = dw
    }
    for (const [c, v] of savedVis) c.visible = v
  }
  /** Render `n` sub-frames. `at(i)` supplies the scene for a moment inside the shutter when motion blur is on. */
  render(f: Frame, W: number, H: number, n = 1, at?: (u: number) => Frame, seed = 0) {
    const gl = this.gl,
      bow = f.cam.distort ?? 0
    // drawn a little wider, then bowed by the last pass, so the middle keeps its size
    if (bow) {
      const wide = (g: Frame): Frame => {
        const k = 1 + (g.cam.distort ?? 0)
        return {
          ...g,
          cam: {
            ...g.cam,
            fovY: 2 * Math.atan(Math.tan(g.cam.fovY / 2) * k),
            shift: [g.cam.shift[0] / k, g.cam.shift[1] / k],
          },
        }
      }
      const was = at
      f = wide(f)
      if (was) at = u => wide(was(u))
    }
    this.bgU.bow.value.set(bow, W / H)
    if (gl.domElement.width !== W || gl.domElement.height !== H) gl.setSize(W, H, false)
    if (!this.rt || this.rt.width !== W || this.rt.height !== H) {
      this.rt?.dispose()
      this.sum?.dispose()
      this.post?.dispose()
      this.bloom.forEach(b => b.dispose())
      const o = {
        type: this.rtType,
        minFilter: this.rtFilter,
        magFilter: this.rtFilter,
        generateMipmaps: false,
      }
      this.rt = new THREE.WebGLRenderTarget(W, H, { ...o, samples: this.rtSamples, count: 3 })
      // depth and speed must not be blended across an outline
      this.rt.textures[2].minFilter = this.rt.textures[2].magFilter = THREE.NearestFilter
      this.sum = new THREE.WebGLRenderTarget(W, H, { ...o, depthBuffer: false, count: 2 })
      this.post = new THREE.WebGLRenderTarget(W, H, { ...o, depthBuffer: false, count: 2 })
      const bloomOpts = {
        type: this.rtFilter === THREE.LinearFilter ? this.rtType : THREE.UnsignedByteType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        generateMipmaps: false,
        depthBuffer: false,
      }
      this.bloom = Array.from(
        { length: 6 },
        (_, i) => new THREE.WebGLRenderTarget(Math.max(4, W >> (i + 1)), Math.max(4, H >> (i + 1)), bloomOpts)
      )
    }
    this.resU.value.set(W, H)
    this.toneU.value = TONES.indexOf(f.grade.tone)
    this.backdrop(f, W, H)
    this.bgMesh.visible = !f.bg.transparent
    if (n <= 1) {
      // Single-pass GPU path: 4xMSAA + analytical softboxes + crystal glass + post-process velocity motion blur & bokeh DoF
      const fEnd = at ? at(1) : null
      this.place(f, fEnd)
      if (fEnd) {
        this.camVP(fEnd.cam, W, H, this.endVPU.value)
        this.hasVelU.value = 1
      } else this.hasVelU.value = 0
      this.camera(f.cam, W, H, -1, 1)
      this.vpU.value.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse)
      this.spots.forEach((s, k) => {
        const l = this.lights[k]
        if (!l) return
        s.position.set(l.pos[0], l.pos[1], l.pos[2])
        s.shadow.radius = Math.min(14, 1.5 + ((Math.max(l.w, l.h) * 3) / this.dist[k]) * 5)
      })
      const shSig =
        this.lights.map(l => l.pos.map(v => v.toFixed(2)).join()).join('|') +
        '|' +
        f.scene.instances
          .filter(ins => !(ins.flags & 8))
          .map(
            ins =>
              `${ins.matrix[0].toFixed(2)},${ins.matrix[5].toFixed(2)},${ins.matrix[12].toFixed(2)},${ins.matrix[13].toFixed(2)},${ins.matrix[14].toFixed(2)}`
          )
          .join(';')
      gl.shadowMap.autoUpdate = shSig !== this.shadowSig
      this.shadowSig = shSig
      this.mirror(f, W, H, -1)
      this.renderPass(W, H)
      const doMb = !!fEnd && this.rtType === THREE.HalfFloatType,
        doDof = f.cam.aperture > 1e-5 && this.rtType === THREE.HalfFloatType
      let srcT = this.rt!.textures[0],
        srcF = this.rt!.textures[1]
      const auxT = this.rt!.textures[2]
      if (doMb) {
        this.mbU.t.value = srcT
        this.mbU.f.value = srcF
        this.mbU.a.value = auxT
        const dst = doDof ? this.post! : this.sum!
        gl.setRenderTarget(dst)
        gl.render(this.mb, quadCam)
        srcT = dst.textures[0]
        srcF = dst.textures[1]
      }
      if (doDof) {
        this.dofU.t.value = srcT
        this.dofU.f.value = srcF
        this.dofU.a.value = auxT
        this.dofU.cam.value.set(f.cam.focus, f.cam.aperture, Math.tan(f.cam.fovY / 2), f.cam.anamorph)
        this.dofU.cat.value = f.cam.catEye
        gl.setRenderTarget(this.sum!)
        gl.render(this.dof, quadCam)
      } else if (!doMb) {
        gl.setRenderTarget(this.sum!)
        gl.setClearColor(0, 0)
        gl.clear()
        this.addU.t.value = srcT
        this.addU.f.value = srcF
        this.addU.k.value = 1
        gl.render(this.add, quadCam)
      }
    } else {
      this.hasVelU.value = 0
      gl.setRenderTarget(this.sum!)
      gl.setClearColor(0, 0)
      gl.clear()
      this.shadowSig = ''
      for (let i = 0; i < n; i++) {
        const g = at ? at((i + 0.5) / n) : f
        if (i === 0 || at) this.place(g)
        this.camera(g.cam, W, H, i, n)
        this.vpU.value.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse)
        this.spots.forEach((s, k) => {
          const l = this.lights[k]
          if (!l) return
          const e = 0.86 - (l.edge ?? 0.25) * 0.3,
            a = ((((i + 0.5) * 0.7548776662 + k * 0.37) % 1) - 0.5) * l.w * e,
            b = ((((i + 0.5) * 0.569840291 + k * 0.61) % 1) - 0.5) * l.h * e
          s.position.set(
            l.pos[0] + l.u[0] * a + l.v[0] * b,
            l.pos[1] + l.u[1] * a + l.v[1] * b,
            l.pos[2] + l.u[2] * a + l.v[2] * b
          )
          s.shadow.radius = Math.min(12, Math.max(2.5, ((Math.max(l.w, l.h) / this.dist[k]) * 34) / Math.sqrt(n)))
        })
        gl.shadowMap.autoUpdate = i === 0 || n <= 8 || i % 2 === 0
        this.mirror(g, W, H, i)
        this.renderPass(W, H)
        this.addU.t.value = this.rt!.textures[0]
        this.addU.f.value = this.rt!.textures[1]
        this.addU.k.value = 1 / n
        gl.setRenderTarget(this.sum!)
        gl.render(this.add, quadCam)
      }
    }
    const G = f.bg.transparent ? { ...f.grade, bloom: 0, halation: 0, glare: 0, streak: 0 } : f.grade,
      glare = G.glare ?? 0,
      streak = G.streak ?? 0,
      bloom = G.bloom ?? 0,
      hasBloom = bloom > 0.001 || glare > 0.001 || G.halation > 0.001 || streak > 0.001
    if (hasBloom) {
      this.blU.fl.value = this.sum!.textures[1]
      this.blU.aux.value = this.rt!.textures[2]
      this.blU.bw.value = bloom * 0.55 + G.halation * 0.35 + streak * 0.4
      this.blU.gl.value = glare * 0.48
      const p = (s: THREE.Texture, w: number, h: number, d: THREE.WebGLRenderTarget, th: number) => {
        this.blU.t.value = s
        this.blU.d.value.set(1 / w, 1 / h)
        this.blU.th.value = th
        gl.setRenderTarget(d)
        gl.clear()
        gl.render(this.bl, quadCam)
      }
      this.bloom.forEach((b, i) =>
        p(
          i ? this.bloom[i - 1].texture : this.sum!.texture,
          i ? this.bloom[i - 1].width : W,
          i ? this.bloom[i - 1].height : H,
          b,
          i ? 0 : 0.45
        )
      )
      for (let i = 5; i > 0; i--) {
        this.blUpU.t.value = this.bloom[i].texture
        this.blUpU.d.value.set(1.5 / this.bloom[i].width, 1.5 / this.bloom[i].height)
        this.blUpU.k.value = 0.76
        gl.setRenderTarget(this.bloom[i - 1])
        gl.render(this.blUp, quadCam)
      }
    }
    const u = this.fU
    u.t.value = this.sum!.textures[0]
    u.f.value = this.sum!.textures[1]
    u.b.value = this.bloom[0].texture
    u.b2.value = this.bloom[1].texture
    u.bg.value = this.bgU.t.value
    u.hasBloom.value = hasBloom ? 1 : 0
    u.bloomMix.value = bloom > 0.001 || glare > 0.001 ? 0.68 : 0
    u.streak.value = streak
    u.halo.value = G.halation
    u.vig.value = G.vignette
    u.asp.value = W / H
    u.tt.value.set(G.temperature, G.tint)
    u.sat.value = G.saturation
    u.con.value = G.contrast
    u.lift.value = G.lift
    u.grain.value = G.grain
    u.seed.value = seed % 97
    u.ca.value = G.aberration
    u.bow.value = bow
    u.edges.value = f.cam.edges ?? 0
    u.tr.value = f.bg.transparent ? 1 : 0
    u.aux.value = this.rt!.textures[2]
    u.beh.value = this.behOn ? this.behTex : null
    u.hasBeh.value = this.behOn && !f.bg.transparent ? 1 : 0
    if (f.bg.fade && !f.bg.transparent) {
      u.fade.value.set(f.bg.fade.x, 1 - f.bg.fade.y, f.bg.fade.rx, f.bg.fade.ry)
      const fc = (f.bg.fade as any).color as V3 | undefined
      if (fc) u.fadeCol.value.set(fc[0], fc[1], fc[2], 1)
      else u.fadeCol.value.set(0, 0, 0, 0)
      u.fadeSoft.value = f.bg.fade.soft
      u.fadeOn.value = 1
    } else u.fadeOn.value = 0
    gl.setRenderTarget(null)
    gl.clear()
    gl.render(this.fin, quadCam)
  }
  /** Reflections and refractions see screens as light; the main view keeps them in their own untouched layer. */
  private fold = (_r?: any, _s?: any, _c?: any, _g?: any, _m?: any, _gr?: any) => {
    this.foldU.value = this.gl.getRenderTarget() === this.rt ? 0 : 1
  }
  private dist = [1, 1]
  private floor: { mats: THREE.MeshPhysicalMaterial[]; y: number; hide: THREE.Mesh[]; rough: number } | null = null
  /** Planar reflection for polished floors. Roughness is integrated by tilting the mirror a little on every sub-frame. */
  private mirror(f: Frame, W: number, H: number, i: number) {
    const F = this.floor
    if (!F || this.cam.matrixWorld.elements[13] <= F.y) {
      F?.mats.forEach(m => {
        m.userData.u.mk.value = 0
      })
      return
    }
    const w = i < 0 ? W >> 1 : W,
      h = i < 0 ? H >> 1 : H
    if (!this.mir || this.mir.width !== w || this.mir.height !== h) {
      this.mir?.dispose()
      this.mir = new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        samples: i < 0 ? 0 : 2,
      })
    }
    const a = i * 2.39996,
      q = i < 0 ? 0 : Math.sqrt((i * 0.618034 + 0.5) % 1) * F.rough * F.rough * 1.6,
      nx = Math.cos(a) * q,
      nz = Math.sin(a) * q,
      l = Math.hypot(nx, 1, nz),
      N = [nx / l, 1 / l, nz / l],
      c = f.center,
      dd = N[0] * c[0] + N[1] * F.y + N[2] * c[2],
      R = new THREE.Matrix4().set(
        1 - 2 * N[0] * N[0],
        -2 * N[0] * N[1],
        -2 * N[0] * N[2],
        2 * dd * N[0],
        -2 * N[0] * N[1],
        1 - 2 * N[1] * N[1],
        -2 * N[1] * N[2],
        2 * dd * N[1],
        -2 * N[0] * N[2],
        -2 * N[1] * N[2],
        1 - 2 * N[2] * N[2],
        2 * dd * N[2],
        0,
        0,
        0,
        1
      )
    const wm = this.cam.matrixWorld.clone(),
      iv = this.cam.matrixWorldInverse.clone()
    this.cam.matrixWorld.premultiply(R)
    this.cam.matrixWorldInverse.copy(iv).multiply(R.clone().invert())
    this.clipU.value = F.y - 0.004
    F.hide.forEach(m => {
      m.visible = false
    })
    const bv = this.bgMesh.visible,
      bl = this.blobs.filter(m => m.visible)
    this.bgMesh.visible = false
    bl.forEach(m => {
      m.visible = false
    })
    const sides: [THREE.Material, THREE.Side][] = []
    this.scene.traverse(o => {
      const m = (o as THREE.Mesh).material
      if (o.visible && m)
        for (const x of Array.isArray(m) ? m : [m]) {
          if (x.side === THREE.FrontSide) {
            sides.push([x, x.side])
            x.side = THREE.DoubleSide
          }
        }
    })
    this.gl.setRenderTarget(this.mir)
    this.gl.setClearColor(0, 0)
    this.gl.clear()
    F.mats.forEach(m => {
      m.userData.u.mk.value = 0
    })
    this.mirU.value = null
    this.gl.render(this.scene, this.cam)
    for (const [m, z] of sides) m.side = z
    F.hide.forEach(m => {
      m.visible = true
    })
    this.bgMesh.visible = bv
    bl.forEach(m => {
      m.visible = true
    })
    this.clipU.value = -1e9
    this.cam.matrixWorld.copy(wm)
    this.cam.matrixWorldInverse.copy(iv)
    this.mirU.value = this.mir.texture
    this.resU.value.set(W, H)
    this.gl.shadowMap.autoUpdate = false
    F.mats.forEach(m => {
      m.userData.u.mk.value = m.clearcoat
    })
  }
  private place(f: Frame, fEnd?: Frame | null) {
    this.floor = null
    this.glassMeshes = []
    this.environment(f)
    const ex = Math.pow(2, f.exposure),
      pan = this.panels(f),
      endMap = fEnd
        ? new Map(fEnd.scene.instances.map((q, k) => [q.id ? q.id + '|' + q.mesh.pos.length : '#' + k, q.matrix]))
        : null
    this.glows(f)
    const w = f.cam.wire
    let nw = 0
    if (w) {
      this.wrU.p_wrA.value.set(...w.axis, w.front)
      this.wrU.p_wrL.value.set(...w.line, w.soft)
      this.wrU.p_wrF.value.set(...w.fill)
      this.wrU.p_wrG.value.set(...w.lit)
    } else {
      this.wrU.p_wrA.value.set(0, 0, 0, 1e9)
      this.wrU.p_wrG.value.set(0, 0, 0)
    }
    f.scene.instances.forEach((ins, i) => {
      let m = this.pool[i]
      if (!m) {
        m = this.pool[i] = new THREE.Mesh()
        m.matrixAutoUpdate = false
        m.frustumCulled = false
        m.userData.endM = new THREE.Matrix4()
        m.onBeforeRender = () => {
          this.foldU.value = this.gl.getRenderTarget() === this.rt ? 0 : 1
          if (this.hasVelU.value > 0.5) this.endMU.value.copy(m.userData.endM)
        }
        this.scene.add(m)
      }
      m.visible = true
      m.geometry = this.geometry(ins.mesh)
      const cat = !!(ins.flags & 8),
        pn = ins.id ? pan.find(q => q.id === ins.id && q.m !== ins.matrix) : undefined,
        ms = ins.materials.map(q =>
          this.material(q, cat, f.bg, pn && q.kind !== 'thinGlass' && q.kind !== 'glass' ? pn : undefined, !!ins.id)
        )
      if (pn) for (const q of ms) this.setPanel((q as any).userData.u, pn)
      ins.materials.forEach((q, j) => {
        if (q.halo) setHalo(ms[j] as THREE.ShaderMaterial, q.halo, this.scr[q.halo.slot] ?? null)
      })
      if (cat) ms[0].opacity = Math.min(1, f.bg.shadow) / (1 + (ins.materials[0].misc ?? 0) * 0.5) // misc: light that reaches into the shadow
      let hasGlass = false
      for (const q of ms) {
        if ((q as any).userData?.glass) {
          hasGlass = true
          const gu = (q as any).userData.u
          gu.p_spe.value = this.envA!.texture
          gu.p_expo.value = ex
          continue
        }
        const p = q as THREE.MeshPhysicalMaterial
        if (!p.isMeshPhysicalMaterial) continue
        const e = (p.userData.diffuse ? this.envB : this.envA)!.texture
        if (p.envMap !== e) p.envMap = e
        p.envMapRotation.set(0, -this.envRot, 0)
        p.userData.u.spe.value = (ins.id ? this.envA : this.envB)!.texture
        p.userData.u.expo.value = ex
        p.envMapIntensity = ex
      }
      m.material = ms
      const part = !!w && w.front > -1e7 && !!(ins.flags & DRAWN)
      if (w && !part && ins.flags & DRAWN) {
        m.geometry = this.wireGeometry(m.geometry)
        m.material = ins.materials.map(q => this.wire(q))
        hasGlass = false
      }
      if (part) {
        // both are there, cut by the same plane
        let g = this.drawn[nw]
        if (!g) {
          g = this.drawn[nw] = new THREE.Mesh()
          g.matrixAutoUpdate = g.frustumCulled = false
          g.userData.endM = new THREE.Matrix4()
          g.onBeforeRender = () => {
            this.foldU.value = this.gl.getRenderTarget() === this.rt ? 0 : 1
            if (this.hasVelU.value > 0.5) this.endMU.value.copy(g!.userData.endM)
          }
          this.scene.add(g)
        }
        nw++
        g.visible = true
        g.geometry = this.wireGeometry(m.geometry)
        g.material = ins.materials.map(q => this.wire(q))
        g.matrix.fromArray(ins.matrix)
        g.matrixWorldNeedsUpdate = true
        g.userData.endM.fromArray(endMap?.get(ins.id ? ins.id + '|' + ins.mesh.pos.length : '#' + i) ?? ins.matrix)
      }
      m.renderOrder = ins.materials[0].halo ? 5 : 0
      m.castShadow = !cat && !ins.materials.some(q => q.screen?.cutout || q.halo)
      if (hasGlass) this.glassMeshes.push(m)
      m.receiveShadow = true
      m.matrix.fromArray(ins.matrix)
      m.matrixWorldNeedsUpdate = true
      const em = endMap?.get(ins.id ? ins.id + '|' + ins.mesh.pos.length : '#' + i)
      m.userData.endM.fromArray(em ?? ins.matrix)
      if (!ins.id && !cat) {
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere()
        const p = ms[0] as THREE.MeshPhysicalMaterial
        if (m.geometry.boundingSphere!.radius > 60) {
          if ((ins.materials[0].coat ?? 0) >= 0.24 && !this.floor)
            this.floor = { mats: ms as THREE.MeshPhysicalMaterial[], y: 0, hide: [], rough: p.clearcoatRoughness }
        }
      }
    })
    if (this.floor)
      f.scene.instances.forEach((ins, i) => {
        if (
          !ins.id &&
          ins.mesh.pos.length &&
          this.pool[i].geometry.boundingSphere &&
          this.pool[i].geometry.boundingSphere!.radius > 60
        )
          this.floor!.hide.push(this.pool[i])
      })
    for (let i = f.scene.instances.length; i < this.pool.length; i++) this.pool[i].visible = false
    for (let i = nw; i < this.drawn.length; i++) this.drawn[i].visible = false
    this.contacts(f)
  }
  private wrU = {
    p_wrA: { value: new THREE.Vector4(0, 0, 0, 1e9) },
    p_wrL: { value: new THREE.Vector4(0, 0, 0, 1) },
    p_wrF: { value: new THREE.Vector3() },
    p_wrG: { value: new THREE.Vector3() },
  }
  private drawn: THREE.Mesh[] = []
  private wireGeo = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>()
  private wireGeometry(g: THREE.BufferGeometry) {
    let w = this.wireGeo.get(g)
    if (!w) {
      this.wireGeo.set(g, (w = g.toNonIndexed()))
      g.addEventListener('dispose', () => w!.dispose())
    }
    return w
  }
  private wires = new Map<number, THREE.ShaderMaterial>()
  private wire(m: Material) {
    const s = m.screen,
      k = s ? s.slot : -1
    let r = this.wires.get(k)
    if (!r)
      this.wires.set(
        k,
        (r = new THREE.ShaderMaterial({
          uniforms: {
            p_endVP: this.endVPU,
            p_endM: this.endMU,
            p_hasVel: this.hasVelU,
            p_fold: this.foldU,
            ...this.wrU,
            tex: { value: null },
            rect: { value: new THREE.Vector4(0, 0, 0, 0) },
            ctr: { value: new THREE.Vector2() },
          },
          vertexShader: WORLDV.replace(
            'void main(){',
            'out vec3 vB; void main(){ int c=gl_VertexID%3; vB=vec3(c==0,c==1,c==2);'
          ),
          fragmentShader: WIRE,
        }))
      )
    if (s) {
      r.uniforms.tex.value = this.scr[s.slot] ?? null
      r.uniforms.rect.value.set(s.w / 2, s.h / 2, s.r, 1)
      r.uniforms.ctr.value.set(s.cx, s.cy)
    }
    return r
  }
  private glowU = {
    p_sP: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    p_sU: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    p_sV: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    p_sA: { value: null as THREE.Texture | null },
    p_sB: { value: null as THREE.Texture | null },
  }
  /** The two largest lit displays light the scene. */
  private glows(f: Frame) {
    const all = f.scene.instances
        .flatMap(i => {
          const n = i.materials.findIndex(m => m.screen && !m.screen.cutout),
            c = n >= 0 ? i.materials[n].screen! : null,
            k = c ? (c.brightness ?? 1) * (c.glow ?? 0.8) : 0
          if (!c || k < 0.01 || !this.scr[c.slot]) return []
          const M = i.matrix,
            s = Math.hypot(M[0], M[1], M[2])
          return [{ c, k, M, z: this.faceZ(i.mesh, n), area: c.w * c.h * s * s * k }]
        })
        .sort((a, b) => b.area - a.area),
      U = this.glowU
    for (let j = 0; j < 2; j++) {
      const q = all[j]
      if (!q) {
        U.p_sP.value[j].set(0, 0, 0, 0)
        continue
      }
      const { c, M, z } = q,
        x = c.cx ?? 0,
        y = c.cy ?? 0
      U.p_sP.value[j].set(
        M[0] * x + M[4] * y + M[8] * z + M[12],
        M[1] * x + M[5] * y + M[9] * z + M[13],
        M[2] * x + M[6] * y + M[10] * z + M[14],
        q.k
      )
      U.p_sU.value[j].set((M[0] * c.w) / 2, (M[1] * c.w) / 2, (M[2] * c.w) / 2, 0)
      U.p_sV.value[j].set((M[4] * c.h) / 2, (M[5] * c.h) / 2, (M[6] * c.h) / 2, 0)
      U[j ? 'p_sB' : 'p_sA'].value = this.scr[c.slot]
    }
  }
  private zOf = new WeakMap<MeshData, number>()
  /** How far forward the display in slot `n` of a mesh sits. */
  private faceZ(m: MeshData, n: number) {
    let z = this.zOf.get(m)
    if (z === undefined) {
      z = -1e9
      for (let t = 0; t < m.mat.length; t++) if (m.mat[t] === n) z = Math.max(z, m.pos[m.idx[t * 3] * 3 + 2])
      this.zOf.set(m, z)
    }
    return z
  }
  /** Lit screens whose device has other moving parts. */
  private panels(f: Frame): Panel[] {
    const o: Panel[] = []
    for (const i of f.scene.instances) {
      if (
        !i.id ||
        !f.scene.instances.some(q => q.id === i.id && q !== i && q.matrix !== i.matrix && q.mesh.pos.length > 900)
      )
        continue
      const n = i.materials.findIndex(m => m.screen && !m.screen.cutout)
      if (n < 0) continue
      const c = i.materials[n].screen!
      const z = this.faceZ(i.mesh, n)
      o.push({
        id: i.id,
        slot: c.slot,
        m: i.matrix,
        r: [c.w / 2, c.h / 2, c.cx ?? 0, c.cy ?? 0],
        z,
        b: (c.brightness ?? 1) * 0.9,
      })
    }
    return o
  }
  private setPanel(u: any, p: Panel) {
    if (!u?.pi) return
    const M = new THREE.Matrix4().fromArray(p.m),
      c = new THREE.Vector3(p.r[2], p.r[3], p.z).applyMatrix4(M),
      n = new THREE.Vector3(0, 0, 1).transformDirection(M)
    u.pi.value.copy(M).invert()
    u.pr.value.set(...p.r)
    u.pc.value.set(c.x, c.y, c.z, p.z)
    u.pn.value.set(n.x, n.y, n.z, p.b)
    u.pt.value = this.scr[p.slot]
    u.spd.value = this.envB!.texture
    const l = this.lights[0]
    if (l) u.kp.value.set(...l.pos)
    else u.kp.value.set(0, 1e4, 0)
  }
  private shareU = { value: new THREE.Vector2(0.5, 0.2) }
  private blobs: THREE.Mesh[] = []
  /** Soft contact darkening where a device meets the table, which shadow maps alone miss. */
  private contacts(f: Frame) {
    const on = !f.bg.transparent || f.bg.shadow > 0
    f.feet.forEach((q, i) => {
      let m = this.blobs[i]
      if (!m) {
        m = this.blobs[i] = new THREE.Mesh(
          quadGeo,
          new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
            uniforms: { h: { value: new THREE.Vector2() }, s: { value: new THREE.Vector4() } },
            vertexShader:
              'varying vec2 p; varying float vVz; uniform vec2 h; uniform vec4 s; void main(){ p=position.xy*(h+s.z*4.0); vec4 mv=modelViewMatrix*vec4(p.x,0.0,p.y,1.0); vVz=max(0.05,-mv.z); gl_Position=projectionMatrix*mv; }',
            fragmentShader: `varying vec2 p; varying float vVz; uniform vec2 h; uniform vec4 s; ${MRT3} void main(){ vec2 q=abs(p)-h; float d=length(max(q,0.0)); float e=smoothstep(s.z*4.0,s.z*2.0,d); float a=(s.x*exp(-d/s.y)+s.w*exp(-d/s.z))*e; gl_FragColor=vec4(0.0,0.0,0.0,a); pc_flat=vec4(0.0,0.0,0.0,a); pc_aux=vec4(vVz,0.0,0.0,a); }`,
          })
        )
        m.matrixAutoUpdate = false
        m.frustumCulled = false
        m.renderOrder = 1
        this.scene.add(m)
      }
      const M = f.world.get(q.id)!,
        [a, b] = q.box,
        sx = Math.hypot(M[0], M[2]) > 0.3 ? 0 : 8,
        l = Math.hypot(M[sx], M[sx + 2]) || 1,
        ux = M[sx] / l,
        uz = M[sx + 2] / l
      let y0 = 1e9,
        y1 = -1e9,
        u0 = 1e9,
        u1 = -1e9,
        v0 = 1e9,
        v1 = -1e9
      const P = Array.from({ length: 8 }, (_, k) => {
        const x = k & 1 ? b[0] : a[0],
          y = k & 2 ? b[1] : a[1],
          z = k & 4 ? b[2] : a[2]
        return [
          M[0] * x + M[4] * y + M[8] * z + M[12],
          M[1] * x + M[5] * y + M[9] * z + M[13],
          M[2] * x + M[6] * y + M[10] * z + M[14],
        ]
      })
      for (const p of P) {
        y0 = Math.min(y0, p[1])
        y1 = Math.max(y1, p[1])
      }
      for (const p of P) {
        if (p[1] > y0 + 1.6) continue
        const u = p[0] * ux + p[2] * uz,
          v = -p[0] * uz + p[2] * ux
        u0 = Math.min(u0, u)
        u1 = Math.max(u1, u)
        v0 = Math.min(v0, v)
        v1 = Math.max(v1, v)
      }
      const gap = Math.max(0, y0 - f.top),
        H = y1 - y0,
        k =
          Math.exp(-gap / 1.2) *
          (f.bg.transparent || f.scene.instances.some(n => n.flags & 8) ? Math.min(1, f.bg.shadow) : 1),
        U = this.uniforms(m),
        cu = (u0 + u1) / 2,
        cv = (v0 + v1) / 2
      m.visible = on && k > 0.02
      U.h.value.set((u1 - u0) / 2 - 0.12, (v1 - v0) / 2 - 0.12)
      U.s.value.set(0.5 * k, 0.22 + gap * 0.5, Math.min(3, 0.3 + H * 0.16) + gap, 0.26 * k)
      m.matrix.set(ux, 0, -uz, cu * ux - cv * uz, 0, 1, 0, f.top + 0.015, uz, 0, ux, cu * uz + cv * ux, 0, 0, 0, 1)
      m.matrixWorldNeedsUpdate = true
    })
    for (let i = f.feet.length; i < this.blobs.length; i++) this.blobs[i].visible = false
  }
  private uniforms(m: THREE.Mesh) {
    return (m.material as THREE.ShaderMaterial).uniforms
  }
  private camera(c: CameraState, W: number, H: number, i: number, n: number) {
    const R = (b: number) => {
        let f = 1,
          r = 0,
          k = i + 1
        while (k) {
          f /= b
          r += f * (k % b)
          k = (k / b) | 0
        }
        return r
      },
      j = i >= 0 ? [R(2) - 0.5, R(3) - 0.5] : [0, 0],
      a = i * 2.399963,
      q = i >= 0 && n > 5 ? Math.sqrt((i + 0.5) / n) : 0,
      lx = Math.cos(a) * q * c.aperture * c.anamorph,
      ly = Math.sin(a) * q * c.aperture,
      t = Math.tan(c.fovY / 2),
      as = W / H,
      near = Math.max(0.12, c.focus * 0.02),
      far = c.focus * 60 + 3000,
      m = this.cam.matrixWorld
    m.set(
      c.x[0],
      c.y[0],
      -c.z[0],
      c.pos[0] + c.x[0] * lx + c.y[0] * ly,
      c.x[1],
      c.y[1],
      -c.z[1],
      c.pos[1] + c.x[1] * lx + c.y[1] * ly,
      c.x[2],
      c.y[2],
      -c.z[2],
      c.pos[2] + c.x[2] * lx + c.y[2] * ly,
      0,
      0,
      0,
      1
    )
    this.cam.matrix.copy(m)
    this.cam.matrixWorldInverse.copy(m).invert()
    this.cam.matrixWorldAutoUpdate = false
    this.cam.projectionMatrix.set(
      1 / (t * as),
      0,
      c.shift[0] - lx / (c.focus * t * as) - (2 * j[0]) / W,
      0,
      0,
      1 / t,
      c.shift[1] - ly / (c.focus * t) - (2 * j[1]) / H,
      0,
      0,
      0,
      -(far + near) / (far - near),
      (-2 * far * near) / (far - near),
      0,
      0,
      -1,
      0
    )
    this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert()
  }
  dispose() {
    this.gl.dispose()
    this.gl.forceContextLoss()
  }
}
function gobo(l: LightDef, ext: number) {
  const g = l.gobo!,
    n = 512,
    c = new OffscreenCanvas(n, n),
    x = c.getContext('2d')!
  if (g.kind === 4 || g.kind === 7) {
    const f = g.kind === 4 ? leaves : caustic,
      d = new Float32Array(n * n * 4),
      cr = Math.cos(g.rotation),
      sr = Math.sin(g.rotation)
    for (let j = 0, k = 0; j < n; j++)
      for (let i = 0; i < n; i++, k += 4) {
        const u = (((i + 0.5) / n) * 2 - 1) * ext,
          v = (((j + 0.5) / n) * 2 - 1) * ext
        d[k] = d[k + 1] = d[k + 2] = f(u * cr - v * sr, u * sr + v * cr, g.seed)
        d[k + 3] = 1
      }
    const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.FloatType)
    t.minFilter = t.magFilter = THREE.LinearFilter
    t.needsUpdate = true
    return t
  }
  x.fillStyle = '#000'
  x.fillRect(0, 0, n, n)
  x.translate(n / 2, n / 2)
  x.scale(n / 2 / ext, -n / 2 / ext)
  x.rotate(-g.rotation)
  x.fillStyle = '#fff'
  const s = g.seed
  if (g.kind === 1)
    for (let i = -1; i < 1; i++) for (let j = 0; j < 3; j++) x.fillRect(i + 0.045, -1.5 + j + 0.045, 0.91, 0.91)
  else if (g.kind === 2) for (let i = -20; i < 20; i++) x.fillRect(-ext * 2, i * 0.4 + 0.24 - 0.2, ext * 4, 0.16)
  else if (g.kind === 5) x.fillRect(-0.16, -9, 0.32, 18)
  else if (g.kind === 6) {
    x.beginPath()
    x.arc(0, 0, 0.707, 0, 7)
    x.fill()
  } else {
    x.fillRect(-ext * 2, -ext * 2, ext * 4, ext * 4)
    x.fillStyle = '#000'
    if (g.kind === 3)
      for (let f = 0; f < 3; f++) {
        const ox = -1.5 + f * 0.9,
          oy = -1.1 + 0.5 * Math.sin(f * 2.3 + s),
          sa = 0.5 + f * 0.42 + 0.15 * Math.sin(s * 1.7 + f),
          dx = Math.cos(sa),
          dy = Math.sin(sa)
        x.lineWidth = 0.036
        x.strokeStyle = '#000'
        x.beginPath()
        x.moveTo(ox, oy)
        x.lineTo(ox + dx * 2.3, oy + dy * 2.3)
        x.stroke()
        for (let k = 2; k < 18; k++)
          for (const e of [-1, 1]) {
            const t = k * 0.13,
              ln = 0.78 * Math.sqrt(Math.max(0, Math.sin(Math.min(1, t / 2.4) * Math.PI))),
              a = sa + e * 0.72,
              bx = ox + dx * t,
              by = oy + dy * t
            x.beginPath()
            x.moveTo(bx, by)
            x.quadraticCurveTo(
              bx + (Math.cos(a) * ln) / 2 - Math.sin(a) * 0.06,
              by + (Math.sin(a) * ln) / 2 + Math.cos(a) * 0.06,
              bx + Math.cos(a) * ln,
              by + Math.sin(a) * ln
            )
            x.quadraticCurveTo(
              bx + (Math.cos(a) * ln) / 2 + Math.sin(a) * 0.06,
              by + (Math.sin(a) * ln) / 2 - Math.cos(a) * 0.06,
              bx,
              by
            )
            x.fill()
          }
      }
  }
  const t = new THREE.CanvasTexture(c as any)
  t.minFilter = THREE.LinearFilter
  t.generateMipmaps = false
  return t
}
const hex = (v: V3) =>
  `rgb(${v.map(q => Math.round((q <= 0.0031308 ? q * 12.92 : 1.055 * q ** (1 / 2.4) - 0.055) * 255)).join()})`
export function paintBackdrop(
  g: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  W: number,
  H: number,
  b: Backdrop,
  img: CanvasImageSource | null
) {
  const c = b.colors.map(hex)
  g.globalAlpha = 1
  g.fillStyle = c[0]
  g.fillRect(0, 0, W, H)
  if (b.kind === 'linear') {
    const a = ((b.angle ?? 0) * Math.PI) / 180,
      dx = Math.sin(a),
      dy = -Math.cos(a),
      e = (Math.abs(dx) * W + Math.abs(dy) * H) / 2,
      q = g.createLinearGradient(W / 2 - dx * e, H / 2 - dy * e, W / 2 + dx * e, H / 2 + dy * e)
    q.addColorStop(0, c[0])
    q.addColorStop(1, c[1] ?? c[0])
    g.fillStyle = q
    g.fillRect(0, 0, W, H)
  } else if (b.kind === 'radial') {
    const [x, y] = b.center ?? [0.5, 0.5],
      q = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, Math.max(0.05, b.spread ?? 0.8) * H)
    q.addColorStop(0, c[0])
    q.addColorStop(1, c[1] ?? c[0])
    g.fillStyle = q
    g.fillRect(0, 0, W, H)
  } else if (b.kind === 'mesh')
    [
      [0.12, 0.15],
      [0.88, 0.22],
      [0.2, 0.9],
      [0.85, 0.82],
    ].forEach(([x, y], i) => {
      const q = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, Math.max(W, H) * 0.75)
      q.addColorStop(0, c[i] ?? c[0])
      q.addColorStop(1, (c[i] ?? c[0]).replace('rgb', 'rgba').replace(')', ',0)'))
      g.fillStyle = q
      g.fillRect(0, 0, W, H)
    })
  else if (b.kind === 'image' && img) {
    const iw = (img as any).width,
      ih = (img as any).height,
      s = Math.max(W / iw, H / ih)
    if (b.blur) g.filter = `blur(${(2 ** b.blur * W) / 1920}px)`
    g.drawImage(img, (W - iw * s) / 2, (H - ih * s) / 2, iw * s, ih * s)
    g.filter = 'none'
  }
}
