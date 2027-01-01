import type { Backdrop, CameraState } from '../engine/types'
import { paperShader, paperDef, paperOf, type Paper } from './papers'
/** Draws what stands behind the scene: a panorama seen through the scene's own lens, or a wallpaper. One small WebGL canvas does both. */
const VS = `#version 300 es
in vec2 p; out vec2 v; void main(){ v=p*0.5+0.5; gl_Position=vec4(p,0.0,1.0); }`
/** The picture is taken with the camera's own rays, so the place turns as the camera orbits. Blur is a round lens blur: bright spots open into discs. */
const PANO = /* glsl */ `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D t; uniform vec2 res, size; uniform vec3 X[2],Y[2],Z[2]; uniform vec4 k[2]; uniform float rot, blur, sat, dim, lift, bow; uniform int N;
void main(){
  float asp=res.x/res.y; vec2 q0=v*2.0-1.0; vec4 s=vec4(0.0);
  float span=max(k[0].y*2.0/res.y, blur*k[0].y*2.0*0.9/sqrt(float(N))), lod=max(0.0,log2(span*size.x/6.2831853)-0.25);
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
  for(int i=0;i<96;i++){ if(i>=N) break;
    float r=N>1?sqrt((float(i)+0.5)/float(N)):0.0, a=float(i)*2.39996323, f=fract(float(i)*0.61803399+j);
    vec2 q=q0+r*blur*vec2(cos(a)/asp,sin(a)); q*=1.0+bow*(q.x*q.x*asp*asp+q.y*q.y)/(asp*asp+1.0);
    vec4 h=mix(k[0],k[1],f);
    vec3 d=normalize(mix(Z[0],Z[1],f)+mix(X[0],X[1],f)*(q.x*h.x+h.z)+mix(Y[0],Y[1],f)*(q.y*h.y+h.w+lift));
    vec2 uv=vec2(atan(d.x,d.z)/6.2831853+0.5-rot,acos(clamp(d.y,-1.0,1.0))/3.14159265);
    vec3 c=textureLod(t,uv,lod).rgb; float l=max(c.r,max(c.g,c.b)), w=1.0+10.0*l*l*l*min(1.0,blur*40.0); s+=vec4(c*w,w); }
  vec3 c=s.rgb/s.a; float g=dot(c,vec3(0.2126,0.7152,0.0722)); c=max(mix(vec3(g),c,sat),0.0)*dim;
  c=mix(c*12.92,1.055*pow(max(c,1e-6),vec3(1.0/2.4))-0.055,step(0.0031308,c));
  float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); o=vec4(c+(n-0.5)/255.0,1.0);
}`
let cv: OffscreenCanvas | null = null,
  gl: WebGL2RenderingContext | null = null
const progs = new Map<string, { p: WebGLProgram; at: Map<string, WebGLUniformLocation | null> } | null>(),
  tex = new Map<object, WebGLTexture>()
function context() {
  if (gl && !gl.isContextLost()) return gl
  progs.clear()
  tex.clear()
  cv = new OffscreenCanvas(16, 16)
  gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true })
  if (!gl) return null
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  return gl
}
function program(g: WebGL2RenderingContext, key: string, fs: () => string) {
  let r = progs.get(key)
  if (r === undefined) {
    const p = g.createProgram()!
    for (const [k, s] of [
      [g.VERTEX_SHADER, VS],
      [g.FRAGMENT_SHADER, fs()],
    ] as const) {
      const sh = g.createShader(k)!
      g.shaderSource(sh, s)
      g.compileShader(sh)
      if (!g.getShaderParameter(sh, g.COMPILE_STATUS) && !g.isContextLost())
        console.error('[backdrop]', key, g.getShaderInfoLog(sh))
      g.attachShader(p, sh)
      g.deleteShader(sh)
    }
    g.bindAttribLocation(p, 0, 'p')
    g.linkProgram(p)
    r = g.getProgramParameter(p, g.LINK_STATUS) ? { p, at: new Map() } : null
    progs.set(key, r)
  }
  if (r) g.useProgram(r.p)
  return r
}
type Val = number | number[]
function set(
  g: WebGL2RenderingContext,
  r: NonNullable<ReturnType<typeof program>>,
  name: string,
  v: Val,
  n = Array.isArray(v) ? v.length : 1
) {
  if (!r.at.has(name)) r.at.set(name, g.getUniformLocation(r.p, name))
  const l = r.at.get(name)!
  if (typeof v === 'number') g.uniform1f(l, v)
  else if (n === 2) g.uniform2fv(l, v)
  else if (n === 3) g.uniform3fv(l, v)
  else g.uniform4fv(l, v)
}
function size(g: WebGL2RenderingContext, w: number, h: number) {
  if (cv!.width !== w || cv!.height !== h) {
    cv!.width = w
    cv!.height = h
  }
  g.viewport(0, 0, w, h)
}
/** Share of half the picture's height that a blur setting covers. Every step doubles it. */
const spread = (b: number, w: number, h: number) => (b > 0 ? (2 * (2 ** b - 1) * w) / 1920 / (h / 2) : 0)
export function drawPano(
  w: number,
  h: number,
  pic: ImageBitmap | OffscreenCanvas,
  turn: number,
  b: Backdrop,
  cam: CameraState,
  end: CameraState = cam
) {
  const g = context(),
    r = g && program(g, 'pano', () => PANO)
  if (!g || !r) return null
  size(g, w, h)
  let t = tex.get(pic)
  if (!t) {
    for (const [k, old] of tex)
      if (tex.size > 1) {
        g.deleteTexture(old)
        tex.delete(k)
      }
    t = g.createTexture()!
    g.bindTexture(g.TEXTURE_2D, t)
    g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE, pic)
    g.generateMipmap(g.TEXTURE_2D)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.REPEAT)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE)
    tex.set(pic, t)
  }
  g.bindTexture(g.TEXTURE_2D, t)
  const two = [cam, end],
    lens = (c: CameraState) => {
      const y = Math.tan(c.fovY / 2) / Math.max(0.05, b.zoom ?? 1),
        x = (y * w) / h
      return [x, y, c.shift[0] * x, c.shift[1] * y]
    },
    blur = spread(b.blur ?? 0, w, h),
    moves = cam !== end && two[0].z.some((v, i) => Math.abs(v - end.z[i]) > 1e-5)
  set(g, r, 'res', [w, h])
  set(g, r, 'size', [pic.width, pic.height])
  set(
    g,
    r,
    'X',
    two.flatMap(c => c.x),
    3
  )
  set(
    g,
    r,
    'Y',
    two.flatMap(c => c.y),
    3
  )
  set(
    g,
    r,
    'Z',
    two.flatMap(c => c.z),
    3
  )
  set(g, r, 'k', two.flatMap(lens), 4)
  set(g, r, 'rot', turn / (2 * Math.PI))
  set(g, r, 'blur', blur)
  set(g, r, 'sat', b.sat ?? 1)
  set(g, r, 'dim', b.dim ?? 1)
  set(g, r, 'lift', (b.oy ?? 0) * 2 * lens(cam)[1])
  set(g, r, 'bow', cam.distort ?? 0)
  g.uniform1i(g.getUniformLocation(r.p, 'N'), blur || moves ? (blur > 0.03 ? 96 : 40) : 1)
  g.drawArrays(g.TRIANGLES, 0, 3)
  return cv
}
const rgb = (s: string) => {
  const n = parseInt(s.slice(1, 7), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
export function drawPaper(w: number, h: number, p: Paper) {
  const g = context(),
    r = g && program(g, 'paper:' + p.style, () => paperShader(p.style))
  if (!g || !r) return null
  size(g, w, h)
  set(g, r, 'res', [w, h])
  set(g, r, 'off', [p.ox, -p.oy])
  p.c.forEach((c, i) => set(g, r, 'c' + i, rgb(c)))
  set(g, r, 'T', p.t)
  set(g, r, 'D', p.detail)
  set(g, r, 'G', p.grain)
  set(g, r, 'Z', Math.max(0.05, p.zoom))
  set(g, r, 'A', (p.angle * Math.PI) / 180)
  g.drawArrays(g.TRIANGLES, 0, 3)
  return cv
}
/** A finished wallpaper on a canvas of its own. */
export function paperCanvas(id: string, w: number, h: number) {
  const c = new OffscreenCanvas(w, h),
    d = paperDef(id),
    s = d && drawPaper(w, h, paperOf(d))
  if (s) c.getContext('2d')!.drawImage(s, 0, 0)
  return c
}
/** A photo or a frame of film, fitted, sized and graded. */
export function drawPicture(
  g: OffscreenCanvasRenderingContext2D,
  w: number,
  h: number,
  img: CanvasImageSource & { width: number; height: number },
  b: Backdrop
) {
  const z = Math.max(0.05, b.zoom ?? 1),
    fx = w / img.width,
    fy = h / img.height,
    k = b.fit === 'contain' ? Math.min(fx, fy) : Math.max(fx, fy),
    dw = (b.fit === 'stretch' ? w : img.width * k) * z,
    dh = (b.fit === 'stretch' ? h : img.height * k) * z,
    x = (w - dw) / 2 + (b.ox ?? 0) * w,
    y = (h - dh) / 2 + (b.oy ?? 0) * h,
    blur = ((b.blur ? 2 ** b.blur : 0) * w) / 1920,
    f = [
      blur ? `blur(${blur}px)` : '',
      (b.sat ?? 1) !== 1 ? `saturate(${b.sat})` : '',
      (b.dim ?? 1) !== 1 ? `brightness(${b.dim})` : '',
    ]
      .filter(Boolean)
      .join(' ')
  g.imageSmoothingQuality = 'high'
  if (f) g.filter = f
  // where the picture reaches the edge of the frame it is laid over it, so a blur has something to take from
  const m = blur * 2.5,
    l = x <= 0.5 ? m : 0,
    t = y <= 0.5 ? m : 0,
    rr = x + dw >= w - 0.5 ? m : 0,
    bt = y + dh >= h - 0.5 ? m : 0
  g.drawImage(img, x - l, y - t, dw + l + rr, dh + t + bt)
  g.filter = 'none'
}
