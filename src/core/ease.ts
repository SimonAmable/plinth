/** Easing for the segment that leaves a keyframe. `hold` is a jump cut. */
export const EASES: Record<string, { name: string; b?: [number, number, number, number]; f?: (t: number) => number }> =
  {
    smooth: { name: 'Smooth', b: [0.45, 0, 0.15, 1] },
    /** handled by sampleTrack: carries speed through the key instead of stopping on it */ flow: {
      name: 'Flow through',
      b: [0.37, 0, 0.63, 1],
    },
    run: { name: 'Run on', b: [0.33, 0.33, 0.67, 0.67] },
    cine: { name: 'Cinematic', b: [0.7, 0, 0.12, 1] },
    settle: { name: 'Settle', b: [0.05, 0.7, 0.1, 1] },
    glide: { name: 'Glide', b: [0.16, 0.84, 0.24, 1] },
    linear: { name: 'Linear', f: t => t },
    in: { name: 'Ease in', b: [0.55, 0, 0.85, 0.35] },
    out: { name: 'Ease out', b: [0.15, 0.65, 0.35, 1] },
    inout: { name: 'Ease in out', b: [0.65, 0, 0.35, 1] },
    snap: { name: 'Snap', b: [0.85, 0, 0.1, 1] },
    over: { name: 'Overshoot', b: [0.3, 1.45, 0.5, 1] },
    spring: {
      name: 'Spring',
      f: t => (t >= 1 ? 1 : 1 - Math.exp(-6.2 * t) * (Math.cos(10.5 * t) + 0.59 * Math.sin(10.5 * t))),
    },
    hold: { name: 'Hold (cut)', f: () => 0 },
  }
export function bezier([x1, y1, x2, y2]: [number, number, number, number], x: number) {
  if (x <= 0) return 0
  if (x >= 1) return 1
  let t = x
  const f = (a: number, b: number, t: number) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t,
    d = (a: number, b: number, t: number) => 3 * (1 - 3 * b + 3 * a) * t * t + 2 * (3 * b - 6 * a) * t + 3 * a
  for (let i = 0; i < 6; i++) {
    const e = f(x1, x2, t) - x,
      g = d(x1, x2, t)
    if (Math.abs(e) < 1e-5) return f(y1, y2, t)
    if (Math.abs(g) < 1e-6) break
    t -= e / g
  }
  let a = 0,
    b = 1
  t = Math.min(1, Math.max(0, t))
  for (let i = 0; i < 24; i++) {
    const e = f(x1, x2, t) - x
    if (Math.abs(e) < 1e-5) break
    if (e > 0) b = t
    else a = t
    t = (a + b) / 2
  }
  return f(y1, y2, t)
}
export type Ease = string | [number, number, number, number]
export const ease = (e: Ease | undefined, t: number) => {
  if (Array.isArray(e)) return bezier(e, t)
  const k = EASES[e ?? 'smooth'] ?? EASES.smooth
  return k.f ? k.f(t) : bezier(k.b!, t)
}
