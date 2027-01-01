---
name: plinth
description: Make cinematic product films and pictures of a website or app on real devices (iPhone, Pixel, MacBook, Studio Display and more), rendered locally with a path tracer. Use when someone wants a product film, launch video, app store or landing page visual, device mockup, animated mockup, or "my site on a laptop", from code, a URL, a recording or a screenshot.
---

# Plinth

Plinth turns a JSON description into a film. It runs on this computer, free, with no account or watermark.

Use the MCP tools (`make_film`, `look`, `render`, and so on) if they are connected. Otherwise use the command line, which does the same:

```sh
plinth guide            # read this first; also: guide film | screens | camera | light | review
plinth catalog          # devices, sets, lights, looks, fonts
plinth check film.json                                  # mistakes a machine can measure
plinth look film.json -o sheet.jpg                      # contact sheet, seconds
plinth look film.json --engine studio --times 1.5,6 -o final.jpg
plinth render film.json -o draft.mp4 --draft             # small and rough, about a minute
plinth render film.json -o film.mp4 --background         # the real one; resumes if stopped
plinth jobs --wait 60                                   # progress; add an id and --cancel to stop it
plinth capture http://localhost:3000 -o tour.mp4 --steps steps.json
plinth open film.json                                   # show the editor to the person
```

`plinth` is the command after `npm install && npm run build && npm link` in a clone of the repository. Without `npm link`, write `node bin/plinth.mjs` instead. (The npm package called `plinth` is something else.)

Rules:

- Look at your own frames after every change. A film that compiles is not a film that works.
- Use what exists: a capture of the page, the real components, or pictures and recordings the person has. Build artwork only when asked, and say so.
- Draft first, final second. The person should see something within minutes.
- Shots with glass render in Studio (5 to 20 seconds a frame), the rest in Realtime (about 1). Set `"engine"` on a shot to choose. `jobs` tells the time left; pass it on.
- Run one render at a time.
