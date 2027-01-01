import { bezier, ease, type Ease } from './ease'
/** Timing helpers shared by the engine and by code that runs on a screen. All are pure functions of time. */
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const lerp = (a: number, b: number, u: number) => a + (b - a) * u
/** Position of an under- or critically damped spring released at `t = 0`, from 0 to 1. */
export function spring(t: number, o: { stiffness?: number; damping?: number; mass?: number; velocity?: number } = {}) {
  if (t <= 0) return 0
  const { stiffness: k = 170, damping: c = 26, mass: m = 1, velocity: v = 0 } = o,
    w = Math.sqrt(k / m),
    z = c / (2 * Math.sqrt(k * m))
  if (z < 1) {
    const d = w * Math.sqrt(1 - z * z)
    return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w - v) / d) * Math.sin(d * t))
  }
  return 1 - Math.exp(-w * t) * (1 + (w - v) * t)
}
/** Value that moves from `from` to `to` between two moments. */
export const between = (t: number, a: number, b: number, from = 0, to = 1, e: Ease = 'smooth') =>
  lerp(from, to, ease(e, clamp((t - a) / Math.max(1e-6, b - a))))
/** The part of `text` a person would have typed by now. Uneven on purpose: real hands are not metronomes. */
export function typed(text: string, t: number, cps = 16) {
  if (t <= 0) return ''
  let u = 0
  for (let i = 0; i < text.length; i++) {
    const r = Math.abs(Math.sin(i * 12.9898 + text.charCodeAt(i) * 4.1414) * 43758.5453) % 1
    u += (0.55 + 0.9 * r + (text[i] === ' ' ? 0.25 : 0) + (/[.,?!]/.test(text[i]) ? 1.6 : 0)) / cps
    if (u > t) return text.slice(0, i)
  }
  return text
}
export const typedLength = (text: string, cps = 16) => {
  let a = 0,
    b = 600
  for (let i = 0; i < 40; i++) {
    const m = (a + b) / 2
    if (typed(text, m, cps).length === text.length) b = m
    else a = m
  }
  return b
}
/** Pointer path: [seconds, x, y, 'click'?]. The hand arrives early, slows, and arcs a little. */
export function pointer(pts: [number, number, number, string?][], t: number) {
  let i = 0
  while (i < pts.length - 2 && t > pts[i + 1][0]) i++
  const a = pts[i],
    b = pts[Math.min(i + 1, pts.length - 1)],
    span = Math.min(b[0] - a[0], 0.35 + Math.hypot(b[1] - a[1], b[2] - a[2]) / 1400),
    u = b === a ? 1 : bezier([0.3, 0, 0.12, 1], clamp((t - (b[0] - span)) / Math.max(span, 1e-6))),
    dx = b[1] - a[1],
    dy = b[2] - a[2],
    k = Math.sin(u * Math.PI) * 0.045
  let press = 0
  for (const p of pts)
    if (p[3] === 'click') {
      const q = t - p[0]
      if (q > -0.09 && q < 0.22) press = Math.max(press, q < 0 ? 1 + q / 0.09 : 1 - q / 0.22)
    }
  return { x: a[1] + dx * u - dy * k, y: a[2] + dy * u + dx * k, press }
}
export const helpers = { clamp, lerp, spring, between, typed, typedLength, pointer, ease, bezier }
