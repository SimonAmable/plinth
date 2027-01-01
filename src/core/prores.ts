import { EncodedPacket, EncodedVideoPacketSource } from 'mediabunny'
/** ProRes 4444 with alpha, written from the published SMPTE RDD 36 bitstream description. Intra only, 10-bit 4:4:4 plus 8-bit lossless alpha. */
const SCAN = [
  0, 1, 8, 9, 2, 3, 10, 11, 16, 17, 24, 25, 18, 19, 26, 27, 4, 5, 12, 20, 13, 6, 7, 14, 21, 28, 29, 22, 15, 23, 30, 31,
  32, 33, 40, 48, 41, 34, 35, 42, 49, 56, 57, 50, 43, 36, 37, 44, 51, 58, 59, 52, 45, 38, 39, 46, 53, 60, 61, 54, 47,
  55, 62, 63,
]
const DC_CB = [0x04, 0x28, 0x28, 0x4d, 0x4d, 0x70, 0x70],
  RUN_CB = [6, 6, 5, 5, 4, 0x29, 0x29, 0x29, 0x29, 0x28, 0x28, 0x28, 0x28, 0x28, 0x28, 0x4c],
  LEV_CB = [4, 0x0a, 5, 6, 4, 0x28, 0x28, 0x28, 0x28, 0x4c]
class Bits {
  b: Uint8Array
  p = 0
  private acc = 0
  private n = 0
  constructor(size: number) {
    this.b = new Uint8Array(size)
  }
  put(n: number, v: number) {
    while (n > 16) {
      this.put(16, Math.floor(v / 2 ** (n - 16)) & 0xffff)
      n -= 16
      v = v % 2 ** n
    }
    if (!n) return
    this.acc = (this.acc << n) | (v & ((1 << n) - 1))
    this.n += n
    while (this.n >= 8) {
      this.n -= 8
      if (this.p >= this.b.length) {
        const q = new Uint8Array(this.b.length * 2)
        q.set(this.b)
        this.b = q
      }
      this.b[this.p++] = this.acc >>> this.n
      this.acc &= (1 << this.n) - 1
    }
  }
  flush() {
    if (this.n) this.put(8 - this.n, 0)
  }
  vlc(cb: number, v: number) {
    const sw = (cb & 3) + 1,
      rice = cb >> 5,
      exp = (cb >> 2) & 7,
      sv = sw << rice
    if (v >= sv) {
      v -= sv - (1 << exp)
      const e = 31 - Math.clz32(v)
      this.put(e - exp + sw, 0)
      this.put(e + 1, v)
    } else {
      this.put(v >> rice, 0)
      this.put(1, 1)
      if (rice) this.put(rice, v)
    }
  }
}
const code = (x: number) => (x << 1) ^ (x >> 31)
// orthonormal 8-point DCT, even/odd split
const C = Array.from({ length: 8 }, (_, k) =>
    Array.from({ length: 4 }, (_, n) => (k ? 0.5 : Math.SQRT1_2 / 2) * Math.cos(((2 * n + 1) * k * Math.PI) / 16))
  ),
  K = new Float32Array(C.flat())
function dct8(b: Float32Array, o: number, s: number) {
  const a = b[o],
    c = b[o + s],
    d = b[o + 2 * s],
    e = b[o + 3 * s],
    f = b[o + 4 * s],
    g = b[o + 5 * s],
    h = b[o + 6 * s],
    i = b[o + 7 * s],
    p0 = a + i,
    p1 = c + h,
    p2 = d + g,
    p3 = e + f,
    m0 = a - i,
    m1 = c - h,
    m2 = d - g,
    m3 = e - f
  for (let k = 0; k < 8; k += 2)
    b[o + k * s] = K[k * 4] * p0 + K[k * 4 + 1] * p1 + K[k * 4 + 2] * p2 + K[k * 4 + 3] * p3
  for (let k = 1; k < 8; k += 2)
    b[o + k * s] = K[k * 4] * m0 + K[k * 4 + 1] * m1 + K[k * 4 + 2] * m2 + K[k * 4 + 3] * m3
}
export function encodeProres(px: Uint8ClampedArray, w: number, h: number, q0 = 3): Uint8Array {
  const mw = (w + 15) >> 4,
    mh = (h + 15) >> 4,
    W = mw * 16,
    H = mh * 16,
    planes = [new Float32Array(W * H), new Float32Array(W * H), new Float32Array(W * H)],
    al = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) {
    const sy = Math.min(y, h - 1) * w
    for (let x = 0; x < W; x++) {
      const i = (sy + Math.min(x, w - 1)) * 4,
        r = px[i] / 255,
        g = px[i + 1] / 255,
        b = px[i + 2] / 255,
        Y = 0.2126 * r + 0.7152 * g + 0.0722 * b,
        o = y * W + x
      planes[0][o] = 64 + 876 * Y
      planes[1][o] = 512 + (896 * (b - Y)) / 1.8556
      planes[2][o] = 512 + (896 * (r - Y)) / 1.5748
      al[o] = px[i + 3]
    }
  }
  const cols: [number, number][] = []
  for (let x = 0; x < mw;) {
    let n = 8
    while (n > mw - x) n >>= 1
    cols.push([x, n])
    x += n
  }
  const slices: Uint8Array[] = [],
    blk = new Float32Array(64),
    coef = new Float32Array(8 * 4 * 64)
  for (let my = 0; my < mh; my++)
    for (const [mx, n] of cols) {
      let q = q0,
        out: Uint8Array
      for (;;) {
        const parts: Uint8Array[] = []
        for (let p = 0; p < 3; p++) {
          const src = planes[p],
            nb = n * 4
          let bi = 0
          for (let m = 0; m < n; m++)
            for (let k = 0; k < 4; k++) {
              const bx = p ? k >> 1 : k & 1,
                by = p ? k & 1 : k >> 1,
                o = (my * 16 + by * 8) * W + (mx + m) * 16 + bx * 8
              for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) blk[y * 8 + x] = src[o + y * W + x]
              for (let y = 0; y < 8; y++) dct8(blk, y * 8, 1)
              for (let x = 0; x < 8; x++) dct8(blk, x, 8)
              coef.set(blk, bi++ * 64)
            }
          const B = new Bits(4096),
            st = 1 / q
          let pd = Math.round((coef[0] - 4096) * st),
            sign = 0,
            cb = 5
          B.vlc(0xb8, code(pd))
          for (let b = 1; b < nb; b++) {
            const dc = Math.round((coef[b * 64] - 4096) * st)
            let d = dc - pd
            const ns = d >> 31
            d = (d ^ sign) - sign
            const c = code(d)
            B.vlc(DC_CB[cb], c)
            cb = Math.min(c, 6)
            sign = ns
            pd = dc
          }
          let pr = 4,
            pl = 2,
            run = 0
          for (let i = 1; i < 64; i++)
            for (let b = 0, s = SCAN[i]; b < nb; b++, s += 64) {
              const v = coef[s] * st,
                a = Math.floor(Math.abs(v) + 0.42)
              if (a) {
                B.vlc(RUN_CB[pr], run)
                B.vlc(LEV_CB[pl], a - 1)
                B.put(1, v < 0 ? 1 : 0)
                pr = Math.min(run, 15)
                pl = Math.min(a, 9)
                run = 0
              } else run++
            }
          B.flush()
          parts.push(B.b.subarray(0, B.p))
        }
        parts.push(alpha(al, W, mx * 16, my * 16, n * 16))
        const len = 8 + parts.reduce((s, p) => s + p.length, 0)
        if (len > 65000 && q < 120) {
          q = Math.ceil(q * 1.6)
          continue
        }
        out = new Uint8Array(len)
        out[0] = 64
        out[1] = q
        for (let i = 0; i < 3; i++) {
          out[2 + i * 2] = parts[i].length >> 8
          out[3 + i * 2] = parts[i].length & 255
        }
        let o = 8
        for (const p of parts) {
          out.set(p, o)
          o += p.length
        }
        break
      }
      slices.push(out)
    }
  const pic = 8 + slices.length * 2 + slices.reduce((s, x) => s + x.length, 0),
    size = 8 + 148 + pic,
    f = new Uint8Array(size),
    v = new DataView(f.buffer)
  v.setUint32(0, size)
  f.set([0x69, 0x63, 0x70, 0x66], 4)
  v.setUint16(8, 148)
  v.setUint16(10, 1)
  f.set([0x70, 0x6c, 0x6e, 0x74], 12)
  v.setUint16(16, w)
  v.setUint16(18, h)
  f.set([0xc0, 0, 1, 1, 1, 1, 0, 3], 20)
  f.fill(4, 28, 156)
  f[156] = 64
  v.setUint32(157, pic)
  v.setUint16(161, slices.length)
  f[163] = 3 << 4
  let t = 164,
    o = 164 + slices.length * 2
  for (const s of slices) {
    v.setUint16(t, s.length)
    t += 2
    f.set(s, o)
    o += s.length
  }
  return f
}
function alpha(a: Uint8Array, W: number, x0: number, y0: number, w: number) {
  const B = new Bits(1024)
  let prev = 255,
    run = 0,
    first = true
  const diff = (c: number) => {
      let d = (c - prev) & 255
      if (d >= 248) d -= 256
      if (d < -8 || d > 8 || !d) {
        B.put(1, 1)
        B.put(8, d & 255)
      } else {
        B.put(1, 0)
        B.put(3, Math.abs(d) - 1)
        B.put(1, d < 0 ? 1 : 0)
      }
      prev = c
    },
    runs = () => {
      if (run) {
        B.put(1, 0)
        B.put(run < 16 ? 4 : 15, run)
      } else B.put(1, 1)
    }
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < w; x++) {
      const c = a[(y0 + y) * W + x0 + x]
      if (first) {
        diff(c)
        first = false
      } else if (c !== prev) {
        runs()
        diff(c)
        run = 0
      } else run++
    }
  runs()
  B.flush()
  return B.b.subarray(0, B.p)
}
export function proresSource(w: number, h: number, fps: number) {
  const source = new EncodedVideoPacketSource('prores')
  let first = true
  void fps
  return {
    source,
    add: async (c: OffscreenCanvas, t: number, dur: number) => {
      const px = c.getContext('2d')!.getImageData(0, 0, w, h).data,
        data = encodeProres(px, w, h)
      await source.add(
        new EncodedPacket(data, 'key', t, dur),
        first
          ? {
              decoderConfig: {
                codec: 'ap4h',
                codedWidth: w,
                codedHeight: h,
                colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false },
              },
            }
          : undefined
      )
      first = false
    },
  }
}
