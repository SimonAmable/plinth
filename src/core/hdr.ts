import { envs } from './compose'
import { addFile, onFrame, store } from './media'
import type { Doc } from './doc'
import { ENV, ENVS, envDef, type Sun } from '../engine/environments'
/** Light maps are this wide. Enough to see window frames in polished metal. */
const LW = 1024,
  LH = 512
/** Pictures of the surroundings, for showing them behind the scene. */
export const panos = new Map<string, ImageBitmap | OffscreenCanvas>()
/** Where the light of a file's surroundings comes from. */
export const suns = new Map<string, Sun>()

interface Rgbe {
  W: number
  H: number
  /** calls back with every row, four bytes a pixel */ rows(f: (y: number, row: Uint8Array) => void): void
}
function radiance(b: Uint8Array): Rgbe {
  let p = 0
  const line = () => {
    let s = ''
    while (p < b.length && b[p] !== 10) s += String.fromCharCode(b[p++])
    p++
    return s
  }
  if (!line().startsWith('#?')) throw new Error('not hdr')
  while (line() !== '') if (p >= b.length) throw new Error('not hdr')
  const m = /-Y (\d+) \+X (\d+)/.exec(line())
  if (!m) throw new Error('layout')
  const H = +m[1],
    W = +m[2],
    row = new Uint8Array(W * 4)
  return {
    W,
    H,
    rows(f) {
      for (let y = 0; y < H; y++) {
        if (b[p] === 2 && b[p + 1] === 2 && W >= 8 && W < 32768) {
          p += 4
          for (let c = 0; c < 4; c++)
            for (let x = 0; x < W;) {
              let n = b[p++]
              if (n > 128) {
                n -= 128
                const v = b[p++]
                while (n-- && x < W) row[x++ * 4 + c] = v
              } else while (n-- && x < W) row[x++ * 4 + c] = b[p++]
            }
        } else {
          row.set(b.subarray(p, p + W * 4))
          p += W * 4
        }
        f(y, row)
      }
    },
  }
}
const power = (e: number) => (e ? 2 ** (e - 136) : 0)
/** Averages a Radiance file down to w by h. */
function shrink(r: Rgbe, w: number, h: number, each?: (y: number, row: Uint8Array) => void) {
  const o = new Float32Array(w * h * 3),
    n = new Uint32Array(w * h)
  r.rows((y, row) => {
    each?.(y, row)
    const y2 = Math.min(h - 1, Math.floor((y * h) / r.H))
    for (let x = 0; x < r.W; x++) {
      const k = power(row[x * 4 + 3]),
        i = y2 * w + Math.min(w - 1, Math.floor((x * w) / r.W))
      o[i * 3] += row[x * 4] * k
      o[i * 3 + 1] += row[x * 4 + 1] * k
      o[i * 3 + 2] += row[x * 4 + 2] * k
      n[i]++
    }
  })
  for (let i = 0; i < n.length; i++) for (let c = 0; c < 3; c++) o[i * 3 + c] /= Math.max(1, n[i])
  return o
}
const LIN = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
})
/** Light from an ordinary picture. `truth` is a small map of the real brightness; without one, white areas are taken for lamps. */
function lightOf(img: CanvasImageSource, truth?: { w: number; h: number; data: Float32Array }) {
  const c = new OffscreenCanvas(LW, LH),
    g = c.getContext('2d', { willReadFrequently: true })!
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, LW, LH)
  const px = g.getImageData(0, 0, LW, LH).data,
    o = new Float32Array(LW * LH * 3)
  for (let i = 0; i < LW * LH; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] = LIN[px[i * 4 + k]]
  if (!truth) {
    for (let i = 0; i < LW * LH; i++) {
      const m = Math.max(o[i * 3], o[i * 3 + 1], o[i * 3 + 2]),
        q = Math.max(0, (m - 0.72) / 0.28),
        k = 1 + 14 * q * q * q
      for (let j = 0; j < 3; j++) o[i * 3 + j] *= k
    }
    return o
  }
  const { w, h, data } = truth,
    sx = LW / w,
    sy = LH / h,
    seen = new Float32Array(w * h * 3)
  for (let y = 0; y < LH; y++)
    for (let x = 0; x < LW; x++) {
      const i = (((y / sy) | 0) * w + ((x / sx) | 0)) * 3,
        j = (y * LW + x) * 3
      for (let k = 0; k < 3; k++) seen[i + k] += o[j + k] / (sx * sy)
    }
  const gain = seen.map((v, i) => Math.min(4000, (data[i] + 1e-4) / (v + 1e-3)))
  for (let y = 0; y < LH; y++) {
    const fy = Math.min(h - 1, Math.max(0, (y + 0.5) / sy - 0.5)),
      y0 = fy | 0,
      y1 = Math.min(h - 1, y0 + 1),
      v = fy - y0
    for (let x = 0; x < LW; x++) {
      const fx = (x + 0.5) / sx - 0.5 + w,
        x0 = (fx | 0) % w,
        x1 = (x0 + 1) % w,
        u = fx - (fx | 0),
        j = (y * LW + x) * 3
      for (let k = 0; k < 3; k++) {
        const a = gain[(y0 * w + x0) * 3 + k] * (1 - u) + gain[(y0 * w + x1) * 3 + k] * u,
          b = gain[(y1 * w + x0) * 3 + k] * (1 - u) + gain[(y1 * w + x1) * 3 + k] * u
        o[j + k] *= a * (1 - v) + b * v
      }
    }
  }
  return o
}
const hex2 = (v: number) =>
  Math.round(Math.min(1, Math.max(0, v)) ** (1 / 2.2) * 255)
    .toString(16)
    .padStart(2, '0')
function keep(id: string, data: Float32Array, w = LW, h = LH) {
  let av = 0,
    n = 0
  const row = (y: number) => Math.sin(((y + 0.5) / h) * Math.PI)
  for (let y = 0; y < h; y++) {
    const s = row(y)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3
      av += ((data[i] + data[i + 1] + data[i + 2]) / 3) * s
      n += s
    }
  }
  const k = 0.7 / Math.max(1e-6, av / n)
  for (let i = 0; i < data.length; i++) data[i] = Math.min(600, data[i] * k)
  // the brightest patch of the upper half, about ten degrees wide
  const cw = w / 32,
    ch = h / 16,
    cell: [number, number, number, number][] = []
  for (let b = 0; b < 9; b++)
    for (let a = 0; a < 32; a++) {
      const t: [number, number, number, number] = [0, 0, 0, b * 32 + a]
      for (let y = b * ch; y < (b + 1) * ch; y += 2)
        for (let x = a * cw; x < (a + 1) * cw; x += 2)
          for (let c = 0; c < 3; c++) t[c] += (data[((y | 0) * w + (x | 0)) * 3 + c] * 4) / (cw * ch)
      cell.push(t)
    }
  const sum = (c: number[]) => c[0] + c[1] + c[2],
    top = cell.reduce((a, c) => (sum(c) > sum(a) ? c : a)),
    a = top[3] % 32,
    b = (top[3] / 32) | 0,
    m = Math.max(top[0], top[1], top[2]),
    ratio = sum(top) / 3 / 0.7
  suns.set(id, {
    az: ((a + 0.5) / 32 - 0.5) * 360,
    el: Math.max(12, 90 - ((b + 0.5) / 16) * 180),
    color: '#' + [0, 1, 2].map(c => hex2(0.35 + (0.65 * top[c]) / m)).join(''),
    hard: Math.min(1, Math.max(0, Math.log2(ratio) / 6)),
  })
  envs.set(id, { w, h, data, gain: 1, rotation: 0, visible: false })
  return id
}
/** A Radiance photo: its light, and the same view brought into the range of a screen. */
function fromHdr(id: string, b: Uint8Array) {
  const r = radiance(b),
    w = Math.min(LW, r.W),
    h = Math.min(LH, r.H),
    st = Math.max(1, Math.ceil(r.W / 4096)),
    pw = Math.floor(r.W / st),
    ph = Math.floor(r.H / st),
    raw = new Float32Array(pw * ph * 3),
    data = shrink(r, w, h, (y, row) => {
      if (y % st || y / st >= ph) return
      for (let x = 0; x < pw; x++) {
        const q = x * st * 4,
          k = power(row[q + 3]),
          i = ((y / st) * pw + x) * 3
        for (let c = 0; c < 3; c++) raw[i + c] = row[q + c] * k
      }
    })
  let av = 0
  for (let i = 0; i < data.length; i++) av += Math.min(data[i], 20) / data.length
  const im = new ImageData(pw, ph)
  for (let i = 0; i < pw * ph; i++) {
    for (let c = 0; c < 3; c++) {
      const v = (raw[i * 3 + c] / Math.max(1e-6, av)) * 0.42,
        t = (v * (1 + v / 9)) / (1 + v)
      im.data[i * 4 + c] = Math.min(1, t) ** (1 / 2.2) * 255
    }
    im.data[i * 4 + 3] = 255
  }
  const c = new OffscreenCanvas(pw, ph)
  c.getContext('2d')!.putImageData(im, 0, 0)
  panos.set(id, c)
  return keep(id, data, w, h)
}
/** An ordinary photo is no panorama. It stands behind the device a quarter turn wide, and mirrored copies fill the rest, so no edge ever shows. */
function allRound(b: ImageBitmap | HTMLCanvasElement | OffscreenCanvas) {
  const a = b.width / b.height
  if (a > 1.9 && a < 2.1) return b as ImageBitmap
  const w = 1024,
    h = Math.round(w / a),
    c = new OffscreenCanvas(w * 4, w * 2),
    g = c.getContext('2d')!,
    rows = Math.ceil((w / h - 0.5) / 1) + 1
  g.imageSmoothingQuality = 'high'
  for (let x = 0; x <= 4; x++)
    for (let y = -rows; y <= rows; y++) {
      g.save()
      g.translate(x * w, w + y * h)
      g.scale(x % 2 ? -1 : 1, y % 2 ? -1 : 1)
      g.drawImage(b, -w / 2, -h / 2, w, h)
      g.restore()
    }
  return c
}
/** A panorama from a file: Radiance .hdr, or any picture the browser reads. */
export async function loadHdr(f: Blob, id = Math.random().toString(36).slice(2, 10), name = (f as File).name ?? '') {
  const b = new Uint8Array(await f.arrayBuffer()),
    hdr = b[0] === 35 && b[1] === 63
  if (hdr) {
    fromHdr(id, b)
    await store.put('media', { id, name: 'light.hdr', blob: f, t: Date.now() }).catch(() => 0)
    return id
  }
  if (/\.(hdr|exr)$/i.test(name)) throw new Error('not hdr')
  const m = await addFile(f, name || 'surroundings.jpg', id)
  if (!m.bitmap) throw new Error('not a picture')
  const all = allRound(m.bitmap)
  panos.set(id, all)
  return keep(id, lightOf(all))
}
const busy = new Map<string, Promise<unknown>>()
const grab = async (u: string) => {
  const r = await fetch(u)
  if (!r.ok) throw new Error(`${u}: ${r.status}`)
  return r.blob()
}
/** Makes sure an environment is there, whether it ships with the app or came from a file. */
export function restoreEnv(id?: string): Promise<unknown> | undefined {
  if (!id || envs.has(id)) return
  let p = busy.get(id)
  if (!p) {
    p = (async () => {
      const e = envDef(id)
      if (e) {
        const [pic, map] = await Promise.all([grab(`env/${e.id}.webp`), grab(`env/${e.id}.hdr`)]),
          bm = await createImageBitmap(pic),
          r = radiance(new Uint8Array(await map.arrayBuffer()))
        panos.set(id, bm)
        keep(id, lightOf(bm, { w: r.W, h: r.H, data: shrink(r, r.W, r.H) }))
      } else if (!id.startsWith(ENV)) {
        const r = await store.get('media', id)
        if (r) await loadHdr(r.blob, id, r.name)
      }
    })()
      .catch(e => console.warn('environment', id, e))
      .finally(() => {
        if (envs.has(id)) busy.delete(id)
        onFrame?.()
      })
    busy.set(id, p)
  }
  return p
}
/** Every environment a document uses, also the ones only some shots use. */
export const envIds = (d: Doc) =>
  new Set([d.rig.envMedia, ...(d.tracks['rig/envMedia'] ?? []).map(k => String(k.v))].filter(Boolean) as string[])
export { ENVS }
