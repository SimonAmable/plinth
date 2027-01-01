# Plinth

A free, open-source, browser-native studio for product films. Put your website, app, image, or video on a real 3D
device, film it through a real lens, and export high-resolution video or stills. Direct every frame yourself in the
editor, or hand the camera to your AI agent over MCP or the CLI.

Everything runs locally on your own computer. No account, no watermark, no upload, no render bill.

**[Try Plinth in your browser →](https://simonamable.github.io/plinth/)**

[![Plinth Studio](docs/evidence/final-ui.jpg)](https://simonamable.github.io/plinth/)

## Start locally

You need Node 20.19+ and Chrome or Edge.

```sh
git clone https://github.com/SimonAmable/plinth.git && cd plinth
npm install && npm run build
npm link            # optional: makes the `plinth` command available everywhere

plinth open         # opens the editor (without npm link: node bin/plinth.mjs open)
```

## Built for humans and agents

Plinth is **Code Mode native** (inspired by Cloudflare Code Mode & programmatic tool calling). Instead of ping-ponging
dozens of brittle JSON calls, an AI agent writes concise async JavaScript against the typed `plinth` SDK — composing
curated look systems, speed-ramped one-takes, rack-focus macro montages, beat-locked timing, and automatic geometry
self-healing (`autoFix: true`) inside a single `execute` call.

**MCP** (Claude Code, OpenAI Codex, Gemini, Cursor, and any MCP client):

```sh
claude mcp add plinth -- plinth mcp
```

**Skills** (bundle both into your agent's skills folder):
- [`skills/plinth`](skills/plinth) — Code Mode SDK, composable shot primitives, MCP & CLI workflow
- [`skills/better-visuals`](skills/better-visuals) — reference-driven creative direction & visual critique discipline

**Command line:**

```sh
plinth exec launch.js                                   # run Plinth Code Mode (SDK + autoFix + macros)
plinth guide codemode                                   # read the typed Code Mode SDK reference
plinth quick launch --screen app.png -o launch.mp4      # 1-command film from a built-in recipe
plinth look film.json -o sheet.jpg                      # contact sheet across every shot
plinth render film.json -o film.mp4                     # 1080p/4K hardware-accelerated master
plinth capture http://localhost:3000 -o tour.mp4 --steps steps.json
```

If the editor is open (`plinth open`), your agent works directly inside that live window.

## What goes on a display

| | |
|---|---|
| **Live code** | An `.html` or `.jsx` file runs directly on the device screen with exact frame-locked time `t`. |
| **A web page** | `capture` films any live URL with smooth pointer motion, clicks, typing, and scrolling at 60 fps. |
| **Video & images** | MP4, WebM, MOV, PNG, JPEG, WebP, SVG — tall screenshots scroll automatically. |

A complete film is concise enough for humans or agents to write directly:

```json
{
  "size": "1920x1080", "fps": 24, "look": "cinema",
  "stage": { "set": "walnut", "light": "noir", "level": 0.5 },
  "cast": { "laptop": { "device": "macbook", "finish": "Space Black", "screen": "app.jsx" } },
  "shots": [
    { "seconds": 2.5, "camera": [
      { "on": "laptop", "at": [0.3, 0.4], "width": 0.14, "angle": [32, 10], "lens": 100, "soft": 0.8 },
      { "at": [0.4, 0.4], "width": 0.12 } ] },
    { "seconds": 3, "camera": [{ "on": "laptop", "width": 1.6 }],
      "titles": [{ "text": "Say one thing.", "at": [0.5, 0.88] }] }
  ]
}
```

## Capabilities

- **Two renderers, one scene.** Single-pass Realtime WebGL2 with GPU bokeh DoF, velocity motion blur, analytical area
  lights, and refracting crystal glass for fast video (~35–45 s for a typical 1080p film), plus Studio — a WebGPU path
  tracer with OIDN denoising and temporal reprojection for hero stills and glass showcases.
- **Procedural 3D devices** modelled in code down to lens stacks, speaker grilles, and backlit key legends: phones,
  tablets, laptops, watch, studio display, plus custom GLB imports, extruded logos, and 3D typography.
- **Real studio lighting.** Softboxes, strips, overhead slots, blinds, and animated window/leaf shadows.
- **Full timeline editor.** Keyframes on camera, motion, lighting, and depth of field, multi-shot films, speed-ramped
  one-takes, templates, and one-click moves.
- **14 export formats.** PNG, JPEG, and WebP up to 8K; hardware-accelerated MP4 (H.264, HEVC, AV1), WebM, ProRes 4444
  with alpha, GIF, PNG sequence, scroll-driven web pages, and App Store screenshot packs.

[Feature parity comparison vs. Rotato and MockRocket](docs/PARITY.md)

## Development

```sh
npm run dev         # http://localhost:5199
npm run build       # typecheck + production bundle
npm run check       # 20-step headless UI verification
npm run smoke       # 14-format export verification
```

| Path | Contents |
|---|---|
| `src/engine/pt` | WebGPU path tracer: BVH, WGSL kernel, temporal reprojection, OIDN |
| `src/engine/rt` | Single-pass Realtime renderer on Three.js (MRT DoF, motion blur, glass) |
| `src/engine/devices` | Procedural 3D device models |
| `src/core` | Document model, animation curves, media, templates, hardware exporter |
| `src/agent` | Film compiler, quick recipes, automatic visual reviewer, MCP tools |
| `src/ui` | Studio interface (dark & light themes) |
| `bin` | `plinth` CLI and `plinth-mcp` server |
| `docs` | [Status & architecture](docs/STATUS.md), feature parity, visual evidence |

## License & trademarks

MIT — see [LICENSE](LICENSE). Third-party attributions are in [THIRD_PARTY.md](THIRD_PARTY.md).

Plinth is an independent open-source project and is not affiliated with, sponsored by, or endorsed by Apple, Google,
Samsung, or any other manufacturer. Device names are used solely to describe the form factor represented; models carry
no manufacturer logos.
