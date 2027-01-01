---
name: plinth
description: Make cinematic 3D product films and stills of a website, app, or brand on real devices (iPhone, Pixel, MacBook, Studio Display, Watch) rendered locally in the browser. Supports Cloudflare-style Code Mode (`execute` / `plinth exec`) with composable directorial shot primitives, auto-fixing geometry review, and MCP/CLI workflows. Pair with `better-visuals` for creative direction and visual iteration.
---

# Plinth

Plinth turns code, screenshots, recordings, or live URLs into cinematic 3D product films. Everything runs locally on this computer — free, open-source, no account or watermark.

## Fastest path: Code Mode (`execute` / `plinth exec`)

When connected over MCP, prefer **`execute`** (Plinth Code Mode) over ping-ponging individual JSON calls. Call `guide({ topic: "codemode" })` once for the full typed `plinth` SDK (`plinth.d.ts`), then compose, auto-fix framing, inspect contact sheets, and render in a single turn:

```js
const b = plinth.beats(120)
const f = plinth.film('Launch', { lookSystem: 'obsidian' })
  .cast('phone', { device: 'iphone', finish: 'Silver', screen: './app.png' })
  .cast('watch', { device: 'watch', at: [14, 2.5, 4], scale: 1.55 })
  .manifesto({
    show: ['phone', 'watch'],
    seconds: b.bar(2.5),
    strikes: [
      { word: '$10,000.', sub: 'STUDIO DAY · CREW' },
      { word: '6 weeks.', sub: 'RENDER FARM', serif: true },
    ],
    punchline: 'Or minutes.',
  })
  .macroOptics('phone', { seconds: 0.95, rackFocus: true })
  .macroCrown('watch', { seconds: 0.95, rackFocus: true })
  .endCard({ word: 'YOUR APP', subtitle: 'Available today.' })

const loaded = await plinth.load(f, { autoFix: true })
await plinth.look({ width: 640 })
return loaded
```

Composable SDK helpers available inside `execute`:
- **Look systems:** `obsidian`, `alabaster`, `noir-walnut`, `slate-minimal`
- **Shot primitives:** `.manifesto()`, `.macroOptics()`, `.macroKeyboard()`, `.macroCrown()`, `.macroGlass()`, `.speedRampOneTake()`, `.endCard()`
- **Self-healing:** `plinth.load(film, { autoFix: true })` automatically backs out clipped cameras and separates colliding titles.
- **Recursion:** `await plinth.still('hero.jpg', { time: 2 })` lets you capture a frame from one scene and feed it onto a device screen inside the next.
- **47 editor motion blocks:** pass `moves: [{ target: 'camera', id: 'spiral-in' }]` on any shot.

## CLI equivalents

```sh
plinth exec script.js                                   # run Code Mode locally (or inline JS)
plinth guide codemode                                   # read the typed Code Mode SDK reference
plinth catalog                                          # devices, sets, lights, looks, moves, fonts
plinth quick launch --screen app.png -o out.mp4         # 1-command film from a recipe
plinth look film.json -o sheet.jpg                      # contact sheet
plinth render film.json -o film.mp4 --background        # render in background (follow with `plinth jobs`)
plinth capture http://localhost:3000 -o tour.mp4        # smooth 60 fps web capture
plinth open film.json                                   # live co-creation in the browser editor
```

## Creative & quality discipline (pair with `better-visuals`)

- Always inspect rendered contact sheets (`look`) and final video frames yourself before declaring work done.
- Prefer real app captures, real brand media, and official icons — never leave placeholder mockups or hand-drawn fake brand marks.
- Use `obsidian` / monochrome lighting unless the brand explicitly calls for color.
- Draft first, iterate visually on framing/pacing, then render final 1080p/4K. Run one GPU render at a time.
