import { useState } from 'react'
import { endGesture, setProps, useApp } from '../core/store'
import { project, sizeOf, standing, type Frame } from '../core/compose'
import type { V3 } from '../engine/types'
import { nowDoc } from './kit'
/** Handles on the selected object: three arrows to move it, three rings to turn it. Their size on screen never changes. */
const RED = '#ff4d5e',
  GREEN = '#3fd07a',
  BLUE = '#4a9bff'
type Rot = 'rx' | 'ry' | 'rz' | 'rot'
export function Gizmo({ f, w, h }: { f: Frame; w: number; h: number }) {
  const sel = useApp(s => s.sel),
    [busy, setBusy] = useState(''),
    [k, id] = sel.split(':'),
    d = nowDoc(),
    o: any =
      k === 'dev'
        ? d.devices.find(v => v.id === id)
        : k === 'group'
          ? d.groups?.find(v => v.id === id)
          : k === 'ov'
            ? d.overlays.find(v => v.id === id && v.kind === 'text3d')
            : null,
    M = f.world.get(id)
  if (!o || !M || o.locked) return null
  const host = o.attach ?? o.group,
    PM = host && f.world.get(host),
    unit = (m: ArrayLike<number> | undefined, i: number): V3 => {
      if (!m) return [+(i === 0), +(i === 1), +(i === 2)]
      const v: V3 = [m[i * 4], m[i * 4 + 1], m[i * 4 + 2]],
        l = Math.hypot(...v) || 1
      return [v[0] / l, v[1] / l, v[2] / l]
    },
    hostScale = PM ? Math.hypot(PM[0], PM[1], PM[2]) || 1 : 1,
    ax = [unit(PM, 0), unit(PM, 1), unit(PM, 2)],
    lift = k === 'dev' && standing(o) ? (sizeOf(o)[1] * o.scale) / 2 : 0,
    up = unit(M, 1),
    c: V3 = [M[12] + up[0] * lift, M[13] + up[1] * lift, M[14] + up[2] * lift],
    P = (p: V3) => {
      const q = project(f.cam, w / h, p)
      return [q[0] * w, q[1] * h, q[2]] as const
    },
    [cx, cy, z] = P(c)
  if (z < 0.5 || cx < -40 || cy < -40 || cx > w + 40 || cy > h + 40) return null
  // centimetres in the scene for one pixel on screen, at the object's depth
  const cm = (2 * Math.tan(f.cam.fovY / 2) * z) / h,
    R = 58 * cm,
    L = 92 * cm,
    at = (v: V3, n: number): V3 => [c[0] + v[0] * n, c[1] + v[1] * n, c[2] + v[2] * n],
    cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    norm = (v: V3): V3 => {
      const l = Math.hypot(...v) || 1
      return [v[0] / l, v[1] / l, v[2] / l]
    },
    toLens = norm([f.cam.pos[0] - c[0], f.cam.pos[1] - c[1], f.cam.pos[2] - c[2]])
  const grab = (name: string, e: React.PointerEvent, go: (dx: number, dy: number, m: PointerEvent) => void) => {
    if (e.button) return
    e.stopPropagation()
    e.preventDefault()
    const x = e.clientX,
      y = e.clientY
    setBusy(name)
    const mv = (m: PointerEvent) => go(m.clientX - x, m.clientY - y, m),
      end = () => {
        removeEventListener('pointermove', mv)
        removeEventListener('pointerup', end)
        removeEventListener('pointercancel', end)
        endGesture()
        setBusy('')
      }
    addEventListener('pointermove', mv)
    addEventListener('pointerup', end)
    addEventListener('pointercancel', end)
  }
  const move = (i: number) => (e: React.PointerEvent) => {
    const key = 'xyz'[i],
      v0 = o[key] as number,
      a = P(at(ax[i], L)),
      vx = a[0] - cx,
      vy = a[1] - cy,
      l2 = Math.max(80, vx * vx + vy * vy)
    grab(key, e, (dx, dy, m) => {
      const n = (((dx * vx + dy * vy) / l2) * L) / hostScale
      setProps({ [`${sel}/${key}`]: +(v0 + (m.shiftKey ? Math.round(n) : n)).toFixed(3) }, 'gizmo')
    })
  }
  const roll = k === 'ov' ? 'rot' : 'rz',
    // turn, then tilt, then roll: each ring lies where that angle really acts
    ry = (o.ry * Math.PI) / 180,
    tilt = norm([0, 1, 2].map(i => ax[0][i] * Math.cos(ry) - ax[2][i] * Math.sin(ry)) as V3),
    rings: [Rot, V3, string, string][] =
      o.face === 'billboard'
        ? []
        : [
            ['rx', tilt, RED, 'Tilt'],
            ['ry', ax[1], GREEN, 'Turn'],
            [roll as Rot, unit(M, 2), BLUE, 'Roll'],
          ]
  const circle = (n: V3) => {
    const a = norm(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])),
      b = cross(n, a)
    return Array.from({ length: 65 }, (_, i) => {
      const t = (i / 64) * Math.PI * 2,
        v = [0, 1, 2].map(j => a[j] * Math.cos(t) + b[j] * Math.sin(t)) as V3,
        q = P(at(v, R))
      return { x: q[0], y: q[1], v, front: v[0] * toLens[0] + v[1] * toLens[1] + v[2] * toLens[2] > -0.04 }
    })
  }
  const turn = (key: Rot, n: V3, pts: ReturnType<typeof circle>) => (e: React.PointerEvent) => {
    // follow the pointer along the ring's own direction where it was grabbed
    const box = (e.currentTarget as SVGElement).ownerSVGElement!.getBoundingClientRect(),
      px = e.clientX - box.left,
      py = e.clientY - box.top,
      near = [...pts]
        .filter(q => q.front)
        .sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py))[0]
    if (!near) return
    const t = cross(n, near.v),
      q = P([0, 1, 2].map(i => c[i] + near.v[i] * R + t[i] * R * 0.1) as V3),
      vx = (q[0] - near.x) * 10,
      vy = (q[1] - near.y) * 10,
      l2 = Math.max(400, vx * vx + vy * vy),
      v0 = o[key] as number
    grab(key, e, (dx, dy, m) => {
      const deg = (((dx * vx + dy * vy) / l2) * 180) / Math.PI,
        v = v0 + deg
      setProps({ [`${sel}/${key}`]: +(m.shiftKey ? Math.round(v / 15) * 15 : v).toFixed(2) }, 'gizmo')
    })
  }
  const path = (l: { x: number; y: number; front: boolean }[], front: boolean) => {
    let s = '',
      pen = false
    for (const q of l) {
      if (q.front === front) s += `${pen ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`
      pen = q.front === front
    }
    return s
  }
  const show = (n: string) => !busy || busy === n
  return (
    <g className="gizmo" data-busy={busy || undefined}>
      {rings.map(([key, n, col, name]) => {
        if (!show(key)) return null
        const pts = circle(n),
          near = path(pts, true)
        return (
          <g key={key} className="grip-ring" stroke={col}>
            <path d={path(pts, false)} strokeOpacity=".28" strokeWidth="1.5" fill="none" />
            <path d={near} stroke="#000" strokeOpacity=".35" strokeWidth="4.5" fill="none" />
            <path className="line" d={near} strokeWidth="2.4" fill="none" />
            <path className="hit" d={near} data-ring={key} onPointerDown={turn(key, n, pts)}>
              <title>{name}. Hold Shift for steps of 15°</title>
            </path>
          </g>
        )
      })}
      {(['x', 'y', 'z'] as const).map((key, i) => {
        if (!show(key)) return null
        const a = P(at(ax[i], R * 0.16)),
          b = P(at(ax[i], L)),
          len = Math.hypot(b[0] - cx, b[1] - cy)
        if (len < 14) return null // pointing at the lens: nothing to pull on
        const ux = (b[0] - cx) / len,
          uy = (b[1] - cy) / len,
          col = [RED, GREEN, BLUE][i],
          tip = `M${b[0] + ux * 13} ${b[1] + uy * 13}L${b[0] - uy * 5.5} ${b[1] + ux * 5.5}L${b[0] + uy * 5.5} ${b[1] - ux * 5.5}Z`,
          line = `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`
        return (
          <g key={key} className="grip-arrow" stroke={col} fill={col}>
            <path d={line} stroke="#000" strokeOpacity=".35" strokeWidth="5" />
            <path className="line" d={line} strokeWidth="2.6" />
            <path d={tip} stroke="#000" strokeOpacity=".3" strokeWidth="1" />
            <path
              className="hit"
              d={`${line}L${b[0] + ux * 14} ${b[1] + uy * 14}`}
              data-arrow={key}
              onPointerDown={move(i)}
            >
              <title>{['Across', 'Up', 'Depth'][i]}. Hold Shift for whole centimetres</title>
            </path>
          </g>
        )
      })}
      <circle cx={cx} cy={cy} r="4" fill="#fff" stroke="#000" strokeOpacity=".4" />
    </g>
  )
}
