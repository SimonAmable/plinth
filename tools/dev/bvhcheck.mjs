// CPU-side sanity check of BVH layout for tiny and random sets: walks the tree like the shader does, with a step limit.
import { createServer } from 'vite'
const v = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
const { buildBvh } = await v.ssrLoadModule('/src/engine/pt/bvh.ts')
let bad = 0
for (const n of [0, 1, 2, 3, 5, 9, 100, 5000])
  for (const same of [false, true]) {
    const mn = new Float32Array(n * 3),
      mx = new Float32Array(n * 3)
    for (let i = 0; i < n * 3; i++) {
      mn[i] = same ? 1 : Math.random() * 10
      mx[i] = mn[i] + 0.1
    }
    const b = buildBvh(n, mn, mx, 4),
      u = new Uint32Array(b.nodes.buffer, b.nodes.byteOffset, b.nodes.length),
      seen = new Set(),
      st = [0]
    let steps = 0,
      depth = 0,
      maxLeaf = 0
    while (st.length && steps++ < 1e5) {
      depth = Math.max(depth, st.length)
      const k = st.pop() * 16
      for (const s of [0, 8]) {
        const c = u[k + s + 7],
          i = u[k + s + 3]
        if (c > 0xffffff) continue
        if (c) {
          maxLeaf = Math.max(maxLeaf, c)
          for (let q = i; q < i + c; q++) seen.add(b.order[q])
        } else st.push(i)
      }
    }
    const ok = seen.size === n && steps < 1e5 && maxLeaf <= 64 && depth < 28
    if (!ok) bad++
    console.log(ok ? 'ok ' : 'BAD', { n, same, steps, depth, maxLeaf, seen: seen.size })
  }
await v.close()
process.exit(bad ? 1 : 0)
