/**
 * Wallpapers, drawn by a shader at whatever size is asked for, in any four colours. They stand behind the scene or on a
 * laptop's desktop. Time comes in as a number, so any frame can be drawn in any order.
 */
export interface Paper {
  style: string
  c: [string, string, string, string]
  /** how much is going on, 0 to 1 */ detail: number
  zoom: number
  angle: number
  ox: number
  oy: number
  grain: number
  /** seconds, already multiplied by the speed */ t: number
}
export const STYLES = ['silk', 'ribs', 'aurora', 'dunes', 'horizon', 'petals', 'haze', 'relief'] as const
export interface PaperDef {
  id: string
  name: string
  note: string
  style: (typeof STYLES)[number]
  c: [string, string, string, string]
  detail?: number
  zoom?: number
  angle?: number
  grain?: number
}
export const PAPERS: PaperDef[] = [
  {
    id: 'silk',
    name: 'Blue silk',
    note: 'Deep folds of blue',
    style: 'silk',
    c: ['#07164a', '#1f52d8', '#7db4ff', '#eef6ff'],
    detail: 0.4,
  },
  {
    id: 'rose',
    name: 'Rose silk',
    note: 'Warm folds, wine to peach',
    style: 'silk',
    c: ['#3b0d2e', '#c03a63', '#f59a84', '#ffe8d9'],
    detail: 0.25,
    angle: 35,
  },
  {
    id: 'ink',
    name: 'Ink',
    note: 'Black cloth, for dark stages',
    style: 'silk',
    c: ['#040507', '#12141a', '#2c303b', '#7d8698'],
    detail: 0.5,
    angle: -20,
  },
  {
    id: 'ribs',
    name: 'Ribbed glass',
    note: 'A sunset through fluted glass',
    style: 'ribs',
    c: ['#1c1450', '#8a35c9', '#ff6b45', '#ffd08a'],
    detail: 0.4,
  },
  {
    id: 'mint',
    name: 'Ribbed mint',
    note: 'Pale and quiet, fluted glass',
    style: 'ribs',
    c: ['#f4faf3', '#b7e6d3', '#5fb6c4', '#f6e7c1'],
    detail: 0.7,
  },
  {
    id: 'aurora',
    name: 'Aurora',
    note: 'Green and violet curtains at night',
    style: 'aurora',
    c: ['#040817', '#19d39b', '#4b6bff', '#b04cff'],
    detail: 0.5,
  },
  {
    id: 'dunes',
    name: 'Dunes',
    note: 'Sand ridges in low sun',
    style: 'dunes',
    c: ['#fbe3c6', '#f0a872', '#cf6a45', '#5d2230'],
    detail: 0.45,
  },
  {
    id: 'night',
    name: 'Night dunes',
    note: 'The same ridges under a moon',
    style: 'dunes',
    c: ['#9db7e8', '#4f6fc0', '#253a86', '#0a1233'],
    detail: 0.6,
  },
  {
    id: 'horizon',
    name: 'Horizon',
    note: 'A planet with the sun behind it',
    style: 'horizon',
    c: ['#02040b', '#2f6dff', '#9cc8ff', '#5a2bd6'],
    detail: 0.4,
  },
  {
    id: 'petals',
    name: 'Petals',
    note: 'Overlapping leaves of colour',
    style: 'petals',
    c: ['#2a0f6b', '#7b3df0', '#ff7ab8', '#ffe0c7'],
    detail: 0.5,
  },
  {
    id: 'haze',
    name: 'Peach haze',
    note: 'Soft colour with film grain',
    style: 'haze',
    c: ['#ffe2cc', '#ff9f7a', '#f7c5d8', '#8fb3ff'],
    detail: 0.4,
    grain: 0.35,
  },
  {
    id: 'relief',
    name: 'Paper relief',
    note: 'Cut sheets stacked up, soft shadows',
    style: 'relief',
    c: ['#0f3d3a', '#2f7d6b', '#9fceae', '#f3ecd6'],
    detail: 0.45,
  },
]
export const paperDef = (id?: string) => PAPERS.find(p => p.id === id)
export const paperOf = (p: PaperDef, t = 0): Paper => ({
  style: p.style,
  c: p.c,
  detail: p.detail ?? 0.5,
  zoom: p.zoom ?? 1,
  angle: p.angle ?? 0,
  ox: 0,
  oy: 0,
  grain: p.grain ?? 0.06,
  t,
})

const HEAD = /* glsl */ `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform vec2 res, off; uniform vec3 c0, c1, c2, c3; uniform float T, D, G, Z, A;
#define PI 3.14159265
vec3 lin(vec3 c){ return mix(c/12.92, pow((c+0.055)/1.055, vec3(2.4)), step(0.04045, c)); }
vec3 enc(vec3 c){ c=clamp(c,0.0,1.0); return mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4))-0.055, step(0.0031308, c)); }
// colours are mixed in a space where halfway looks halfway
vec3 lab(vec3 s){ vec3 c=lin(s); return pow(max(mat3(0.4122,0.2119,0.0883, 0.5363,0.6807,0.2817, 0.0514,0.1074,0.6300)*c, vec3(0.0)), vec3(1.0/3.0)); }
vec3 rgb(vec3 l){ l=l*l*l; return mat3(4.0767,-1.2685,-0.0042, -3.3077,2.6097,-0.7034, 0.2310,-0.3413,1.7076)*l; }
vec3 L0,L1,L2,L3;
vec3 ramp(float t){ t=clamp(t,0.0,1.0)*3.0; vec3 a=mix(L0,L1,smoothstep(0.0,1.0,t)); a=mix(a,L2,smoothstep(1.0,2.0,t)); return mix(a,L3,smoothstep(2.0,3.0,t)); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float gn(vec2 p){ vec2 i=floor(p), f=p-i, u=f*f*f*(f*(f*6.0-15.0)+10.0);
  float a=dot(h22(i)*2.0-1.0,f), b=dot(h22(i+vec2(1,0))*2.0-1.0,f-vec2(1,0)), c=dot(h22(i+vec2(0,1))*2.0-1.0,f-vec2(0,1)), d=dot(h22(i+1.0)*2.0-1.0,f-1.0);
  return mix(mix(a,b,u.x),mix(c,d,u.x),u.y); }
float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<4;i++){ s+=a*gn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=0.5; } return s; }
vec3 field(vec2 p){ // four soft pools of colour that drift past each other
  vec2 w=p+0.16*vec2(sin(p.y*3.1+T*0.31+1.3),cos(p.x*2.7-T*0.27));
  vec2 q0=vec2(-0.62,0.34)+0.10*vec2(sin(T*0.23),cos(T*0.19)), q1=vec2(0.55,0.30)+0.12*vec2(cos(T*0.17),sin(T*0.29)), q2=vec2(-0.35,-0.36)+0.12*vec2(sin(T*0.21+2.0),cos(T*0.26)), q3=vec2(0.66,-0.34)+0.10*vec2(cos(T*0.24+1.0),sin(T*0.2));
  float a=1.0/(pow(distance(w,q0),2.4)+0.03), b=1.0/(pow(distance(w,q1),2.4)+0.03), c=1.0/(pow(distance(w,q2),2.4)+0.03), d=1.0/(pow(distance(w,q3),2.4)+0.03);
  return (L0*a+L1*b+L2*c+L3*d)/(a+b+c+d); }
`
const FOOT = /* glsl */ `
void main(){
  L0=lab(c0); L1=lab(c1); L2=lab(c2); L3=lab(c3);
  vec2 p=(v-0.5)*vec2(res.x/res.y,1.0); p-=off*vec2(res.x/res.y,1.0);
  float s=sin(A), c=cos(A); p=mat2(c,-s,s,c)*p/Z;
  vec3 k=enc(paper(p));
  vec2 g=floor(v*res*min(1.0,1400.0/res.y));
  float n=h21(g+17.0)+h21(g+91.0)-1.0, l=dot(k,vec3(0.3,0.59,0.11));
  k+=n*G*0.22*(0.35+1.3*l*(1.0-l)*2.0);
  k+=(h21(gl_FragCoord.xy)-0.5)/255.0;
  o=vec4(k,1.0);
}`
export const SHADERS: Record<string, string> = {
  silk: /* glsl */ `
float cloth(vec2 p){ p*=mix(1.1,2.6,D); p+=vec2(T*0.03,0.0); // a few long waves bend each other, then the cloth creases along them
  float a=sin(p.x*0.9+p.y*1.7+0.9*sin(p.x*1.3-p.y*0.6+T*0.17)+1.1), b=sin(p.x*1.9-p.y*1.1+1.5*a+T*0.13+2.0), c=sin(p.x*2.3+p.y*2.9+2.1*b+0.8*a-T*0.11), d=sin(p.x*4.1-p.y*2.2+2.4*c+1.3*b);
  return 0.5+0.5*(0.46*a+0.30*b+0.17*c+0.07*d); }
vec3 paper(vec2 p){ float e=0.003, h=cloth(p), hx=cloth(p+vec2(e,0.0)), hy=cloth(p+vec2(0.0,e));
  vec3 n=normalize(vec3(-(hx-h)/e*0.52,-(hy-h)/e*0.52,1.0)), l=normalize(vec3(-0.55,0.65,0.55)), hv=normalize(l+vec3(0,0,1)), l2=normalize(vec3(0.8,-0.3,0.4));
  float d=max(dot(n,l),0.0), s=pow(max(dot(n,hv),0.0),22.0), s2=pow(max(dot(n,normalize(l2+vec3(0,0,1))),0.0),14.0);
  vec3 c=rgb(ramp(0.06+h*0.5+0.42*d-0.12)); c*=0.16+1.05*d; c+=rgb(L3)*s*0.22+rgb(L2)*s2*0.10; return c; }`,
  ribs: /* glsl */ `
vec3 paper(vec2 p){ float n=mix(9.0,30.0,D), x=p.x*n, f=fract(x)-0.5, w=fwidth(x);
  float b=f*2.0, bend=b*(0.35+0.65*b*b);
  vec2 q=vec2(p.x-bend*0.16*(1.0+6.0/n), p.y+0.02*b*b);
  vec3 c=rgb(field(q*1.15)); // the cylinder's own light: a bright shoulder, a dark seam
  float sh=smoothstep(0.5,0.5-0.16,abs(f)); c*=mix(0.72,1.0,sh); c*=1.0+0.16*(0.5-abs(f+0.18)); c+=0.10*pow(max(1.0-abs(f+0.30)*9.0,0.0),2.0)*(0.25+c);
  c*=1.0-0.18*smoothstep(0.5-w*1.5,0.5,abs(f)); return c; }`,
  aurora: /* glsl */ `
vec3 paper(vec2 p){ vec3 c=rgb(L0)*(1.25-0.9*clamp(p.y+0.5,0.0,1.0)); c+=rgb(L2)*0.05*exp(-max(p.y+0.5,0.0)*3.0);
  for(int i=0;i<3;i++){ float k=float(i), x=p.x+k*0.37;
    float y=-0.20+k*0.14+0.13*sin(x*1.9+k*2.1+T*0.16)+0.06*sin(x*4.3-T*0.13+k), d=p.y-y;
    float sx=x+0.10*sin(d*3.0+k), r=0.5+0.75*gn(vec2(sx*mix(5.0,13.0,D)+k*9.0,T*0.12+k)), q=0.5+0.6*gn(vec2(sx*mix(18.0,46.0,D),T*0.2+k*3.0));
    float tall=mix(2.6,5.2,k*0.5)*(1.25-0.5*r), g=smoothstep(-0.035,0.03,d)*exp(-max(d,0.0)*tall)*(0.28+0.9*r*r+0.3*q*r);
    vec3 a=mix(mix(L1,L2,smoothstep(0.02,0.28,d)),L3,smoothstep(0.18,0.55,d)); c+=rgb(a)*g*(0.95-0.22*k); }
  return c/(1.0+0.25*c); }`,
  dunes: /* glsl */ `
float ridge(float x,float k){ float q=x*(1.0+0.16*k)+k*3.7; float a=sin(q*1.25+T*0.05*(k+1.0)), b=sin(q*2.7+k); return 0.62*(1.0-abs(a))*(1.0-abs(a))+0.24*b*0.5+0.14*gn(vec2(q*2.2,k)); }
vec3 paper(vec2 p){ float sun=length(p-vec2(0.34,0.27)); vec3 c=rgb(mix(L0,L1,smoothstep(0.5,-0.15,p.y)*0.75)); c+=rgb(L0)*0.35*exp(-sun*5.0);
  float n=floor(mix(4.0,8.0,D)+0.5), w=fwidth(p.y)*1.2;
  for(int i=0;i<8;i++){ float k=float(i); if(k>=n) break; float u=(k+1.0)/n;
    float y=mix(0.16,-0.50,pow(u,0.86))+mix(0.10,0.26,u)*ridge(p.x,k), d=y-p.y, e=0.01, X=p.x-d*(0.55+0.35*sin(k*2.0))-0.05*sin(d*16.0+k), sl=(ridge(X+e,k)-ridge(X-e,k))/(2.0*e);
    float face=smoothstep(-0.35,0.35,sl), deep=smoothstep(0.0,mix(0.16,0.42,u),d), rip=0.5+0.5*sin((p.y*mix(150.0,90.0,u)+sin(p.x*9.0+k)*2.0+ridge(p.x,k)*22.0));
    vec3 a=mix(mix(L1,L2,u),L3,clamp(u*0.55+face*0.42*mix(0.5,1.0,u)+deep*0.28-0.12,0.0,1.0));
    a=mix(a,mix(L0,L1,0.5),0.55*(1.0-u)*(1.0-u)); vec3 s=rgb(a); s*=1.0+0.045*(rip-0.5)*u*(1.0-face); s+=rgb(L0)*0.16*exp(-max(d,0.0)*60.0)*(1.0-face);
    c=mix(c,s,smoothstep(-w,w,d)); }
  return c; }`,
  horizon: /* glsl */ `
vec3 paper(vec2 p){ float R=mix(1.1,2.6,D); vec2 m=vec2(0.0,-R-0.02), q=p-m; float d=length(q)-R, a=atan(q.x,q.y), w=fwidth(d);
  float arc=exp(-a*a*R*R*mix(3.4,1.5,D)*0.5), far=exp(-a*a*R*R*0.35);
  vec3 c=rgb(L0); float u=max(d,0.0);
  c+=rgb(L3)*0.55*exp(-u*2.6)*far+rgb(L1)*0.95*exp(-u*7.0)*arc+rgb(L2)*0.9*exp(-u*24.0)*arc;
  vec3 in_=rgb(L0)*0.5+rgb(L1)*0.34*exp(d*13.0)*arc+rgb(L3)*0.10*exp(d*4.0)*far; in_*=1.0+0.35*fbm(vec2(a*R*5.0,d*9.0)+T*0.02);
  c=mix(in_,c,smoothstep(-w,w,d)); c+=(rgb(L2)*0.5+0.6)*exp(-abs(d)*190.0)*arc; c+=(rgb(L2)*0.6+0.25)*exp(-abs(d)*34.0)*arc*arc*0.55;
  return c/(1.0+0.12*c); }`,
  petals: /* glsl */ `
vec3 paper(vec2 p){ vec3 c=rgb(mix(L0,L1,smoothstep(-0.6,0.9,p.x*0.6-p.y))); float n=floor(mix(5.0,10.0,D)+0.5); vec2 m=vec2(-0.30,-0.78);
  for(int i=0;i<10;i++){ float k=float(i); if(k>=n) break; float u=k/(n-1.0), a=mix(1.25,-1.15,u)+0.05*sin(T*0.3+k*0.9), s=sin(a), co=cos(a);
    vec2 q=mat2(co,s,-s,co)*(p-m); q.y-=0.74; vec2 r=vec2(0.30+0.05*sin(k*1.7),0.78); float f=length(q/r), d=(f-1.0)*min(r.x,r.y), w=fwidth(d)*1.1;
    c*=1.0-0.42*exp(-max(d,0.0)*13.0)*smoothstep(-0.01,0.0,d);
    float side=q.x/r.x, lit=smoothstep(-1.0,1.0,side), rim=exp(d*26.0), up=smoothstep(-0.9,1.0,q.y/r.y);
    vec3 b=rgb(ramp(u*0.72+0.26*up)); b*=0.52+0.62*lit; b+=rgb(L3)*(0.34*rim*lit+0.05*up); c=mix(c,b,smoothstep(w,-w,d)*0.96); }
  return c; }`,
  haze: /* glsl */ `
vec3 paper(vec2 p){ float k=mix(0.6,2.0,D); vec2 w=vec2(fbm(p*k+T*0.06),fbm(p*k+9.0-T*0.05)); w=vec2(fbm(p*k+w*1.8+3.0),fbm(p*k+w*1.8+21.0)); return rgb(field(p*0.95+w*0.85)); }`,
  relief: /* glsl */ `
float land(vec2 p){ float k=mix(0.75,1.7,D); return clamp(0.5+0.92*gn(p*k+vec2(T*0.03,3.1))+0.30*gn(p*k*2.1+8.0),0.0,0.999); }
vec3 paper(vec2 p){ const float N=7.0; float h=land(p)*N, l=floor(h), w=fwidth(h), sh=0.0; vec2 dir=normalize(vec2(-0.55,0.83));
  for(int i=1;i<13;i++){ float s=float(i)/12.0; float g=floor(land(p+dir*s*0.075)*N)-l; sh+=step(0.5,g)*(1.0-s*0.75); }
  float e=h-l, aa=smoothstep(0.0,w*1.3,e); vec3 a=rgb(ramp(l/(N-1.0))), b=rgb(ramp(max(l-1.0,0.0)/(N-1.0))); a*=1.0-0.52*clamp(sh/6.0,0.0,1.0);
  a+=rgb(L3)*0.10*exp(-e/max(w*2.2,0.02))*step(0.5,l); a*=0.97+0.06*gn(p*90.0)+0.03*gn(p*260.0); return mix(b,a,l<0.5?1.0:aa); }`,
}
export const paperShader = (style: string) => HEAD + (SHADERS[style] ?? SHADERS.haze) + FOOT
