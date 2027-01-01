import {
  liquidMetalFragmentShader,
  toProcessedLiquidMetal,
  heatmapFragmentShader,
  toProcessedHeatmap,
  gemSmokeFragmentShader,
  toProcessedGemSmoke,
  getShaderColorFromString,
} from '@paper-design/shaders'
import type { Doc, Overlay } from './doc'
import { ensureFont, family } from '../fonts'
import {
  COMMON_GLSL,
  MERCURY_GLSL,
  CAST_GLASS_GLSL,
  RIBBED_GLASS_GLSL,
  CHROME_STUDIO_GLSL,
  SPECTRAL_GLASS_GLSL,
  AURO_BEVEL_GLSL,
  ROUNDED_METAL_GLSL,
  LIQUID_RAMP_GLSL,
  INFLATED_PLASTIC_GLSL,
  MERCURY_FLOW_GLSL,
  SILVER_SPARK_GLSL,
} from './textmat/shaders'

export type TextMaterialId =
  | 'none'
  | 'mercury'
  | 'cast-glass'
  | 'ribbed-glass'
  | 'liquid-metal'
  | 'heatmap'
  | 'gem-smoke'
  | 'chrome-studio'
  | 'spectral-glass'
  | 'auro-bevel'
  | 'rounded-metal'
  | 'liquid-ramp'
  | 'inflated-plastic'
  | 'mercury-flow'
  | 'silver-spark'

export interface TextMaterialInfo {
  id: TextMaterialId
  name: string
  group: 'Plinth' | 'Paper' | 'Studio'
  note: string
  /** Reads the rendered frame behind the text (for glass refraction). */
  usesBg?: boolean
  /** Shows a second accent colour control in the inspector. */
  hasColor2?: boolean
  /** Suggested primary colour when switching into this material from default white. */
  defaultColor?: string
  /** Default secondary accent colour. */
  defaultColor2?: string
  /** Backed by @paper-design/shaders (Apache-2.0). */
  paper?: 'metal' | 'heat' | 'smoke'
}

export const TEXT_MATERIALS: TextMaterialInfo[] = [
  // Plinth originals (kept: Mercury, Cast glass, Ribbed glass)
  {
    id: 'mercury',
    name: 'Mercury',
    group: 'Plinth',
    note: 'Liquid metal drops that pool and set into letters',
    defaultColor: '#f2f5fa',
  },
  {
    id: 'cast-glass',
    name: 'Cast glass',
    group: 'Plinth',
    note: 'Clear cast glass that bends and magnifies the scene behind it',
    usesBg: true,
    defaultColor: '#ffffff',
  },
  {
    id: 'ribbed-glass',
    name: 'Ribbed glass',
    group: 'Plinth',
    note: 'Fluted vertical glass ribs with optical dispersion',
    usesBg: true,
    hasColor2: true,
    defaultColor: '#f6f8ff',
    defaultColor2: '#88b4ff',
  },
  // Paper Shaders (Apache-2.0)
  {
    id: 'liquid-metal',
    name: 'Liquid Metal',
    group: 'Paper',
    note: 'Rippling chromatic liquid metal from Paper Shaders',
    paper: 'metal',
    defaultColor: '#ffffff',
  },
  {
    id: 'heatmap',
    name: 'Heatmap',
    group: 'Paper',
    note: 'Animated thermal gradient glow from Paper Shaders',
    paper: 'heat',
    hasColor2: true,
    defaultColor: '#2f63e7',
    defaultColor2: '#ff4c00',
  },
  {
    id: 'gem-smoke',
    name: 'Gem Smoke',
    group: 'Paper',
    note: 'Luminous colour smoke drifting round glass letters from Paper Shaders',
    paper: 'smoke',
    hasColor2: true,
    defaultColor: '#2f6bff',
    defaultColor2: '#ff7a3c',
  },
  // Clean-room studio materials inspired by the Pen canvas styles
  {
    id: 'chrome-studio',
    name: 'Chrome Studio',
    group: 'Studio',
    note: 'Crisp studio-lit beveled chrome with softbox horizon reflections',
    defaultColor: '#ffffff',
  },
  {
    id: 'spectral-glass',
    name: 'Spectral Glass',
    group: 'Studio',
    note: 'Iridescent crystal glass with rainbow dispersion over the scene',
    usesBg: true,
    defaultColor: '#ffffff',
  },
  {
    id: 'auro-bevel',
    name: 'Aurō Bevel',
    group: 'Studio',
    note: 'Warm sculpted gold bevel with flowing anisotropic sheen',
    hasColor2: true,
    defaultColor: '#f2c66d',
    defaultColor2: '#ff7a3d',
  },
  {
    id: 'rounded-metal',
    name: 'Rounded Metal',
    group: 'Studio',
    note: 'Thick pillowy 3D rounded brushed metal with studio ground bounce',
    hasColor2: true,
    defaultColor: '#eef1f6',
    defaultColor2: '#b8c4d9',
  },
  {
    id: 'liquid-ramp',
    name: 'Liquid Ramp',
    group: 'Studio',
    note: 'Glossy contoured letters wrapped in flowing liquid colour folds',
    hasColor2: true,
    defaultColor: '#1e6bff',
    defaultColor2: '#7ce8ff',
  },
  {
    id: 'inflated-plastic',
    name: 'Inflated Plastic',
    group: 'Studio',
    note: 'Balloon-puffed glossy vinyl plastic with softbox highlights',
    hasColor2: true,
    defaultColor: '#ff4d8d',
    defaultColor2: '#ffb8e0',
  },
  {
    id: 'mercury-flow',
    name: 'Mercury Flow',
    group: 'Studio',
    note: 'Dark liquid chrome with sinuous internal ripples and bright rims',
    hasColor2: true,
    defaultColor: '#4c35d6',
    defaultColor2: '#b488ff',
  },
  {
    id: 'silver-spark',
    name: 'Silver Spark',
    group: 'Studio',
    note: 'Polished silver metal with animated highlight-gated star glints',
    hasColor2: true,
    defaultColor: '#eef2f8',
    defaultColor2: '#d8e8ff',
  },
]

const INFO_MAP = new Map<string, TextMaterialInfo>(TEXT_MATERIALS.map(m => [m.id, m]))
export const textMaterialInfo = (id?: string): TextMaterialInfo | undefined =>
  id && id !== 'none' ? INFO_MAP.get(id) : undefined
export const isTextMaterial = (id?: string): boolean => !!textMaterialInfo(id)
export const textMaterialUsesBg = (id?: string): boolean => !!textMaterialInfo(id)?.usesBg

/** Palette defaults used when switching materials so untouched defaults swap cleanly. */
export const MATERIAL_DEFAULT_COLORS = new Set([
  '#ffffff',
  ...TEXT_MATERIALS.map(m => m.defaultColor?.toLowerCase()).filter((x): x is string => !!x),
])

const OWN_SHADERS: Record<string, string> = {
  mercury: MERCURY_GLSL,
  'cast-glass': CAST_GLASS_GLSL,
  'ribbed-glass': RIBBED_GLASS_GLSL,
  'chrome-studio': CHROME_STUDIO_GLSL,
  'spectral-glass': SPECTRAL_GLASS_GLSL,
  'auro-bevel': AURO_BEVEL_GLSL,
  'rounded-metal': ROUNDED_METAL_GLSL,
  'liquid-ramp': LIQUID_RAMP_GLSL,
  'inflated-plastic': INFLATED_PLASTIC_GLSL,
  'mercury-flow': MERCURY_FLOW_GLSL,
  'silver-spark': SILVER_SPARK_GLSL,
}

// ── Shared WebGL2 engine ──────────────────────────────────────────────────

const OWN_VS = `attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`

const PAPER_VS = `#version 300 es
precision mediump float;
layout(location = 0) in vec2 a_position;
uniform vec2 u_resolution;
uniform float u_imageAspectRatio;
out vec2 v_objectUV;
out vec2 v_responsiveUV;
out vec2 v_responsiveBoxGivenSize;
out vec2 v_imageUV;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  vec2 uv = a_position * 0.5;
  float minSide = min(u_resolution.x, u_resolution.y);
  v_objectUV = uv * (u_resolution / max(minSide, 1.0));
  v_responsiveUV = uv;
  v_responsiveBoxGivenSize = u_resolution;
  vec2 imgBox;
  imgBox.x = min(u_resolution.x / max(u_imageAspectRatio, 1e-4), u_resolution.y) * u_imageAspectRatio;
  imgBox.y = imgBox.x / max(u_imageAspectRatio, 1e-4);
  v_imageUV = uv * (u_resolution / max(imgBox, vec2(1.0))) + 0.5;
  v_imageUV.y = 1.0 - v_imageUV.y;
}`

let glCanvas: HTMLCanvasElement | OffscreenCanvas | null = null
let gl: WebGL2RenderingContext | null = null
let triBuf: WebGLBuffer | null = null
let quadBuf: WebGLBuffer | null = null
let bgTex: WebGLTexture | null = null
const programs = new Map<string, WebGLProgram | null>()

let onReadyHook: (() => void) | null = null
/** Register a callback fired when an async Paper shader texture finishes building. */
export function setOnTextMaterialReady(cb: (() => void) | null) {
  onReadyHook = cb
}

function getGL(): WebGL2RenderingContext | null {
  if (gl) return gl
  if (typeof document === 'undefined' && typeof OffscreenCanvas === 'undefined') return null
  glCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(16, 16)
  glCanvas.width = 16
  glCanvas.height = 16
  const ctx = glCanvas.getContext('webgl2', {
    premultipliedAlpha: true,
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: true,
  }) as WebGL2RenderingContext | null
  if (!ctx) return null
  gl = ctx
  gl.getExtension('OES_texture_float_linear')
  triBuf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, triBuf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  quadBuf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
  bgTex = makeTex(gl)
  return gl
}

function makeTex(g: WebGL2RenderingContext, clamp = true): WebGLTexture {
  const t = g.createTexture()!
  g.bindTexture(g.TEXTURE_2D, t)
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR)
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR)
  const wrap = clamp ? g.CLAMP_TO_EDGE : g.MIRRORED_REPEAT
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, wrap)
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, wrap)
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4))
  return t
}

function compileProgram(g: WebGL2RenderingContext, key: string, vsSrc: string, fsSrc: string, attrib: string) {
  if (programs.has(key)) return programs.get(key)!
  const p = g.createProgram()!
  for (const [type, src] of [
    [g.VERTEX_SHADER, vsSrc],
    [g.FRAGMENT_SHADER, fsSrc],
  ] as const) {
    const sh = g.createShader(type)!
    g.shaderSource(sh, src)
    g.compileShader(sh)
    if (!g.getShaderParameter(sh, g.COMPILE_STATUS)) {
      console.error('[textmat]', key, g.getShaderInfoLog(sh))
      g.deleteShader(sh)
      g.deleteProgram(p)
      programs.set(key, null)
      return null
    }
    g.attachShader(p, sh)
    g.deleteShader(sh)
  }
  g.bindAttribLocation(p, 0, attrib)
  g.linkProgram(p)
  if (!g.getProgramParameter(p, g.LINK_STATUS)) {
    console.error('[textmat] link', key, g.getProgramInfoLog(p))
    g.deleteProgram(p)
    programs.set(key, null)
    return null
  }
  programs.set(key, p)
  return p
}

// ── Euclidean distance transform + Laplace balloon inflation ──────────────

function edt(f: Float64Array, w: number, h: number) {
  const n = Math.max(w, h),
    v = new Int32Array(n),
    z = new Float64Array(n + 1),
    q = new Float64Array(n)
  const row = (o: number, s: number, L: number) => {
    for (let i = 0; i < L; i++) q[i] = f[o + i * s]
    let k = 0
    v[0] = 0
    z[0] = -1e20
    z[1] = 1e20
    for (let i = 1; i < L; i++) {
      let s2: number
      do {
        const r = v[k]
        s2 = (q[i] - q[r] + i * i - r * r) / (i - r) / 2
      } while (s2 <= z[k] && --k > -1)
      k++
      v[k] = i
      z[k] = s2
      z[k + 1] = 1e20
    }
    for (let i = 0, kk = 0; i < L; i++) {
      while (z[kk + 1] < i) kk++
      const r = v[kk]
      f[o + i * s] = q[r] + (i - r) * (i - r)
    }
  }
  for (let x = 0; x < w; x++) row(x, w, h)
  for (let y = 0; y < h; y++) row(y * w, 1, w)
}

function boxBlur(a: Float32Array, w: number, h: number, r: number) {
  const b = new Float32Array(a.length)
  for (const [S, D, s, L, N, t] of [
    [a, b, 1, w, h, w],
    [b, a, w, h, w, 1],
  ] as const) {
    for (let j = 0; j < N; j++) {
      const o = j * t
      let sum = 0
      const at = (i: number) => S[o + Math.min(L - 1, Math.max(0, i)) * s]
      for (let i = -r; i <= r; i++) sum += at(i)
      for (let i = 0; i < L; i++) {
        D[o + i * s] = sum / (2 * r + 1)
        sum += at(i + r + 1) - at(i - r)
      }
    }
  }
}

/** Solves lap(u) = -1 inside the letters at half resolution for a crease-free balloon profile. */
function inflate(a: Uint8ClampedArray, W: number, H: number) {
  const w = Math.max(2, W >> 1),
    h = Math.max(2, H >> 1),
    u = new Float32Array(w * h),
    m: number[] = []
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (a[(y * 2 * W + x * 2) * 4 + 3] + a[((y * 2 + 1) * W + x * 2 + 1) * 4 + 3] > 255) m.push(y * w + x)
    }
  }
  for (let k = 0; k < 120; k++) {
    for (let idx = 0; idx < m.length; idx++) {
      const i = m[idx]
      u[i] += 1.85 * ((u[i - 1] + u[i + 1] + u[i - w] + u[i + w] + 4) / 4 - u[i])
    }
  }
  boxBlur(u, w, h, 1)
  boxBlur(u, w, h, 1)
  return (x: number, y: number) => {
    const X = Math.min(w - 1.001, Math.max(0, x / 2 - 0.25)),
      Y = Math.min(h - 1.001, Math.max(0, y / 2 - 0.25)),
      i = X | 0,
      j = Y | 0,
      f = X - i,
      g = Y - j,
      q = j * w + i
    return (u[q] * (1 - f) + u[q + 1] * f) * (1 - g) + (u[q + w] * (1 - f) + u[q + w + 1] * f) * g
  }
}

// ── Text layout & glyph cache ─────────────────────────────────────────────

interface Layout {
  lines: string[]
  ws: number[]
  textW: number
  textH: number
  lh: number
  fontPx: number
  pad: number
  bw: number
  bh: number
  /** Resolution scale if clamped for 4K exports (`renderPx / boxPx`). */
  resScale: number
  rw: number
  rh: number
}

interface CacheEntry {
  key: string
  sdfTex?: WebGLTexture
  contentTex?: WebGLTexture
  paperTex?: WebGLTexture
  paperW?: number
  paperH?: number
  paperScaleX?: number
  paperScaleY?: number
  paperKey?: string
  pending?: Promise<void>
  wordCanvas?: OffscreenCanvas
  lastUsed: number
}

const cache = new Map<string, CacheEntry>()
let bgExtractCanvas: OffscreenCanvas | null = null
let tickCount = 0

function evictOld(g: WebGL2RenderingContext) {
  if (cache.size <= 24) return
  let oldestKey = ''
  let oldest = Infinity
  for (const [k, v] of cache) {
    if (v.lastUsed < oldest) {
      oldest = v.lastUsed
      oldestKey = k
    }
  }
  if (!oldestKey) return
  const e = cache.get(oldestKey)!
  if (e.sdfTex) g.deleteTexture(e.sdfTex)
  if (e.contentTex) g.deleteTexture(e.contentTex)
  if (e.paperTex) g.deleteTexture(e.paperTex)
  cache.delete(oldestKey)
}

function wrapLines(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, text: string, max: number) {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let l = ''
    for (const w of para.split(' ')) {
      const t = l ? l + ' ' + w : w
      if (l && g.measureText(t).width > max) {
        out.push(l)
        l = w
      } else l = t
    }
    out.push(l)
  }
  return out
}

const fontSpec = (o: Overlay, px: number) => `${o.italic ? 'italic ' : ''}${o.weight} ${px}px ${family(o.font)}`

function computeLayout(o: Overlay, W: number, H: number, k: number, paper?: 'metal' | 'heat' | 'smoke'): Layout {
  const fontPx = Math.max(8, o.size * k)
  const tmp = new OffscreenCanvas(4, 4)
  const tg = tmp.getContext('2d')!
  tg.font = fontSpec(o, fontPx)
  ;(tg as any).letterSpacing = `${o.tracking * fontPx}px`
  const lines = wrapLines(tg, o.text || ' ', o.width * W)
  const ws = lines.map(l => tg.measureText(l).width)
  const textW = Math.max(8, ...ws)
  const lh = fontPx * o.leading
  const textH = lh * lines.length
  const padFrac = paper === 'smoke' ? 0.9 : paper === 'heat' ? 0.55 : paper === 'metal' ? 0.35 : 0.52
  const pad = Math.ceil(Math.max(paper ? 40 : 44, Math.min(220, fontPx * padFrac)))
  const bw = Math.max(16, Math.ceil(textW + pad * 2))
  const bh = Math.max(16, Math.ceil(textH + pad * 2))
  // Cap internal GPU texture dimension to keep 4K renders fast while staying razor sharp
  const maxDim = paper ? 1400 : 1600
  const resScale = Math.min(1, maxDim / Math.max(bw, bh))
  const rw = Math.max(16, Math.round((bw * resScale) / 2) * 2)
  const rh = Math.max(16, Math.round((bh * resScale) / 2) * 2)
  return { lines, ws, textW, textH, lh, fontPx, pad, bw, bh, resScale, rw, rh }
}

function rasterizeWord(o: Overlay, lay: Layout): OffscreenCanvas {
  const c = new OffscreenCanvas(lay.rw, lay.rh)
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.clearRect(0, 0, lay.rw, lay.rh)
  g.save()
  g.translate(lay.rw / 2, lay.rh / 2)
  g.scale(lay.resScale, lay.resScale)
  g.font = fontSpec(o, lay.fontPx)
  ;(g as any).letterSpacing = `${o.tracking * lay.fontPx}px`
  g.textBaseline = 'alphabetic'
  g.fillStyle = '#000000'
  lay.lines.forEach((l, j) => {
    const x = o.align === 'left' ? -lay.textW / 2 : o.align === 'right' ? lay.textW / 2 - lay.ws[j] : -lay.ws[j] / 2
    const y = -lay.textH / 2 + lay.lh * j + lay.lh * 0.5 + lay.fontPx * 0.35
    g.fillText(l, x, y)
  })
  g.restore()
  return c
}

function buildSdfTextures(g: WebGL2RenderingContext, word: OffscreenCanvas, entry: CacheEntry) {
  const W = word.width,
    H = word.height
  const ctx = word.getContext('2d', { willReadFrequently: true })!
  const a = ctx.getImageData(0, 0, W, H).data
  const N = W * H
  const ou = new Float64Array(N)
  const inn = new Float64Array(N)
  const INF = 1e10
  for (let i = 0; i < N; i++) {
    const v = a[i * 4 + 3] / 255
    if (v === 0) {
      ou[i] = INF
      inn[i] = 0
    } else if (v === 1) {
      ou[i] = 0
      inn[i] = INF
    } else {
      const e = 0.5 - v
      ou[i] = e > 0 ? e * e : 0
      inn[i] = e < 0 ? e * e : 0
    }
  }
  edt(ou, W, H)
  edt(inn, W, H)
  const d = new Float32Array(N)
  const s = new Float32Array(N)
  for (let i = 0; i < N; i++) s[i] = d[i] = Math.sqrt(inn[i]) - Math.sqrt(ou[i])
  boxBlur(s, W, H, 3)
  boxBlur(s, W, H, 3)
  const out = new Float32Array(N * 4)
  const up = inflate(a, W, H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      const j = ((H - 1 - y) * W + x) * 4
      const k = Math.min(1, Math.max(0, (d[i] - 2) / 8))
      out[j] = d[i] + (s[i] - d[i]) * k
      out[j + 1] = (s[y * W + Math.min(W - 1, x + 1)] - s[y * W + Math.max(0, x - 1)]) / 2
      out[j + 2] = (s[Math.max(0, y - 1) * W + x] - s[Math.min(H - 1, y + 1) * W + x]) / 2
      out[j + 3] = up(x, y)
    }
  }
  if (!entry.sdfTex) entry.sdfTex = makeTex(g, true)
  if (!entry.contentTex) entry.contentTex = makeTex(g, true)
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false)
  g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  g.bindTexture(g.TEXTURE_2D, entry.sdfTex)
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, W, H, 0, g.RGBA, g.FLOAT, out)
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true)
  g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  g.bindTexture(g.TEXTURE_2D, entry.contentTex)
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, word)
  g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false)
}

const FADE_FS = `#version 300 es
precision mediump float; uniform vec2 u_resolution, u_inner; out vec4 o;
void main() {
  vec2 p = abs(gl_FragCoord.xy / u_resolution * 2.0 - 1.0), q = max(p - u_inner, 0.0) / (1.0 - u_inner);
  o = vec4(1.0 - smoothstep(0.05, 0.95, length(q)));
}`

function startPaperPrep(
  g: WebGL2RenderingContext,
  paper: 'metal' | 'heat' | 'smoke',
  word: OffscreenCanvas,
  entry: CacheEntry,
  key: string
): Promise<void> {
  if (entry.paperKey === key && (entry.paperTex || entry.pending)) {
    return entry.pending ?? Promise.resolve()
  }
  entry.paperKey = key
  let job!: Promise<void>
  job = (async () => {
    const blob = await word.convertToBlob({ type: 'image/png' })
    const url = URL.createObjectURL(blob)
    try {
      let src: ImageData | ImageBitmap
      let outW = word.width
      let outH = word.height
      let scaleX = 1
      let scaleY = 1
      if (paper === 'metal') {
        const res = await toProcessedLiquidMetal(url)
        src = res.imageData
        outW = res.imageData.width
        outH = res.imageData.height
      } else if (paper === 'smoke') {
        const res = await toProcessedGemSmoke(url)
        src = res.imageData
        outW = res.imageData.width
        outH = res.imageData.height
      } else {
        const res = await toProcessedHeatmap(url)
        const bmp = await createImageBitmap(res.blob)
        src = bmp
        outW = bmp.width
        outH = bmp.height
        // heatmapFragmentShader internally zooms v_imageUV by 4/7 (1000/1750) to match its 375px padding
        const ratio = word.width / Math.max(1, word.height)
        const outAspect = outW / Math.max(1, outH)
        if (ratio >= 1) {
          scaleX = 1
          scaleY = word.width / Math.max(1, outAspect * word.height)
        } else {
          scaleY = 1
          scaleX = (word.height * outAspect) / Math.max(1, word.width)
        }
      }
      if (entry.paperKey !== key) {
        if ('close' in src) src.close()
        return
      }
      if (!entry.paperTex) entry.paperTex = makeTex(g, true)
      g.bindTexture(g.TEXTURE_2D, entry.paperTex)
      g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false)
      g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, paper === 'metal')
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src)
      g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      if (paper === 'metal' || paper === 'smoke') {
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR)
        g.generateMipmap(g.TEXTURE_2D)
      } else {
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR)
      }
      if ('close' in src) src.close()
      entry.paperW = outW
      entry.paperH = outH
      entry.paperScaleX = scaleX
      entry.paperScaleY = scaleY
      onReadyHook?.()
    } catch (err) {
      console.error('[textmat] paper prep failed', paper, err)
    } finally {
      URL.revokeObjectURL(url)
      if (entry.pending === job) entry.pending = undefined
    }
  })()
  entry.pending = job
  return job
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '#ffffff').trim()
  if (/^#[0-9a-f]{6}$/i.test(clean)) {
    return [
      parseInt(clean.slice(1, 3), 16) / 255,
      parseInt(clean.slice(3, 5), 16) / 255,
      parseInt(clean.slice(5, 7), 16) / 255,
    ]
  }
  if (/^#[0-9a-f]{3}$/i.test(clean)) {
    return [
      parseInt(clean[1] + clean[1], 16) / 255,
      parseInt(clean[2] + clean[2], 16) / 255,
      parseInt(clean[3] + clean[3], 16) / 255,
    ]
  }
  return [1, 1, 1]
}

function layoutKeyOf(o: Overlay, lay: Layout, mat: string) {
  return [
    mat,
    o.text,
    o.font,
    o.weight,
    o.italic ? 1 : 0,
    Math.round(lay.fontPx * 2),
    o.tracking.toFixed(3),
    o.leading.toFixed(3),
    o.align,
    lay.rw,
    lay.rh,
    typeof document !== 'undefined' ? document.fonts.status : 'loaded',
  ].join('|')
}

function ensureEntry(g: WebGL2RenderingContext, o: Overlay, info: TextMaterialInfo, lay: Layout): CacheEntry {
  const key = layoutKeyOf(o, lay, info.id)
  let entry = cache.get(o.id)
  if (!entry) {
    evictOld(g)
    entry = { key: '', lastUsed: ++tickCount }
    cache.set(o.id, entry)
  }
  entry.lastUsed = ++tickCount
  if (entry.key !== key) {
    const word = rasterizeWord(o, lay)
    entry.wordCanvas = word
    entry.key = key
    if (info.paper) {
      void startPaperPrep(g, info.paper, word, entry, key)
    } else {
      buildSdfTextures(g, word, entry)
    }
  }
  return entry
}

/**
 * Pre-warms fonts and async Paper shader textures for any text layers using shader materials.
 * Call before exporting stills/video or refined previews so the very first frame is complete.
 */
export async function prepareTextMaterials(d: Doc, W: number, H: number): Promise<void> {
  const mats = d.overlays.filter(o => o.kind === 'text' && !o.hidden && isTextMaterial(o.material))
  if (!mats.length) return
  await Promise.all(mats.map(o => ensureFont(o.font, o.weight, o.italic)))
  const g = getGL()
  if (!g) return
  const k = W / d.w
  const jobs: Promise<void>[] = []
  for (const o of mats) {
    const info = textMaterialInfo(o.material)!
    const lay = computeLayout(o, W, H, k, info.paper)
    const entry = ensureEntry(g, o, info, lay)
    if (entry.pending) jobs.push(entry.pending)
  }
  if (jobs.length) await Promise.all(jobs)
}

function extractBackdrop(
  g: WebGL2RenderingContext,
  bgSrc: CanvasImageSource | undefined,
  W: number,
  H: number,
  cx: number,
  cy: number,
  rotDeg: number,
  scale: number,
  lay: Layout
): boolean {
  if (!bgSrc || !bgTex) return false
  if (!bgExtractCanvas || bgExtractCanvas.width !== lay.rw || bgExtractCanvas.height !== lay.rh) {
    bgExtractCanvas = new OffscreenCanvas(lay.rw, lay.rh)
  }
  const ctx = bgExtractCanvas.getContext('2d')!
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, lay.rw, lay.rh)
  ctx.save()
  ctx.translate(lay.rw / 2, lay.rh / 2)
  ctx.scale(lay.resScale / Math.max(scale, 1e-4), lay.resScale / Math.max(scale, 1e-4))
  ctx.rotate((-rotDeg * Math.PI) / 180)
  ctx.translate(-cx, -cy)
  ctx.drawImage(bgSrc, 0, 0, W, H)
  ctx.restore()
  g.bindTexture(g.TEXTURE_2D, bgTex)
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true)
  g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, bgExtractCanvas)
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false)
  return true
}

function renderOwn(
  g: WebGL2RenderingContext,
  info: TextMaterialInfo,
  o: Overlay,
  entry: CacheEntry,
  lay: Layout,
  time: number,
  uIn: number,
  hasBg: boolean
): boolean {
  const fs = OWN_SHADERS[info.id]
  if (!fs || !entry.sdfTex || !entry.contentTex) return false
  const p = compileProgram(g, 'own:' + info.id, OWN_VS, COMMON_GLSL + fs, 'a')
  if (!p) return false
  if (glCanvas!.width !== lay.rw || glCanvas!.height !== lay.rh) {
    glCanvas!.width = lay.rw
    glCanvas!.height = lay.rh
  }
  g.viewport(0, 0, lay.rw, lay.rh)
  g.clearColor(0, 0, 0, 0)
  g.clear(g.COLOR_BUFFER_BIT)
  g.useProgram(p)
  g.bindBuffer(g.ARRAY_BUFFER, triBuf)
  g.enableVertexAttribArray(0)
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0)

  const u = (name: string) => g.getUniformLocation(p, name)
  const c1 = hexToRgb(o.color || info.defaultColor || '#ffffff')
  const c2 = hexToRgb(o.matColor2 || info.defaultColor2 || o.color || '#ffffff')
  g.uniform2f(u('u_resolution'), lay.rw, lay.rh)
  g.uniform1f(u('u_time'), time)
  g.uniform1f(u('u_in'), uIn)
  g.uniform1f(u('u_depth'), o.matDepth ?? 1)
  g.uniform1f(u('u_size'), lay.fontPx * lay.resScale)
  g.uniform1f(u('u_hasBg'), hasBg ? 1 : 0)
  g.uniform3f(u('u_color'), c1[0], c1[1], c1[2])
  g.uniform3f(u('u_color2'), c2[0], c2[1], c2[2])

  g.activeTexture(g.TEXTURE0)
  g.bindTexture(g.TEXTURE_2D, entry.contentTex)
  g.uniform1i(u('u_content'), 0)
  g.activeTexture(g.TEXTURE1)
  g.bindTexture(g.TEXTURE_2D, entry.sdfTex)
  g.uniform1i(u('u_sdf'), 1)
  g.activeTexture(g.TEXTURE2)
  g.bindTexture(g.TEXTURE_2D, bgTex)
  g.uniform1i(u('u_bg'), 2)

  g.drawArrays(g.TRIANGLES, 0, 3)
  return true
}

function renderPaper(
  g: WebGL2RenderingContext,
  info: TextMaterialInfo,
  o: Overlay,
  entry: CacheEntry,
  lay: Layout,
  time: number
): { ok: boolean; destW: number; destH: number } {
  const kind = info.paper!
  if (!entry.paperTex || !entry.paperW || !entry.paperH) {
    return { ok: false, destW: lay.bw, destH: lay.bh }
  }
  const fs =
    kind === 'metal' ? liquidMetalFragmentShader : kind === 'heat' ? heatmapFragmentShader : gemSmokeFragmentShader
  const p = compileProgram(g, 'paper:' + kind, PAPER_VS, fs, 'a_position')
  if (!p) return { ok: false, destW: lay.bw, destH: lay.bh }

  const scaleX = entry.paperScaleX ?? 1
  const scaleY = entry.paperScaleY ?? 1
  const destW = lay.bw * scaleX
  const destH = lay.bh * scaleY
  const aspect = entry.paperW / Math.max(1, entry.paperH)
  const rw = Math.max(16, Math.min(1600, Math.round((destW * lay.resScale) / 2) * 2))
  const rh = Math.max(16, Math.min(1600, Math.round(rw / Math.max(aspect, 1e-4) / 2) * 2))
  if (glCanvas!.width !== rw || glCanvas!.height !== rh) {
    glCanvas!.width = rw
    glCanvas!.height = rh
  }
  g.viewport(0, 0, rw, rh)
  g.clearColor(0, 0, 0, 0)
  g.clear(g.COLOR_BUFFER_BIT)
  g.useProgram(p)
  g.bindBuffer(g.ARRAY_BUFFER, quadBuf)
  g.enableVertexAttribArray(0)
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0)

  const u = (name: string) => g.getUniformLocation(p, name)
  const depth = o.matDepth ?? 1
  g.uniform2f(u('u_resolution'), rw, rh)
  g.uniform1f(u('u_imageAspectRatio'), aspect)
  g.uniform1f(u('u_time'), time)

  g.activeTexture(g.TEXTURE0)
  g.bindTexture(g.TEXTURE_2D, entry.paperTex)
  g.uniform1i(u('u_image'), 0)

  const back = [0, 0, 0, 0]
  g.uniform4fv(u('u_colorBack'), back)

  if (kind === 'metal') {
    const tint = getShaderColorFromString(o.color || '#ffffff')
    g.uniform4fv(u('u_colorTint'), tint)
    g.uniform1f(u('u_repetition'), 2.6 + 0.8 * depth)
    g.uniform1f(u('u_softness'), 0.14)
    g.uniform1f(u('u_shiftRed'), 0.32 * depth)
    g.uniform1f(u('u_shiftBlue'), 0.32 * depth)
    g.uniform1f(u('u_distortion'), 0.09 * depth)
    g.uniform1f(u('u_contour'), 0.5)
    g.uniform1f(u('u_angle'), 70)
    g.uniform1f(u('u_shape'), 0)
    g.uniform1i(u('u_isImage'), 1)
  } else if (kind === 'heat') {
    const c1 = o.color || '#2f63e7'
    const c2 = o.matColor2 || '#ff4c00'
    const stops = ['#11206a', '#1f3ba2', c1, '#6bd7ff', '#ffe679', '#ff991e', c2].map(c => getShaderColorFromString(c))
    const flat = new Float32Array(10 * 4)
    stops.forEach((s, i) => flat.set(s, i * 4))
    g.uniform4fv(u('u_colors'), flat)
    g.uniform1f(u('u_colorsCount'), stops.length)
    g.uniform1f(u('u_contour'), 0.5)
    g.uniform1f(u('u_angle'), 0)
    g.uniform1f(u('u_noise'), 0)
    g.uniform1f(u('u_innerGlow'), Math.min(1, 0.52 * depth))
    g.uniform1f(u('u_outerGlow'), Math.min(0.85, 0.34 * depth))
  } else {
    const c1 = o.color || '#2f6bff'
    const c2 = o.matColor2 || '#ff7a3c'
    const stops = ['#0b1d4f', c1, c2, '#ffe3b8'].map(c => getShaderColorFromString(c))
    const flat = new Float32Array(6 * 4)
    stops.forEach((s, i) => flat.set(s, i * 4))
    g.uniform4fv(u('u_colors'), flat)
    g.uniform1f(u('u_colorsCount'), stops.length)
    g.uniform4fv(u('u_colorInner'), getShaderColorFromString('#ffffff'))
    g.uniform1f(u('u_innerDistortion'), Math.min(1.5, 0.8 * depth))
    g.uniform1f(u('u_outerDistortion'), Math.min(1.5, 0.6 * depth))
    g.uniform1f(u('u_outerGlow'), 0.5)
    g.uniform1f(u('u_innerGlow'), 1)
    g.uniform1f(u('u_offset'), 0)
    g.uniform1f(u('u_angle'), 0)
    g.uniform1f(u('u_size'), 0.8)
    g.uniform1f(u('u_shape'), 0)
    g.uniform1i(u('u_isImage'), 1)
  }

  g.drawArrays(g.TRIANGLES, 0, 6)
  if (kind !== 'metal') {
    // glow and smoke reach past the picture they are drawn in: let them run out before its edge, never over the letters
    const m = compileProgram(g, 'paper:fade', PAPER_VS, FADE_FS, 'a_position')
    if (m) {
      g.useProgram(m)
      g.uniform2f(g.getUniformLocation(m, 'u_resolution'), rw, rh)
      g.uniform2f(
        g.getUniformLocation(m, 'u_inner'),
        Math.min(0.97, lay.textW / Math.max(1, destW)),
        Math.min(0.97, lay.textH / Math.max(1, destH))
      )
      g.enable(g.BLEND)
      g.blendFunc(g.ZERO, g.SRC_ALPHA)
      g.drawArrays(g.TRIANGLES, 0, 6)
      g.disable(g.BLEND)
    }
  }
  return { ok: true, destW, destH }
}

/**
 * Draws a shader-material text overlay into `g` (which is already translated, rotated, scaled and clipped
 * to the overlay's local space). Returns `{ w, h }` of the laid-out text box on success, or `null` to fall
 * back to flat 2D fillText (e.g. if WebGL2 is unavailable or a Paper texture is still warming up).
 */
export function drawMaterialText(
  g2d: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  o: Overlay,
  t: number,
  uIn: number,
  W: number,
  H: number,
  k: number,
  cx: number,
  cy: number,
  scale: number,
  bgSrc?: CanvasImageSource
): { w: number; h: number } | null {
  const info = textMaterialInfo(o.material)
  if (!info) return null
  const g = getGL()
  if (!g || !glCanvas) return null

  const lay = computeLayout(o, W, H, k, info.paper)
  const entry = ensureEntry(g, o, info, lay)
  const speed = o.matSpeed ?? 1
  // Deterministic shader clock relative to overlay start (offset slightly so t=0 has rich motion)
  const shaderTime = Math.max(0, t - o.start) * speed + (info.paper ? 1.8 : 2.2)

  let destW = lay.bw
  let destH = lay.bh
  if (info.paper) {
    const res = renderPaper(g, info, o, entry, lay, shaderTime)
    if (!res.ok) return null
    destW = res.destW
    destH = res.destH
  } else {
    const hasBg = info.usesBg ? extractBackdrop(g, bgSrc, W, H, cx, cy, o.rot, scale, lay) : false
    if (!renderOwn(g, info, o, entry, lay, shaderTime, uIn, hasBg)) return null
  }

  g2d.save()
  g2d.imageSmoothingEnabled = true
  g2d.imageSmoothingQuality = 'high'
  g2d.drawImage(glCanvas, -destW / 2, -destH / 2, destW, destH)
  g2d.restore()
  return { w: lay.textW, h: lay.textH }
}
