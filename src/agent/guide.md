# Plinth guide

Plinth films websites and apps on real devices, through a real lens, on this computer. You describe the film, Plinth renders it.

The routine that works:

0. **Fast path (`quick_film`):** for standard product launches, showcases, macros, multi-screen lineups or logo stings, call `quick_film` with a recipe (`launch`, `showcase`, `macro`, `lineup`, `sting`), your screens, titles and `out` — renders a finished 1080p MP4 in ~15–25 seconds in one call.
1. For bespoke films: find out what the product does and what the one idea of the film is. One idea per film.
2. Get the screens, the simplest way that works: the product's own page (`capture_page`), its real components, a recording, or screenshots and pictures the person has. Do not draw new artwork or build a screen from scratch unless they ask for it. Never invent features or numbers.
3. Look at every picture and clip you were given before placing it. Crop to what matters: a face or a headline that fills a small screen reads, a full page does not.
4. Write a film as JSON (`film`) and call `make_film`. Fix what it reports under `check`.
5. Call `look`. Read every frame as a stranger would. Change, look again.
6. Call `review` for mistakes a machine can measure, and look at one or two moments with `engine: "studio"` if a shot uses it.
7. `render` with `draft: true` for a small film in about a minute. Judge timing and movement in it.
8. `render` with `background: true` for the real one. Follow it with `jobs`. Then look at the finished file.

After a change, just render again: only frames that changed are made anew. `shot: "Name"` renders one shot by itself.

Call `guide` with a topic for details: `film`, `screens`, `camera`, `light`, `effects`, `review`.

## film

A film is a cast, a stage and a list of shots. Lengths are seconds, sizes are centimetres, points on a display and in the frame run from 0,0 (top left) to 1,1.

```json
{
  "name": "Hello", "size": "1920x1080", "fps": 24, "look": "cinema",
  "stage": { "set": "walnut", "light": "noir", "level": 0.5 },
  "cast": {
    "laptop": { "device": "macbook", "finish": "Space Black", "screen": "screens/app.jsx" },
    "phone": { "device": "iphone", "at": [18, 0, 4], "turn": -20, "screen": { "src": "tour.mp4", "from": 2 } }
  },
  "shots": [
    { "name": "Detail", "seconds": 2.5, "show": ["laptop"], "hand": 0.15,
      "camera": [
        { "on": "laptop", "at": [0.3, 0.4], "width": 0.14, "angle": [32, 10], "lens": 100, "soft": 0.8 },
        { "at": [0.4, 0.4], "width": 0.12, "angle": [24, 8] } ] },
    { "name": "Reveal", "seconds": 3, "ease": "cine",
      "camera": [
        { "on": "laptop", "at": [0.5, 0.5], "width": 0.5, "angle": [14, -4], "lens": 60, "soft": 0.4 },
        { "width": 1.6, "angle": [0, 5], "soft": 0.2 } ],
      "titles": [ { "text": "Say one thing.", "at": [0.5, 0.88], "size": 0.09, "from": 1 } ] }
  ],
  "sound": [ { "src": "music.wav", "fadeOut": 1 } ]
}
```

- **cast**: `device` (see `catalog`), `finish`, `style` (`real`, `clay`, `glass`), `at` [x, y, z] (y is height above the floor), `turn`, `tilt`, `roll`, `scale`, `lay` (flat on the floor), `landscape`, `open` (laptop lid, folding phone), `screen`. Instead of a device: `word` or `logo` (an SVG) with `size`, `depth`, `color`, `material` (`chrome`, `satin`, `clay`, `glass`, `glow`) for a solid 3D object.
- **screen**: a file name, or `{ src, props, from, speed, brightness, chrome: "browser", url, effects, press }`. `effects` puts light and glass on the display, see the topic `effects`. `press: [x, y, width, height]` names a pressed button or card; animate it with `"move": { "phone": { "press": [0, 1, 1, 0], "wave": [0, 0.12, 0.12, 0.5] } }` and a wave of light runs out from it, bending the picture and the halo.
- **shots**: `seconds`, `camera` (one setup, or several to move between), `ease`, `show` (who is in the shot), `hand` (0 tripod, 0.3 operator), `move` (devices moving: `{ "phone": { "turn": [180, 0] } }`), `play` (restart or change a screen at the start of the shot), `stage` (this shot only), `light` (`{ "turn": [-20, 20] }`), `titles`, `effects`, `moves` (ready-made, from `catalog`: `[{ "id": "unlock", "target": "phone", "from": 0, "to": 2 }]`), `engine` (below). Each shot is a hard cut from the one before.
- **titles**: `text`, `at` (the left edge, middle or right edge, following `align`), `size` (share of the frame height), `align`, `from`, `to` (seconds inside the shot), `enter`, `behind` (devices pass in front).
- **keys**: exact keyframes on the film's clock, for things that cross shots: `"laptop/params/open": [[0, 0], [2, 108]]`.

- **engine**: films mix two renderers. Realtime now handles 4×MSAA, GPU bokeh depth of field, velocity motion blur, analytical softboxes and real-time refracting crystal/frosted glass, streaming directly to hardware WebCodecs (a 24 s 1080p film takes ~45–65 s; an 8 s recipe ~20 s). `"engine": "studio"` on a shot runs the WebGPU path tracer (~1.5 s/frame with temporal reuse and 0.75× video trace scale) for shots that truly want multi-bounce GI or offline hero glass. `auto` uses Realtime everywhere except shots explicitly marked `"engine": "studio"`.

Inside a shot, each camera setup starts from the one before it, so write only what changes.

## screens

A screen can be a real page. Write `.html`, or a `.jsx` file with a default export. It runs on the display while the film renders.

```jsx
import React from 'react'
import { typed, between, spring, pointer } from 'plinth'
export const width = 1512            // CSS pixels across the display. A phone is about 402
export default function App({ t, w, h, props }) {
  const p = pointer([[0.4, 900, 700], [1.2, 620, 410, 'click']], t)
  return <main style={{ opacity: between(t, 0, 0.4, 0, 1) }}>{typed('Hello', t - 0.5, 12)}</main>
}
```

- `t` is seconds since the screen started. Work everything out from `t`. Never use timers, `Date.now()` or `Math.random()`: frames are rendered out of order and must come out the same every time.
- `between(t, t0, t1, a, b, ease)`, `spring(t, { stiffness, damping })` (0 to 1), `typed(text, t, charsPerSecond)`, `pointer(points, t)` returning `x, y, press`, `clamp`.
- CSS animations and transitions, `<video>`, SVG, canvas, imported CSS, images and fonts work. Tailwind classes work.
- Importing components from the product is the best screen there is: `import { Pricing } from '../../src/Pricing'`. npm packages are bundled too.
- Plinth cannot load a page from another site inside a screen. Use `capture_page` for that: it films the page and gives you a video.
- Design for the shot. In a macro only a few words are in frame, so make the action happen there, and give text room: 16 px on a laptop needs `width` 0.35 or less to be read in a 1080p film.

## camera

`on` films a display and `look` films an object.

- `width` is how much of the display's width fits in the frame. 0.1 shows the pixels, 0.35 reads a sentence, 1.2 shows the device, 2 gives it air.
- `angle` is [around, above] in degrees, measured from the display's face. [0, 0] is dead straight and flat. [30, 10] is a good detail angle, [60, 5] skims the glass.
- `lens`: 85 to 100 for details, 50 to 70 for devices, 35 only when you want the stretch.
- `soft`: depth of field, 0 to 1, independent of distance. 0.7 to 0.9 in macros, 0.2 to 0.35 for whole devices. `focus` can sit on another point or cast member.
- `place`: where the subject sits in the frame. Leave room for a title with [0.7, 0.5].

What makes it look filmed:

- Move slowly. In a two second detail, change `width` by about 15% and `angle` by 8 degrees. The screen does the acting.
- Cut between sizes: a macro, then a wide. Two similar sizes in a row look like a mistake.
- Change side or height with every cut.
- Cut on the action (click, then cut) or on the beat. At 120 bpm a beat is 0.5 s.
- One long move with several setups works when the camera follows something, like a pointer or a line being drawn.
- Eases: `cine` for a move that starts and lands, the default for moves already going when the shot starts.

## light

Set `stage.light` to a rig from `catalog`, then `level` (brightness), `turn` (degrees around the set), `ambient`, `exposure`.

- Dark films: `noir` or `overhead` at `level` 0.3 to 0.6 with `ambient` 0.02. The screen becomes the main light, which is what makes it feel like a room at night.
- Bright films: `daylight`, `window` or `catalog` on `cyc` with a pale `color`.
- `light: { "turn": [-20, 20] }` in a shot slides a highlight along the metal. Good on logos and closed laptops.
- `environment: "beach"` swaps the lamps for a real place: metal and glass reflect it and its sun casts the shadow. `{ "id": "city", "show": true }` also puts it behind the cast, out of focus; `level`, `turn`, `blur`, `zoom`, `tilt`, `brightness`, `saturation` tune it. Name a `light` as well to keep its lamps. In a shot, `light: { "environment": [-40, 10] }` slides the reflections and `light: { "sky": [0.3, 1] }` brings them up.
- `wallpaper: "rose"` is a drawn backdrop: `{ "id": "silk", "colors": ["#07164a", "#1f52d8", "#7db4ff", "#eef6ff"], "detail": 0.4, "speed": 0.5 }` takes brand colours and moves slowly. An environment without `show` goes with it.
- Both can be set by hand or over time with `set`: `bg/style`, `bg/c0` to `bg/c3`, `bg/detail`, `bg/zoom`, `bg/angle`, `bg/ox`, `bg/oy`, `bg/blur`, `bg/grain`, `bg/speed`, `bg/sat`, `bg/dim`, `rig/envTurn`, `rig/envLevel`. `dev:<id>/screens/main/wall` is the desktop or lock screen wallpaper.
- Studio is path traced: the screen lights the desk, the desk reflects the screen. Realtime only approximates it, so judge light in Studio.

## effects

Six effects, each with ready-made styles. `catalog` lists every setting with its range. Use one per shot, two at most, and let it serve what the shot is about.

| Effect | What it does | Reach for it when |
| --- | --- | --- |
| `halo` | light in the air round the display | a phone stands alone on a dark stage; `pearl` is the one for pale stages |
| `wave` | a touch that bends the picture as it travels | something is tapped, arrives or unlocks |
| `glass` | a panel of liquid glass over the interface | pointing at one row, or a control sliding in |
| `melt` | the interface turns into flowing colour | opening, closing, or changing screens |
| `blueprint` | the device as a drawing that fills in | revealing the product |
| `lens` | the small faults of real glass | always `prime`; more only on purpose |

```json
{ "effects": { "lens": "prime" },
  "cast": { "phone": { "device": "iphone", "screen": { "src": "app.png", "effects": { "halo": "neon" } } } },
  "shots": [
    { "name": "Reveal", "seconds": 3, "camera": { "on": "phone", "width": 2 },
      "effects": { "blueprint": { "style": "ink", "amount": [1, 0] } } },
    { "name": "Tap", "seconds": 3, "camera": { "on": "phone", "width": 1.3 },
      "effects": { "lens": { "style": "wide", "distort": [0.02, 0.09] },
        "phone": { "wave": { "style": "glass", "x": 0.5, "y": 0.7,
          "amount": [[0.5, 0, "out"], [0.8, 1, "smooth"], [2.6, 0]], "travel": [[0.5, 0, "out"], [2.6, 1]] } } } } ],
  "follow": [ { "what": "phone.halo.amount", "by": "beat", "amount": 0.5, "every": 2 } ] }
```

- In time: a number holds for the shot, a list spreads evenly over it, `[[seconds, value, ease], …]` are exact keys counted from the start of the shot. In `set` the seconds are those of the whole film.
- On a display in `cast`, effects hold for the film. In a shot they are written under the cast name and override it. `lens` and `blueprint` belong to the picture and take no name.
- `follow` adds to a setting by itself: `beat` jumps, `music` rises with loudness, `pulse` swings, `drift` wanders. Without music give the beat a `rate` in beats a minute. `from` and `to` limit it in seconds. Small amounts: a halo by 0.3 to 0.6, a lens by 0.02.
- Ready-made timing, as `moves`: `press`, `notify`, `unlock`, `swipe`, `form` (melt to picture), `reveal` (blueprint to real).
- Lens: `prime` is felt, not seen. `wide` suits a close camera at `lens` 24 to 35. `action` is plainly curved, for one energetic shot. Straight interface edges show distortion first, so keep `distort` under 0.08 when words are to be read.
- `halo` styles other than `pearl` add light and vanish on a pale backdrop; `pearl` looks chalky on black.

## review

Ask these about every contact sheet:

1. Can I say what each shot is about with the sound off?
2. Is the thing the shot is about sharp, and inside the frame?
3. Can the words be read in the time they are up? About a quarter of a second per word, plus 0.8.
4. Does a title touch or cross a device? Move one of them.
5. Is any shot an unclear blur, an empty corner or a second copy of the shot before?
6. Do the first and last frame work as posters?

Then watch the render once at full speed. Look for flicker, jumps at cuts and motion that stops dead.

Say plainly what is real in the film. If screens were rebuilt, tell the person.
