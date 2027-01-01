// Browser-native Plinth Code Mode executor.
// Runs `plinth.film()` SDK scripts directly in the browser tab with zero CLI/server,
// compiles to real editable timeline keyframes, and auto-fixes framing/title issues.
import { film, beats, autoFixFilm, LOOK_SYSTEMS, FilmBuilder } from './sdk.mjs'
import codemodeDts from './codemode.d.ts?raw'
import { compileFilm, findMedia, FilmError, type Film } from './film'
import { review } from './review'
import { app, openDoc, toast, useApp } from '../core/store'
import { listen } from '../core/follow'
import type { Clip } from '../core/doc'

export interface CodePreset {
  id: string
  name: string
  note: string
  code: string
}

export const CODE_PRESETS: CodePreset[] = [
  {
    id: 'obsidian',
    name: 'Obsidian Launch',
    note: 'Manifesto + rack-focus macros + 3D satin wordmark',
    code: `const b = plinth.beats(120)
const f = plinth.film('Obsidian Launch', { lookSystem: 'obsidian', shutter: 0.55 })
  .cast('phone', { device: 'iphone', style: 'glass', at: [0, 0, 0] })
  .cast('optics', { device: 'iphone', finish: 'Black', at: [0, 0, 0] })
  .cast('watch', { device: 'watch', finish: 'Jet Black', at: [0, 0, 0] })
  .manifesto({
    show: ['phone'],
    seconds: b.bar(2.5),
    distance: 68,
    strikes: [
      { word: '$10,000.', sub: 'STUDIO DAY · CREW · LIGHTING RIG' },
      { word: '6 weeks.', sub: 'KEYFRAMES · RENDER FARM · REVISIONS', serif: true },
    ],
    punchline: 'Or 20 seconds.',
  })
  .macroOptics('optics', { seconds: 1.3, title: 'OPTICS.', rackFocus: true })
  .macroCrown('watch', { seconds: 1.3, title: 'CRAFT.', rackFocus: true })
  .endCard({ word: 'PLINTH', lead: 'No studio. No subscription. No watermark.', subtitle: 'Free. Open source. In your browser.', seconds: 4.2 })

await plinth.load(f, { autoFix: true })`,
  },
  {
    id: 'onetake',
    name: 'One-Take Whip-Pan',
    note: 'Continuous 3-station speed-ramped dolly across devices',
    code: `const f = plinth.film('One-Take Launch', { lookSystem: 'obsidian', shutter: 0.65 })
  .speedRampOneTake(
    [
      {
        actors: [{ id: 'p1', device: 'iphone', finish: 'Silver', at: [0, 0, 0] }],
        seconds: 2.2,
        focusOffset: [0, 7.6, 0],
        distance: 74,
        distanceEnd: 66,
        behindWord: 'MOBILE.',
        title: 'Designed for speed.',
        serif: true,
      },
      {
        actors: [{ id: 'm1', device: 'macbook', finish: 'Space Black', open: 108, at: [0, 0, 0] }],
        seconds: 2.4,
        focusOffset: [0, 15.2, -14],
        distance: 84,
        distanceEnd: 74,
        soft: 0.02,
        behindWord: 'DESKTOP.',
        title: 'Built for precision.',
        serif: true,
      },
      {
        actors: [{ id: 'd1', device: 'display', finish: 'Silver', at: [0, 0, 0] }],
        seconds: 2.2,
        focusOffset: [0, 23.5, -2],
        distance: 162,
        distanceEnd: 148,
        soft: 0.03,
        behindWord: 'STUDIO.',
        title: 'All in one browser tab.',
        serif: true,
      },
    ],
    { whipSeconds: 0.5, spacing: 140, blurOut: true }
  )
  .endCard({ word: 'PLINTH', subtitle: 'Free. Open source. In your browser.', seconds: 3.6 })

await plinth.load(f, { autoFix: true })`,
  },
  {
    id: 'gallery',
    name: 'Swiss Gallery',
    note: 'Bright alabaster cyclorama + depth-layered type + glass torus',
    code: `const DAY = { set: 'cyc', color: '#f2f0eb', light: 'daylight', level: 1.2, ambient: 0.36, exposure: 0.14 }
const f = plinth.film('Swiss Gallery', { lookSystem: 'alabaster', shutter: 0.5 })
  .cast('phone', { device: 'iphone', finish: 'Silver', at: [0, 0, 0] })
  .prop('ring', { shape: 'torus', material: 'glass', color: '#ffffff', size: 17, at: [0, 8.8, -12], tilt: 14 })
  .cast('mac', { device: 'macbook', finish: 'Space Black', open: 108, at: [-14, 0, -4], turn: 16 })
  .cast('p2', { device: 'iphone', finish: 'Silver', at: [20, 0, 8], turn: -18 })
  .cast('word', { word: 'PLINTH', font: 'Inter Tight', weight: 800, size: 10.6, depth: 2.5, material: 'satin', color: '#181a20', at: [0, 14, 0] })
  .shot('Alabaster Hero', {
    seconds: 3.4,
    show: ['phone', 'ring'],
    stage: DAY,
    light: { turn: [-34, 30] },
    move: { phone: { turn: [-22, 18] }, ring: { turn: [30, -30] } },
    camera: [
      { look: [0, 7.6, 0], distance: 74, angle: [-16, 7], lens: 86, soft: 0.08, place: [0.5, 0.48] },
      { look: [0, 7.6, 0], distance: 66, angle: [14, 5], lens: 86, soft: 0.08, place: [0.5, 0.48] },
    ],
    titles: [
      { text: 'DESIGN.', font: 'Inter Tight', weight: 800, size: 0.28, at: [0.5, 0.30], color: '#d4cfc5', behind: true, enter: 'blur', pace: 0.3 },
      { text: 'Light that feels real.', font: 'Instrument Serif', italic: true, size: 0.095, at: [0.5, 0.90], color: '#141518', enter: 'blur', from: 0.3 },
    ],
  })
  .shot('Studio Trio', {
    seconds: 3.4,
    show: ['mac', 'p2'],
    stage: DAY,
    light: { turn: [-36, 36] },
    camera: [
      { look: [2, 11, 0], distance: 146, angle: [-18, 10], lens: 74, soft: 0.06, place: [0.5, 0.50] },
      { look: [2, 11, 0], distance: 132, angle: [14, 8], lens: 74, soft: 0.06, place: [0.5, 0.50] },
    ],
    titles: [
      { text: 'STUDIO.', font: 'Inter Tight', weight: 800, size: 0.26, at: [0.5, 0.25], color: '#d4cfc5', behind: true, enter: 'blur', pace: 0.3 },
      { text: 'No $10,000 shoot.', font: 'Instrument Serif', italic: true, size: 0.095, at: [0.5, 0.90], color: '#141518', enter: 'blur', from: 0.3 },
    ],
  })
  .shot('Finale', {
    seconds: 3.2,
    show: ['word'],
    stage: DAY,
    move: { word: { turn: [-22, 8], ease: 'settle' } },
    camera: [
      { look: [0, 13.6, 0], distance: 104, angle: [-12, 6], lens: 76, soft: 0.06, place: [0.5, 0.38] },
      { look: [0, 13.6, 0], distance: 92, angle: [10, 6], lens: 76, soft: 0.06, place: [0.5, 0.38] },
    ],
    titles: [
      { text: 'Free. Open source. In your browser.', font: 'Instrument Serif', italic: true, size: 0.088, at: [0.5, 0.74], color: '#141518', enter: 'blur', from: 0.35 },
    ],
  })

await plinth.load(f, { autoFix: true })`,
  },
  {
    id: 'props',
    name: 'Sculptural Props',
    note: '3D glass rings, titanium pedestals & clay geometry staging',
    code: `const f = plinth.film('Sculptural Stage', { lookSystem: 'obsidian', shutter: 0.55 })
  .cast('phone', { device: 'iphone', style: 'glass', at: [0, 4.5, 0] })
  .prop('pedestal', { shape: 'cylinder', material: 'satin', color: '#1d2028', width: 12, height: 4.5, depth: 12, at: [0, 2.25, 0] })
  .prop('halo', { shape: 'torus', material: 'glass', color: '#d8e6ff', size: 22, at: [0, 12.2, -14], tilt: 14 })
  .prop('orb', { shape: 'sphere', material: 'chrome', color: '#e6ecf5', size: 4.2, at: [-13, 6.2, 2] })
  .prop('pillar', { shape: 'capsule', material: 'clay', color: '#d9d4cb', width: 3.4, height: 14, depth: 3.4, at: [14, 7, -4] })
  .shot('Sculptural Hero', {
    seconds: 4.4,
    show: ['phone', 'pedestal', 'halo', 'orb', 'pillar'],
    stage: { set: 'gloss', color: '#090b10', light: 'catalog', level: 1.75, ambient: 0.44, exposure: 0.30 },
    light: { turn: [-48, 48] },
    move: {
      phone: { turn: [-24, 24] },
      halo: { turn: [28, -28] },
      orb: { lift: [5.0, 8.4] },
    },
    camera: [
      { look: [0, 10.5, 0], distance: 84, angle: [-20, 9], lens: 78, soft: 0.08, place: [0.5, 0.48] },
      { look: [0, 10.5, 0], distance: 72, angle: [18, 6], lens: 78, soft: 0.08, place: [0.5, 0.48] },
    ],
    titles: [
      { text: 'OBJECT.', font: 'Inter Tight', weight: 800, size: 0.27, at: [0.5, 0.26], color: '#394050', behind: true, enter: 'blur', pace: 0.3 },
      { text: 'Cinema-grade 3D staging.', font: 'Instrument Serif', italic: true, size: 0.095, at: [0.5, 0.90], color: '#ffffff', enter: 'blur', from: 0.35 },
    ],
  })
  .endCard({ word: 'PLINTH', subtitle: 'Built for humans and agents.', seconds: 3.6 })

await plinth.load(f, { autoFix: true })`,
  },
]

export const LLM_PROMPT = `Write a short Plinth Code Mode JavaScript script using the \`plinth\` SDK below.
Rules:
- Use \`plinth.film(name, { lookSystem })\` with curated looks: 'obsidian' | 'alabaster' | 'noir-walnut' | 'slate-minimal'.
- Available helpers: .cast(id, actor), .prop(id, { shape, material, color, width, height, depth, at }), .manifesto(), .macroOptics(), .macroKeyboard(), .macroCrown(), .macroGlass(), .speedRampOneTake(), .endCard().
- Keep shots crisp, paced to music via \`plinth.beats(bpm)\`, and end with \`await plinth.load(f, { autoFix: true })\`.
- Leave device \`screen\` unset unless given a loaded media name (Plinth fills clean default screens automatically).
- Output ONLY runnable JavaScript (no markdown fences needed).

SDK types:
${codemodeDts.trim()}`

export interface BrowserExecResult {
  name: string
  seconds: number
  shots: string[]
  fixes: string[]
  check: string[]
  logs: string[]
}

/** Run a Plinth Code Mode JS script locally in the browser and load the compiled film into the live editor. */
export async function runBrowserCode(code: string, { autoplay = true } = {}): Promise<BrowserExecResult> {
  const logs: string[] = []
  let loaded: BrowserExecResult | null = null

  // Preserve any custom media the user already dropped onto a device in the current project
  const curDoc = app().doc
  const existingClips = new Map<string, Clip>()
  for (const dev of curDoc.devices) {
    const first = dev.screens.main?.clips?.[0]
    if (first) existingClips.set(dev.def, first)
  }

  const carryScreens = (doc: ReturnType<typeof compileFilm>) => {
    if (!existingClips.size) return
    for (const dev of doc.devices) {
      if (!dev.screens.main.clips.length) {
        const carry = existingClips.get(dev.def)
        if (carry) {
          dev.screens.main.clips.push({ ...carry, id: 'carry_' + dev.id, start: 0, dur: doc.duration })
        }
      }
    }
  }

  const ready = async (d: ReturnType<typeof compileFilm>) => {
    const s = await listen(d)
    if (s && !logs.includes(s)) logs.push(s)
  }
  const compileAndOpen = async (obj: Film, autoFix: boolean, maxFixPasses: number): Promise<BrowserExecResult> => {
    let cur = obj
    const allFixes: string[] = []
    let doc = compileFilm(cur, s => findMedia(s))
    carryScreens(doc)
    if (curDoc.shots && curDoc.name === doc.name) doc.id = curDoc.id
    await ready(doc)
    await openDoc(doc, true)
    let checks = await review(doc)
    if (autoFix && cur.shots?.length) {
      for (let pass = 0; pass < maxFixPasses; pass++) {
        if (!checks.length) break
        const { film: next, fixes } = autoFixFilm(cur as unknown as Record<string, unknown>, checks)
        if (!fixes.length) break
        allFixes.push(...fixes)
        cur = next as unknown as Film
        doc = compileFilm(cur, s => findMedia(s))
        carryScreens(doc)
        if (curDoc.shots && curDoc.name === doc.name) doc.id = curDoc.id
        await ready(doc)
        await openDoc(doc, true)
        checks = await review(doc)
      }
    }
    const res: BrowserExecResult = {
      name: doc.name,
      seconds: doc.duration,
      shots: (doc.shots ?? []).map((s, i) => `${i + 1}. ${s.name} (${s.start.toFixed(1)}–${s.end.toFixed(1)} s)`),
      fixes: allFixes,
      check: checks,
      logs,
    }
    loaded = res
    return res
  }

  const plinthApi = {
    looks: Object.fromEntries(Object.entries(LOOK_SYSTEMS).map(([k, v]) => [k, { note: v.note }])),
    film: (name?: string, opts?: Record<string, unknown>) => film(name, opts),
    beats: (bpm?: number, perBar?: number) => beats(bpm, perBar),
    async load(filmOrBuilder: unknown, opts: { autoFix?: boolean; maxFixPasses?: number } = {}) {
      const obj = (filmOrBuilder instanceof FilmBuilder ? filmOrBuilder.build() : filmOrBuilder) as Film
      return compileAndOpen(obj, opts.autoFix ?? true, opts.maxFixPasses ?? 2)
    },
    async review() {
      return review(app().doc, true)
    },
  }

  const safeConsole = {
    log: (...xs: unknown[]) => logs.push(xs.map(v => (typeof v === 'string' ? v : JSON.stringify(v))).join(' ')),
    warn: (...xs: unknown[]) => logs.push('WARN: ' + xs.map(String).join(' ')),
    error: (...xs: unknown[]) => logs.push('ERR: ' + xs.map(String).join(' ')),
  }

  const cleaned = code
    .trim()
    .replace(/^```(?:js|javascript|ts|typescript)?\s*/i, '')
    .replace(/```\s*$/i, '')

  let returned: unknown
  try {
    const fn = new Function('plinth', 'console', `"use strict"; return (async () => {\n${cleaned}\n})()`)
    returned = await fn(plinthApi, safeConsole)
  } catch (e) {
    if (e instanceof FilmError) {
      throw new Error('The film has mistakes:\n' + e.problems.map(p => '• ' + p).join('\n'))
    }
    throw e
  }

  // Be forgiving: if user returned a FilmBuilder or plain film object without calling plinth.load(), load it automatically
  if (
    !loaded &&
    (returned instanceof FilmBuilder || (returned && typeof returned === 'object' && 'shots' in returned))
  ) {
    const obj = (returned instanceof FilmBuilder ? returned.build() : returned) as Film
    await compileAndOpen(obj, true, 2)
  }

  if (!loaded) {
    throw new Error('Script finished without calling `await plinth.load(f)` or returning a film.')
  }

  const out: BrowserExecResult = loaded
  useApp.setState({ time: 0, ...(autoplay ? { playing: true } : {}) })
  toast(
    out.fixes.length
      ? `Built "${out.name}" (${out.seconds.toFixed(1)} s) · auto-fixed ${out.fixes.length} issue${out.fixes.length > 1 ? 's' : ''}`
      : `Built "${out.name}" (${out.seconds.toFixed(1)} s)`
  )
  return out
}
