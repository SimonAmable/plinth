/**
 * Effects on a display: a press that travels as a wave, a panel of liquid glass, and the picture melting into light.
 * They are drawn into the picture itself, so both renderers, every reflection and all the light the display casts agree.
 */
import type { ScreenItem } from './doc'
import type { Ripple, V3 } from '../engine/types'
const VS =
  '#version 300 es\nin vec2 p; out vec2 v; uniform float flip; void main(){ v=vec2(p.x*0.5+0.5,0.5-p.y*0.5); gl_Position=vec4(p.x,p.y*flip,0.0,1.0); }'
/** Three small programs, each reading what the one before it drew. Only the ones in use run. */
const HEAD = /* glsl */ `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D t; uniform vec2 hs,up;
float rr(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r; }
vec2 uv(vec2 q){ return clamp(vec2(q.x,-q.y)/(2.0*hs)+0.5,0.001,0.999); }
vec3 px(vec2 q){ return textureLod(t,uv(q),0.0).rgb; }
vec3 vivid(vec3 c,float k){ return clamp(mix(vec3(dot(c,vec3(0.2126,0.7152,0.0722))),c,1.0+k),0.0,1.0); }
// soft copy of the picture: taps on a spiral, each from a smaller copy, averaged as light
vec3 blur(vec2 q,float r){ float d=r/(2.0*hs.x)*float(textureSize(t,0).x),l=max(log2(max(d*0.42,1.0)),0.0); vec3 s=vec3(0.0); float n=0.0;
  for(int i=0;i<24;i++){ float f=(float(i)+0.5)/24.0,a=float(i)*2.39996,k=exp(-2.2*f); vec3 c=textureLod(t,uv(q+vec2(cos(a),sin(a))*sqrt(f)*r),l).rgb; s+=c*c*k; n+=k; } return sqrt(s/n); }
`
const MELT =
  HEAD +
  /* glsl */ `uniform vec4 g0,m0;
void main(){ vec2 q=vec2(v.x-0.5,0.5-v.y)*2.0*hs; vec3 c=px(q); float m=g0.z,s=mix(0.12,1.0,m0.x)*min(hs.x,hs.y),T=g0.w; vec2 p=q/s;
  vec2 f=vec2(sin(p.y*1.3+T)+0.6*sin(p.y*2.3-p.x*0.9-T*1.3+1.7),cos(p.x*1.1-T*0.8)+0.6*sin(p.x*2.1+p.y*1.2+T*1.1+4.2))*s*0.42*m0.w*m;
  vec3 g=vivid(blur(q+f,s*sqrt(m)),m0.y*1.3); g=mix(g,1.0-(1.0-g)*(1.0-g*0.35),m0.y);
  vec3 r=mix(c,g,smoothstep(0.0,0.6,m)); if(m0.z>0.0){ vec3 d=abs(c-blur(q,min(hs.x,hs.y)*0.22)); r=mix(r,c,m0.z*smoothstep(0.13,0.34,max(d.r,max(d.g,d.b)))); } o=vec4(clamp(r,0.0,1.0),1.0); }`
const PANE =
  HEAD +
  /* glsl */ `uniform vec4 pb,p0,p1; uniform vec3 pc;
float sp(vec2 p){ return rr(p-pb.xy,pb.zw,min(pb.z,pb.w)*p0.x); }
void main(){ vec2 q=vec2(v.x-0.5,0.5-v.y)*2.0*hs; vec3 b=px(q); float A=p1.w,D=sp(q),m=min(pb.z,pb.w),aa=2.0*hs.x/float(textureSize(t,0).x);
  if(D>-aa){ float s=sp(q+up*m*0.16); b*=1.0-A*0.2*exp(-max(s,0.0)/(m*0.28))*smoothstep(0.0,aa,D); }
  if(D>aa){ o=vec4(b,1.0); return; }
  float e=0.01; vec2 n=vec2(sp(q+vec2(e,0))-D,sp(q+vec2(0,e))-D)/e; n/=max(length(n),1e-3);
  // a slab with a rounded rim: the slope of the rim bends the view by Snell's law
  float B=m*0.62,x=clamp(-D/B,0.001,1.0),y=1.0-x,h=pow(1.0-y*y*y*y,0.25),sl=min(y*y*y/max(h*h*h,1e-3),6.0),ti=atan(sl),dv=tan(ti-asin(sin(ti)/1.5));
  vec2 c0=pb.xy+(q-pb.xy)*(1.0-p0.z*0.72),dn=n*dv*B*(h+0.4)*p0.y*A*1.15; float R=p0.w*p0.w*m*0.9+p0.w*0.03,l=max(log2(max(R/(2.0*hs.x)*float(textureSize(t,0).x)*0.42,1.0)),0.0);
  // each colour bends by its own amount; frost spreads them
  vec3 k=vec3(1.0)+vec3(1.0,0.0,-1.0)*p1.y*0.3,c=vec3(0.0); float w=0.0; int N=R>0.004?24:1;
  for(int i=0;i<24;i++){ if(i>=N) break; float f=(float(i)+0.5)/24.0,a=float(i)*2.39996,g=exp(-2.2*f); vec2 j=c0+(N>1?vec2(cos(a),sin(a))*sqrt(f)*R:vec2(0.0));
    vec3 z=vec3(textureLod(t,uv(j-dn*k.r),l).r,textureLod(t,uv(j-dn*k.g),l).g,textureLod(t,uv(j-dn*k.b),l).b); c+=z*z*g; w+=g; } c=sqrt(c/w);
  c=mix(vivid(c,0.12),pc,p1.x);
  vec2 L=normalize(up*0.86+vec2(-up.y,up.x)*0.5); float a=dot(n,L),f=pow(abs(a),1.6),w0=clamp(m*0.035,0.012,0.045),rim=exp(-pow((-D-w0*0.7)/w0,2.0));
  c*=1.0-0.2*p1.z*exp(-pow((-D-w0*3.0)/(w0*2.4),2.0))*(1.0-f); c+=(0.1*exp(D/(B*0.5))*(0.35+f)+0.035*clamp(dot(q-pb.xy,up)/m,-1.0,1.0))*p1.z;
  c=1.0-(1.0-clamp(c,0.0,1.0))*(1.0-clamp(rim*(0.2+0.8*f)*(a>0.0?1.0:0.75)*p1.z,0.0,1.0)); o=vec4(mix(b,c,A*smoothstep(aa,-aa,D)),1.0); }`
const WAVE =
  HEAD +
  /* glsl */ `uniform vec4 box,w,g0;
float sd(vec2 p){ vec2 b=max(box.zw,vec2(0.01)); return rr(p-box.xy,b,min(b.x,b.y)*0.6); }
void main(){ vec2 q=vec2(v.x-0.5,0.5-v.y)*2.0*hs; float a=w.z,e=0.02,D=sd(q),W=max(w.y,0.01),G=g0.x; vec2 n=vec2(sd(q+vec2(e,0))-D,sd(q+vec2(0,e))-D)/e; n/=max(length(n),1e-3);
  float out1=smoothstep(-0.06,0.3,D),k=0.0,sh=0.0,cr=0.0; vec3 L=vec3(0.0),sc=vec3(0.0); vec2 Ld=normalize(up*0.8+vec2(-up.y,up.x)*0.6);
  for(int i=0;i<4;i++){ float j=float(i),F=w.x-j*W*2.3,g=clamp(g0.y-j,0.0,1.0)*pow(0.66,j)*(i>0?smoothstep(0.0,W*1.5,F):1.0); if(g<=0.0) continue; float x=(D-F)/W,b=exp(-x*x);
    k+=g*a*W*1.15*x*b*out1*(1.0-0.34*G); sh-=g*2.0*x*b*out1*dot(n,Ld); cr+=g*b*out1; sc+=g*b*out1*cos(6.2832*(x*0.42+vec3(0.0,0.33,0.67)));
    vec3 fi=exp(-pow((vec3(x)-vec3(0.34,0.02,-0.3))/vec3(0.74,0.46,0.6),vec3(2.0)))*out1; // red leads, blue trails
    L+=g*(fi*vec3(0.96,0.84,0.8)+vec3(0.34,0.05,0.85)*exp(-pow((x+1.55)/0.6,2.0))*0.6*out1+vec3(1.0,0.42,0.12)*exp(-pow((x-1.45)/0.5,2.0))*0.4*out1); }
  // the edge of the pressed box bulges like a lens
  k+=a*0.05*exp(-pow((D+0.06)/0.1,2.0)); float s1=0.12-0.03*G;
  vec3 c=vec3(px(q-n*k*(1.0+s1)).r,px(q-n*k).g,px(q-n*k*(1.0-s1)).b);
  float be=D>0.0?smoothstep(w.x,w.x*0.15,D)*out1:0.0; c*=1.0-a*vec3(0.1,0.46,0.4)*be*(1.0-0.94*G); // the hollow behind the front
  if(G>0.0){ float q1=a*G; c*=1.0-q1*(0.015*cr+0.07*max(-sh,0.0)); c*=1.0+q1*0.035*sc; c=1.0-(1.0-clamp(c,0.0,1.0))*(1.0-clamp(q1*0.75*pow(max(sh,0.0),1.5),0.0,1.0)); }
  float s=sin(w.x*3.1+n.y*1.3+n.x*0.7)*0.5+0.5; vec3 rim=mix(vec3(0.56,0.36,1.0),vec3(1.0,0.74,0.36),s);
  L+=rim*(D<0.0?0.72*exp(-pow(-D/0.17,1.4)):0.0)+vec3(1.0,0.86,0.95)*0.4*exp(-pow(D/0.022,2.0));
  c=1.0-(1.0-c)*(1.0-clamp(L*a*w.w,0.0,1.0)); o=vec4(c,1.0); }`
/** Everything the pass needs, lengths in centimetres from the middle of the display, y up. */
export interface ScreenFx {
  hw: number
  hh: number
  wave: Ripple
  light: number
  glass: number
  rings: number
  melt: [amount: number, size: number, vivid: number, keep: number, flow: number, phase: number]
  pane: [x: number, y: number, hw: number, hh: number]
  paneLook: [round: number, bend: number, zoom: number, frost: number]
  paneLook2: [tint: number, split: number, shine: number, amount: number]
  paneColor: V3
  up: [number, number]
}
/** A box given in shares from the top left as people see it, in the display's own upright axes. A phone on its side has its left edge at the bottom. */
export const place = (x: number, y: number, w: number, h: number, W: number, H: number, land = false) =>
  land
    ? { x: (0.5 - y) * W, y: (0.5 - x) * H, hw: (h * W) / 2, hh: (w * H) / 2 }
    : { x: (x - 0.5) * W, y: (0.5 - y) * H, hw: (w * W) / 2, hh: (h * H) / 2 }
/** The press on a display. */
export const rippleOf = (it: ScreenItem, w: number, h: number, land = false): Ripple => ({
  ...place(it.touchX ?? 0.5, it.touchY ?? 0.5, it.touchW ?? 0, it.touchH ?? 0, w, h, land),
  front: (it.wave ?? 0) * h,
  width: (it.waveWidth ?? 0.1) * Math.min(w, h),
  amp: Math.min(1.5, Math.max(0, it.touch ?? 0)),
})
const hex = (s: string): V3 => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16) / 255 || 0) as V3
/** What to draw on a display at time t, or null when nothing is on. */
export function screenFxOf(it: ScreenItem, w: number, h: number, t: number, land = false): ScreenFx | null {
  const melt = it.melt ?? 0,
    pane = it.pane ?? 0
  if ((it.touch ?? 0) < 0.002 && melt < 0.002 && pane < 0.002) return null
  const b = place(it.paneX ?? 0.5, it.paneY ?? 0.5, it.paneW ?? 0.8, it.paneH ?? 0.14, w, h, land),
    flow = it.meltFlow ?? 0.3
  return {
    hw: w / 2,
    hh: h / 2,
    wave: rippleOf(it, w, h, land),
    light: it.touchLight ?? 1,
    glass: it.waveGlass ?? 0,
    rings: it.waveRings ?? 1,
    melt: [
      melt,
      it.meltSize ?? 0.5,
      it.meltVivid ?? 0.4,
      it.meltKeep ?? 0,
      flow,
      melt > 0.002 && flow > 0 ? t * 0.9 : 0,
    ],
    pane: [b.x, b.y, Math.max(0.05, b.hw), Math.max(0.05, b.hh)],
    paneLook: [it.paneRound ?? 1, it.paneBend ?? 0.7, it.paneZoom ?? 0.05, it.paneFrost ?? 0.12],
    paneLook2: [it.paneTint ?? 0.08, it.paneSplit ?? 0.35, it.paneShine ?? 0.8, pane],
    paneColor: hex(it.paneColor ?? '#ffffff'),
    up: land ? [-1, 0] : [0, 1],
  }
}
type Name = 'melt' | 'pane' | 'wave'
interface Pass {
  p: WebGLProgram
  at: Record<string, WebGLUniformLocation | null>
}
let gl: WebGL2RenderingContext | null = null,
  cv: OffscreenCanvas | null = null,
  ready: Partial<Record<Name, Pass>> = {},
  src0: WebGLTexture | null = null,
  mid: { tex: WebGLTexture; fb: WebGLFramebuffer; w: number; h: number }[] = []
function start() {
  cv = new OffscreenCanvas(4, 4)
  cv.addEventListener('webglcontextlost', () => {
    gl = null
  })
  const g = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true })
  if (!g) return null
  ready = {}
  mid = []
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer())
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW)
  g.enableVertexAttribArray(0)
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0)
  src0 = texture(g)
  return g
}
function texture(g: WebGL2RenderingContext) {
  const t = g.createTexture()!
  g.bindTexture(g.TEXTURE_2D, t)
  for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE)
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR)
  return t
}
function pass(g: WebGL2RenderingContext, n: Name): Pass {
  const had = ready[n]
  if (had) return had
  const p = g.createProgram()!
  for (const [k, s] of [
    [g.VERTEX_SHADER, VS],
    [g.FRAGMENT_SHADER, { melt: MELT, pane: PANE, wave: WAVE }[n]],
  ] as const) {
    const h = g.createShader(k)!
    g.shaderSource(h, s)
    g.compileShader(h)
    if (!g.getShaderParameter(h, g.COMPILE_STATUS)) console.error('screen effect ' + n, g.getShaderInfoLog(h))
    g.attachShader(p, h)
  }
  g.bindAttribLocation(p, 0, 'p')
  g.linkProgram(p)
  const at: Pass['at'] = {}
  for (const k of ['box', 'w', 'hs', 'g0', 'm0', 'pb', 'p0', 'p1', 'pc', 'up', 'flip'])
    at[k] = g.getUniformLocation(p, k)
  return (ready[n] = { p, at })
}
/** A picture to draw into on the way. */
function between(g: WebGL2RenderingContext, i: number, w: number, h: number) {
  let m = mid[i]
  if (!m || m.w !== w || m.h !== h) {
    if (m) {
      g.deleteTexture(m.tex)
      g.deleteFramebuffer(m.fb)
    }
    const tex = texture(g),
      fb = g.createFramebuffer()!
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null)
    g.bindFramebuffer(g.FRAMEBUFFER, fb)
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex, 0)
    m = mid[i] = { tex, fb, w, h }
  }
  return m
}
/** The same picture with the effects in it. The canvas that comes back is reused, so upload it at once. */
export function drawScreenFx(src: OffscreenCanvas, f: ScreenFx): OffscreenCanvas {
  const g = (gl ??= start())
  if (!g || !cv) return src
  const w = src.width,
    h = src.height
  if (cv.width !== w || cv.height !== h) {
    cv.width = w
    cv.height = h
  }
  g.viewport(0, 0, w, h)
  const r = f.wave,
    m = f.melt,
    todo: Name[] = []
  if (m[0] > 0.002) todo.push('melt')
  if (f.paneLook2[3] > 0.002) todo.push('pane')
  if (r.amp > 0.002) todo.push('wave')
  let tex = src0
  g.bindTexture(g.TEXTURE_2D, tex)
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src)
  todo.forEach((n, i) => {
    const { p, at } = pass(g, n),
      last = i === todo.length - 1,
      to = last ? null : between(g, i, w, h)
    g.bindFramebuffer(g.FRAMEBUFFER, to?.fb ?? null)
    g.bindTexture(g.TEXTURE_2D, tex)
    // smaller copies are only needed for soft ones
    const soft = n === 'melt' || (n === 'pane' && f.paneLook[3] > 0)
    if (soft) g.generateMipmap(g.TEXTURE_2D)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, soft ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR)
    g.useProgram(p)
    // a picture drawn on the way is stored bottom up; drawing it flipped keeps every pass reading from the top
    g.uniform2f(at.hs, f.hw, f.hh)
    g.uniform2f(at.up, ...f.up)
    g.uniform4f(at.box, r.x, r.y, r.hw, r.hh)
    g.uniform4f(at.w, r.front, r.width, r.amp, f.light)
    g.uniform4f(at.g0, f.glass, f.rings, m[0], m[5])
    g.uniform4f(at.m0, m[1], m[2], m[3], m[4])
    g.uniform4f(at.pb, ...f.pane)
    g.uniform4f(at.p0, ...f.paneLook)
    g.uniform4f(at.p1, ...f.paneLook2)
    g.uniform3f(at.pc, ...f.paneColor)
    g.uniform1f(at.flip, last ? 1 : -1)
    g.drawArrays(g.TRIANGLES, 0, 3)
    tex = to?.tex ?? null
  })
  return cv
}
