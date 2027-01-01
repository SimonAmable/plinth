import { envs } from './compose'
import { addFile, library, store } from './media'
import type { EnvData } from '../engine/types'
/** Radiance .hdr panorama, reduced to 512 by 256 for lighting. */
export async function loadHdr(f: Blob, id = Math.random().toString(36).slice(2, 10)): Promise<string> {
  const b = new Uint8Array(await f.arrayBuffer())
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
    W2 = Math.min(512, W),
    H2 = Math.min(256, H),
    o = new Float32Array(W2 * H2 * 3),
    cnt = new Uint16Array(W2 * H2),
    row = new Uint8Array(W * 4)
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
    const y2 = Math.min(H2 - 1, Math.floor((y * H2) / H))
    for (let x = 0; x < W; x++) {
      const e = row[x * 4 + 3]
      const k = e ? 2 ** (e - 136) : 0,
        i = y2 * W2 + Math.min(W2 - 1, Math.floor((x * W2) / W))
      o[i * 3] += row[x * 4] * k
      o[i * 3 + 1] += row[x * 4 + 1] * k
      o[i * 3 + 2] += row[x * 4 + 2] * k
      cnt[i]++
    }
  }
  let av = 0
  for (let i = 0; i < cnt.length; i++)
    for (let c = 0; c < 3; c++) {
      o[i * 3 + c] /= Math.max(1, cnt[i])
      av += o[i * 3 + c]
    }
  av /= o.length
  for (let i = 0; i < o.length; i++) o[i] *= 0.7 / Math.max(1e-6, av)
  envs.set(id, { w: W2, h: H2, data: o, gain: 1, rotation: 0, visible: false } as EnvData)
  await store.put('media', { id, name: 'light.hdr', blob: f, t: Date.now() }).catch(() => 0)
  return id
}
export async function restoreEnv(id?: string) {
  if (!id || envs.has(id)) return
  const r = await store.get('media', id)
  if (r) await loadHdr(r.blob, id).catch(() => 0)
}
void addFile
void library
