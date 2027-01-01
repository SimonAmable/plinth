# Competitive scope

Established 2026-12-29 from rotato.app (features, pricing, releases, 127 help pages), hands-on use of
app.rotato.app and edit.rotato.app (signed in), and hands-on use of app.mockrocket.io.
`verified` means it was used in a real browser and the output looked at. Gaps are in bold.

## Rotato

| # | Capability | Rotato | Plinth |
|---|---|---|---|
| 1 | Drag, drop or paste image/video onto a device | yes | verified |
| 2 | Phones, tablets, laptops, desktops, watches, foldables, TV, wall display (60+ on web) | yes | verified for 13 devices. **No TV or wall display**; chosen for accuracy over number |
| 3 | Device colours, custom colour, clay per device | yes | verified |
| 4 | Generic devices, plain screen ("universal") | yes | verified: "Any phone" with adjustable size and corners, "Floating screen" |
| 5 | Multi-device scenes, duplicate, replace device in place | yes | verified |
| 6 | Laptop lid and fold control, device poses | yes | verified |
| 7 | Second display (foldable outer/inner) | yes | verified |
| 8 | Landscape with auto detect | yes | verified |
| 9 | Custom 3D model import | yes | verified, GLB. A mesh named "screen" becomes a live display |
| 10 | Timeline: camera, per device, per property timing, easing | yes | verified, every animatable value has its own track and curve |
| 11 | Jump cuts, holds, snapping, copy/save/load keyframes | yes | verified: hold ease for cuts, snapping, copy and paste, save as a reusable move |
| 12 | Animation presets and templates (50+) | yes | 53 moves, each a block to stretch, reverse and strengthen, and 19 templates that play with your own screens when pointed at |
| 13 | Screen clips: several media in sequence, trim, scroll a tall image | yes | verified, plus transitions between clips |
| 13b | Live code on a display (HTML, React, Tailwind) | no | verified, in Chrome |
| 14 | Desktop and browser chrome around the screen content | yes | verified, browser and desktop window |
| 15 | Exploded design layers | Figma only | verified, from separate images. No Figma link |
| 16 | 2D text and images, text backgrounds, entrance presets | yes | verified, 8 entrances |
| 17 | 3D labels attached to a device | yes | verified: pinned callouts and solid 3D type that sits in the light |
| 18 | Backgrounds: colour, gradient, image, video, environment, transparent | yes | verified: 12 wallpapers (also for desktops and lock screens), colour, gradient, picture, video, 10 environments, sets, transparent. Size, position, blur, saturation and dimming on each |
| 19 | Brand colour extraction | yes | verified, taken from the screenshot |
| 20 | Fade device into the background | yes | verified |
| 21 | Shadows: styles, intensity, softness, offset | yes | verified, from real lights |
| 22 | Reflection environments, rotate reflections, custom image | yes | verified: 10 built-in environments or your own JPG, PNG or HDR, strength, reflections turned on their own, shown behind or not, plus placeable lights |
| 23 | Camera: orbit, pan, tilt, roll, perspective, DSLR controls | yes | verified |
| 24 | Depth of field, animated focus, motion blur | yes | verified, sampled through a real lens and shutter |
| 25 | Realtime renderer + path traced preview, stills and movies | Mac Premium | verified, path traced stills **and** video in the browser |
| 26 | Stills: PNG, JPG, WebP, AVIF (also GIF, TIFF) with alpha | yes | verified: PNG, JPEG, WebP, animated GIF. **No AVIF or TIFF** |
| 27 | Video: H.264, HEVC, 24/30/60/120/custom fps, up to 8K | Mac | verified: H.264, HEVC, AV1, WebM, 12 to 120 fps. **Video up to 4320 px**, pictures to 8K |
| 28 | Alpha video: ProRes 4444, HEVC alpha | Mac | verified: ProRes 4444 and transparent WebM. **No HEVC with alpha** |
| 29 | Image sequence | yes | verified |
| 30 | Web animation (Lottie JSON), scroll-to-animate export | yes | verified: scroll-driven page. **No Lottie file** |
| 31 | App Store sizes, batch render from many screenshots | yes | verified: store sizes, a set of screenshots each with its headline |
| 32 | Audio clips, audio from screen video | yes | verified, plus beat markers |
| 33 | Presentation mode | yes | verified |
| 34 | Undo/redo, command palette, project files, templates | yes | verified |
| 35 | Automation API / CLI / MCP | Mac Premium | verified: 13 agent tools over MCP, the same on the command line, and an agent can work live in the open editor |
| 36 | iPhone mirroring over USB | Mac | n/a: a browser cannot. "Record a window" captures any mirroring app |
| 37 | Works offline, designs stay local | Mac | verified with the network off |
| 38 | "Content" tab listing only the swappable items | Rotato Edit | covered: templates keep your screens, and the Content tab swaps them |

## MockRocket

Everything it has is a subset of the above except:

- Frosted glass device style: covered, "Frost" runs from clear to frosted.
- Clay device style: covered in one colour of your choice. **No separate clay colour per part.**
- Screen finish, matte to glossy: covered, "Glass" under Screen.
- WebM export: covered, with transparency.
- Transform gizmos with grid and snap: you drag the device itself, with a composition grid. **No axis handles, no snapping.**

## Where both are weak (our openings)

- Rotato Web: flat default lighting, no contact shadow, watermark geometry in the scene, ~20 s to open a phone.
- Path tracing exists only in Rotato's Mac Premium plan, on Apple silicon.
- Lighting is a list of HDRIs. Nobody offers real, placeable studio lights, gobos or physical sets.
- Neither has per-frame true motion blur, lens-shaped bokeh, or materials that hold up in macro.
- MockRocket: seven devices, newest is iPhone 14 Pro. One shared keyframe track. Watermark on free export.
