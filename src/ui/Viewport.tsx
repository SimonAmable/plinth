import { useEffect, useRef, useState } from 'react'
import { app, applyProp, edit, endGesture, select, setProp, setProps, takeFiles, useApp } from '../core/store'
import { setStage, Stage, stage } from '../core/stage'
import { apply, project, sizeOf, standing, type Frame } from '../core/compose'
import { anchorPoint } from '../core/overlays'
import type { V3 } from '../engine/types'
import type { DeviceItem } from '../core/doc'
import { inv } from '../core/pick'
import { meshBounds } from '../engine/geom/mesh'
import { Gizmo } from './Gizmo'
import { StageBar } from './StageBar'
import { nowDoc } from './kit'
const box = (v: DeviceItem): [V3, V3] => {
  const s = [...sizeOf({ ...v, landscape: false })],
    st = standing(v)
  if (v.def.startsWith('macbook'))
    s[1] =
      1.8 +
      (s[1] - 1.2) *
        Math.sin((Math.min(90, nowDoc().devices.find(q => q.id === v.id)?.params.open ?? 108) * Math.PI) / 180)
  return [
    [-s[0] / 2, st ? 0 : -s[1] / 2, -s[2] / 2],
    [s[0] / 2, st ? s[1] : s[1] / 2, s[2] / 2],
  ]
}
const meshBoxes = new WeakMap<object, [V3, V3]>()
/** Bounds of a solid in its own space. */
function meshBox(f: Frame, id: string): [V3, V3] {
  const m = f.scene.instances.find(i => i.id === id)?.mesh
  if (!m)
    return [
      [0, 0, 0],
      [0, 0, 0],
    ]
  let b = meshBoxes.get(m)
  if (!b) {
    const q = meshBounds(m) as ArrayLike<number>
    meshBoxes.set(m, (b = [[q[0], q[1], q[2]] as V3, [q[3], q[4], q[5]] as V3]))
  }
  return b
}
/** Device or solid under a point (0..1), nearest first, as a selection. */
function pick(f: Frame, asp: number, x: number, y: number): string | null {
  const c = f.cam,
    t = Math.tan(c.fovY / 2),
    a = (x * 2 - 1 + c.shift[0]) * t * asp,
    b = (1 - y * 2 + c.shift[1]) * t,
    dir = [0, 1, 2].map(i => c.z[i] + c.x[i] * a + c.y[i] * b) as V3
  let best = 1e9,
    id: string | null = null
  const solids = app().doc.overlays.filter(o => o.kind === 'text3d' && !o.hidden)
  for (const v of [...app().doc.devices, ...solids]) {
    const M = f.world.get(v.id)
    if (!M || v.hidden || ('locked' in v && v.locked)) continue
    const m = inv(M),
      o = apply(m, c.pos),
      e = apply(m, [c.pos[0] + dir[0], c.pos[1] + dir[1], c.pos[2] + dir[2]]),
      d = e.map((q, i) => q - o[i]),
      [lo, hi] = 'def' in v ? box(v) : meshBox(f, v.id),
      slack = 'def' in v ? 0.2 : 0.02
    let n = 0,
      r = 1e9
    for (let i = 0; i < 3; i++) {
      const p = (lo[i] - slack - o[i]) / (d[i] || 1e-9),
        q = (hi[i] + slack - o[i]) / (d[i] || 1e-9)
      n = Math.max(n, Math.min(p, q))
      r = Math.min(r, Math.max(p, q))
    }
    if (n < r && n < best) {
      best = n
      id = ('def' in v ? 'dev:' : 'ov:') + v.id
    }
  }
  return id
}
export function Viewport() {
  const wrap = useRef<HTMLDivElement>(null),
    rt = useRef<HTMLCanvasElement>(null),
    pt = useRef<HTMLCanvasElement>(null),
    ov = useRef<HTMLCanvasElement>(null),
    W = useApp(s => s.doc.w),
    H = useApp(s => s.doc.h),
    alpha = useApp(s => s.doc.bg.kind === 'none' && s.doc.set.kind === 'none'),
    guides = useApp(s => s.guides),
    showing = useApp(s => s.present),
    lib = useApp(s => s.lib),
    [r, setR] = useState({ x: 0, y: 0, w: 640, h: 360 }),
    [ready, setReady] = useState(false),
    [over, setOver] = useState(false),
    [drag, setDrag] = useState(false),
    [zoom, setZoom] = useState(1)
  useEffect(() => {
    if (stage) return
    const s = new Stage(rt.current!, pt.current!, ov.current!)
    setStage(s)
    void s.init().then(() => setReady(true))
  }, [])
  useEffect(() => {
    const el = wrap.current!,
      fit = () => {
        const b = el.getBoundingClientRect(),
          tight = b.width < 520,
          sheet = !showing && window.innerWidth < 768 && !!lib,
          m = showing ? 0 : tight ? 8 : 18,
          low = showing ? 0 : sheet ? window.innerHeight * 0.44 : tight ? 54 : 60,
          top = showing ? 0 : 4,
          aw = Math.max(64, b.width - m * 2),
          ah = Math.max(64, b.height - top - low),
          k = Math.min(aw / W, ah / H) * zoom,
          w = Math.max(64, W * k),
          h = Math.max(64, H * k),
          dpr = Math.min(devicePixelRatio || 1, 2)
        setR({ x: (b.width - w) / 2, y: top + (ah - h) / 2, w, h })
        stage?.size(Math.round(w * dpr), Math.round(h * dpr))
      }
    fit()
    const o = new ResizeObserver(fit)
    o.observe(el)
    return () => o.disconnect()
  }, [W, H, ready, showing, zoom, lib])
  const at = (e: { clientX: number; clientY: number }) => {
    const b = wrap.current!.getBoundingClientRect()
    return [(e.clientX - b.left - r.x) / r.w, (e.clientY - b.top - r.y) / r.h] as const
  }
  const pan = (dx: number, dy: number, label: string) => {
    const f = stage!.frame!,
      k = (2 * Math.tan(f.cam.fovY / 2) * f.cam.focus) / r.h,
      c = nowDoc().cam,
      kk = (k * c.dist) / Math.max(1, f.cam.focus)
    setProps(
      Object.fromEntries(
        (['tx', 'ty', 'tz'] as const).map((q, i) => [
          'cam/' + q,
          +(c[q] - (f.cam.x[i] * dx - f.cam.y[i] * dy) * kk).toFixed(4),
        ])
      ),
      label
    )
  }
  const down = (e: React.PointerEvent) => {
    if (!stage?.frame || app().present) return
    const el = e.currentTarget as HTMLElement,
      [x, y] = at(e),
      f = stage.frame,
      asp = W / H,
      s = app(),
      boxes = stage.boxes,
      cw = stage.W,
      ch = stage.H
    let act: ((dx: number, dy: number, m: PointerEvent) => void) | null = null
    for (const o of s.doc.overlays)
      if (o.kind === 'callout' && !o.hidden) {
        const a = anchorPoint(o, nowDoc(), f, asp)
        if (a && Math.hypot((a.x - x) * r.w, (a.y - y) * r.h) < 13) {
          select('ov:' + o.id)
          act = (_, __, m) => {
            const [mx, my] = at(m),
              v = nowDoc().devices.find(q => q.id === o.anchor!.dev)!,
              M = f.world.get(v.id)!,
              mi = inv(M),
              c = f.cam,
              t = Math.tan(c.fovY / 2),
              a = (mx * 2 - 1 + c.shift[0]) * t * asp,
              b = (1 - my * 2 + c.shift[1]) * t,
              w = [0, 1, 2].map(i => c.pos[i] + c.z[i] + c.x[i] * a + c.y[i] * b) as V3,
              O = apply(mi, c.pos),
              E = apply(mi, w),
              [lo, hi] = box(v),
              z = standing(v) ? 0 : hi[2],
              u = (z - O[2]) / (E[2] - O[2]),
              px = O[0] + (E[0] - O[0]) * u,
              py = O[1] + (E[1] - O[1]) * u
            if (u > 0)
              edit(d => {
                const q = d.overlays.find(k => k.id === o.id)!
                q.anchor = {
                  dev: v.id,
                  x: Math.min(1, Math.max(0, (px - lo[0]) / (hi[0] - lo[0]))),
                  y: Math.min(1, Math.max(0, 1 - (py - lo[1]) / (hi[1] - lo[1]))),
                }
              }, 'pin')
          }
        }
      }
    if (!act && e.button === 0 && !e.shiftKey)
      for (const b of [...boxes].reverse()) {
        const dx = x * cw - b.x,
          dy = y * ch - b.y,
          a = (-b.rot * Math.PI) / 180,
          u = dx * Math.cos(a) - dy * Math.sin(a),
          v = dx * Math.sin(a) + dy * Math.cos(a),
          pad = 8
        if (Math.abs(u) < b.w / 2 + pad && Math.abs(v) < b.h / 2 + pad) {
          select('ov:' + b.id)
          const P = 'ov:' + b.id,
            o = nowDoc().overlays.find(q => q.id === b.id)!,
            corner = Math.abs(Math.abs(u) - b.w / 2) < 14 && Math.abs(Math.abs(v) - b.h / 2) < 14,
            r0 = Math.hypot(dx, dy)
          act =
            corner && o.kind !== 'callout'
              ? (_, __, m) => {
                  const [mx, my] = at(m)
                  setProp(
                    P + '/scale',
                    +(o.scale * Math.max(0.05, Math.hypot(mx * cw - b.x, my * ch - b.y) / r0)).toFixed(3),
                    'ovs'
                  )
                }
              : (dx, dy) => {
                  let nx = o.x + dx / r.w,
                    ny = o.y + dy / r.h
                  if (Math.abs(nx - 0.5) < 0.008) nx = 0.5
                  if (Math.abs(ny - 0.5) < 0.008) ny = 0.5
                  setProps({ [P + '/x']: +nx.toFixed(4), [P + '/y']: +ny.toFixed(4) }, 'ovm')
                }
          break
        }
      }
    const hit = act ? null : pick(f, asp, x, y),
      was = s.sel
    if (!act) {
      if (e.button === 1 || e.button === 2 || (e.shiftKey && !(hit && was === hit))) {
        let px = 0,
          py = 0
        act = (dx, dy) => {
          pan(dx - px, dy - py, 'pan')
          px = dx
          py = dy
        }
      } else if (hit && was === hit && hit.startsWith('dev:')) {
        const P = was,
          v = nowDoc().devices.find(q => 'dev:' + q.id === hit)!
        act =
          s.tool === 'turn'
            ? (dx, dy) => {
                const c = f.cam
                void c
                setProps(
                  { [P + '/ry']: +(v.ry + dx * 0.45).toFixed(2), [P + '/rx']: +(v.rx + dy * 0.35).toFixed(2) },
                  'turn'
                )
              }
            : (dx, dy, m) => {
                const c = f.cam,
                  M = f.world.get(v.id)!,
                  dep = [0, 1, 2].reduce((q, i) => q + (M[12 + i] - c.pos[i]) * c.z[i], 0),
                  k = (2 * Math.tan(c.fovY / 2) * dep) / r.h,
                  fz = Math.hypot(c.z[0], c.z[2]) || 1
                m.shiftKey
                  ? setProps(
                      {
                        [P + '/x']: +(v.x + c.x[0] * dx * k - (c.z[0] / fz) * dy * k * 1.6).toFixed(3),
                        [P + '/z']: +(v.z + c.x[2] * dx * k - (c.z[2] / fz) * dy * k * 1.6).toFixed(3),
                      },
                      'move'
                    )
                  : setProps(
                      {
                        [P + '/x']: +(v.x + c.x[0] * dx * k).toFixed(3),
                        [P + '/z']: +(v.z + c.x[2] * dx * k).toFixed(3),
                        [P + '/y']: +(v.y - dy * k).toFixed(3),
                      },
                      'move'
                    )
              }
      } else {
        const c = nowDoc().cam
        act = (dx, dy) =>
          setProps(
            {
              'cam/az': +(c.az - dx * 0.32).toFixed(2),
              'cam/el': +Math.min(89, Math.max(-12, c.el + dy * 0.28)).toFixed(2),
            },
            'orbit'
          )
      }
    }
    el.setPointerCapture(e.pointerId)
    const x0 = e.clientX,
      y0 = e.clientY
    let moved = false
    const mv = (m: PointerEvent) => {
        const dx = m.clientX - x0,
          dy = m.clientY - y0
        if (!moved && Math.hypot(dx, dy) < 3) return
        if (!moved) {
          moved = true
          setDrag(true)
        }
        act!(dx, dy, m)
      },
      up = () => {
        el.removeEventListener('pointermove', mv)
        el.removeEventListener('pointerup', up)
        el.removeEventListener('pointercancel', up)
        setDrag(false)
        endGesture()
        if (
          !moved &&
          e.button === 0 &&
          !boxes.some(
            b => 'ov:' + b.id === app().sel && Math.abs(x * cw - b.x) < b.w / 2 && Math.abs(y * ch - b.y) < b.h / 2
          )
        ) {
          const now = app(),
            own = hit && [...now.doc.devices, ...now.doc.overlays].find(q => q.id === hit.split(':')[1])?.group,
            to = own && now.sel !== 'group:' + own ? 'group:' + own : hit
          if (e.shiftKey && hit && now.sel.includes(':') && now.sel !== hit)
            useApp.setState({ also: now.also.includes(hit) ? now.also.filter(q => q !== hit) : [...now.also, hit] })
          else if (!e.shiftKey || !hit) select(to ?? 'cam')
        }
      }
    el.addEventListener('pointermove', mv)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }
  useEffect(() => {
    const el = wrap.current!,
      h = (e: WheelEvent) => {
        e.preventDefault()
        if (!stage?.frame || app().present) return
        if (e.altKey) {
          setZoom(z => Math.min(6, Math.max(0.3, z * Math.exp(-e.deltaY * 0.0015))))
          return
        }
        const c = nowDoc().cam,
          k = Math.exp(Math.sign(e.deltaY) * Math.min(120, Math.abs(e.deltaY)) * (e.ctrlKey ? 0.006 : 0.0011))
        setProp('cam/dist', +Math.min(900, Math.max(3, c.dist * k)).toFixed(3), 'dolly')
      }
    el.addEventListener('wheel', h, { passive: false })
    return () => el.removeEventListener('wheel', h)
  }, [])
  const dropped = (e: React.DragEvent) => {
    e.preventDefault()
    setOver(false)
    const fs = [...e.dataTransfer.files]
    if (!fs.length) return
    const [x, y] = at(e),
      id = stage?.frame && pick(stage.frame, W / H, x, y),
      v = id && app().doc.devices.find(q => 'dev:' + q.id === id)
    void takeFiles(fs, v ? { dev: v.id, screen: Object.keys(v.screens)[0] ?? 'main' } : undefined)
  }
  return (
    <main className="view relative flex min-h-0 min-w-0 flex-1 flex-col bg-stage">
      <div
        ref={wrap}
        className={'stagewrap touch-none' + (drag ? ' drag' : '')}
        onPointerDown={down}
        onContextMenu={e => e.preventDefault()}
        onDoubleClick={() => {
          setZoom(1)
        }}
        onDragOver={e => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={dropped}
      >
        <div className={'frame' + (alpha ? ' alpha' : '')} style={{ left: r.x, top: r.y, width: r.w, height: r.h }}>
          <canvas ref={rt} />
          <canvas ref={pt} style={{ opacity: 0 }} />
          <canvas ref={ov} />
        </div>
        {!showing && (
          <div className="frame marks" style={{ left: r.x, top: r.y, width: r.w, height: r.h }}>
            <Marks key={String(ready)} w={r.w} h={r.h} guides={guides} hide={drag} />
          </div>
        )}
        {!ready && (
          <div className="hello absolute inset-0 z-[5] grid place-items-center bg-stage text-muted-foreground">
            Setting up the studio
          </div>
        )}
        {over && (
          <div className="dropmask pointer-events-none absolute inset-3 z-[6] grid place-items-center rounded-xl bg-background/70 text-base font-medium ring-2 ring-foreground/60 backdrop-blur-sm">
            Drop on a device to put it on its screen
          </div>
        )}
        {drag && <Readout />}
        {!showing && <StageBar />}
      </div>
    </main>
  )
}
export function present() {
  const on = !app().present
  useApp.setState({ present: on, time: on ? 0 : app().time, playing: on })
  if (on) void document.documentElement.requestFullscreen?.().catch(() => 0)
  else if (document.fullscreenElement) void document.exitFullscreen()
}
function Marks({ w, h, guides, hide }: { w: number; h: number; guides: boolean; hide: boolean }) {
  const [, up] = useState(0),
    sel = useApp(s => s.sel),
    playing = useApp(s => s.playing),
    gizmo = useApp(s => s.gizmo),
    also = useApp(s => s.also)
  useEffect(() => {
    if (!stage) return
    const s = stage
    s.onFrame = () => up(n => n + 1)
    return () => {
      s.onFrame = undefined
    }
  }, [])
  const f = stage?.frame,
    els: React.ReactNode[] = []
  if (guides)
    els.push(
      <g key="g" stroke="#fff" strokeOpacity=".65" style={{ mixBlendMode: 'difference' }} fill="none">
        <path d={`M${w / 3} 0V${h}M${(w * 2) / 3} 0V${h}M0 ${h / 3}H${w}M0 ${(h * 2) / 3}H${w}`} />
        <rect x={w * 0.05} y={h * 0.05} width={w * 0.9} height={h * 0.9} strokeDasharray="5 5" />
      </g>
    )
  if (f && !playing) {
    const [k, id] = sel.split(':'),
      members =
        k === 'group' ? [...app().doc.devices, ...app().doc.overlays].filter(q => q.group === id).map(q => q.id) : [id]
    for (const [i, id] of [...members, ...also.map(q => q.split(':')[1])].entries()) {
      const M = f.world.get(id),
        v = nowDoc().devices.find(q => q.id === id)
      if (!M || stage!.boxes.some(b => b.id === id)) continue
      const [a, b] = v ? box(v) : meshBox(f, id)
      let x0 = 1e9,
        y0 = 1e9,
        x1 = -1e9,
        y1 = -1e9
      for (let i = 0; i < 8; i++) {
        const p = project(f.cam, w / h, apply(M, [i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]]))
        x0 = Math.min(x0, p[0] * w)
        x1 = Math.max(x1, p[0] * w)
        y0 = Math.min(y0, p[1] * h)
        y1 = Math.max(y1, p[1] * h)
      }
      const g = 7,
        l = Math.min(18, (x1 - x0) / 4)
      x0 -= g
      y0 -= g
      x1 += g
      y1 += g
      const d = `M${x0} ${y0 + l}V${y0}H${x0 + l}M${x1 - l} ${y0}H${x1}V${y0 + l}M${x1} ${y1 - l}V${y1}H${x1 - l}M${x0 + l} ${y1}H${x0}V${y1 - l}`
      els.push(
        <g key={'s' + i} fill="none" opacity={hide ? 0.35 : 1}>
          <path d={d} stroke="#000" strokeOpacity=".35" strokeWidth="3.5" />
          <path d={d} stroke="#fff" strokeWidth="1.8" />
        </g>
      )
    }
    const b = k === 'ov' && stage!.boxes.find(q => q.id === id)
    if (b) {
      const kx = w / stage!.W,
        p = 6
      els.push(
        <g key="o" transform={`translate(${b.x * kx} ${b.y * kx}) rotate(${b.rot})`} fill="none">
          <rect
            x={(-b.w * kx) / 2 - p}
            y={(-b.h * kx) / 2 - p}
            width={b.w * kx + p * 2}
            height={b.h * kx + p * 2}
            stroke="#000"
            strokeOpacity=".35"
            strokeWidth="3"
          />
          <rect
            x={(-b.w * kx) / 2 - p}
            y={(-b.h * kx) / 2 - p}
            width={b.w * kx + p * 2}
            height={b.h * kx + p * 2}
            stroke="#fff"
            strokeWidth="1.4"
          />
          {[
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ].map(([x, y]) => (
            <rect
              key={x + '' + y}
              x={x * ((b.w * kx) / 2 + p) - 4}
              y={y * ((b.h * kx) / 2 + p) - 4}
              width="8"
              height="8"
              fill="#fff"
              stroke="#17201f"
            />
          ))}
        </g>
      )
    }
  }
  return (
    <svg aria-hidden>
      {els}
      {f && !playing && gizmo && !hide && <Gizmo f={f} w={w} h={h} />}
    </svg>
  )
}
/** The numbers that matter while something is being dragged, and only then. */
function Readout() {
  const sel = useApp(s => s.sel),
    [, tick] = useState(0)
  useEffect(() => {
    let id = 0
    const f = () => {
      tick(n => n + 1)
      id = requestAnimationFrame(f)
    }
    id = requestAnimationFrame(f)
    return () => cancelAnimationFrame(id)
  }, [])
  const d = nowDoc(),
    v = sel.startsWith('dev:') ? d.devices.find(q => 'dev:' + q.id === sel) : undefined,
    r = (n: number, dp = 0) => n.toFixed(dp).replace('-0', '0').replace('-', '−'),
    turn = app().tool === 'turn'
  const list: [string, string][] = v
    ? turn
      ? [
          ['Turn', r(v.ry) + '°'],
          ['Tilt', r(v.rx) + '°'],
        ]
      : [
          ['Across', r(v.x, 1)],
          ['Up', r(v.y, 1)],
          ['Depth', r(v.z, 1)],
        ]
    : [
        ['Orbit', r(d.cam.az) + '°'],
        ['Height', r(d.cam.el) + '°'],
        ['Distance', r(d.cam.dist) + ' cm'],
      ]
  return (
    <div className="pointer-events-none absolute top-6 left-1/2 flex -translate-x-1/2 gap-4 rounded-full bg-background px-3 py-1.5 text-xs shadow-[0_1px_3px_rgb(0_0_0/.12)] tabular-nums">
      {list.map(([n, q]) => (
        <span key={n} className="flex gap-1.5">
          <span className="text-muted-foreground">{n}</span>
          {q}
        </span>
      ))}
    </div>
  )
}
void applyProp
