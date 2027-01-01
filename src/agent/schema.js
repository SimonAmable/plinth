// The tools an assistant gets. Plain data, shared by the page, the command line and the MCP server.
const S = (description, o = {}) => ({ type: 'string', description, ...o }),
  N = description => ({ type: 'number', description }),
  B = description => ({ type: 'boolean', description }),
  O = (properties, required = [], o = {}) => ({ type: 'object', properties, required, ...o })
const WHEN = {
  times: {
    type: 'array',
    items: { type: 'number' },
    description: 'Moments in seconds. Left out: the start, middle and end of every shot',
  },
  shots: {
    type: 'array',
    items: { type: 'string' },
    description: 'Only these shots, by name or number (starting at 1)',
  },
}
/** `where: 'node'` tools need files or a browser of their own, so they only exist outside the page. */
export const TOOLS = [
  {
    name: 'execute',
    where: 'node',
    title: 'Run Plinth Code Mode script',
    description:
      'Preferred agent-native entry point (Cloudflare Code Mode pattern). Run async JavaScript inside a sandbox with the typed `plinth` SDK (`plinth.film`, `plinth.beats`, `.manifesto`, `.macroOptics`, `.macroKeyboard`, `.macroCrown`, `.macroGlass`, `.speedRampOneTake`, `.effect`, `.lens`, `.follow`, `.endCard`, `plinth.load(..., { autoFix: true })`, `plinth.still`, `plinth.look`, `plinth.render`). Compose multi-shot films, auto-fix framing warnings, and inspect contact sheets in ONE tool call. Call `guide({ topic: "codemode" })` for the full TypeScript signature.',
    input: O(
      {
        code: S('Async JavaScript body using the injected `plinth` SDK. Return any JSON-serializable summary.'),
        base: S('Optional base folder for relative media and output paths'),
        timeoutMs: N('Optional execution timeout in ms (default 120000)'),
      },
      ['code']
    ),
  },
  {
    name: 'guide',
    title: 'Read the guide',
    read: true,
    description:
      'How to make a film with Plinth: Code Mode (`codemode`), the film format, how to write a screen in HTML or React, camera and light grammar, and the review routine. Read `codemode` first for the fastest workflow.',
    input: O({
      topic: S('Leave out for the overview', {
        enum: ['codemode', 'film', 'screens', 'camera', 'light', 'effects', 'review'],
      }),
    }),
  },
  {
    name: 'catalog',
    title: 'List what is available',
    read: true,
    description:
      'Every device with its finishes, every effect with its styles, settings and ranges, and every set, light, look, font, ease, title animation and template that a film can name.',
    input: O({}),
  },
  {
    name: 'quick_film',
    where: 'node',
    title: 'Make a film from a recipe',
    description:
      'One-step Rotato-style film from a battle-tested multi-shot recipe (launch, showcase, macro, lineup, sting). Give screens (images, videos, HTML or JSX), optional headlines, brandColor, device, logo and optional `out` path to render immediately in ~15–25 seconds.',
    input: O(
      {
        recipe: S('Recipe id', { enum: ['launch', 'showcase', 'macro', 'lineup', 'sting'] }),
        screens: {
          type: 'array',
          items: { type: 'string' },
          description: 'Screen media file paths (image, video, html, jsx)',
        },
        titles: { type: 'array', items: { type: 'string' }, description: 'Up to 2 headlines' },
        device: S('Device name from catalog, default iphone'),
        finish: S('Device finish name'),
        logo: S('Optional SVG or transparent PNG logo path for 3D crystal glass closer'),
        brandColor: S('Hex colour for stage/logo, e.g. #171324'),
        dark: B('Dark studio mood (default true)'),
        name: S('Film name'),
        size: S('WIDTHxHEIGHT, default 1920x1080'),
        fps: N('Frames per second, default 24'),
        sound: S('Optional audio file path'),
        out: S('Optional output video path (.mp4/.webm); renders immediately when given'),
        engine: S('Optional renderer override (auto, realtime, studio)', { enum: ['auto', 'realtime', 'studio'] }),
      },
      ['recipe', 'screens']
    ),
  },
  {
    name: 'make_film',
    title: 'Make a film',
    description:
      'Turn a film description into a project: cast, stage, shots, titles and sound. Opens as its own project; the one that was open stays in Projects. Answers with the shot list and, under `check`, anything that looks wrong: titles off the frame, devices that just lose an edge, shots where nothing moves. Screens can be image, video, .html or .jsx files; paths are read relative to the film file or to `base`.',
    input: O(
      {
        film: { description: 'The film as an object, or the path of a .json file' },
        base: S('Folder that relative paths start from'),
        files: {
          type: 'object',
          additionalProperties: { type: 'string' },
          description: 'Screens written inline instead of on disk: file name to source text',
        },
      },
      ['film']
    ),
  },
  {
    name: 'look',
    title: 'Look at frames',
    read: true,
    description:
      'Render frames and see them, as one contact sheet with times. Do this after every change, before telling anybody it is good. `studio` is path traced and shows the final quality; `realtime` is much faster and fine for framing.',
    input: O({
      ...WHEN,
      engine: S('Default realtime', { enum: ['realtime', 'studio'] }),
      width: N('Width of each frame in pixels. Default 640, or 1280 for a single frame'),
      quality: N('Passes per frame'),
      columns: N('Frames per row'),
      out: S('Also save the sheet to this file'),
    }),
  },
  {
    name: 'review',
    title: 'Check for mistakes',
    read: true,
    description:
      'Go through every shot and report what a machine can see: words cut off, too low in contrast or crossing a device, empty, black, burnt out or motionless shots, jumpy cuts. Takes a few seconds. It cannot judge taste, so look as well.',
    input: O({}),
  },
  {
    name: 'get',
    title: 'Read the project',
    read: true,
    description:
      'The open project: devices, screens, titles, lights and shots with their ids. With `path`, the value of one property now and its keyframes, for example "cam/dist" or "dev:laptop/ry".',
    input: O({ path: S('A property'), time: N('Moment to read it at') }),
  },
  {
    name: 'set',
    title: 'Change the project',
    description:
      'Change the open project, as one undo step. `effects` switches looks on by name and style, with any setting held or keyframed: names, styles and ranges are in `catalog`. `follow` makes settings move with the beat, the loudness, a pulse or a drift. `values` sets any property by path, `keys` replaces its keyframes with [time, value, ease] entries; paths come from `get`, and effect settings can also be written as "phone.halo.amount".',
    input: O({
      effects: {
        type: 'object',
        description:
          '{ "phone.halo": "neon", "lens": { "style": "prime", "distort": 0.05 }, "phone.glass": { "style": "clear", "y": [[0, -0.2, "settle"], [1.2, 0.2]] } }',
      },
      follow: {
        type: 'array',
        items: { type: 'object' },
        description:
          'Replaces the whole list; [] stops everything. [{ "what": "phone.halo.amount", "by": "beat", "amount": 0.6, "every": 2 }]. by: beat, music, pulse, drift. Optional: rate, every, fall, from, to',
      },
      values: { type: 'object', description: '{ "dev:laptop/ry": 20, "grade/bloom": 0.3 }' },
      keys: { type: 'object', description: '{ "cam/dist": [[0, 40, "flow"], [2, 30]] }' },
      note: S('Shown to the person watching'),
    }),
  },
  {
    name: 'use_template',
    title: 'Start from a template',
    description: 'Open a ready-made scene. Artwork that is already on screens is kept.',
    input: O({ id: S('From catalog') }, ['id']),
  },
  {
    name: 'put_on_screen',
    where: 'node',
    title: 'Put content on a display',
    description: 'Show an image, video, .html or .jsx file on a device.',
    input: O({ file: S('Path'), device: S('Device id from `get`. Default: the first one') }, ['file']),
  },
  {
    name: 'capture_page',
    where: 'node',
    title: 'Film a web page',
    description:
      'Open a website or a local dev server in a hidden browser, perform steps with a smooth pointer, and save a frame-exact 60 fps clip or a picture to put on a display. Time is controlled, so slow pages still come out smooth. It opens signed out.',
    input: O(
      {
        url: S('Address'),
        out: S('.mp4 for a clip, .png for a picture'),
        size: S('Page size in CSS pixels, default 1512x982 (a laptop); 402x874 is a phone'),
        scale: N('Pixels per CSS pixel. Default 2, or 3 for phones'),
        seconds: N('Length of the clip. Default: until the steps are done'),
        fps: N('Default 60'),
        wait: S('CSS selector to wait for before filming'),
        cursor: B('Show the pointer. Default true for wide pages'),
        dark: B('Ask the page for its dark theme'),
        steps: {
          type: 'array',
          description:
            'In order: {"click":"css or text"}, {"type":"words","into":"css"}, {"scroll":600,"over":1.2}, {"move":"css"}, {"wait":0.5}, {"press":"Enter"}',
          items: { type: 'object' },
        },
      },
      ['url', 'out']
    ),
  },
  {
    name: 'render',
    where: 'node',
    title: 'Render a file',
    description:
      'Write the finished film or picture. The type follows the name: .mp4 .webm .mov .gif .zip for motion, .png .jpg .webp for pictures. Start with `draft` (a small rough film in about a minute), fix, then render the real one with `background` and follow it with `jobs`. Finished frames are kept, so a stopped render continues and an edited film only renders what changed.',
    input: O(
      {
        out: S('Path of the file to write'),
        draft: B('Small, rough and quick, to judge timing and movement'),
        background: B('Answer at once and render in a process of its own. Editing can go on meanwhile'),
        shot: S('Only this shot, by name or number'),
        engine: S(
          'auto (default for video) uses Studio for shots with glass or `"engine": "studio"` in the film, and Realtime for the rest. studio is path traced throughout, 5 to 20 seconds a frame. Pictures default to studio',
          { enum: ['auto', 'studio', 'realtime'] }
        ),
        size: S('WIDTHxHEIGHT. Default: the film size'),
        quality: N(
          'Passes per frame, with auto only for the Studio shots. Default 24, or 192 for pictures. Raise it only if you see noise or flicker'
        ),
        time: N('Moment, for pictures'),
        from: N('First second'),
        to: N('Last second'),
        fps: N('Frames per second'),
        codec: S('For mp4', { enum: ['h264', 'hevc', 'av1'] }),
        transparent: B('Leave the backdrop out'),
        bitrate: N('Megabits per second'),
      },
      ['out']
    ),
  },
  {
    name: 'jobs',
    where: 'node',
    read: true,
    title: 'Follow background renders',
    description: 'How far the background renders are, with the time left. Can wait for one to end, or cancel it.',
    input: O({
      id: S('From render. Left out: all of them'),
      wait: N('Seconds to wait for it to end before answering, up to 600'),
      cancel: B('Stop it. Finished frames are kept'),
    }),
  },
  {
    name: 'open_editor',
    where: 'node',
    title: 'Open the editor',
    description:
      "Open the project in the Plinth editor in the person's browser. From then on your changes appear there live, and theirs are what you read.",
    input: O({}),
  },
  {
    name: 'save_project',
    where: 'node',
    title: 'Save the project',
    description: 'Write a .plinth file with all media inside.',
    input: O({ out: S('Path ending in .plinth') }, ['out']),
  },
  {
    name: 'open_project',
    where: 'node',
    title: 'Open a project',
    description: 'Open a .plinth file.',
    input: O({ file: S('Path') }, ['file']),
  },
]
