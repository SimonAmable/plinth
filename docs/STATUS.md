# Status

Read this first when picking the project up again. Feature comparison: [PARITY.md](PARITY.md).

## Where things stand

Plinth is a working product, not a prototype: one left sidebar, timeline with motion blocks, two renderers, all exports, offline use, and
one set of tools for agents over MCP, the command line and the open page. Three films in `films/unican` were made with
those tools. Code lives in `src/`, nothing is generated.

## Decisions that should not be undone by accident

- **Two renderers read the same frame.** `core/compose.ts` turns a document at a moment into meshes, materials, lights and
  camera. `engine/pt` (WebGPU path tracer) and `engine/rt` (three.js) both draw that. A change to a material or light has to
  be made in both, then compared side by side with `shot.mjs doc~x rt~x`.
- **Screens and backdrops are display-referred.** They skip the tone curve and bloom, so a brand colour comes out exact.
- **Every loop in a shader is bounded**, and `shot.mjs` runs a 64 px canary before anything larger. An unbounded loop hangs
  the graphics driver and takes the desktop with it. Never remove either.
- **Black cards** (`rig.cards`) put dark lines into metal. Without them silver looks like plastic.
- **Realtime export adds sub-frames by need**: `core/frame.ts` measures blur in pixels and asks for more passes, up to 64 for
  video and 128 for pictures.
- **Pictures wider or taller than 4400 px always use Studio.** Realtime runs out of memory on a 4 GB card.
- **Devices are procedural** (`engine/devices`, dimensions in millimetres, world units are centimetres). No logos.

- **One tool table.** `src/agent/schema.js` describes the agent tools for the page, the command line and MCP. Add a tool there
  once. Tools marked `where: 'node'` live in `bin/lib/host.mjs`, the others in `src/agent/tools.ts`.
- **The local server is private.** `bin/lib/host.mjs` binds 127.0.0.1, checks the Host header and wants a key made at start.
- **Code screens never use the wall clock.** `core/live.ts` replaces timers, `Date` and `Math.random`, so any frame can be drawn
  in any order. Up to 24 pages stay loaded, and only idle ones are dropped.
- **Heights are above the floor** in film JSON (`at[1]`, `move.at`). Words and logos sit on their centre.
- **Films mix renderers per shot.** `engineAt` in `src/agent/frames.ts` decides: the shot's own `engine`, else Studio when glass is
  in the shot, else Realtime. `render_` in `bin/lib/host.mjs` makes the quick frames first and measures the time left.
- **Background renders are separate processes** on a packed copy of the project (`bin/lib/jobs.mjs`, state in the temp folder), so
  editing never disturbs them. Cancel is a file the worker watches, never a kill, because the graphics driver dislikes that.
- **`src/agent/review.ts` finds measurable mistakes** from projected geometry and small frames. Try changes to it on a bad film and
  on `films/unican`, which should stay (almost) silent.
- **Pictures in code screens are decoded before a frame is taken** (`settle` in `core/clock.js`), or they flash blank.
- **13 displays at once** (`MAX_SCREENS` in the kernel, `DECAL_SLOT` in the device library). Change both together.
- **One sidebar, on the left.** The rail opens a library; selecting something shows its settings in the same place (`lib: '@'`).
  The look follows Rotato: near black, soft raised controls, sunk wells. Green means the current mode, orange means time.
- **A block is a frame round ordinary keyframes** (`core/blocks.ts`). Stretch, reverse and strengthen rewrite those keys, so hand
  edits survive. Loose keys show as unnamed blocks and become real ones when touched. A multi-shot move takes the whole film.
- **3D shapes are overlays of kind `text3d` with `shape` set**, flat ones are kind `shape` (`engine/shapes.ts`). Groups are parents
  in `compose.ts`. Film JSON (`cast.<id>.shape`) and Code Mode SDK (`plinth.film().prop(...)`) support all 12 3D solids in glass, chrome, satin, clay and glow.
- **Depth-layered `behind: true` overlays work on every set** (`raster.ts` writes a 4xMSAA hero mask to `pc_aux.w`; `BackdropImage` routes set-backed behind overlays to `setBehindImage`).
- **Browser-native Code Mode Studio** (`src/agent/browserExec.ts` + `Agent` dialog in `src/ui/Dialogs.tsx`) runs `plinth.film()` + `autoFix` 100% locally in the browser tab with zero CLI or server.
- **Upload canvases as plain RGBA, then copy into sRGB on the graphics card** (`upload` in `rt/raster.ts`). Straight into an sRGB
  texture takes the slow path, about 50 ms per display and frame.
- **A backdrop is never blurred by the lens**, in either renderer. It has its own blur setting.
- **The halo is a thing in the scene, not a bloom pass** (`<device>/<screen>~halo` in `compose.ts`): a quad in the display's plane, so
  objects in front hide it and the lens blurs it. Its colour is the picture's own. `HALO` in `rt/raster.ts` and `haloLight` in the kernel are the
  same formula; change both.
  One with "On white" (`haloBody`) paints instead of adding light, and stands behind the device.
- **Effects are described once, in `core/fx.ts`**: names, ranges, defaults, styles. The editor's controls (`ui/Effects.tsx`), `catalog`, film
  checks and `set` all read that list. A new effect is an entry there, a field on the document and its drawing code in both renderers.
- **Press wave, glass panel and melt are drawn into the picture before upload** (`core/screenfx.ts`, three small passes; one big shader
  did not link on every driver), so both renderers, reflections and cast light agree. The halo reads the wave's numbers and swells with it.
- **`doc.follow` adds beat, music, pulse or drift on top of keyframes** inside `evalDoc` (`core/follow.ts`). It depends on time only. What was heard
  is stored in `doc.heard`. `evalDoc(d, t, true)` leaves it out; controls and moves must use that, or they write the swing into the value.
- **Lens distortion**: a point at share r of the half diagonal shows what a perfect lens has at r(1 + k r²). Studio bends the rays, Realtime
  draws wider and bows the last pass, `project` and `rayOf` in `compose.ts` do the same for labels and picking.
- **A move in one shot of a film must not leak into earlier shots**: `compileFilm` holds the old value before it.
- **Wallpapers, photos and environments are all painted into one backdrop picture** (`BackdropImage.apply` in `core/frame.ts`, `core/backdrop.ts`,
  `core/papers.ts`), which both renderers show. Size, position, blur, saturation and dimming therefore work on every kind and can be animated.
- **An environment is a place, not one setting** (`core/place.ts`): `rig.envMedia` lights and reflects, `bg.kind: 'env'` shows it behind, and a light
  marked `env` is its sun. Put one in or take it out through `putPlace` and `leavePlace`, never field by field. `rig.envTurn` turns the
  reflections alone. The list is in `engine/environments.ts`, the files in `public/env` (Poly Haven, CC0).
- **Empty displays show invented apps** (`core/demoapps.ts`, `screen.demo: 'app:money'` and so on). No real brands or people.
- **Templates: few and strong.** Each needs its own composition, light and motion. A new one also needs its thumbnail and its hover film
  (`thumbs.mjs t` and `thumbs.mjs f`). Store templates have no film.
- **Hovering a template plays it with the open project's artwork** (`core/rehearse.ts`): a second, small Realtime renderer with its own decoders
  (`Media.quiet`), so the stage never restarts. It is freed a minute after the last look. Without artwork, or when the live picture takes longer
  than half a second, the clip from `thumbs.mjs f` plays.
- **Float filtering in Realtime is always on.** `OES_texture_half_float_linear` does not exist in WebGL2; asking for it gave an
  8-bit, blocky glow.

## Working on it

```sh
npm run dev                                                     # port 5199, the tools below expect it
node tools/dev/shot.mjs doc~hero~5:1400x788:64 rt~hero~5:1400x788:32   # one frame from each renderer → out/
node tools/dev/audit.mjs watch-46                               # a device from eight sides → out/audit/
node tools/dev/thumbs.mjs t                                     # library thumbnails: t templates, f their hover films, d devices, s sets, l lights, w wallpapers and environments. Few at a time: 55 s limit
Q='?template=hero' node tools/dev/app.mjs out/x.png tools/dev/steps/ui.mjs     # drives the real interface
node tools/dev/strip.mjs halo 0,1.6,4.2 800x450 12 rt             # several moments of one template on one sheet, rt or pt → out/
python tools/dev/flicker.py clip.mp4                             # temporal noise in an export, writes clip-flicker.png
node tools/dev/uishot.mjs out/check tools/dev/steps/check.mjs     # clicks through 29 things in the interface, no GPU, 45 s. PART=1 and PART=2 with a different PORT run side by side
node tools/dev/tour.mjs                                         # real screenshots of the interface → out/tour
node tools/dev/pieces.mjs                                       # shapes, groups, video backdrop and layer through both renderers and an MP4
node tools/dev/time.mjs hero,trio,code 5                      # how long a 5 s 1080p export takes, and where the time goes
npm run build && node tools/dev/offline.mjs                     # offline check on the built site
npm run smoke                                                   # every export format on the built site, needs a GPU, 30 s
node bin/plinth.mjs look films/unican/march.json -o out/x.jpg     # the command line uses dist, so build first
```

`app.mjs` waits for `plinth.ready`, which the page sets once it has booted. Other step files in `tools/dev/steps`: `rest`, `effects` (every effect control),
`hover` (templates playing with your artwork; `MEDIA=` a picture or clip), `more` (8K stills), `own` (saved moves), `frost` (glass style), `still` (clean editor picture), `exports` (needs `JOBS=`). Templates open at their own best moment (`at`).

Do not edit `src` while a page job runs; hot reload restarts it. Restart the dev server
after editing before a step file that imports `/src/...`, or it gets a second copy of the modules and fails for no reason. `BASE` points the tools at another port.
Keep the checkout in a short folder: over Windows' path limit Chrome stores nothing and `offline.mjs` fails.
Run one graphics job at a time. Two at once make each other miss their deadlines.

## The Unican films

`films/unican/{sentence,march,wire}.json`. Screens are rebuilt in React from the real product. `wire` shows
pictures and a clip supplied by the owner (`art/her`): ask before publishing those. Other artwork is path traced by
`films/unican/art` with this same engine, music is made by `films/unican/sound`. To change a film: edit, `look`, then
`render ... --quality 20`. Finished frames live in `.plinth-frames` next to the output and are found again by content.

20 passes per frame looks the same as 40 because of the denoiser. Expect 8 to 20 s per 1080p frame on a hot laptop.

## Known limits

- Thirteen devices, chosen for accuracy over number: about one per kind, the owner does not want more (2027-01-01). No TV or wall display; "Floating screen" is the closest.
- Studio video is slow on small graphics cards: seconds per frame, so an export of several seconds takes many minutes.
- Changing the engine's look means raising `LOOK_VERSION` in `agent/frames.ts`, or old frames are reused.
- A 5 s 1080p30 Realtime MP4 takes 3 s on an RTX 3050 Ti laptop, 7 s with live code on two displays (2026-12-31).
- Realtime has no bounce light between devices and approximates reflections of the set.
- No Lottie export. The scroll-driven web page covers the same use.
- No phone mirroring over USB. A browser cannot do it; "Record a window" captures any mirroring app instead.
- Firefox and Safari are untested. They should fall back to Realtime where WebGPU or a codec is missing.
