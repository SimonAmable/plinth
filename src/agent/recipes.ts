import type { Film, Shot, Actor, Stage } from './film'

export type RecipeId = 'launch' | 'showcase' | 'macro' | 'lineup' | 'sting'

export interface RecipeOpts {
  recipe: RecipeId
  name?: string
  device?: string
  finish?: string
  screens: string[]
  logo?: string
  titles?: string[]
  brandColor?: string
  dark?: boolean
  size?: string
  fps?: number
  sound?: string
}

export const RECIPES: { id: RecipeId; name: string; note: string; seconds: number }[] = [
  {
    id: 'launch',
    name: 'Product launch',
    note: 'Macro scan → hero reveal → closing headline (12 s, 3 shots)',
    seconds: 12,
  },
  {
    id: 'showcase',
    name: 'Device showcase',
    note: 'Three dynamic angles with smooth orbit and depth of field (9 s, 3 shots)',
    seconds: 9,
  },
  {
    id: 'macro',
    name: 'Macro to wide',
    note: 'Tight editorial macro pulling back to full device reveal (6.5 s, 2 shots)',
    seconds: 6.5,
  },
  {
    id: 'lineup',
    name: 'Multi-screen lineup',
    note: 'Hero device surrounded by fanning cards/phones for 2–5 screens (8 s, 2 shots)',
    seconds: 8,
  },
  {
    id: 'sting',
    name: 'Logo / hero sting',
    note: 'Fast 4.5-second hero or glass logo sting with title (4.5 s, 1 shot)',
    seconds: 4.5,
  },
]

/** Build a polished, Rotato/keynote-grade multi-shot Film JSON from minimal high-level inputs. */
export function buildRecipe(o: RecipeOpts): Film {
  const dark = o.dark ?? true,
    dev = o.device ?? 'iphone',
    isDesk = ['macbook', 'macbook-pro-14', 'laptop', 'display', 'studio-display', 'monitor'].includes(dev),
    scr0 = o.screens[0],
    titles = o.titles ?? [],
    brand = o.brandColor ?? (dark ? '#171324' : '#eceae4'),
    stage: Stage = dark
      ? { set: 'cyc', color: brand, light: 'duo', level: 1.35, ambient: 0.04 }
      : { set: 'cyc', color: brand, light: 'daylight', level: 1.15, ambient: 0.28 },
    look = dark ? 'cinema' : 'day',
    tColor = dark ? '#ffffff' : '#111114'

  const baseActor = (src?: string, extra: Partial<Actor> = {}): Actor => ({
    device: dev,
    ...(o.finish ? { finish: o.finish } : {}),
    ...(src ? { screen: src } : {}),
    ...extra,
  })

  const cast: Record<string, Actor> = {
    hero: baseActor(scr0, isDesk ? { open: 108 } : { at: [0, 2, 0] }),
  }
  if (o.logo) {
    cast.logo = {
      logo: o.logo,
      size: 14,
      depth: 3.5,
      material: 'glass',
      color: o.brandColor ?? '#ffd9ed',
      at: [0, 11, 0],
    }
  }

  const shots: Shot[] = []
  const t1 = titles[0] ?? ''
  const t2 = titles[1] ?? titles[0] ?? ''

  if (o.recipe === 'macro') {
    shots.push(
      {
        name: 'Macro',
        seconds: 3.2,
        show: ['hero'],
        hand: 0.12,
        camera: [
          { on: 'hero', at: [0.32, 0.36], width: 0.28, angle: [28, 8], lens: 90, soft: 0.65 },
          { at: [0.58, 0.44], width: 0.32, angle: [18, 6] },
        ],
      },
      {
        name: 'Reveal',
        seconds: 3.3,
        show: ['hero'],
        ease: 'cine',
        camera: [
          { on: 'hero', at: [0.5, 0.5], width: 0.85, angle: [-16, 4], lens: 60, soft: 0.35 },
          { width: 1.55, angle: [6, 5], soft: 0.18 },
        ],
        ...(t1 ? { titles: [{ text: t1, at: [0.5, 0.88], size: 0.085, weight: 700, color: tColor, from: 0.6 }] } : {}),
      }
    )
  } else if (o.recipe === 'showcase') {
    shots.push(
      {
        name: 'Entrance',
        seconds: 3,
        show: ['hero'],
        ease: 'cine',
        move: { hero: { turn: [-28, -8] } },
        camera: [
          { on: 'hero', at: [0.5, 0.5], width: 1.45, angle: [18, 6], lens: 65, soft: 0.25 },
          { width: 1.25, angle: [6, 4] },
        ],
        ...(t1 ? { titles: [{ text: t1, at: [0.5, 0.88], size: 0.08, weight: 700, color: tColor, from: 0.3 }] } : {}),
      },
      {
        name: 'Detail',
        seconds: 3,
        show: ['hero'],
        hand: 0.12,
        ...(o.screens[1] ? { play: { hero: { src: o.screens[1] } } } : {}),
        camera: [
          { on: 'hero', at: [0.46, 0.32], width: 0.42, angle: [-26, 7], lens: 85, soft: 0.55 },
          { at: [0.54, 0.62], width: 0.46, angle: [-14, 4] },
        ],
      },
      {
        name: 'Hero',
        seconds: 3,
        show: ['hero'],
        ease: 'cine',
        ...(o.screens[2] ? { play: { hero: { src: o.screens[2] } } } : {}),
        move: { hero: { turn: [16, 0] } },
        camera: [
          { on: 'hero', at: [0.5, 0.5], width: 1.35, angle: [-10, 4], lens: 58, soft: 0.2 },
          { width: 1.65, angle: [4, 6] },
        ],
        ...(t2 && t2 !== t1
          ? { titles: [{ text: t2, at: [0.5, 0.88], size: 0.09, weight: 700, color: tColor, from: 0.4 }] }
          : {}),
      }
    )
  } else if (o.recipe === 'lineup') {
    cast.hero = baseActor(scr0, { at: [0, 3, 3], scale: 1.55 })
    const extras = o.screens.slice(1, 5)
    const offsets: [number, number, number, number][] = [
      [-19, 3, -4, 16],
      [19, 3, -4, -16],
      [-35, 4, -13, 26],
      [35, 4, -13, -26],
    ]
    const names = ['hero']
    extras.forEach((src, i) => {
      const id = 'card' + (i + 1),
        [x, y, z, turn] = offsets[i]
      cast[id] = {
        device: 'card',
        params: { width: 150, height: 187, corner: 10, depth: 3 },
        screen: src,
        at: [x, y, z],
        turn,
      }
      names.push(id)
    })
    shots.push(
      {
        name: 'Focus',
        seconds: 3.5,
        show: ['hero'],
        ease: 'cine',
        camera: [
          { on: 'hero', at: [0.5, 0.45], width: 1.15, angle: [20, 6], lens: 75, soft: 0.35, place: [0.5, 0.44] },
          { at: [0.5, 0.5], width: 1.55, angle: [6, 4], soft: 0.2, place: [0.5, 0.44] },
        ],
        ...(t1 ? { titles: [{ text: t1, at: [0.5, 0.89], size: 0.08, weight: 700, color: tColor, from: 0.4 }] } : {}),
      },
      {
        name: 'Lineup',
        seconds: 4.5,
        show: names,
        ease: 'cine',
        move: Object.fromEntries(
          names.map((id, idx) =>
            idx === 0
              ? [
                  id,
                  {
                    at: [
                      [0, 2, 7],
                      [0, 3, 3],
                    ],
                    turn: [-12, 0],
                  },
                ]
              : [
                  id,
                  {
                    at: [
                      [offsets[idx - 1][0] * 0.45, 2, offsets[idx - 1][2] * 0.6],
                      [offsets[idx - 1][0], offsets[idx - 1][1], offsets[idx - 1][2]],
                    ],
                    turn: [offsets[idx - 1][3] * 0.25, offsets[idx - 1][3]],
                  },
                ]
          )
        ),
        camera: [
          { look: [0, 12, 0], distance: 76, angle: [-8, 4], lens: 50, soft: 0.22, place: [0.5, 0.43] },
          { distance: 86, angle: [6, 5], place: [0.5, 0.43] },
        ],
        ...(t2 && t2 !== t1
          ? { titles: [{ text: t2, at: [0.5, 0.89], size: 0.085, weight: 700, color: tColor, from: 0.6 }] }
          : {}),
      }
    )
  } else if (o.recipe === 'sting') {
    const target = cast.logo ? 'logo' : 'hero'
    shots.push({
      name: 'Sting',
      seconds: 4.5,
      show: [target],
      ease: 'cine',
      move: { [target]: { turn: [-120, -14] } },
      light: { turn: [-30, 35] },
      camera: [
        { look: target, distance: cast.logo ? 82 : 64, angle: [-10, 4], lens: 70, soft: 0.2, place: [0.5, 0.43] },
        { distance: cast.logo ? 76 : 58, angle: [10, 6] },
      ],
      ...(t1 ? { titles: [{ text: t1, at: [0.5, 0.85], size: 0.1, weight: 700, color: tColor, from: 0.5 }] } : {}),
    })
  } else {
    // 'launch' default: 3-shot hero launch film
    shots.push(
      {
        name: 'Hook',
        seconds: 3.5,
        show: ['hero'],
        hand: 0.12,
        camera: [
          { on: 'hero', at: [0.3, 0.35], width: 0.3, angle: [26, 7], lens: 90, soft: 0.6 },
          { at: [0.62, 0.45], width: 0.34, angle: [14, 5] },
        ],
        ...(t1 ? { titles: [{ text: t1, at: [0.5, 0.88], size: 0.08, weight: 700, color: tColor, from: 0.3 }] } : {}),
      },
      {
        name: 'Reveal',
        seconds: 4.2,
        show: ['hero'],
        ease: 'cine',
        ...(o.screens[1] ? { play: { hero: { src: o.screens[1] } } } : {}),
        move: { hero: { turn: [-22, 6] } },
        camera: [
          { on: 'hero', at: [0.5, 0.5], width: 0.85, angle: [-18, 4], lens: 60, soft: 0.32 },
          { width: 1.55, angle: [6, 5], soft: 0.18 },
        ],
      },
      cast.logo
        ? {
            name: 'Close',
            seconds: 4.3,
            show: ['logo'],
            ease: 'cine',
            move: { logo: { turn: [-130, -18] } },
            light: { turn: [-30, 35] },
            camera: [
              { look: 'logo', distance: 82, angle: [-10, 4], lens: 70, soft: 0.2, place: [0.5, 0.42] },
              { distance: 76, angle: [10, 6] },
            ],
            ...(t2
              ? { titles: [{ text: t2, at: [0.5, 0.85], size: 0.1, weight: 700, color: tColor, from: 0.5 }] }
              : {}),
          }
        : {
            name: 'Close',
            seconds: 4.3,
            show: ['hero'],
            ease: 'cine',
            ...(o.screens[2] ? { play: { hero: { src: o.screens[2] } } } : {}),
            light: { turn: [-25, 25] },
            camera: [
              { on: 'hero', at: [0.5, 0.5], width: 1.35, angle: [14, 5], lens: 65, soft: 0.22 },
              { width: 1.7, angle: [-4, 6] },
            ],
            ...(t2
              ? { titles: [{ text: t2, at: [0.5, 0.88], size: 0.095, weight: 700, color: tColor, from: 0.5 }] }
              : {}),
          }
    )
  }

  return {
    name: o.name ?? `Quick ${o.recipe}`,
    size: o.size ?? '1920x1080',
    fps: o.fps ?? 24,
    look,
    stage,
    cast,
    shots,
    ...(o.sound ? { sound: [{ src: o.sound, fadeOut: 0.8 }] } : {}),
  }
}
