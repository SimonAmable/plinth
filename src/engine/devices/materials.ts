import type { Material, V3 } from '../types'
import { srgb } from '../types'
/** Colourway: what the user picks. Everything else on a device derives from it. */
export interface Colorway {
  name: string
  frame: string
  back: string
  metal?: 'blast' | 'polished' | 'brushed' | 'satin'
  backFinish?: 'matteGlass' | 'gloss' | 'metal'
  ring?: string
  accent?: string
  key?: string
  bezel?: string
}
const k = (h: string, s = 1): V3 => srgb(h).map(v => v * s) as V3
const lum = (c: V3) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722
/** Slot name -> material for the given colourway. Metals keep a floor on reflectance so dark anodising still reads as metal. */
export function deviceMaterials(c: Colorway): Record<string, Material> {
  const f = k(c.frame),
    b = k(c.back),
    lift = (v: V3, m: number): V3 => {
      const l = lum(v)
      const a = l < m ? m - l : 0
      return v.map(x => x + a) as V3
    }
  const metal: Material =
    c.metal === 'polished'
      ? { color: lift(f, 0.16), metal: 1, rough: 0.13, finish: 'brushed', finishScale: 900, finishStrength: 0.012 }
      : c.metal === 'brushed'
        ? {
            color: lift(f, 0.08),
            metal: 1,
            rough: 0.24,
            aniso: 0.55,
            finish: 'brushed',
            finishScale: 700,
            finishStrength: 0.05,
            misc: 3,
          }
        : c.metal === 'satin'
          ? { color: lift(f, 0.05), metal: 1, rough: 0.27 }
          : { color: lift(f, 0.06), metal: 1, rough: 0.4, finish: 'blast', finishScale: 118, finishStrength: 0.2 }
  const back: Material =
    c.backFinish === 'gloss'
      ? { color: b, rough: 0.5, coat: 1, coatRough: 0.03, smudge: 0.6 }
      : c.backFinish === 'metal'
        ? { ...metal, color: lift(b, 0.035) }
        : {
            color: b,
            metal: 0.45,
            rough: 0.46,
            spec: 0.5,
            coat: 0.22,
            coatRough: 0.32,
            finish: 'blast',
            finishScale: 120,
            finishStrength: 0.08,
          }
  const ringC = c.ring ? k(c.ring) : f
  return {
    frame: metal,
    back,
    button: { ...metal },
    accent: { ...metal, color: k(c.accent ?? c.frame) },
    screen: {
      kind: 'screen',
      color: [0.004, 0.004, 0.005],
      rough: 0.4,
      spec: 0.3,
      coat: 1,
      coatRough: 0.018,
      smudge: 0.35,
      screen: { slot: 0, w: 1, h: 1, r: 0, cx: 0, cy: 0, brightness: 1, glow: 1 },
    },
    gasket: { color: [0.006, 0.006, 0.007], rough: 0.6 },
    gap: { color: [0.004, 0.004, 0.004], rough: 0.7 },
    antenna: { color: mixC(f, [0.5, 0.5, 0.5], 0.1).map(v => v * 0.82 + 0.012) as V3, rough: 0.42 },
    port: { color: [0.02, 0.02, 0.022], metal: 0.6, rough: 0.4 },
    portTongue: { color: [0.012, 0.012, 0.013], rough: 0.45 },
    hole: { color: [0.004, 0.004, 0.004], rough: 0.8 },
    screw: { ...metal, rough: 0.3 },
    screwHead: { ...metal, rough: 0.2, finish: 'none' },
    lensRing:
      c.metal === 'polished'
        ? { color: lift(ringC, 0.12), metal: 1, rough: 0.1, aniso: 0.4, misc: 2 }
        : { color: lift(ringC, 0.04), metal: 1, rough: 0.33, finish: 'blast', finishScale: 70, finishStrength: 0.16 },
    lensRing2: { color: lift(ringC, 0.05).map(v => v * 0.8) as V3, metal: 1, rough: 0.16, aniso: 0.6, misc: 2 },
    lensGlass: { kind: 'thinGlass', color: [0.98, 0.985, 0.985], film: 0.118 },
    lensAR: { kind: 'thinGlass', color: [0.9, 0.93, 0.97], film: 0.142 },
    lensAR2: { kind: 'thinGlass', color: [0.9, 0.92, 0.95], film: 0.255 },
    lensMask: { color: [0.006, 0.006, 0.0065], rough: 0.42, spec: 0.5 },
    lensBarrel: { color: [0.016, 0.016, 0.018], rough: 0.3, spec: 0.9 },
    lensTrim: { color: [0.05, 0.05, 0.055], metal: 1, rough: 0.25 },
    lensElem: { color: [0.01, 0.012, 0.024], rough: 0.15, spec: 1, coat: 1, coatRough: 0.01, film: 0.21 },
    lensElem2: { color: [0.006, 0.008, 0.022], rough: 0.06, spec: 2.2, film: 0.2 },
    flashCup: { color: [0.72, 0.72, 0.71], metal: 1, rough: 0.3 },
    flashLed: { color: [0.8, 0.76, 0.62], rough: 0.3, spec: 0.8, coat: 0.8, coatRough: 0.05 },
    flash: { color: [0.78, 0.765, 0.72], rough: 0.25, spec: 0.8, coat: 0.6, coatRough: 0.05 },
    flashGlass: { kind: 'thinGlass', color: [0.97, 0.97, 0.95] },
    islandGlass: { color: [0.008, 0.008, 0.009], rough: 0.3, coat: 1, coatRough: 0.02 },
  }
}
export const mixC = (a: V3, b: V3, t: number): V3 => a.map((v, i) => v + (b[i] - v) * t) as V3
/** Clay: one soft material everywhere, screens stay live. */
export function clay(color: V3): Material {
  return { color, rough: 0.7, spec: 0.38, sheen: 0.12, finish: 'blast', finishScale: 34, finishStrength: 0.03 }
}
