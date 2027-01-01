# Contributing

Bug reports, devices, sets, lights, templates and films are all welcome.

```sh
npm install
npm run dev          # http://localhost:5199
npm run typecheck
npm run format       # Prettier
npm run build
npm run check        # clicks through the interface, no graphics card needed
npm run smoke        # exports every format, needs a graphics card
```

Read [docs/STATUS.md](docs/STATUS.md) first. It lists the decisions that are easy to undo by accident.

A few rules:

- **Look at what you made.** A change to a picture comes with a picture: before and after, same frame.
- **Both renderers.** A change to a material or a light goes into the path tracer and the realtime renderer.
- **Bounded loops.** Every loop in a shader has a fixed upper limit. An endless one can freeze the whole computer.
- **Clean assets only.** Devices are modelled in code from published dimensions. No scraped models, no logos, no fonts or
  recordings without a licence that allows sharing. List anything new in [THIRD_PARTY.md](THIRD_PARTY.md).
- **One tool table.** New agent tools go in `src/agent/schema.js`, so the page, the command line and MCP all get them.

A film template is the easiest first contribution: add one to `src/core/films.ts`.
