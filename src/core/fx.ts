/**
 * Every controllable effect, described once. The editor draws its controls from this list, agents read it in `catalog`,
 * films are checked against it, and every number in it can be keyframed or made to follow the music.
 * To add an effect: give it an entry here, a field on the document, and its drawing code in both renderers.
 */
export interface FxParam {
  key: string
  label: string
  /** where the value lives: a field of the screen, or a whole path such as `cam/distort` */ path: string
  note: string
  min?: number
  max?: number
  step?: number
  unit?: string
  /** shown as a percentage */ pct?: boolean
  def: number | string
  /** only shown in the editor once the effect is on */ more?: boolean
}
export interface Fx {
  id: string
  name: string
  note: string
  /** `screen` belongs to one display, `picture` to the camera and the finished frame */ on: 'screen' | 'picture'
  /** the parameter that turns it on: 0 is off */ main: string
  params: FxParam[]
  /** ready-made settings, by name; the first is used when none is asked for */ styles: Record<
    string,
    { note: string; set: Record<string, number | string> }
  >
}
const n = (
    key: string,
    label: string,
    path: string,
    def: number,
    min: number,
    max: number,
    note: string,
    o: Partial<FxParam> = {}
  ): FxParam => ({ key, label, path, def, min, max, step: 0.01, note, more: true, ...o }),
  c = (key: string, label: string, path: string, def: string, note: string): FxParam => ({
    key,
    label,
    path,
    def,
    note,
    more: true,
  }),
  on = { more: false },
  pct = { pct: true, step: 0.005 }
export const FX: Fx[] = [
  {
    id: 'halo',
    name: 'Halo',
    note: 'Light standing in the air round the display',
    on: 'screen',
    main: 'amount',
    params: [
      n('amount', 'Halo', 'halo', 0, 0, 2, 'strength; 1 is strong', on),
      n('size', 'Reach', 'haloSize', 1.2, 0.2, 4, 'how far it reaches', { unit: 'cm' }),
      n('hue', 'Hue shift', 'haloHue', 24, -90, 90, 'turns the colours next to the edge', { unit: '°', step: 1 }),
      n('mix', 'Own colour', 'haloMix', 0, 0, 1, '0 takes the colours of the picture, 1 uses color and color2'),
      c('color', 'Left', 'haloColor', '#b06bff', 'own colour on the left'),
      c('color2', 'Right', 'haloColor2', '#b06bff', 'own colour on the right; left out, the same as color'),
      n('rainbow', 'Rainbow', 'haloRainbow', 0, 0, 1, 'bands of the spectrum, like light through a prism'),
      n(
        'body',
        'On white',
        'haloBody',
        0,
        0,
        1,
        '0 adds light and needs a dark stage; 1 paints over, so it shows on a pale one'
      ),
    ],
    styles: {
      screen: {
        note: 'takes its colours from the display, for dark stages',
        set: { amount: 1, size: 1.15, hue: 24, mix: 0, rainbow: 0, body: 0 },
      },
      neon: {
        note: 'violet into hot orange, for dark stages',
        set: { amount: 1.2, size: 1, hue: 0, mix: 1, color: '#7a3cff', color2: '#ff5a2e', rainbow: 0, body: 0 },
      },
      soft: {
        note: 'calm white light, for dark stages',
        set: { amount: 0.8, size: 1.7, hue: 0, mix: 1, color: '#dfe6ff', color2: '#fff1e2', rainbow: 0, body: 0 },
      },
      sunset: {
        note: 'pink into amber, for dark stages',
        set: { amount: 1.05, size: 1.3, hue: 0, mix: 1, color: '#ff3f8e', color2: '#ffab3d', rainbow: 0, body: 0 },
      },
      ice: {
        note: 'blue into mint, for dark stages',
        set: { amount: 1, size: 1.2, hue: 0, mix: 1, color: '#2f7bff', color2: '#58f0d6', rainbow: 0, body: 0 },
      },
      pearl: {
        note: 'soft rainbow edge, for pale stages and white phones',
        set: { amount: 0.8, size: 1, hue: 0, mix: 1, color: '#c9b6ff', color2: '#ffc9b0', rainbow: 0.8, body: 1 },
      },
    },
  },
  {
    id: 'wave',
    name: 'Press wave',
    note: 'A touch that bends the picture as it travels across the display',
    on: 'screen',
    main: 'amount',
    params: [
      n('amount', 'Press', 'touch', 0, 0, 1.5, 'how hard it is pressed', on),
      n('travel', 'Travel', 'wave', 0, 0, 1.2, 'how far the front has run, as a share of the height. Animate this', {
        step: 0.005,
      }),
      n('x', 'Across', 'touchX', 0.5, 0, 1, 'middle of the pressed box, from the left', pct),
      n('y', 'Down', 'touchY', 0.5, 0, 1, 'middle of the pressed box, from the top', pct),
      n('w', 'Box width', 'touchW', 0, 0, 1, 'size of the pressed box; 0 is a fingertip', pct),
      n('h', 'Box height', 'touchH', 0, 0, 1, 'size of the pressed box; 0 is a fingertip', pct),
      n('glass', 'Glass', 'waveGlass', 0, 0, 1, '0 is a wave of coloured light, 1 a clear swell that reads on white'),
      n('rings', 'Rings', 'waveRings', 1, 1, 4, 'rings that follow each other', { step: 0.05 }),
      n('width', 'Ring width', 'waveWidth', 0.1, 0.03, 0.3, 'as a share of the display width'),
      n('light', 'Light', 'touchLight', 1, 0, 1.5, 'brightness of the coloured light'),
    ],
    styles: {
      light: { note: 'coloured light, for dark screens', set: { amount: 1, glass: 0, rings: 1, width: 0.1, light: 1 } },
      glass: {
        note: 'one clear swell of glass, for pale screens',
        set: { amount: 1, glass: 1, rings: 1, width: 0.16, light: 0.2 },
      },
      water: { note: 'rings on water', set: { amount: 0.8, glass: 1, rings: 3, width: 0.09, light: 0.1 } },
    },
  },
  {
    id: 'glass',
    name: 'Glass panel',
    note: 'A piece of liquid glass over the interface. It bends and frosts what is under it',
    on: 'screen',
    main: 'amount',
    params: [
      n('amount', 'Glass panel', 'pane', 0, 0, 1, '0 is gone, 1 is there', on),
      n('x', 'Across', 'paneX', 0.5, -0.5, 1.5, 'middle, from the left', pct),
      n('y', 'Down', 'paneY', 0.5, -0.5, 1.5, 'middle, from the top', pct),
      n('w', 'Width', 'paneW', 0.8, 0.02, 1, 'share of the display width', pct),
      n('h', 'Height', 'paneH', 0.14, 0.02, 1, 'share of the display height', pct),
      n('round', 'Corners', 'paneRound', 1, 0, 1, '1 is a pill or a drop, 0 is square'),
      n('bend', 'Bend', 'paneBend', 0.7, 0, 1.5, 'how strongly the rim bends the picture'),
      n('zoom', 'Magnify', 'paneZoom', 0.05, 0, 0.8, 'how much the middle enlarges'),
      n('frost', 'Frost', 'paneFrost', 0.12, 0, 1, '0 is clear, 1 is milky'),
      n('tint', 'Tint', 'paneTint', 0.08, 0, 1, 'how much of the tint colour it holds'),
      c('color', 'Tint colour', 'paneColor', '#ffffff', 'colour of the glass'),
      n('split', 'Colour split', 'paneSplit', 0.35, 0, 1, 'rainbow in the rim'),
      n('shine', 'Rim light', 'paneShine', 0.8, 0, 1.5, 'highlight along the edge'),
    ],
    styles: {
      clear: {
        note: 'clear glass with a bright rim',
        set: { amount: 1, bend: 0.7, zoom: 0.05, frost: 0.06, tint: 0.06, color: '#ffffff', split: 0.35, shine: 0.8 },
      },
      frosted: {
        note: 'milky, keeps words on top readable',
        set: { amount: 1, bend: 0.55, zoom: 0, frost: 0.6, tint: 0.3, color: '#ffffff', split: 0.15, shine: 0.7 },
      },
      dark: {
        note: 'smoked glass, for dark screens',
        set: { amount: 1, bend: 0.6, zoom: 0, frost: 0.45, tint: 0.42, color: '#0c0d12', split: 0.2, shine: 0.6 },
      },
      drop: {
        note: 'a round drop that magnifies',
        set: {
          amount: 1,
          w: 0.36,
          h: 0.165,
          round: 1,
          bend: 1.1,
          zoom: 0.4,
          frost: 0,
          tint: 0.02,
          color: '#ffffff',
          split: 0.5,
          shine: 1,
        },
      },
    },
  },
  {
    id: 'melt',
    name: 'Melt',
    note: 'The interface melts into flowing coloured light',
    on: 'screen',
    main: 'amount',
    params: [
      n(
        'amount',
        'Melt',
        'melt',
        0,
        0,
        1,
        '0 is the picture, 1 is only light. Run it from 1 to 0 to form the picture',
        on
      ),
      n('size', 'Softness', 'meltSize', 0.5, 0.05, 1, 'how far colours run into each other'),
      n('flow', 'Flow', 'meltFlow', 0.3, 0, 1, 'how much the colours drift by themselves'),
      n('vivid', 'Vivid', 'meltVivid', 0.4, 0, 1, 'colour strength'),
      n('keep', 'Keep detail', 'meltKeep', 0, 0, 1, 'keeps words and icons sharp on top of the light'),
    ],
    styles: {
      aura: { note: 'only light', set: { amount: 1, size: 0.5, flow: 0.3, vivid: 0.4, keep: 0 } },
      lit: {
        note: 'words stay sharp while the blocks behind them glow',
        set: { amount: 1, size: 0.3, flow: 0.25, vivid: 0.55, keep: 0.9 },
      },
    },
  },
  {
    id: 'blueprint',
    name: 'Blueprint',
    note: 'The device as a drawing. Run it from 1 to 0 and the real thing fills in behind a line of light',
    on: 'picture',
    main: 'amount',
    params: [
      n(
        'amount',
        'Blueprint',
        'grade/wire',
        0,
        0,
        1,
        '1 is all drawing, 0 all real, between them a front crosses it',
        on
      ),
      n('glow', 'Front light', 'grade/wireGlow', 0.6, 0, 1, 'brightness of the line where the two meet'),
      c('line', 'Lines', 'grade/wireLine', '#5c5c5d', 'colour of the lines'),
      c('fill', 'Body', 'grade/wireFill', '#8b8b8c', 'colour between the lines'),
    ],
    styles: {
      clay: { note: 'grey model', set: { amount: 1, glow: 0.6, line: '#5c5c5d', fill: '#8b8b8c' } },
      blueprint: { note: 'pale lines on blue', set: { amount: 1, glow: 0.8, line: '#bcdcff', fill: '#12315f' } },
      ink: { note: 'fine dark lines on paper', set: { amount: 1, glow: 0.3, line: '#26262a', fill: '#f4f2ee' } },
      night: { note: 'light lines on black', set: { amount: 1, glow: 1, line: '#9fb4ff', fill: '#08090d' } },
    },
  },
  {
    id: 'lens',
    name: 'Lens',
    note: 'The small faults that make a picture look filmed',
    on: 'picture',
    main: 'distort',
    params: [
      n(
        'distort',
        'Distortion',
        'cam/distort',
        0,
        -0.25,
        0.6,
        'bows straight lines outwards. 0.02 to 0.08 looks filmed, 0.2 an action camera, 0.5 a fisheye; below 0 a long lens',
        { more: false, step: 0.005 }
      ),
      n('edges', 'Soft corners', 'cam/edges', 0, 0, 1, 'sharpness falls off away from the middle', on),
      n(
        'swirl',
        'Cat-eye blur',
        'cam/catEye',
        0.35,
        0,
        1,
        'blur spots squash towards the corners, as in fast lenses',
        on
      ),
      n('breathe', 'Breathing', 'cam/breathe', 0, 0, 1, 'the frame shifts a little when focus is pulled', on),
      n('fringe', 'Fringing', 'grade/aberration', 0, 0, 1, 'colour edges away from the middle', on),
      n('vignette', 'Dark corners', 'grade/vignette', 0, 0, 1, 'light falls off towards the corners', on),
    ],
    styles: {
      none: {
        note: 'mathematically perfect',
        set: { distort: 0, edges: 0, swirl: 0.35, breathe: 0, fringe: 0, vignette: 0 },
      },
      prime: {
        note: 'a good modern lens, barely there',
        set: { distort: 0.02, edges: 0.15, swirl: 0.4, breathe: 0.25, fringe: 0.12, vignette: 0.2 },
      },
      wide: {
        note: 'a wide lens close to the subject',
        set: { distort: 0.07, edges: 0.3, swirl: 0.45, breathe: 0.3, fringe: 0.25, vignette: 0.3 },
      },
      vintage: {
        note: 'old glass: soft corners, swirling blur',
        set: { distort: 0.045, edges: 0.7, swirl: 0.85, breathe: 0.6, fringe: 0.45, vignette: 0.5 },
      },
      action: {
        note: 'small wide camera, plainly curved',
        set: { distort: 0.22, edges: 0.3, swirl: 0.2, breathe: 0, fringe: 0.3, vignette: 0.25 },
      },
    },
  },
]
export const fxById = (id: string) => FX.find(f => f.id === id)
/** Last part of a path to the parameter it drives. */
const byPath = new Map(FX.flatMap(f => f.params.map(p => [p.path, p] as const)))
export const paramAt = (path: string): FxParam | undefined => byPath.get(path) ?? byPath.get(path.split('/').pop()!)
export const fxDefault = (path: string): number | string | undefined => {
  const p = paramAt(path)
  return p?.def
}
/** Full document path of a parameter. `screen` is `dev:<id>/screens/<screen>`. */
export const fxPath = (f: Fx, p: FxParam, screen: string) => (f.on === 'screen' ? `${screen}/${p.path}` : p.path)
/** Values of a ready-made style as document paths. */
export const fxStyle = (f: Fx, style: string, screen = ''): Record<string, number | string> =>
  Object.fromEntries(
    Object.entries(f.styles[style]?.set ?? {}).map(([k, v]) => [
      fxPath(
        f,
        f.params.find(p => p.key === k)!,
        screen
      ),
      v,
    ])
  )
