import { compose, project, apply, sizeOf, standing, type Frame, type Panel } from '../core/compose'
import { evalDoc, getProp, type Doc } from '../core/doc'
import { FX } from '../core/fx'
import { Shooter } from '../core/exporter'
import { drawOverlays } from '../core/overlays'
import { library } from '../core/media'
import { stage } from '../core/stage'
import { ensureFont } from '../fonts'
/** The mistakes a machine can see: things off the edge, words that cannot be read, shots where nothing happens. Taste is left to whoever looks. */
type P2 = [number, number]
interface Seen {
  id: string
  name: string
  /** bounds in the frame, 0 to 1 */ x0: number
  y0: number
  x1: number
  y1: number
  /** part of the bounds inside the frame */ inside: number
  /** part of the frame it fills */ cover: number
  points: P2[]
}
const shown = (v: Seen) => v.cover > 0.01 || v.inside > 0.5,
  pct = (v: number) => Math.round(v * 100) + '%',
  cut = (s: string) => `"${s.replace(/\s+/g, ' ').slice(0, 32)}"`
const boxOf = (p: P2[]) => ({
  x0: Math.min(...p.map(q => q[0])),
  y0: Math.min(...p.map(q => q[1])),
  x1: Math.max(...p.map(q => q[0])),
  y1: Math.max(...p.map(q => q[1])),
})
const shared = (a: { x0: number; y0: number; x1: number; y1: number }, b: typeof a) =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0))
/** Where every device and solid sits in the frame. */
function seen(e: Doc, f: Frame): Seen[] {
  const A = e.w / e.h,
    out: Seen[] = [],
    add = (id: string, name: string, c: [number, number, number][]) => {
      const q = c.map(p => project(f.cam, A, p))
      if (q.some(p => p[2] <= 0.5)) return // partly behind the lens, so its bounds mean nothing
      const points = q.map(p => [p[0], p[1]] as P2),
        b = boxOf(points),
        on = shared(b, { x0: 0, y0: 0, x1: 1, y1: 1 }),
        area = Math.max(1e-9, (b.x1 - b.x0) * (b.y1 - b.y0))
      out.push({ id, name, ...b, points, inside: on / area, cover: on })
    }
  for (const v of e.devices) {
    if (v.hidden) continue
    // the display says more about a laptop than a box around its open lid
    const panel = [...f.panels].find(([k]) => k.startsWith(v.id + '/'))?.[1] as Panel | undefined,
      M = f.world.get(v.id)
    if (standing(v) && panel) {
      const r = panel.rect
      add(
        v.id,
        v.name || v.def,
        [
          [-0.5, -0.5],
          [0.5, -0.5],
          [0.5, 0.5],
          [-0.5, 0.5],
        ].map(([x, y]) => apply(panel.M, [r.cx + x * r.w, r.cy + y * r.h, panel.lift]))
      )
    } else if (M) {
      const s = sizeOf({ ...v, landscape: false })
      add(
        v.id,
        v.name || v.def,
        [-0.5, 0.5].flatMap(x =>
          [-0.5, 0.5].flatMap(y => [-0.5, 0.5].map(z => apply(M, [x * s[0], y * s[1], z * s[2]])))
        )
      )
    }
  }
  for (const o of e.overlays)
    if (o.kind === 'text3d' && !o.hidden) {
      const r = (o.size * o.scale) / 2
      add(o.id, o.name || o.text, [
        [o.x - r, o.y - r, o.z],
        [o.x + r, o.y - r, o.z],
        [o.x + r, o.y + r, o.z],
        [o.x - r, o.y + r, o.z],
      ])
    }
  return out
}
const lum = (r: number, g: number, b: number) => {
  const q = [r, g, b].map(v => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2]
}
const inkOf = (c: string) => {
  const g = new OffscreenCanvas(1, 1).getContext('2d')!
  g.fillStyle = c
  g.fillRect(0, 0, 1, 1)
  const d = g.getImageData(0, 0, 1, 1).data
  return lum(d[0], d[1], d[2])
}
/** Whether an effect changes enough between two moments to hold the eye. */
const glows = (a: Doc, b: Doc, dt: number) =>
  FX.some(f =>
    f.params.some(p => {
      if (p.min === undefined) return false
      const far = (x: unknown, y: unknown) =>
        Math.abs((Number(x ?? p.def) || 0) - (Number(y ?? p.def) || 0)) > 0.04 * dt * (p.max! - p.min!)
      if (f.on === 'picture') return far(getProp(a, p.path), getProp(b, p.path))
      return b.devices.some(v => {
        if (v.hidden) return false
        const was = a.devices.find(q => q.id === v.id)
        return Object.keys(v.screens).some(k => {
          const s = v.screens[k] as any,
            r = was?.screens[k] as any
          return (s[fieldOf(f.id)] || r?.[fieldOf(f.id)]) && far(r?.[p.path], s[p.path])
        })
      })
    })
  )
const fieldOf = (id: string) => {
  const f = FX.find(q => q.id === id)!
  return f.params.find(p => p.key === f.main)!.path
}
/** `pixels` also renders a small frame per shot and title, for light and contrast. */
export async function review(d: Doc, pixels = false): Promise<string[]> {
  const S = stage!,
    list: string[] = [],
    W = 640,
    H = Math.round((W * d.h) / d.w / 2) * 2,
    g = new OffscreenCanvas(W, H).getContext('2d')!,
    shots = d.shots?.length ? d.shots : [{ id: '', name: 'The film', start: 0, end: d.duration }],
    slots = new Map<string, number>(),
    at = (t: number) => {
      const e = evalDoc(d, t),
        f = compose(d, e, slots)
      return { t, e, f, s: seen(e, f), titles: [false, true].flatMap(b => drawOverlays(g, e, f, t, W, H, b)) }
    }
  await Promise.all(d.overlays.map(q => ensureFont(q.font, q.weight, q.italic)))
  let before: ReturnType<typeof at> | null = null
  const probe: { t: number; shot: string; titles: string[] }[] = []
  shots.forEach((s, i) => {
    const n = `Shot ${i + 1} (${s.name})`,
      len = s.end - s.start,
      f = 1 / d.fps,
      N = Math.min(40, Math.max(5, Math.ceil(len * 4))),
      Q = Array.from({ length: N }, (_, k) => at(s.start + f + ((len - 2 * f) * k) / (N - 1))),
      say = (m: string) => {
        if (!list.includes(`${n}: ${m}`)) list.push(`${n}: ${m}`)
      },
      time = (t: number) => `at ${t.toFixed(1)} s`
    if (len < 0.5) say(`lasts ${len.toFixed(2)} s, too short to take in.`)

    // something to look at
    const empty = Q.filter(q => q.s.length && !q.s.some(shown))
    if (empty.length > N * 0.2) say(`nothing is in the frame ${time(empty[0].t)}.`)
    const big = Q.map(q => Math.max(0, ...q.s.filter(shown).map(v => Math.max(v.x1 - v.x0, v.y1 - v.y0))))
    if (Math.max(...big) > 0 && Math.max(...big) < 0.2)
      say(`the biggest thing fills only ${pct(Math.max(...big))} of the frame. Move closer.`)
    // a device that just loses an edge looks like a mistake; a real crop does not
    const near = new Set<string>()
    for (const q of [Q[(N / 2) | 0], Q[N - 1]])
      for (const v of q.s)
        if (v.inside > 0.86 && v.inside < 0.985 && !near.has(v.id) && near.add(v.id))
          say(
            `${v.name} just touches the edge ${time(q.t)} (${pct(1 - v.inside)} is cut off). Give it room or crop it on purpose.`
          )

    // movement
    const shift = (a: (typeof Q)[0], b: (typeof Q)[0]) => {
        let m = 0
        for (const v of a.s) {
          const w = b.s.find(o => o.id === v.id)
          if (w && v.cover > 0.003)
            v.points.forEach((p, k) => (m = Math.max(m, Math.hypot(p[0] - w.points[k][0], p[1] - w.points[k][1]))))
        }
        return m
      },
      acts = (q: (typeof Q)[0]) =>
        q.e.devices.some(
          v =>
            !v.hidden &&
            Object.values(v.screens).some(o =>
              o.clips.some(c => c.start <= q.t && ['video', 'code'].includes(library.get(c.media)?.meta.kind ?? ''))
            )
        )
    let still = 0
    for (let k = 1; k < N; k++) {
      const dt = Q[k].t - Q[k - 1].t
      still =
        shift(Q[k - 1], Q[k]) < 0.004 * dt && !acts(Q[k]) && !glows(Q[k - 1].e, Q[k].e, dt) && !Q[k].titles.length
          ? still + dt
          : 0
      if (still > 2) {
        say(`nothing moves for over 2 s, up to ${Q[k].t.toFixed(1)} s. Add a slow move or shorten it.`)
        break
      }
    }

    // cuts
    if (before) {
      const a = before.s.filter(shown),
        b = Q[0].s.filter(shown),
        v = b[0],
        w = a[0]
      if (a.length === 1 && b.length === 1 && v.id === w.id) {
        const size = (v.x1 - v.x0) / Math.max(1e-6, w.x1 - w.x0),
          far = shift(before, Q[0])
        if (size > 0.8 && size < 1.25 && far > 0.02 && far < 0.3)
          say('starts almost where the last shot ended, which reads as a jump. Change the size or the side.')
      }
    }
    before = Q[N - 1]

    // titles
    const told = new Set<string>()
    for (const q of Q)
      for (const b of q.titles) {
        const o = q.e.overlays.find(l => l.id === b.id)!
        if (
          told.has(o.id) ||
          o.kind === 'image' ||
          q.t < o.start + o.introDur * 0.5 ||
          q.t > o.end - (o.outro === 'none' ? 0 : o.introDur * 0.5)
        )
          continue
        const r = {
            x0: (b.x - b.w / 2) / W,
            x1: (b.x + b.w / 2) / W,
            y0: (b.y - b.h / 2) / H,
            y1: (b.y + b.h / 2) / H,
          },
          area = Math.max(1e-9, (r.x1 - r.x0) * (r.y1 - r.y0))
        if (Math.min(r.x0, r.y0, 1 - r.x1, 1 - r.y1) < -0.002) {
          told.add(o.id)
          say(`${cut(o.text)} runs out of the frame.`)
        } else if (Math.min(r.x0, 1 - r.x1) < 0.03 || Math.min(r.y0, 1 - r.y1) < 0.02) {
          told.add(o.id)
          say(`${cut(o.text)} sits against the edge of the frame. Leave at least 4%.`)
        }
        if (o.behind || o.kind === 'callout') continue
        for (const v of q.s) {
          const part = shared(r, v) / area
          if (part > 0.06 && part < 0.94) {
            told.add(o.id)
            say(`${cut(o.text)} crosses the edge of ${v.name} ${time(q.t)}.`)
            break
          }
        }
      }
    const mine = d.overlays.filter(o => o.kind === 'text' && !o.hidden && o.start >= s.start - 1e-3 && o.start < s.end)
    probe.push({ t: (s.start + s.end) / 2, shot: n, titles: [] })
    for (const o of mine)
      probe.push({
        t: Math.min(s.end - f, (Math.max(o.start + o.introDur, s.start) + Math.min(o.end, s.end)) / 2),
        shot: n,
        titles: [o.id],
      })
  })
  if (!pixels) return list

  await S.lock()
  try {
    S.screens.max = 1024
    S.screens.dirty()
    const s = new Shooter(d, {
      kind: 'still',
      w: W,
      h: H,
      engine: 'realtime',
      spp: 6,
      transparent: false,
      video: 'mp4',
      blur: false,
      fps: d.fps,
    } as any)
    for (const p of probe) {
      const pic = await s.shot(p.t)
      g.drawImage(pic, 0, 0)
      const all = g.getImageData(0, 0, W, H).data
      if (!p.titles.length) {
        let dark = 0,
          burnt = 0,
          n = 0
        for (let k = 0; k < all.length; k += 16) {
          const m = Math.max(all[k], all[k + 1], all[k + 2]),
            l = Math.min(all[k], all[k + 1], all[k + 2])
          dark += +(m < 14)
          burnt += +(l > 252)
          n++
        }
        if (dark / n > 0.93) list.push(`${p.shot}: ${pct(dark / n)} of the frame is black at ${p.t.toFixed(1)} s.`)
        if (burnt / n > 0.5)
          list.push(`${p.shot}: ${pct(burnt / n)} of the frame is burnt out at ${p.t.toFixed(1)} s. Lower the light.`)
        // a halo made for the other kind of stage
        const rim: number[] = []
        for (let y = 0; y < H; y += 4)
          for (let x = 0; x < W; x += 4)
            if (x < W * 0.06 || x > W * 0.94 || y < H * 0.06 || y > H * 0.94) {
              const k = (y * W + x) * 4
              rim.push(lum(all[k], all[k + 1], all[k + 2]))
            }
        rim.sort((a, c) => a - c)
        const stage = rim[rim.length >> 1]
        for (const v of evalDoc(d, p.t).devices)
          for (const s of v.hidden ? [] : Object.values(v.screens))
            if ((s.halo ?? 0) > 0.15) {
              if (stage > 0.45 && (s.haloBody ?? 0) < 0.5)
                list.push(
                  `${p.shot}: the halo of ${v.name || v.id} adds light to a pale stage, where it hardly shows. Use the style "pearl".`
                )
              if (stage < 0.03 && (s.haloBody ?? 0) > 0.5)
                list.push(
                  `${p.shot}: the halo of ${v.name || v.id} is made for pale stages and looks chalky on a dark one. Try "screen" or "ice".`
                )
            }
        continue
      }
      const q = at(p.t)
      for (const id of p.titles) {
        const b = q.titles.find(o => o.id === id),
          o = q.e.overlays.find(l => l.id === id)
        if (!b || !o || o.bg) continue
        const x = Math.max(0, Math.floor(b.x - b.w / 2)),
          y = Math.max(0, Math.floor(b.y - b.h / 2)),
          w = Math.min(W - x, Math.ceil(b.w)),
          h = Math.min(H - y, Math.ceil(b.h))
        if (w < 2 || h < 2) continue
        const px = g.getImageData(x, y, w, h).data,
          L: number[] = []
        for (let k = 0; k < px.length; k += 4) L.push(lum(px[k], px[k + 1], px[k + 2]))
        L.sort((a, c) => a - c)
        const ink = inkOf(o.color),
          back = ink > 0.5 ? L[(L.length * 0.4) | 0] : L[(L.length * 0.6) | 0], // letters cover less than half of their box
          c = (Math.max(ink, back) + 0.05) / (Math.min(ink, back) + 0.05)
        if (c < 2.2)
          list.push(
            `${p.shot}: ${cut(o.text)} is hard to read against what is behind it (contrast ${c.toFixed(1)}, aim for 3 or more).`
          )
      }
    }
  } finally {
    S.unlock()
  }
  return list
}
