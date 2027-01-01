import { kernelWGSL, MAX_SCREENS } from './kernel.wgsl'
import { bloomWGSL, compositeWGSL, finalWGSL, resolveWGSL, temporalWGSL } from './post.wgsl'
import { buildBvh, meshBvh } from './bvh'
import type { MeshData } from '../geom/mesh'
import { loadDenoiser, type Denoiser } from 'oidn-webgpu'
import type { Backdrop, CameraState, EnvData, Grade, LightDef, Material, RenderScene } from '../types'
import { TONES } from '../types'

const F16 = new Float32Array(1),
  U32 = new Uint32Array(F16.buffer)
function half(v: number) {
  F16[0] = v
  const x = U32[0]
  const s = (x >> 16) & 0x8000
  let e = ((x >> 23) & 0xff) - 112
  const m = (x >> 13) & 0x3ff
  if (e <= 0) return s
  if (e >= 31) return s | 0x7bff
  return s | (e << 10) | m
}
function oct(x: number, y: number, z: number) {
  const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1
  let a = x / l,
    b = y / l
  if (z < 0) {
    const t = a
    a = (1 - Math.abs(b)) * (a >= 0 ? 1 : -1)
    b = (1 - Math.abs(t)) * (b >= 0 ? 1 : -1)
  }
  return (((Math.round(b * 32767) & 0xffff) << 16) | (Math.round(a * 32767) & 0xffff)) >>> 0
}
const sub = GPUBufferUsageSafe()
function GPUBufferUsageSafe() {
  const g = globalThis as any
  return g.GPUBufferUsage ?? { STORAGE: 128, COPY_DST: 8, COPY_SRC: 4, UNIFORM: 64, MAP_READ: 1 }
}

export async function requestGpu(): Promise<GPUDevice | null> {
  const ad = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' })
  if (!ad) return null
  const L = ad.limits
  const feats = (['shader-f16', 'subgroups', 'timestamp-query', 'float32-filterable'] as GPUFeatureName[]).filter(f =>
    ad.features.has(f)
  )
  return ad.requestDevice({
    requiredFeatures: feats,
    requiredLimits: {
      maxStorageBufferBindingSize: L.maxStorageBufferBindingSize,
      maxBufferSize: L.maxBufferSize,
      maxTextureDimension2D: L.maxTextureDimension2D,
      maxComputeInvocationsPerWorkgroup: L.maxComputeInvocationsPerWorkgroup,
      maxComputeWorkgroupSizeX: L.maxComputeWorkgroupSizeX,
      maxComputeWorkgroupSizeY: L.maxComputeWorkgroupSizeY,
      maxComputeWorkgroupStorageSize: L.maxComputeWorkgroupStorageSize,
      maxStorageBuffersPerShaderStage: L.maxStorageBuffersPerShaderStage,
    },
  })
}

export interface Window2 {
  x: number
  y: number
  w: number
  h: number
}
export class PathTracer {
  readonly dev: GPUDevice
  private pipe!: GPUComputePipeline
  private bgl0!: GPUBindGroupLayout
  private bgl1!: GPUBindGroupLayout
  private resolvePipe!: GPUComputePipeline
  private tempPipe!: GPUComputePipeline
  private compPipe!: GPURenderPipeline
  private downPipe!: GPURenderPipeline
  private upPipe!: GPURenderPipeline
  private finalPipes = new Map<string, GPURenderPipeline>()
  private finalMod!: GPUShaderModule
  private ubo: GPUBuffer
  private compU: GPUBuffer
  private finU: GPUBuffer
  private resU: GPUBuffer
  private tempU: GPUBuffer
  private bloomU: GPUBuffer[] = []
  private geo = new Map<MeshData, { root: number; tri: number }>()
  private geoList: MeshData[] = []
  private bNodes?: GPUBuffer
  private bTriV?: GPUBuffer
  private bTriS?: GPUBuffer
  private bInst?: GPUBuffer
  private bMats?: GPUBuffer
  private bLights?: GPUBuffer
  private bCdf?: GPUBuffer
  private nodesCpu = new Float32Array(0)
  private tlasCap = 4096
  private blasFloats = 0
  private acc?: GPUBuffer
  private bCol?: GPUBuffer
  private bAlb?: GPUBuffer
  private bNrm?: GPUBuffer
  private bSh?: GPUBuffer
  private dnCol?: GPUBuffer
  private dnSh?: GPUBuffer
  private bFl?: GPUBuffer
  private dnFl?: GPUBuffer
  private bDepth?: GPUBuffer
  private prevCol?: GPUBuffer
  private prevAlb?: GPUBuffer
  private prevNrm?: GPUBuffer
  private tempOut?: GPUBuffer
  private prevCam: CameraState | null = null
  private hasTemp = false
  private g0?: GPUBindGroup
  private g1?: GPUBindGroup
  private dirty0 = true
  private dirty1 = true
  private envTex: GPUTexture
  private envKey: unknown = null
  private envSize = [1, 1]
  private matTex: GPUTexture
  private blackTex: GPUTexture
  private screens: (GPUTexture | null)[] = Array(MAX_SCREENS).fill(null)
  private samp: GPUSampler
  private sampRep: GPUSampler
  private mip?: GPURenderPipeline
  private hdr?: GPUTexture
  private flat?: GPUTexture
  private bloomT: GPUTexture[] = []
  private bgTex: GPUTexture | null = null
  private dn = new Map<string, Promise<Denoiser>>()
  private haveDn = false
  private haveShadow = false
  size = { w: 0, h: 0 }
  full = { w: 0, h: 0 }
  win = { x: 0, y: 0 }
  samples = 0
  seed = 1
  private scene?: RenderScene
  private cam?: CameraState
  maxBounces = 6
  clamp = 12
  weightsUrl = 'weights/'

  constructor(dev: GPUDevice) {
    this.dev = dev
    this.ubo = dev.createBuffer({ size: 272, usage: sub.UNIFORM | sub.COPY_DST })
    this.compU = dev.createBuffer({ size: 256, usage: sub.UNIFORM | sub.COPY_DST })
    this.finU = dev.createBuffer({ size: 80, usage: sub.UNIFORM | sub.COPY_DST })
    this.resU = dev.createBuffer({ size: 16, usage: sub.UNIFORM | sub.COPY_DST })
    this.tempU = dev.createBuffer({ size: 160, usage: sub.UNIFORM | sub.COPY_DST })
    this.samp = dev.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
      mipmapFilter: 'linear',
      maxAnisotropy: 1,
    })
    this.sampRep = dev.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
      mipmapFilter: 'linear',
      addressModeU: 'repeat',
      addressModeV: 'repeat',
    })
    this.blackTex = this.tex(1, 1, 'rgba8unorm')
    this.envTex = this.tex(1, 1, 'rgba16float')
    this.matTex = dev.createTexture({ size: [1, 1, 2], format: 'rgba8unorm', usage: 4 | 2 })
  }
  private noise!: GPUTexture
  private makeNoise() {
    const n = 64,
      v = new Uint8Array(n ** 3),
      o = new Uint8Array(n ** 3 * 4)
    let x = 0x9e3779b9
    for (let i = 0; i < v.length; i++) {
      x ^= x << 13
      x ^= x >>> 17
      x ^= x << 5
      v[i] = x >>> 24
    }
    const at = (a: number, b: number, c: number) => v[(a & 63) + (b & 63) * 64 + c * 4096]
    let k = 0
    for (let c = 0; c < n; c++)
      for (let b = 0; b < n; b++)
        for (let a = 0; a < n; a++) {
          o[k++] = at(a, b, c)
          o[k++] = at(a + 1, b, c)
          o[k++] = at(a, b + 1, c)
          o[k++] = at(a + 1, b + 1, c)
        }
    this.noise = this.dev.createTexture({ size: [n, n, n], dimension: '3d', format: 'rgba8unorm', usage: 4 | 2 })
    this.dev.queue.writeTexture({ texture: this.noise }, o, { bytesPerRow: n * 4, rowsPerImage: n }, [n, n, n])
  }
  private tex(w: number, h: number, format: GPUTextureFormat, mips = 1) {
    return this.dev.createTexture({ size: [w, h], format, mipLevelCount: mips, usage: 4 | 2 | 16 | 1 })
  }

  async init() {
    this.makeNoise()
    const d = this.dev,
      C = 4,
      st = (b: number, t: GPUBufferBindingType) => ({ binding: b, visibility: C, buffer: { type: t } })
    this.bgl0 = d.createBindGroupLayout({
      entries: [
        st(0, 'uniform'),
        ...[1, 2, 3, 4, 5, 6, 7].map(i => st(i, 'read-only-storage')),
        st(8, 'storage'),
        st(9, 'storage'),
      ],
    })
    this.bgl1 = d.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: C, sampler: {} },
        { binding: 1, visibility: C, texture: {} },
        { binding: 2, visibility: C, texture: { viewDimension: '2d-array' } },
        { binding: 3, visibility: C, sampler: {} },
        ...Array.from({ length: MAX_SCREENS }, (_, i) => ({ binding: 4 + i, visibility: C, texture: {} })),
        { binding: 4 + MAX_SCREENS, visibility: C, texture: { viewDimension: '3d' } },
      ],
    })
    const mod = d.createShaderModule({ code: kernelWGSL, label: 'kernel' })
    await this.check(mod, 'kernel')
    const rm = d.createShaderModule({ code: resolveWGSL }),
      tm = d.createShaderModule({ code: temporalWGSL }),
      cm = d.createShaderModule({ code: compositeWGSL }),
      bm = d.createShaderModule({ code: bloomWGSL })
    this.finalMod = d.createShaderModule({ code: finalWGSL })
    await Promise.all([
      this.check(rm, 'resolve'),
      this.check(tm, 'temporal'),
      this.check(cm, 'composite'),
      this.check(bm, 'bloom'),
      this.check(this.finalMod, 'final'),
    ])
    const full = (m: GPUShaderModule, entryPoint: string, format: GPUTextureFormat, blend?: GPUBlendState, n = 1) =>
      d.createRenderPipelineAsync({
        layout: 'auto',
        vertex: { module: m, entryPoint: 'vs' },
        fragment: { module: m, entryPoint, targets: Array(n).fill({ format, blend }) },
      })
    const add: GPUBlendState = {
      color: { srcFactor: 'one', dstFactor: 'one' },
      alpha: { srcFactor: 'one', dstFactor: 'one' },
    }
    ;[this.pipe, this.resolvePipe, this.tempPipe, this.compPipe, this.downPipe, this.upPipe] = await Promise.all([
      d.createComputePipelineAsync({
        layout: d.createPipelineLayout({ bindGroupLayouts: [this.bgl0, this.bgl1] }),
        compute: { module: mod, entryPoint: 'main' },
      }),
      d.createComputePipelineAsync({ layout: 'auto', compute: { module: rm, entryPoint: 'main' } }),
      d.createComputePipelineAsync({ layout: 'auto', compute: { module: tm, entryPoint: 'main' } }),
      full(cm, 'fs', 'rgba16float', undefined, 2),
      full(bm, 'down', 'rgba16float'),
      full(bm, 'up', 'rgba16float', add),
    ])
  }
  private async check(m: GPUShaderModule, n: string) {
    const i = await m.getCompilationInfo()
    const e = i.messages.filter(x => x.type === 'error')
    if (e.length) throw new Error(`${n}: ` + e.map(x => `${x.lineNum}:${x.linePos} ${x.message}`).join('\n'))
  }
  private buf(data: ArrayBufferView | number, usage = sub.STORAGE | sub.COPY_DST) {
    const n = typeof data === 'number' ? data : data.byteLength
    const b = this.dev.createBuffer({ size: Math.max(16, (n + 3) & ~3), usage })
    if (typeof data !== 'number') this.dev.queue.writeBuffer(b, 0, data as any)
    return b
  }

  /** Upload unique meshes. Only rebuilds when the set of meshes changes. */
  private syncGeometry(list: MeshData[]) {
    if (list.length === this.geoList.length && list.every((m, i) => m === this.geoList[i])) return
    this.geoList = list
    this.geo.clear()
    let nn = 0,
      nt = 0
    for (const m of list) {
      nn += meshBvh(m).nodes.length
      nt += m.idx.length / 3
    }
    this.blasFloats = nn
    const nodes = (this.nodesCpu = new Float32Array(nn + this.tlasCap * 16)),
      nu = new Uint32Array(nodes.buffer)
    const tv = new Float32Array(nt * 12),
      ts = new Uint32Array(nt * 8)
    let on = 0,
      ot = 0
    for (const m of list) {
      const b = m.bvh!,
        src = new Uint32Array(b.nodes.buffer, b.nodes.byteOffset, b.nodes.length),
        base = on / 16,
        n = m.idx.length / 3
      nu.set(src, on)
      for (let i = on; i < on + b.nodes.length; i += 16)
        for (const s of [0, 8]) {
          const c = nu[i + s + 7]
          if (c === 0) nu[i + s + 3] += base
          else if (c < 1 << 29) nu[i + s + 3] += ot
        }
      for (let k = 0; k < n; k++) {
        const t = b.order[k],
          o = (ot + k) * 12,
          q = (ot + k) * 8,
          a = m.idx[t * 3],
          bb = m.idx[t * 3 + 1],
          c = m.idx[t * 3 + 2]
        for (let x = 0; x < 3; x++) {
          const p = m.pos[a * 3 + x]
          tv[o + x] = p
          tv[o + 4 + x] = m.pos[bb * 3 + x] - p
          tv[o + 8 + x] = m.pos[c * 3 + x] - p
        }
        ts[q] = oct(m.nrm[a * 3], m.nrm[a * 3 + 1], m.nrm[a * 3 + 2])
        ts[q + 1] = oct(m.nrm[bb * 3], m.nrm[bb * 3 + 1], m.nrm[bb * 3 + 2])
        ts[q + 2] = oct(m.nrm[c * 3], m.nrm[c * 3 + 1], m.nrm[c * 3 + 2])
        ts[q + 3] = m.mat[t]
        if (m.uv) {
          const h2 = (v: number) => ((half(m.uv![v * 2 + 1]) << 16) | half(m.uv![v * 2])) >>> 0
          ts[q + 4] = h2(a)
          ts[q + 5] = h2(bb)
          ts[q + 6] = h2(c)
        }
      }
      this.geo.set(m, { root: base, tri: ot })
      on += b.nodes.length
      ot += n
    }
    this.bNodes?.destroy()
    this.bTriV?.destroy()
    this.bTriS?.destroy()
    this.bNodes = this.buf(nodes)
    this.bTriV = this.buf(tv)
    this.bTriS = this.buf(ts)
    this.dirty0 = true
  }

  /** `keep` continues the running accumulation, which is how motion blur integrates over the shutter. */
  setScene(sc: RenderScene, keep = false) {
    this.scene = sc
    const uniq: MeshData[] = []
    for (const i of sc.instances) if (!uniq.includes(i.mesh)) uniq.push(i.mesh)
    const same = uniq.length === this.geoList.length && uniq.every(m => this.geo.has(m))
    if (!same) this.syncGeometry(uniq)
    if (!this.bNodes) this.syncGeometry(uniq)
    // materials
    let nm = 0
    const off: number[] = []
    for (const i of sc.instances) {
      off.push(nm)
      nm += i.materials.length
    }
    const mb = new Float32Array(Math.max(1, nm) * MAT_FLOATS),
      mu = new Uint32Array(mb.buffer),
      mi = new Int32Array(mb.buffer)
    sc.instances.forEach((ins, k) => ins.materials.forEach((m, j) => packMat(m, mb, mu, mi, (off[k] + j) * MAT_FLOATS)))
    // instances + TLAS
    const n = sc.instances.length,
      ib = new Float32Array(Math.max(1, n) * 28),
      iu = new Uint32Array(ib.buffer),
      mn = new Float32Array(n * 3),
      mx = new Float32Array(n * 3)
    sc.instances.forEach((ins, k) => {
      const b = ins.mesh.bvh!.bounds,
        M = ins.matrix
      mn.fill(1e30, k * 3, k * 3 + 3)
      mx.fill(-1e30, k * 3, k * 3 + 3)
      for (let c = 0; c < 8; c++) {
        const x = b[c & 1 ? 3 : 0],
          y = b[c & 2 ? 4 : 1],
          z = b[c & 4 ? 5 : 2]
        for (let a = 0; a < 3; a++) {
          const v = M[a] * x + M[a + 4] * y + M[a + 8] * z + M[a + 12]
          mn[k * 3 + a] = Math.min(mn[k * 3 + a], v - 1e-4)
          mx[k * 3 + a] = Math.max(mx[k * 3 + a], v + 1e-4)
        }
      }
    })
    const T = buildBvh(n, mn, mx, 1)
    for (let k = 0; k < n; k++) {
      const ins = sc.instances[T.order[k]],
        M = ins.matrix,
        I = invAffine(M),
        o = k * 28
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 4; c++) {
          ib[o + r * 4 + c] = I[c * 4 + r]
          ib[o + 12 + r * 4 + c] = M[c * 4 + r]
        }
      iu[o + 24] = this.geo.get(ins.mesh)!.root
      iu[o + 25] = off[T.order[k]]
      iu[o + 26] =
        ins.flags | (ins.materials.some(m => m.kind === 'glass' || m.kind === 'thinGlass' || m.screen?.cutout) ? 16 : 0)
    }
    const base = this.blasFloats / 16,
      tu = new Uint32Array(T.nodes.buffer, T.nodes.byteOffset, T.nodes.length)
    for (let i = 0; i < tu.length; i += 16) for (const s of [0, 8]) if (tu[i + s + 7] === 0) tu[i + s + 3] += base
    this.dev.queue.writeBuffer(this.bNodes!, this.blasFloats * 4, T.nodes as any)
    const L = sc.lights.filter(l => l.on !== false && l.power > 0),
      lb = new Float32Array(Math.max(1, L.length) * 28),
      lu = new Uint32Array(lb.buffer)
    L.forEach((l, i) => packLight(l, lb, lu, i * 28))
    this.nLights = L.length
    this.bMats = this.put(this.bMats, mb)
    this.bInst = this.put(this.bInst, ib)
    this.bLights = this.put(this.bLights, lb)
    this.setEnv(sc.env)
    if (!keep) this.samples = 0
  }
  private nLights = 0
  private put(b: GPUBuffer | undefined, d: Float32Array) {
    if (!b || b.size < d.byteLength) {
      b?.destroy()
      this.dirty0 = true
      return this.buf(d)
    }
    this.dev.queue.writeBuffer(b, 0, d as any)
    return b
  }

  private setEnv(e: EnvData) {
    if (e.data === this.envKey) return
    this.envKey = e.data
    const { w, h, data } = e
    this.envTex.destroy()
    this.envTex = this.tex(w, h, 'rgba16float')
    const hf = new Uint16Array(w * h * 4)
    for (let i = 0; i < w * h; i++) {
      hf[i * 4] = half(data[i * 3])
      hf[i * 4 + 1] = half(data[i * 3 + 1])
      hf[i * 4 + 2] = half(data[i * 3 + 2])
      hf[i * 4 + 3] = 0x3c00
    }
    this.dev.queue.writeTexture({ texture: this.envTex }, hf, { bytesPerRow: w * 8 }, [w, h])
    const cdf = new Float32Array(h + 1 + h * (w + 1))
    let tot = 0
    const row = new Float64Array(h)
    for (let y = 0; y < h; y++) {
      const s = Math.sin(((y + 0.5) / h) * Math.PI),
        o = h + 1 + y * (w + 1)
      let a = 0
      for (let x = 0; x < w; x++) {
        const k = (y * w + x) * 3
        a += 0.2126 * data[k] + 0.7152 * data[k + 1] + 0.0722 * data[k + 2] + 1e-5
        cdf[o + x + 1] = a
      }
      for (let x = 1; x <= w; x++) cdf[o + x] /= a
      row[y] = a * s
      tot += row[y]
    }
    let a = 0
    for (let y = 0; y < h; y++) {
      a += row[y]
      cdf[y + 1] = a / tot
    }
    cdf[h] = 1
    this.bCdf?.destroy()
    this.bCdf = this.buf(cdf)
    this.envSize = [w, h]
    this.dirty0 = this.dirty1 = true
  }

  setCamera(c: CameraState, keep = false) {
    this.cam = c
    if (!keep) this.samples = 0
  }
  resetAccumulation() {
    this.samples = 0
  }

  resize(full: { w: number; h: number }, win: Window2 = { x: 0, y: 0, w: full.w, h: full.h }) {
    this.full = { ...full }
    this.win = { x: win.x, y: win.y }
    this.samples = 0
    this.haveDn = false
    if (this.size.w === win.w && this.size.h === win.h && this.acc) return
    for (const b of [
      this.acc,
      this.bCol,
      this.bAlb,
      this.bNrm,
      this.bSh,
      this.dnCol,
      this.dnSh,
      this.bFl,
      this.dnFl,
      this.bDepth,
      this.prevCol,
      this.prevAlb,
      this.prevNrm,
      this.tempOut,
    ])
      b?.destroy()
    this.size = { w: win.w, h: win.h }
    const n = win.w * win.h * 16,
      u = sub.STORAGE | sub.COPY_SRC | sub.COPY_DST
    this.acc = this.dev.createBuffer({ size: n * 4, usage: u })
    const mk = () => this.dev.createBuffer({ size: n, usage: u })
    this.bCol = mk()
    this.bAlb = mk()
    this.bNrm = mk()
    this.bSh = mk()
    this.dnCol = mk()
    this.dnSh = mk()
    this.bFl = mk()
    this.dnFl = mk()
    this.bDepth = this.dev.createBuffer({ size: win.w * win.h * 4, usage: u })
    this.prevCol = mk()
    this.prevAlb = mk()
    this.prevNrm = mk()
    this.tempOut = mk()
    this.prevCam = null
    this.dirty0 = true
  }

  /** Bind a texture to a screen slot; mips are regenerated. */
  setScreen(
    i: number,
    src: ImageBitmap | HTMLCanvasElement | OffscreenCanvas | VideoFrame | HTMLVideoElement | null,
    w = 0,
    h = 0
  ) {
    if (!src) {
      if (this.screens[i]) {
        this.screens[i]!.destroy()
        this.screens[i] = null
        this.dirty1 = true
      }
      return
    }
    w ||= (src as any).displayWidth ?? (src as any).videoWidth ?? (src as any).width
    h ||= (src as any).displayHeight ?? (src as any).videoHeight ?? (src as any).height
    this.screens[i] = this.upload(this.screens[i], src, w, h, () => (this.dirty1 = true))
  }
  setBackdropImage(src: ImageBitmap | HTMLCanvasElement | OffscreenCanvas | VideoFrame | null, w = 0, h = 0) {
    if (!src) {
      this.bgTex?.destroy()
      this.bgTex = null
      return
    }
    this.bgTex = this.upload(
      this.bgTex,
      src,
      w || (src as any).displayWidth || (src as any).width,
      h || (src as any).displayHeight || (src as any).height
    )
  }
  private upload(t: GPUTexture | null, src: any, w: number, h: number, onNew?: () => void) {
    const m = this.dev.limits.maxTextureDimension2D
    if (w > m || h > m) {
      const k = Math.min(m / w, m / h),
        c = new OffscreenCanvas(Math.floor(w * k), Math.floor(h * k))
      c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height)
      src = c
      w = c.width
      h = c.height
    }
    if (!t || t.width !== w || t.height !== h) {
      t?.destroy()
      t = this.tex(w, h, 'rgba8unorm-srgb', Math.floor(Math.log2(Math.max(w, h))) + 1)
      onNew?.()
    }
    this.dev.queue.copyExternalImageToTexture({ source: src }, { texture: t, colorSpace: 'srgb' }, [w, h])
    this.genMips(t)
    return t
  }
  setMaterialTextures(layers: ImageBitmap[]) {
    // albedo/normal-rough pairs, equal size
    this.matTex.destroy()
    const s = layers[0].width,
      mips = Math.floor(Math.log2(s)) + 1
    this.matTex = this.dev.createTexture({
      size: [s, s, layers.length],
      format: 'rgba8unorm',
      mipLevelCount: mips,
      usage: 4 | 2 | 16,
      viewFormats: ['rgba8unorm-srgb'],
    })
    layers.forEach((l, i) => {
      this.dev.queue.copyExternalImageToTexture({ source: l }, { texture: this.matTex, origin: [0, 0, i] }, [s, s])
      this.genMips(this.matTex, i)
    })
    this.dirty1 = true
  }
  private mipPipes = new Map<string, GPURenderPipeline>()
  private genMips(t: GPUTexture, layer = 0) {
    let p = this.mipPipes.get(t.format)
    if (!p) {
      const m = this.dev.createShaderModule({
        code: `@group(0) @binding(0) var t: texture_2d<f32>; @group(0) @binding(1) var s: sampler; struct V{@builtin(position) p:vec4f,@location(0) u:vec2f}; @vertex fn vs(@builtin(vertex_index) i:u32)->V{var v:V;let q=vec2f(f32((i<<1u)&2u),f32(i&2u));v.p=vec4f(q*2.0-1.0,0.0,1.0);v.u=vec2f(q.x,1.0-q.y);return v;} @fragment fn fs(v:V)->@location(0) vec4f{return textureSampleLevel(t,s,v.u,0.0);}`,
      })
      p = this.dev.createRenderPipeline({
        layout: 'auto',
        vertex: { module: m, entryPoint: 'vs' },
        fragment: { module: m, entryPoint: 'fs', targets: [{ format: t.format }] },
      })
      this.mipPipes.set(t.format, p)
    }
    const e = this.dev.createCommandEncoder()
    const v = (l: number) =>
      t.createView({ dimension: '2d', baseMipLevel: l, mipLevelCount: 1, baseArrayLayer: layer, arrayLayerCount: 1 })
    for (let l = 1; l < t.mipLevelCount; l++) {
      const r = e.beginRenderPass({ colorAttachments: [{ view: v(l), loadOp: 'clear', storeOp: 'store' }] })
      r.setPipeline(p)
      r.setBindGroup(
        0,
        this.dev.createBindGroup({
          layout: p.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: v(l - 1) },
            { binding: 1, resource: this.samp },
          ],
        })
      )
      r.draw(3)
      r.end()
    }
    this.dev.queue.submit([e.finish()])
  }

  private binds() {
    if (this.dirty0) {
      const b = [
        this.ubo,
        this.bNodes!,
        this.bTriV!,
        this.bTriS!,
        this.bInst!,
        this.bMats!,
        this.bLights!,
        this.bCdf!,
        this.acc!,
        this.bDepth!,
      ]
      this.g0 = this.dev.createBindGroup({
        layout: this.bgl0,
        entries: b.map((buffer, binding) => ({ binding, resource: { buffer } })),
      })
      this.dirty0 = false
    }
    if (this.dirty1) {
      this.g1 = this.dev.createBindGroup({
        layout: this.bgl1,
        entries: [
          { binding: 0, resource: this.samp },
          { binding: 1, resource: this.envTex.createView() },
          { binding: 2, resource: this.matTex.createView({ dimension: '2d-array' }) },
          { binding: 3, resource: this.sampRep },
          ...this.screens.map((s, i) => ({ binding: 4 + i, resource: (s ?? this.blackTex).createView() })),
          { binding: 4 + MAX_SCREENS, resource: this.noise.createView() },
        ],
      })
      this.dirty1 = false
    }
  }
  /** Trace one sample per pixel. `tile` bounds the area per submission to keep the OS watchdog and the UI happy. */
  sample(tile = 1 << 20) {
    const c = this.cam!,
      s = this.scene!,
      { w, h } = this.size
    this.binds()
    const f = new Float32Array(68),
      u = new Uint32Array(f.buffer)
    f.set([...c.pos, Math.tan(c.fovY / 2)], 0)
    f.set([...c.x, this.full.w / this.full.h], 4)
    f.set([...c.y, c.aperture], 8)
    f.set([...c.z, c.focus], 12)
    f.set([c.shift[0], c.shift[1], c.blades, c.bladeRot], 16)
    u.set([w, h, 0, 0], 20)
    u.set([this.full.w, this.full.h, this.win.x, this.win.y], 24)
    u.set([this.samples, this.maxBounces, this.seed, this.nLights], 28)
    f.set([Math.cos(s.env.rotation), Math.sin(s.env.rotation), s.env.gain, s.env.visible ? 1 : 0], 32)
    f.set([0.8, 0.8, 0.8, this.clamp], 36)
    u.set([this.envSize[0], this.envSize[1], this.blasFloats / 16, 0], 40)
    f.set([c.anamorph, c.catEye, c.distort ?? 0, c.wire ? 1 : 0], 44)
    if (c.wire)
      f.set([...c.wire.axis, c.wire.front, ...c.wire.line, c.wire.soft, ...c.wire.fill, 0, ...c.wire.lit, 0], 48)
    const rows = Math.max(8, Math.floor(tile / w / 8) * 8)
    for (let y = 0; y < h; y += rows) {
      u[22] = 0
      u[23] = y
      this.dev.queue.writeBuffer(this.ubo, 0, f as any)
      const e = this.dev.createCommandEncoder(),
        p = e.beginComputePass()
      p.setPipeline(this.pipe)
      p.setBindGroup(0, this.g0!)
      p.setBindGroup(1, this.g1!)
      p.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(Math.min(rows, h - y) / 8))
      p.end()
      this.dev.queue.submit([e.finish()])
    }
    this.samples++
    this.haveDn = false
  }

  private denoiser(small: boolean) {
    const f = small ? 'rt_hdr_alb_nrm_small.tza' : 'rt_hdr_alb_nrm.tza'
    let p = this.dn.get(f)
    if (!p) {
      p = loadDenoiser(new URL(this.weightsUrl + f, document.baseURI).href, {
        hdr: true,
        device: this.dev,
        targetSubmitMs: 40,
      })
      this.dn.set(f, p)
      // a failed download is tried again next time
      p.catch(() => this.dn.delete(f))
    }
    return p
  }
  resolve() {
    this.dev.queue.writeBuffer(this.resU, 0, new Uint32Array([this.size.w, this.size.h, 0, 0]) as any)
    this.dev.queue.writeBuffer(this.resU, 8, new Float32Array([this.samples]) as any)
    const e = this.dev.createCommandEncoder(),
      p = e.beginComputePass()
    p.setPipeline(this.resolvePipe)
    p.setBindGroup(
      0,
      this.dev.createBindGroup({
        layout: this.resolvePipe.getBindGroupLayout(0),
        entries: [this.resU, this.acc!, this.bCol!, this.bAlb!, this.bNrm!, this.bSh!, this.bFl!].map(
          (buffer, binding) => ({ binding, resource: { buffer } })
        ),
      })
    )
    p.dispatchWorkgroups(Math.ceil(this.size.w / 8), Math.ceil(this.size.h / 8))
    p.end()
    this.dev.queue.submit([e.finish()])
  }
  resetTemporal() {
    this.prevCam = null
    this.hasTemp = false
  }
  /** Blend resolved current frame with reprojected previous frame before denoising. */
  reproject(cam: CameraState, blend = 0.62) {
    this.resolve()
    const { w, h } = this.size,
      f = new Float32Array(40),
      u = new Uint32Array(f.buffer),
      pc = this.prevCam
    u.set([w, h, pc ? 1 : 0], 0)
    f[3] = blend
    f.set([...cam.pos, Math.tan(cam.fovY / 2)], 4)
    f.set([...cam.x, this.full.w / this.full.h], 8)
    f.set([...cam.y, cam.shift[0]], 12)
    f.set([...cam.z, cam.shift[1]], 16)
    if (pc) {
      f.set([...pc.pos, Math.tan(pc.fovY / 2)], 20)
      f.set([...pc.x, this.full.w / this.full.h], 24)
      f.set([...pc.y, pc.shift[0]], 28)
      f.set([...pc.z, pc.shift[1]], 32)
    }
    f.set([cam.distort ?? 0, pc?.distort ?? 0], 36)
    this.dev.queue.writeBuffer(this.tempU, 0, f as any)
    const e = this.dev.createCommandEncoder(),
      p = e.beginComputePass()
    p.setPipeline(this.tempPipe)
    p.setBindGroup(
      0,
      this.dev.createBindGroup({
        layout: this.tempPipe.getBindGroupLayout(0),
        entries: [
          this.tempU,
          this.bCol!,
          this.bAlb!,
          this.bNrm!,
          this.prevCol!,
          this.prevAlb!,
          this.prevNrm!,
          this.bDepth!,
          this.tempOut!,
        ].map((buffer, binding) => ({ binding, resource: { buffer } })),
      })
    )
    p.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8))
    p.end()
    const bytes = w * h * 16
    e.copyBufferToBuffer(this.tempOut!, 0, this.bCol!, 0, bytes)
    e.copyBufferToBuffer(this.bCol!, 0, this.prevCol!, 0, bytes)
    e.copyBufferToBuffer(this.bAlb!, 0, this.prevAlb!, 0, bytes)
    e.copyBufferToBuffer(this.bNrm!, 0, this.prevNrm!, 0, bytes)
    this.dev.queue.submit([e.finish()])
    this.prevCam = {
      ...cam,
      pos: [...cam.pos],
      x: [...cam.x],
      y: [...cam.y],
      z: [...cam.z],
      shift: [...cam.shift],
    }
    this.hasTemp = true
  }
  async denoise(opts: { small?: boolean; signal?: AbortSignal; throughput?: boolean } = {}) {
    if (!this.hasTemp) this.resolve()
    this.hasTemp = false
    const D = await this.denoiser(!!opts.small),
      { w: width, h: height } = this.size,
      g = (data: GPUBuffer) => ({ data, width, height })
    const o = {
      signal: opts.signal,
      priority: (opts.throughput ? 'throughput' : 'responsive') as 'throughput' | 'responsive',
      inputScale: 1,
    }
    const r = await D.denoise({ color: g(this.bCol!), albedo: g(this.bAlb!), normal: g(this.bNrm!) } as any, o)
    const cp = (src: GPUBuffer, dst: GPUBuffer) => {
      const e = this.dev.createCommandEncoder()
      e.copyBufferToBuffer(src, 0, dst, 0, width * height * 16)
      this.dev.queue.submit([e.finish()])
    }
    cp((r.output as any).data, this.dnCol!)
    // Only run OIDN on the sharp screen layer if a screen is actually present AND blurred by shallow DoF
    const hasScreen = this.scene!.instances.some(i => i.materials.some(m => m.kind === 'screen'))
    if (hasScreen && (this.cam?.aperture ?? 0) > 0.08) {
      const q = await D.denoise({ color: g(this.bFl!), albedo: g(this.bAlb!), normal: g(this.bNrm!) } as any, o)
      cp((q.output as any).data, this.dnFl!)
    } else cp(this.bFl!, this.dnFl!)
    this.haveShadow = this.scene!.instances.some(i => i.flags & 8)
    if (this.haveShadow) {
      const q = await D.denoise({ color: g(this.bSh!), albedo: g(this.bAlb!), normal: g(this.bNrm!) } as any, o)
      cp((q.output as any).data, this.dnSh!)
    }
    this.haveDn = true
  }

  /** Combine the current window into the full-frame HDR target. `crop` is the region to keep, in window pixels. */
  composite(bg: Backdrop, exposure: number, tone: Grade['tone'], crop?: Window2, clear = true) {
    if (!this.hdr || this.hdr.width !== this.full.w || this.hdr.height !== this.full.h) {
      this.hdr?.destroy()
      this.flat?.destroy()
      this.hdr = this.tex(this.full.w, this.full.h, 'rgba16float')
      this.flat = this.tex(this.full.w, this.full.h, 'rgba16float')
      clear = true
    }
    const useDn = this.haveDn
    if (!useDn) this.resolve()
    const f = new Float32Array(48),
      u = new Uint32Array(f.buffer),
      kinds = { color: 0, linear: 1, radial: 2, image: 3, mesh: 4, none: 5, env: 0, paper: 0 } as const
    u.set(
      [
        this.size.w,
        this.size.h,
        this.win.x,
        this.win.y,
        this.full.w,
        this.full.h,
        TONES.indexOf(tone),
        bg.kind === 'image' && !this.bgTex ? 0 : kinds[bg.kind],
      ],
      0
    )
    f.set([Math.pow(2, exposure), bg.shadow, this.samples, bg.blur ?? 0], 8)
    f.set([...(bg.shadowTint ?? [0, 0, 0]), useDn ? 1 : 0], 12)
    const col = (i: number) => bg.colors[Math.min(i, bg.colors.length - 1)] ?? [1, 1, 1]
    for (let i = 0; i < 4; i++) f.set([...col(i), 1], 16 + i * 4)
    if (bg.kind === 'radial') f.set([...(bg.center ?? [0.5, 0.5])], 24)
    f.set(
      [
        ((bg.angle ?? 0) * Math.PI) / 180,
        bg.spread ?? 0.8,
        this.bgTex ? this.bgTex.width / this.bgTex.height : 1,
        bg.transparent ? 1 : 0,
      ],
      32
    )
    const fd = bg.fade
    f.set(fd ? [fd.x, fd.y, fd.rx, fd.ry, fd.soft, 1] : [0, 0, 1, 1, 0, 0], 36)
    f.set([bg.gain ?? 1, 0], 42)
    f.set(fd?.color ? [...fd.color, 1] : [0, 0, 0, 0], 44)
    this.dev.queue.writeBuffer(this.compU, 0, f as any)
    const c = crop ?? { x: 0, y: 0, w: this.size.w, h: this.size.h },
      e = this.dev.createCommandEncoder(),
      r = e.beginRenderPass({
        colorAttachments: [this.hdr, this.flat!].map(t => ({
          view: t.createView(),
          loadOp: clear ? ('clear' as const) : ('load' as const),
          storeOp: 'store' as const,
          clearValue: [0, 0, 0, 0],
        })),
      })
    r.setPipeline(this.compPipe)
    r.setScissorRect(this.win.x + c.x, this.win.y + c.y, c.w, c.h)
    r.setBindGroup(
      0,
      this.dev.createBindGroup({
        layout: this.compPipe.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.compU } },
          { binding: 1, resource: { buffer: this.acc! } },
          { binding: 2, resource: { buffer: useDn ? this.dnCol! : this.bCol! } },
          { binding: 3, resource: { buffer: useDn && this.haveShadow ? this.dnSh! : this.bSh! } },
          { binding: 4, resource: (this.bgTex ?? this.blackTex).createView() },
          { binding: 5, resource: this.samp },
          { binding: 6, resource: { buffer: useDn ? this.dnFl! : this.bFl! } },
        ],
      })
    )
    r.draw(3)
    r.end()
    this.dev.queue.submit([e.finish()])
  }

  /** Bloom, tone curve and grade from the HDR target into any render target. */
  finish(target: GPUTexture, g: Grade, transparent: boolean, seed = 0) {
    if (transparent) g = { ...g, bloom: 0, halation: 0 }
    const { w, h } = this.full,
      N = 6
    if (
      !this.bloomT.length ||
      this.bloomT[0].width !== Math.max(1, w >> 1) ||
      this.bloomT[0].height !== Math.max(1, h >> 1)
    ) {
      this.bloomT.forEach(t => t.destroy())
      this.bloomT = Array.from({ length: N }, (_, i) =>
        this.tex(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1)), 'rgba16float')
      )
    }
    while (this.bloomU.length < N * 2)
      this.bloomU.push(this.dev.createBuffer({ size: 16, usage: sub.UNIFORM | sub.COPY_DST }))
    const e = this.dev.createCommandEncoder()
    const pass = (
      pipe: GPURenderPipeline,
      src: GPUTexture,
      dst: GPUTexture,
      ui: number,
      v: number[],
      load: GPULoadOp
    ) => {
      this.dev.queue.writeBuffer(this.bloomU[ui], 0, new Float32Array(v) as any)
      const r = e.beginRenderPass({ colorAttachments: [{ view: dst.createView(), loadOp: load, storeOp: 'store' }] })
      r.setPipeline(pipe)
      r.setBindGroup(
        0,
        this.dev.createBindGroup({
          layout: pipe.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: src.createView() },
            { binding: 1, resource: this.samp },
            ...(pipe === this.downPipe || pipe === this.upPipe
              ? [{ binding: 2, resource: { buffer: this.bloomU[ui] } }]
              : []),
            ...(pipe === this.downPipe ? [{ binding: 3, resource: this.flat!.createView() }] : []),
          ],
        })
      )
      r.draw(3)
      r.end()
    }
    const glare = g.glare ?? 0,
      streak = g.streak ?? 0,
      bloom = g.bloom ?? 0,
      hasBloom = bloom > 0.001 || glare > 0.001 || g.halation > 0.001 || streak > 0.001
    if (hasBloom) {
      const bw = bloom * 0.55 + g.halation * 0.35 + streak * 0.4,
        gl = glare * 0.45
      for (let i = 0; i < N; i++)
        pass(
          this.downPipe,
          i ? this.bloomT[i - 1] : this.hdr!,
          this.bloomT[i],
          i,
          i ? [0, 0, 0, 0] : [bw, 30, Math.min(g.bloomThreshold || 0.45, 0.55), gl],
          'clear'
        )
      for (let i = N - 1; i > 0; i--) pass(this.upPipe, this.bloomT[i], this.bloomT[i - 1], N + i, [0, 0, 0, 1], 'load')
    }
    const f = new Float32Array(20),
      u = new Uint32Array(f.buffer)
    f.set([target.width, target.height])
    u[2] = TONES.indexOf(g.tone)
    f.set(
      [
        transparent ? 1 : 0,
        bloom > 0.001 || glare > 0.001 ? 0.24 : 0,
        g.vignette,
        g.grain,
        g.aberration,
        g.temperature,
        g.tint,
        g.contrast,
        g.saturation,
        seed % 1000,
        g.halation * 0.28,
        g.lift,
        streak,
        this.cam?.edges ?? 0,
      ],
      3
    )
    this.dev.queue.writeBuffer(this.finU, 0, f as any)
    let p = this.finalPipes.get(target.format)
    if (!p) {
      p = this.dev.createRenderPipeline({
        layout: 'auto',
        vertex: { module: this.finalMod, entryPoint: 'vs' },
        fragment: { module: this.finalMod, entryPoint: 'fs', targets: [{ format: target.format }] },
      })
      this.finalPipes.set(target.format, p)
    }
    const r = e.beginRenderPass({
      colorAttachments: [{ view: target.createView(), loadOp: 'clear', storeOp: 'store' }],
    })
    r.setPipeline(p)
    r.setBindGroup(
      0,
      this.dev.createBindGroup({
        layout: p.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.finU } },
          { binding: 1, resource: this.hdr!.createView() },
          { binding: 2, resource: this.bloomT[0].createView() },
          { binding: 3, resource: this.samp },
          { binding: 4, resource: this.flat!.createView() },
        ],
      })
    )
    r.draw(3)
    r.end()
    this.dev.queue.submit([e.finish()])
  }
  async readPixels(g: Grade, transparent: boolean, seed = 0): Promise<Uint8ClampedArray> {
    const { w, h } = this.full,
      t = this.dev.createTexture({ size: [w, h], format: 'rgba8unorm', usage: 16 | 1 })
    this.finish(t, g, transparent, seed)
    const bpr = Math.ceil((w * 4) / 256) * 256,
      b = this.dev.createBuffer({ size: bpr * h, usage: 1 | 8 }),
      e = this.dev.createCommandEncoder()
    e.copyTextureToBuffer({ texture: t }, { buffer: b, bytesPerRow: bpr }, [w, h])
    this.dev.queue.submit([e.finish()])
    await b.mapAsync(1)
    const s = new Uint8Array(b.getMappedRange()),
      o = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++) o.set(s.subarray(y * bpr, y * bpr + w * 4), y * w * 4)
    b.destroy()
    t.destroy()
    return o
  }
  done() {
    return this.dev.queue.onSubmittedWorkDone()
  }
}

const KIND = { pbr: 0, screen: 1, thinGlass: 2, glass: 3, halo: 4 } as const
const FINISH = {
  none: 0,
  blast: 1,
  brushed: 2,
  weave: 3,
  concrete: 4,
  wood: 5,
  plaster: 6,
  ripple: 7,
  leather: 8,
  marble: 9,
  terrazzo: 10,
} as const
const MAT_FLOATS = 36
function packMat(m: Material, f: Float32Array, u: Uint32Array, i: Int32Array, o: number) {
  const s = m.screen,
    H = m.halo
  if (H) {
    f.set([...H.color, H.mix, H.hue, H.reach, H.b, H.rainbow, 0, 0, 0, H.body], o)
    u[o + 12] = KIND.halo
    u[o + 13] = 0
    f.set([1, 0, 0, 0, 0], o + 14)
    i[o + 19] = H.slot
    f.set([...H.color2, 1.5], o + 20)
    const w = H.wave
    f.set([H.hw, H.hh, H.r, H.size, w.x, w.y, w.hw, w.hh, w.front, w.width, w.amp, H.power], o + 24)
    return
  }
  f.set(
    [
      ...m.color,
      m.metal ?? 0,
      m.rough ?? 0.5,
      m.aniso ?? 0,
      m.coat ?? 0,
      m.coatRough ?? 0.02,
      ...(s ? [s.brightness, s.glow, s.cutout ? 1 : 0] : (m.emission ?? [0, 0, 0])),
      m.spec ?? 0.5,
    ],
    o
  )
  u[o + 12] = KIND[m.kind ?? 'pbr']
  u[o + 13] = FINISH[m.finish ?? 'none']
  f[o + 14] = m.finishScale ?? 1
  f[o + 15] = m.finishStrength ?? 0
  f.set([m.decal ? 1 + m.decal.channel : 0, m.film ?? 0, m.smudge ? -m.smudge : (m.sheen ?? 0)], o + 16)
  i[o + 19] = s ? s.slot : (m.tex ?? -1)
  f.set([...(m.color2 ?? m.color), m.ior ?? 1.5], o + 20)
  if (s)
    f.set(
      [
        s.w / 2,
        s.h / 2,
        s.r,
        s.hole?.x ?? 0,
        0,
        0,
        s.cx,
        s.cy,
        s.hole?.y ?? 0,
        s.hole?.hw ?? 0,
        s.hole?.hh ?? 0,
        s.hole?.r ?? 0,
      ],
      o + 24
    )
  else
    f.set(
      [
        (m.decal?.w ?? 0) / 2,
        (m.decal?.h ?? 0) / 2,
        0,
        0,
        m.texScale ?? 0,
        0,
        0,
        0,
        ...(m.absorb ?? [0, 0, 0]),
        m.misc ?? 0,
      ],
      o + 24
    )
}
function packLight(l: LightDef, f: Float32Array, u: Uint32Array, o: number) {
  const g = l.gobo
  f.set(
    [
      ...l.pos,
      0,
      ...l.u,
      l.w / 2,
      ...l.v,
      l.h / 2,
      ...l.n,
      l.spread ?? 0,
      l.color[0] * l.power,
      l.color[1] * l.power,
      l.color[2] * l.power,
      l.edge ?? 0.25,
    ],
    o
  )
  u[o + 3] = l.shape === 'disc' ? 1 : 0
  f.set(
    [g ? g.kind : 0, g?.distance ?? 1, g?.scale ?? 1, g?.rotation ?? 0, l.gradient ?? 0, 0, l.w * l.h, g?.seed ?? 0],
    o + 20
  )
  u[o + 25] = (l.visible ? 1 : 0) | (l.reflect === false ? 0 : 2)
}
export function invAffine(m: ArrayLike<number>) {
  const a = m[0],
    b = m[4],
    c = m[8],
    d = m[1],
    e = m[5],
    f = m[9],
    g = m[2],
    h = m[6],
    i = m[10],
    A = e * i - f * h,
    B = f * g - d * i,
    C = d * h - e * g,
    k = 1 / (a * A + b * B + c * C),
    r = new Float32Array(16)
  r[0] = A * k
  r[4] = (c * h - b * i) * k
  r[8] = (b * f - c * e) * k
  r[1] = B * k
  r[5] = (a * i - c * g) * k
  r[9] = (c * d - a * f) * k
  r[2] = C * k
  r[6] = (b * g - a * h) * k
  r[10] = (a * e - b * d) * k
  for (let x = 0; x < 3; x++) r[12 + x] = -(r[x] * m[12] + r[x + 4] * m[13] + r[x + 8] * m[14])
  r[15] = 1
  return r
}
