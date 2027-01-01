/** Triangle soup with shared vertices. `mat` holds a material-slot index per triangle. */
export interface MeshData {
  pos: Float32Array
  nrm: Float32Array
  uv?: Float32Array
  idx: Uint32Array
  mat: Uint16Array
  /** slot index -> slot name */
  slots: string[]
  bvh?: Bvh
}
export interface Bvh {
  nodes: Float32Array
  order: Uint32Array
  bounds: Float32Array
}

export function meshBounds(m: MeshData) {
  const b = new Float32Array([1e30, 1e30, 1e30, -1e30, -1e30, -1e30])
  for (let i = 0; i < m.pos.length; i += 3)
    for (let a = 0; a < 3; a++) {
      const v = m.pos[i + a]
      if (v < b[a]) b[a] = v
      if (v > b[a + 3]) b[a + 3] = v
    }
  return b
}

export function mergeMeshes(list: MeshData[]): MeshData {
  let nv = 0,
    ni = 0
  const slots: string[] = []
  for (const m of list) {
    nv += m.pos.length
    ni += m.idx.length
  }
  const hasUv = list.some(m => m.uv)
  const out: MeshData = {
    pos: new Float32Array(nv),
    nrm: new Float32Array(nv),
    idx: new Uint32Array(ni),
    mat: new Uint16Array(ni / 3),
    slots,
    uv: hasUv ? new Float32Array((nv / 3) * 2) : undefined,
  }
  let ov = 0,
    oi = 0
  for (const m of list) {
    out.pos.set(m.pos, ov)
    out.nrm.set(m.nrm, ov)
    if (hasUv && m.uv) out.uv!.set(m.uv, (ov / 3) * 2)
    const base = ov / 3
    for (let i = 0; i < m.idx.length; i++) out.idx[oi + i] = m.idx[i] + base
    const map = m.slots.map(s => {
      let k = slots.indexOf(s)
      if (k < 0) {
        k = slots.length
        slots.push(s)
      }
      return k
    })
    for (let i = 0; i < m.mat.length; i++) out.mat[oi / 3 + i] = map[m.mat[i]]
    ov += m.pos.length
    oi += m.idx.length
  }
  return out
}
