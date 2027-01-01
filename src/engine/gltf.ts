import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { Mesh, Vector3, Matrix3 } from 'three'
import type { Material, V3 } from './types'
import type { MeshData } from './geom/mesh'
import { mergeMeshes } from './geom/mesh'
import type { Model } from '../core/compose'
/** Bring your own GLB. Base colour, metalness, roughness, emission and glass survive; image textures are reduced to their factors. A mesh or material called "screen" becomes the live display. */
export async function importModel(buf: ArrayBuffer): Promise<Model> {
  const g = await new GLTFLoader().parseAsync(buf, ''),
    parts: MeshData[] = [],
    mats: Record<string, Material> = {}
  g.scene.updateMatrixWorld(true)
  const v = new Vector3(),
    mn = [1e9, 1e9, 1e9],
    mx = [-1e9, -1e9, -1e9]
  g.scene.traverse(o => {
    if (!(o instanceof Mesh)) return
    const geo = o.geometry
    if (!geo.attributes.normal) geo.computeVertexNormals()
    const p = geo.attributes.position,
      n = geo.attributes.normal,
      N = new Matrix3().getNormalMatrix(o.matrixWorld),
      pos = new Float32Array(p.count * 3),
      nrm = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
        .applyMatrix4(o.matrixWorld)
        .toArray(pos, i * 3)
      for (let k = 0; k < 3; k++) {
        mn[k] = Math.min(mn[k], pos[i * 3 + k])
        mx[k] = Math.max(mx[k], pos[i * 3 + k])
      }
      v.fromBufferAttribute(n, i)
        .applyMatrix3(N)
        .normalize()
        .toArray(nrm, i * 3)
    }
    const idx = geo.index ? Uint32Array.from(geo.index.array) : Uint32Array.from({ length: p.count }, (_, i) => i),
      M = Array.isArray(o.material) ? o.material : [o.material],
      slots = M.map((m: any) => {
        const scr = /screen|display/i.test(m.name + ' ' + o.name),
          k = scr ? 'screen' : m.name || m.uuid
        if (!scr)
          mats[k] =
            m.transmission > 0.4
              ? { kind: 'glass', color: [1, 1, 1], ior: m.ior ?? 1.5, rough: m.roughness ?? 0.05, absorb: [0, 0, 0] }
              : {
                  color: m.color ? ([m.color.r, m.color.g, m.color.b] as V3) : [0.6, 0.6, 0.6],
                  metal: m.map && m.metalness === 1 ? 0 : (m.metalness ?? 0),
                  rough: m.roughness ?? 0.5,
                  coat: m.clearcoat ?? 0,
                  coatRough: m.clearcoatRoughness ?? 0.05,
                  emission: m.emissive
                    ? ([m.emissive.r, m.emissive.g, m.emissive.b].map(
                        (q: number) => q * (m.emissiveIntensity ?? 1)
                      ) as V3)
                    : undefined,
                }
        return k
      }),
      mat = new Uint16Array(idx.length / 3)
    for (const q of geo.groups)
      for (let i = q.start / 3; i < (q.start + q.count) / 3; i++) mat[i] = q.materialIndex ?? 0
    parts.push({ pos, nrm, idx, mat, slots })
  })
  if (!parts.length) throw new Error('That file has no meshes in it.')
  const mesh = mergeMeshes(parts),
    s = 15 / Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]),
    c = mn.map((q, i) => (q + mx[i]) / 2)
  for (let i = 0; i < mesh.pos.length; i++) mesh.pos[i] = (mesh.pos[i] - c[i % 3]) * s
  const k = mesh.slots.indexOf('screen')
  let screen: Model['screen']
  if (k >= 0) {
    const a = [1e9, 1e9],
      b = [-1e9, -1e9]
    for (let t = 0; t < mesh.mat.length; t++)
      if (mesh.mat[t] === k)
        for (let j = 0; j < 3; j++)
          for (let q = 0; q < 2; q++) {
            const x = mesh.pos[mesh.idx[t * 3 + j] * 3 + q]
            a[q] = Math.min(a[q], x)
            b[q] = Math.max(b[q], x)
          }
    screen = { w: b[0] - a[0], h: b[1] - a[1], cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 }
  }
  return { mesh, mats, size: [0, 1, 2].map(i => (mx[i] - mn[i]) * s) as V3, screen }
}
