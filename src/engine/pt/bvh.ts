import type { Bvh, MeshData } from '../geom/mesh'

const BINS = 16
/**
 * Binned-SAH BVH2. Each 64-byte node stores both children's bounds:
 * [lmin, left | lmax, leftCount | rmin, right | rmax, rightCount]. count > 0 marks a leaf range.
 */
export function buildBvh(n: number, bmin: Float32Array, bmax: Float32Array, maxLeaf = 4): Bvh {
  const cen = new Float32Array(n * 3)
  for (let i = 0; i < n * 3; i++) cen[i] = (bmin[i] + bmax[i]) * 0.5
  const order = new Uint32Array(n)
  for (let i = 0; i < n; i++) order[i] = i
  const cap = Math.max(1, n) * 16
  let nodes = new Float32Array(cap)
  const u = new Uint32Array(nodes.buffer)
  let count = 0
  const bnd = (s: number, e: number, o: Float32Array) => {
    o.fill(1e30, 0, 3)
    o.fill(-1e30, 3, 6)
    for (let i = s; i < e; i++) {
      const k = order[i] * 3
      for (let a = 0; a < 3; a++) {
        if (bmin[k + a] < o[a]) o[a] = bmin[k + a]
        if (bmax[k + a] > o[a + 3]) o[a + 3] = bmax[k + a]
      }
    }
  }
  const area = (o: Float32Array, k = 0) => {
    const x = o[k + 3] - o[k],
      y = o[k + 4] - o[k + 1],
      z = o[k + 5] - o[k + 2]
    return x < 0 ? 0 : x * y + y * z + z * x
  }
  const binB = new Float32Array(BINS * 6),
    binN = new Int32Array(BINS),
    rA = new Float32Array(BINS),
    acc = new Float32Array(6)
  const split = (s: number, e: number, nb: Float32Array): number => {
    const m = e - s
    if (m <= 1) return -1
    const cb = [1e30, 1e30, 1e30, -1e30, -1e30, -1e30]
    for (let i = s; i < e; i++) {
      const k = order[i] * 3
      for (let a = 0; a < 3; a++) {
        const c = cen[k + a]
        if (c < cb[a]) cb[a] = c
        if (c > cb[a + 3]) cb[a + 3] = c
      }
    }
    let best = 1e30,
      bAx = -1,
      bBin = 0
    for (let a = 0; a < 3; a++) {
      const lo = cb[a],
        ext = cb[a + 3] - lo
      if (ext < 1e-9) continue
      const sc = (BINS / ext) * 0.99999
      binN.fill(0)
      for (let b = 0; b < BINS; b++) {
        binB.fill(1e30, b * 6, b * 6 + 3)
        binB.fill(-1e30, b * 6 + 3, b * 6 + 6)
      }
      for (let i = s; i < e; i++) {
        const k = order[i] * 3
        const b = ((cen[k + a] - lo) * sc) | 0
        binN[b]++
        const q = b * 6
        for (let c = 0; c < 3; c++) {
          if (bmin[k + c] < binB[q + c]) binB[q + c] = bmin[k + c]
          if (bmax[k + c] > binB[q + 3 + c]) binB[q + 3 + c] = bmax[k + c]
        }
      }
      acc.fill(1e30, 0, 3)
      acc.fill(-1e30, 3, 6)
      for (let b = BINS - 1; b > 0; b--) {
        for (let c = 0; c < 3; c++) {
          acc[c] = Math.min(acc[c], binB[b * 6 + c])
          acc[c + 3] = Math.max(acc[c + 3], binB[b * 6 + 3 + c])
        }
        rA[b] = area(acc)
      }
      acc.fill(1e30, 0, 3)
      acc.fill(-1e30, 3, 6)
      let nl = 0
      for (let b = 0; b < BINS - 1; b++) {
        nl += binN[b]
        for (let c = 0; c < 3; c++) {
          acc[c] = Math.min(acc[c], binB[b * 6 + c])
          acc[c + 3] = Math.max(acc[c + 3], binB[b * 6 + 3 + c])
        }
        if (nl === 0 || nl === m) continue
        const cost = area(acc) * nl + rA[b + 1] * (m - nl)
        if (cost < best) {
          best = cost
          bAx = a
          bBin = b
        }
      }
    }
    const leafCost = area(nb) * m
    if (bAx < 0) {
      if (m <= maxLeaf) return -1
      return s + (m >> 1)
    }
    if (m <= maxLeaf && best + area(nb) * 1.2 >= leafCost) return -1
    const lo = cb[bAx],
      sc = (BINS / (cb[bAx + 3] - lo)) * 0.99999
    let i = s,
      j = e - 1
    while (i <= j) {
      const b = ((cen[order[i] * 3 + bAx] - lo) * sc) | 0
      if (b <= bBin) i++
      else {
        const t = order[i]
        order[i] = order[j]
        order[j] = t
        j--
      }
    }
    return i === s || i === e ? s + (m >> 1) : i
  }
  const root = new Float32Array(6)
  bnd(0, n, root)
  const writeChild = (node: number, side: number, b: Float32Array, idx: number, cnt: number) => {
    const o = node * 16 + side * 8
    nodes[o] = b[0]
    nodes[o + 1] = b[1]
    nodes[o + 2] = b[2]
    u[o + 3] = idx
    nodes[o + 4] = b[3]
    nodes[o + 5] = b[4]
    nodes[o + 6] = b[5]
    u[o + 7] = cnt
  }
  const empty = new Float32Array([1e30, 1e30, 1e30, 1e30, 1e30, 1e30]) // a point at infinity: never hit
  count = 1
  const m0 = n ? split(0, n, root) : -1
  if (m0 < 0) {
    writeChild(0, 0, n ? root : empty, 0, n)
    writeChild(0, 1, empty, 0, 0)
    u[15] = 1 << 30
    if (!n) u[7] = 1 << 30
  } else {
    const stack: number[] = [0, 0, m0, n]
    while (stack.length) {
      const e = stack.pop()!,
        m = stack.pop()!,
        s = stack.pop()!,
        node = stack.pop()!
      for (let side = 0; side < 2; side++) {
        const a = side ? m : s,
          b = side ? e : m
        const bb = new Float32Array(6)
        bnd(a, b, bb)
        const mid = split(a, b, bb)
        if (mid < 0) writeChild(node, side, bb, a, b - a)
        else {
          const c = count++
          writeChild(node, side, bb, c, 0)
          stack.push(c, a, mid, b)
        }
      }
    }
  }
  return { nodes: nodes.slice(0, count * 16), order, bounds: root }
}

export function meshBvh(m: MeshData): Bvh {
  if (m.bvh) return m.bvh
  const n = m.idx.length / 3,
    mn = new Float32Array(n * 3),
    mx = new Float32Array(n * 3)
  for (let t = 0; t < n; t++)
    for (let a = 0; a < 3; a++) {
      const x = m.pos[m.idx[t * 3] * 3 + a],
        y = m.pos[m.idx[t * 3 + 1] * 3 + a],
        z = m.pos[m.idx[t * 3 + 2] * 3 + a]
      mn[t * 3 + a] = Math.min(x, y, z)
      mx[t * 3 + a] = Math.max(x, y, z)
    }
  return (m.bvh = buildBvh(n, mn, mx))
}
