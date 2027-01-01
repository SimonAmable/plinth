import { useRef, useState } from 'react'
import { endGesture, setProp, setProps } from '../core/store'
import { stage } from '../core/stage'
import { nowDoc, useNow } from './kit'
/** A camera you hold: roll the globe to orbit, push the stick to slide, pull the fader to come closer. */
const useDrag =
  (start: () => (dx: number, dy: number, m: PointerEvent) => void, end?: () => void) => (e: React.PointerEvent) => {
    if (e.button) return
    const el = e.currentTarget as HTMLElement,
      x = e.clientX,
      y = e.clientY,
      f = start()
    el.setPointerCapture(e.pointerId)
    const mv = (m: PointerEvent) => f(m.clientX - x, m.clientY - y, m),
      up = () => {
        el.removeEventListener('pointermove', mv)
        el.removeEventListener('pointerup', up)
        el.removeEventListener('pointercancel', up)
        endGesture()
        end?.()
      }
    el.addEventListener('pointermove', mv)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }
const lim = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export function CamPad() {
  const az = useNow(d => d.cam.az),
    el = useNow(d => d.cam.el),
    roll = useNow(d => d.cam.roll),
    dist = useNow(d => d.cam.dist),
    [stick, setStick] = useState([0, 0]),
    fader = useRef<HTMLDivElement>(null)
  const turn = (v: { az?: number; el?: number }) => {
    const p: Record<string, number> = {}
    if (v.az !== undefined) p['cam/az'] = +v.az.toFixed(2)
    if (v.el !== undefined) p['cam/el'] = +lim(v.el, -12, 89).toFixed(2)
    setProps(p, 'orbit')
  }
  const globe = useDrag(() => {
    const c = nowDoc().cam
    return (dx, dy) => turn({ az: c.az - dx * 0.8, el: c.el + dy * 0.6 })
  })
  const slide = useDrag(
    () => {
      const c = { ...nowDoc().cam },
        f = stage?.frame?.cam,
        k = (c.dist * 18) / c.focal / 90
      return (dx, dy) => {
        setStick([lim(dx, -16, 16), lim(dy, -16, 16)])
        if (!f) return
        setProps(
          Object.fromEntries(
            (['tx', 'ty', 'tz'] as const).map((q, i) => [
              'cam/' + q,
              +(c[q] + (f.x[i] * dx - f.y[i] * dy) * k).toFixed(3),
            ])
          ),
          'pan'
        )
      }
    },
    () => setStick([0, 0])
  )
  const LO = Math.log(4),
    HI = Math.log(300),
    u = lim((Math.log(Math.max(4, dist)) - LO) / (HI - LO), 0, 1),
    zoom = useDrag(() => {
      const r = fader.current!.getBoundingClientRect(),
        go = (y: number) =>
          setProp(
            'cam/dist',
            +Math.exp(LO + lim((y - r.top - 9) / (r.height - 18), 0, 1) * (HI - LO)).toFixed(2),
            'dolly'
          )
      let y0: number | null = null
      return (_, dy, m) => {
        y0 ??= m.clientY - dy
        go(m.clientY)
      }
    }),
    twist = useDrag(() => {
      const r = nowDoc().cam.roll
      return dx => setProp('cam/roll', +lim(r + dx * 0.4, -180, 180).toFixed(1), 'roll')
    })
  // the globe is drawn as the camera sees the scene: meridians and parallels turn under the finger
  const A = (az * Math.PI) / 180,
    B = (el * Math.PI) / 180,
    R = 54,
    at = (lon: number, lat: number) => {
      const x = Math.cos(lat) * Math.sin(lon - A),
        z0 = Math.cos(lat) * Math.cos(lon - A),
        y = Math.sin(lat)
      return [x * R, -(y * Math.cos(B) - z0 * Math.sin(B)) * R, y * Math.sin(B) + z0 * Math.cos(B)] as const
    },
    line = (f: (t: number) => readonly [number, number, number]) => {
      let s = '',
        pen = false
      for (let i = 0; i <= 60; i++) {
        const [x, y, z] = f(i / 60)
        if (z > 0) s += `${pen ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
        pen = z > 0
      }
      return s
    },
    front = at(0, 0),
    marks = [
      ['Front', 0],
      ['Right', 90],
      ['Back', 180],
      ['Left', -90],
    ] as const
  return (
    <div className="flex items-stretch gap-2.5 px-3 pt-1 pb-3">
      <div className="well relative flex-1 rounded-xl p-2">
        <svg
          viewBox="-62 -62 124 124"
          className="block w-full cursor-grab touch-none outline-none active:cursor-grabbing"
          role="slider"
          aria-label="Orbit"
          aria-valuenow={Math.round(az)}
          aria-valuetext={`${Math.round(az)}° round, ${Math.round(el)}° up`}
          tabIndex={0}
          onPointerDown={globe}
          onKeyDown={e => {
            const k = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 3], ArrowDown: [0, -3] }[e.key]
            if (!k) return
            e.preventDefault()
            e.stopPropagation()
            turn(k[0] ? { az: az + k[0] } : { el: el + k[1] })
          }}
        >
          <defs>
            <radialGradient id="ball" cx=".36" cy=".28" r=".8">
              <stop offset="0" stopColor="#7d7d7d" />
              <stop offset=".45" stopColor="#3d3d3d" />
              <stop offset="1" stopColor="#141414" />
            </radialGradient>
          </defs>
          <ellipse cx="0" cy="56" rx="38" ry="5" fill="#000" opacity=".35" />
          <circle r={R} fill="url(#ball)" />
          <g transform={`rotate(${-roll})`} fill="none" stroke="#fff" strokeOpacity=".2">
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map(q => (
              <path key={q} d={line(t => at((q * Math.PI) / 180, (t - 0.5) * Math.PI))} />
            ))}
            {[-60, -30, 30, 60].map(q => (
              <path key={q} d={line(t => at(t * Math.PI * 2, (q * Math.PI) / 180))} />
            ))}
            <path d={line(t => at(t * Math.PI * 2, 0))} stroke="#4a9bff" strokeOpacity=".9" strokeWidth="1.6" />
            {marks.map(([n, q]) => {
              const [x, y, z] = at((q * Math.PI) / 180, 0.2)
              return z > 0.25 ? (
                <text
                  key={n}
                  x={x}
                  y={y}
                  fontSize="8.500"
                  fontWeight="600"
                  textAnchor="middle"
                  fill="#fff"
                  fillOpacity={z}
                  stroke="none"
                >
                  {n}
                </text>
              ) : null
            })}
            {front[2] > 0 && (
              <circle
                cx={front[0]}
                cy={front[1]}
                r="4"
                fill="#4a9bff"
                stroke="#fff"
                strokeOpacity="1"
                strokeWidth="1.4"
              />
            )}
          </g>
          <circle r={R} fill="none" stroke="#fff" strokeOpacity=".12" />
        </svg>
      </div>
      <div className="flex w-[62px] flex-col gap-2">
        <div
          className="well relative grid flex-1 touch-none place-items-center rounded-xl"
          title="Slide the view"
          onPointerDown={slide}
        >
          <i
            className="raise block size-7 cursor-grab rounded-full"
            style={{
              transform: `translate(${stick[0]}px,${stick[1]}px)`,
              transition: stick[0] || stick[1] ? 'none' : 'transform .25s cubic-bezier(.2,1.4,.4,1)',
            }}
          />
        </div>
        <button
          className="raise relative h-8 cursor-ew-resize touch-none rounded-lg text-center text-[11px] text-muted-foreground tabular-nums outline-none"
          title="Drag sideways to roll. Double-click to level"
          aria-label="Roll"
          onPointerDown={twist}
          onDoubleClick={() => setProp('cam/roll', 0)}
        >
          Roll {roll.toFixed(0)}°
        </button>
      </div>
      <div
        ref={fader}
        className="well relative w-7 touch-none rounded-xl"
        role="slider"
        aria-label="Zoom"
        aria-valuenow={Math.round(dist)}
        aria-valuetext={dist.toFixed(0) + ' cm away'}
        title="Closer at the top, further at the bottom"
        onPointerDown={zoom}
      >
        <i className="absolute inset-y-3 left-1/2 w-[3px] -translate-x-1/2 rounded-full bg-input" />
        <i
          className="raise absolute left-1 h-[18px] w-5 cursor-ns-resize rounded-md"
          style={{ top: `calc(${u} * (100% - 18px))` }}
        />
      </div>
    </div>
  )
}
