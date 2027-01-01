/** A press on a display: the picture bends, splits into colour and lights up where the wave runs through it. Drawn into the picture itself, so both renderers, every reflection and every light it casts agree. */
import type { Ripple } from '../engine/types'
const VS =
  '#version 300 es\nin vec2 p; out vec2 v; void main(){ v=vec2(p.x*0.5+0.5,0.5-p.y*0.5); gl_Position=vec4(p,0.0,1.0); }'
const FS = /* glsl */ `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D t; uniform vec4 box; uniform vec4 w; uniform vec2 hs;
float sd(vec2 p){ vec2 b=max(box.zw,vec2(0.01)); float r=min(b.x,b.y)*0.6; vec2 q=abs(p-box.xy)-b+r; return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r; }
vec3 px(vec2 q){ return texture(t,clamp(vec2(q.x,-q.y)/(2.0*hs)+0.5,0.001,0.999)).rgb; }
void main(){ vec2 q=vec2(v.x-0.5,0.5-v.y)*2.0*hs; float e=0.02,D=sd(q),a=w.z,W=max(w.y,0.01);
  vec2 n=vec2(sd(q+vec2(e,0))-D,sd(q+vec2(0,e))-D)/e; n/=max(length(n),1e-3);
  float x=(D-w.x)/W,b=exp(-x*x),out1=smoothstep(-0.06,0.3,D),k=a*W*1.15*x*b*out1;
  // the edge of the pressed box bulges like a lens
  k+=a*0.05*exp(-pow((D+0.06)/0.1,2.0));
  vec3 c=vec3(px(q-n*k*1.12).r,px(q-n*k).g,px(q-n*k*0.88).b);
  float be=D>0.0?smoothstep(w.x,w.x*0.15,D)*out1:0.0; c*=1.0-a*vec3(0.1,0.46,0.4)*be; // the hollow behind the front
  vec3 f=exp(-pow((vec3(x)-vec3(0.34,0.02,-0.3))/vec3(0.74,0.46,0.6),vec3(2.0)))*out1; // red leads, blue trails
  vec3 L=f*vec3(0.96,0.84,0.8)+vec3(0.34,0.05,0.85)*exp(-pow((x+1.55)/0.6,2.0))*0.6*out1+vec3(1.0,0.42,0.12)*exp(-pow((x-1.45)/0.5,2.0))*0.4*out1;
  float s=sin(w.x*3.1+n.y*1.3+n.x*0.7)*0.5+0.5; vec3 rim=mix(vec3(0.56,0.36,1.0),vec3(1.0,0.74,0.36),s);
  L+=rim*(D<0.0?0.72*exp(-pow(-D/0.17,1.4)):0.0)+vec3(1.0,0.86,0.95)*0.4*exp(-pow(D/0.022,2.0));
  c=1.0-(1.0-c)*(1.0-clamp(L*a*w.w,0.0,1.0)); o=vec4(c,1.0); }`
let gl: WebGL2RenderingContext | null = null,
  cv: OffscreenCanvas | null = null,
  tex: WebGLTexture | null = null
const at: Record<string, WebGLUniformLocation | null> = {}
function start() {
  cv = new OffscreenCanvas(4, 4)
  cv.addEventListener('webglcontextlost', () => {
    gl = null
  })
  const g = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true })
  if (!g) return null
  const p = g.createProgram()!
  for (const [k, s] of [
    [g.VERTEX_SHADER, VS],
    [g.FRAGMENT_SHADER, FS],
  ] as const) {
    const h = g.createShader(k)!
    g.shaderSource(h, s)
    g.compileShader(h)
    if (!g.getShaderParameter(h, g.COMPILE_STATUS)) console.error('ripple', g.getShaderInfoLog(h))
    g.attachShader(p, h)
  }
  g.bindAttribLocation(p, 0, 'p')
  g.linkProgram(p)
  g.useProgram(p)
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer())
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW)
  g.enableVertexAttribArray(0)
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0)
  tex = g.createTexture()
  g.bindTexture(g.TEXTURE_2D, tex)
  for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE)
  for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.LINEAR)
  for (const k of ['box', 'w', 'hs']) at[k] = g.getUniformLocation(p, k)
  return g
}
/** The same picture with the wave in it. The canvas that comes back is reused, so upload it at once. */
export function ripple(src: OffscreenCanvas, r: Ripple, hw: number, hh: number, light: number): OffscreenCanvas {
  const g = (gl ??= start())
  if (!g || !cv) return src
  if (cv.width !== src.width || cv.height !== src.height) {
    cv.width = src.width
    cv.height = src.height
  }
  g.viewport(0, 0, cv.width, cv.height)
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src)
  g.uniform4f(at.box, r.x, r.y, r.hw, r.hh)
  g.uniform4f(at.w, r.front, r.width, r.amp, light)
  g.uniform2f(at.hs, hw, hh)
  g.drawArrays(g.TRIANGLES, 0, 3)
  return cv
}
