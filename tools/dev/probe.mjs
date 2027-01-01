import { createServer } from 'vite'
const v = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
const P = await v.ssrLoadModule('/src/engine/devices/phone.ts')
for (const r of P.lens({ x: 0, y: 0, r: 8.3, h: 2.15 })) {
  let f = 0,
    n = 0,
    zmin = 9,
    zmax = -9
  for (let i = 0; i < r.idx.length; i += 3) {
    const [a, b, c] = [r.idx[i], r.idx[i + 1], r.idx[i + 2]].map(k => k * 3),
      g = r.pos,
      e = [0, 1, 2].map(k => g[b + k] - g[a + k]),
      h = [0, 1, 2].map(k => g[c + k] - g[a + k]),
      N = [e[1] * h[2] - e[2] * h[1], e[2] * h[0] - e[0] * h[2], e[0] * h[1] - e[1] * h[0]]
    n++
    if (N[0] * r.nrm[a] + N[1] * r.nrm[a + 1] + N[2] * r.nrm[a + 2] < 0) f++
    zmin = Math.min(zmin, g[a + 2])
    zmax = Math.max(zmax, g[a + 2])
  }
  console.log(
    r.slot ?? r.slots,
    'tris',
    n,
    'normal/winding mismatch',
    f,
    'z',
    zmin.toFixed(2),
    zmax.toFixed(2),
    'n0',
    [...r.nrm.slice(0, 3)].map(x => x.toFixed(2)).join(),
    'nLast',
    [...r.nrm.slice(-3)].map(x => x.toFixed(2)).join()
  )
}
await v.close()
process.exit()
