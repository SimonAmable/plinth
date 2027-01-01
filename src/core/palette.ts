/** Brand colours from a picture: the strongest hues, plus quiet versions for sets. */
export function palette(src: CanvasImageSource & { width: any; height: any }): string[] {
  const c = new OffscreenCanvas(64, 64),
    g = c.getContext('2d')!
  g.drawImage(src, 0, 0, 64, 64)
  const p = g.getImageData(0, 0, 64, 64).data,
    bins = new Map<number, [number, number, number, number]>()
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i],
      G = p[i + 1],
      b = p[i + 2],
      mx = Math.max(r, G, b),
      mn = Math.min(r, G, b),
      sat = mx ? (mx - mn) / mx : 0,
      k = ((r >> 5) << 6) | ((G >> 5) << 3) | (b >> 5),
      w = 0.15 + sat * sat * (mx / 255),
      q = bins.get(k) ?? [0, 0, 0, 0]
    q[0] += r * w
    q[1] += G * w
    q[2] += b * w
    q[3] += w
    bins.set(k, q)
  }
  const l = [...bins.values()].sort((a, b) => b[3] - a[3]).map(q => [q[0] / q[3], q[1] / q[3], q[2] / q[3]]),
    out: number[][] = []
  for (const q of l) {
    if (out.every(o => Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]) > 60)) out.push(q)
    if (out.length === 4) break
  }
  while (out.length < 4) {
    const o = out[out.length - 1] ?? [200, 200, 200]
    out.push(o.map(v => v + (255 - v) * 0.45))
  }
  return out.map(q => '#' + q.map(v => Math.round(Math.min(255, v)).toString(16).padStart(2, '0')).join(''))
}
/** Onset peaks from the energy envelope. */
export function findBeats(b: AudioBuffer): number[] {
  const d = b.getChannelData(0),
    hop = Math.round(b.sampleRate * 0.0116),
    n = Math.floor(d.length / hop),
    e = new Float32Array(n)
  let lp = 0
  for (let i = 0; i < n; i++) {
    let s = 0
    for (let k = i * hop; k < (i + 1) * hop; k++) {
      lp += (d[k] - lp) * 0.03
      s += lp * lp * 6 + d[k] * d[k] * 0.4
    }
    e[i] = Math.log(1e-6 + s)
  }
  const o = new Float32Array(n)
  for (let i = 1; i < n; i++) o[i] = Math.max(0, e[i] - e[i - 1])
  const r: number[] = []
  let last = -99
  for (let i = 3; i < n - 3; i++) {
    let m = 0,
      c = 0
    for (let k = Math.max(0, i - 40); k < Math.min(n, i + 40); k++) {
      m += o[k]
      c++
    }
    if (o[i] > (m / c) * 2.4 + 0.12 && o[i] >= o[i - 1] && o[i] >= o[i + 1] && i - last > 20) {
      r.push((i * hop) / b.sampleRate)
      last = i
    }
  }
  return r
}
