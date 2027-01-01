import type { Film, Title } from '../agent/film'
/**
 * Cut films to start from. They are written the same way an assistant writes one, so they double as examples of the format.
 * Every display is empty on purpose: whatever the person drops in becomes the subject.
 */
export interface FilmTemplate {
  id: string
  name: string
  note: string
  at: number
  film: Film
}
const ink = '#1b1216',
  say = (text: string, o: Partial<Title> = {}): Title => ({ text, size: 0.12, weight: 700, ...o })
export const FILMS: FilmTemplate[] = [
  {
    id: 'nightdesk',
    name: 'Night desk',
    note: 'A laptop lights a dark room, then closes',
    at: 7.4,
    film: {
      look: 'cinema',
      stage: { set: 'walnut', light: 'noir', level: 0.5, ambient: 0.02 },
      cast: {
        laptop: {
          device: 'macbook',
          finish: 'Space Black',
          open: 108,
          screen: { demo: 'app:board', chrome: 'browser', url: 'yourapp.com', dark: true, brightness: 0.55 },
        },
      },
      shots: [
        {
          name: 'Detail',
          seconds: 2.4,
          hand: 0.12,
          camera: [
            { on: 'laptop', at: [0.2, 0.3], width: 0.24, angle: [32, 9], lens: 100, soft: 0.75 },
            { at: [0.3, 0.32], width: 0.21, angle: [23, 6] },
          ],
        },
        {
          name: 'Along the glass',
          seconds: 2,
          hand: 0.12,
          camera: [
            { on: 'laptop', at: [0.62, 0.55], width: 0.5, angle: [-52, 5], lens: 70, soft: 0.5 },
            { at: [0.55, 0.52], width: 0.44, angle: [-43, 8] },
          ],
        },
        {
          name: 'The room',
          seconds: 3,
          hand: 0.1,
          camera: [
            { look: [2, 10, -4], distance: 76, angle: [-46, 14], lens: 50, soft: 0.35 },
            { distance: 67, angle: [-33, 11] },
          ],
        },
        {
          name: 'Keys',
          seconds: 2.2,
          hand: 0.1,
          camera: [
            { look: [9, 1.5, 1], distance: 30, angle: [42, 15], lens: 70, soft: 0.45 },
            { look: [-4, 1.5, -1.5], distance: 27, angle: [18, 17] },
          ],
        },
        {
          name: 'Closing',
          seconds: 3.4,
          ease: 'cine',
          camera: [
            { look: [0, 10.5, 0], distance: 100, angle: [0, 8], lens: 50, soft: 0.2 },
            { look: [0, 6, 0], distance: 82, angle: [0, 18] },
          ],
          titles: [say('Good night.', { at: [0.5, 0.2], from: 2.1, size: 0.1 })],
        },
      ],
      keys: {
        'laptop/params/open': [
          [0, 108, 'hold'],
          [10.2, 108, [0.6, 0, 0.3, 1]],
          [12.2, 0],
        ],
      },
    },
  },
  {
    id: 'colourwalk',
    name: 'Colour walk',
    note: 'A phone, a new colour with every cut',
    at: 1.9,
    film: {
      look: 'clean',
      stage: { set: 'cyc', color: '#f3c9d6', light: 'daylight' },
      cast: {
        phone: { device: 'iphone', finish: 'Silver', screen: { demo: 'app:chat' } },
        left: { device: 'iphone', finish: 'Glacier', at: [-9.5, 0, -2], screen: { demo: 'app:money' } },
        right: { device: 'iphone', finish: 'Burgundy', at: [9.5, 0, -2], screen: { demo: 'app:travel' } },
      },
      shots: [
        {
          name: 'Say it',
          seconds: 2.6,
          show: ['phone'],
          camera: [
            { look: 'phone', fill: 0.82, angle: [-30, 7], lens: 70, soft: 0.3, place: [0.69, 0.5] },
            { fill: 0.92, angle: [-21, 5] },
          ],
          titles: [say('Say it\nin a line.', { at: [0.09, 0.5], align: 'left', color: ink, from: 0.4, width: 0.5 })],
        },
        {
          name: 'Up close',
          seconds: 2,
          show: ['phone'],
          stage: { color: '#b4d6ee' },
          camera: [
            { on: 'phone', at: [0.7, 0.35], width: 1.1, angle: [38, 10], lens: 100, soft: 0.65 },
            { at: [0.62, 0.42], width: 0.95, angle: [27, 7] },
          ],
        },
        {
          name: 'Around',
          seconds: 2.4,
          show: ['phone'],
          stage: { color: '#f4d9a4' },
          camera: [
            { look: 'phone', fill: 0.8, angle: [14, 4], lens: 70, soft: 0.25 },
            { fill: 0.86, angle: [4, 5] },
          ],
          move: { phone: { turn: [196, 0], ease: 'settle' } },
        },
        {
          name: 'Together',
          seconds: 3,
          stage: { color: '#c9bdf0' },
          camera: [
            { look: [0, 7.4, 0], distance: 74, angle: [-20, 6], lens: 60, soft: 0.25 },
            { distance: 66, angle: [5, 4] },
          ],
          move: {
            left: { turn: [-150, 14], ease: 'settle' },
            right: { turn: [170, -14], ease: 'settle' },
          },
        },
      ],
    },
  },
  {
    id: 'firstlight',
    name: 'First light',
    note: 'Edges, lenses, then the screen wakes',
    at: 8,
    film: {
      look: 'cinema',
      stage: { set: 'gloss', color: '#33343a', light: 'noir', exposure: 0.5 },
      cast: { phone: { device: 'iphone', finish: 'Glacier', screen: { demo: 'app:fit' } } },
      shots: [
        {
          name: 'Metal',
          seconds: 2.2,
          stage: { light: 'overhead', exposure: 1.1 },
          camera: [
            { look: [-1.5, 10.5, 0], distance: 40, angle: [-128, 10], lens: 100, soft: 0.45 },
            { look: [-1.5, 11.5, 0], distance: 34, angle: [-146, 14] },
          ],
          move: { phone: { brightness: 0 } },
          light: { turn: [-30, 25] },
        },
        {
          name: 'Lenses',
          seconds: 2.2,
          stage: { light: 'overhead', exposure: 1.4 },
          camera: [
            { look: [0.6, 12.6, 0], distance: 27, angle: [152, 14], lens: 100, soft: 0.45 },
            { distance: 24, angle: [170, 8] },
          ],
          move: { phone: { brightness: 0 } },
          light: { turn: [25, -5] },
        },
        {
          name: 'Awake',
          seconds: 4,
          camera: [
            { look: 'phone', fill: 0.94, angle: [-20, 5], lens: 85, soft: 0.35, place: [0.68, 0.5] },
            { fill: 0.82, angle: [-6, 3] },
          ],
          move: { phone: { brightness: [0, 1, 1, 1] } },
          titles: [say('Look again.', { at: [0.08, 0.5], align: 'left', from: 1.1, size: 0.13, width: 0.5 })],
        },
      ],
    },
  },
  {
    id: 'social',
    name: 'Fast vertical ad',
    note: 'Five quick cuts for Reels, TikTok and Shorts',
    at: 0.9,
    film: {
      size: [1080, 1920],
      fps: 30,
      look: 'clean',
      stage: { environment: 'studio', wallpaper: { id: 'rose', speed: 1.5 } },
      cast: {
        phone: { device: 'iphone', finish: 'Silver', screen: { demo: 'app:music' } },
        left: { device: 'iphone', finish: 'Silver', at: [-5.6, 2.6, -4], roll: 7, screen: { demo: 'app:travel' } },
        right: { device: 'iphone', finish: 'Silver', at: [5.6, -2.6, -4], roll: 7, screen: { demo: 'app:chat' } },
      },
      shots: [
        {
          name: 'Hook',
          seconds: 1.5,
          show: ['phone'],
          camera: [
            { look: 'phone', fill: 0.86, angle: [-34, 4], roll: -12, lens: 45, soft: 0.2, place: [0.5, 0.64] },
            { fill: 0.68, angle: [-14, 4], roll: -5, place: [0.5, 0.6] },
          ],
          ease: 'settle',
          titles: [say('Stop\nscrolling.', { at: [0.5, 0.14], size: 0.085, color: '#ffffff', from: 0, width: 0.95 })],
        },
        {
          name: 'Close',
          seconds: 1.3,
          show: ['phone'],
          camera: [
            { on: 'phone', at: [0.4, 0.32], width: 0.95, angle: [34, 12], roll: 14, lens: 70, soft: 0.5 },
            { at: [0.5, 0.62], width: 0.8, angle: [18, 2], roll: 7 },
          ],
          ease: 'flow',
        },
        {
          name: 'Flip',
          seconds: 1.6,
          show: ['phone'],
          stage: { wallpaper: { id: 'ribs', speed: 1.5 } },
          camera: [
            { look: 'phone', fill: 0.64, angle: [10, -6], lens: 40, soft: 0.1, place: [0.5, 0.58] },
            { fill: 0.72, angle: [-6, -2] },
          ],
          move: { phone: { turn: [-210, 0], roll: [-14, 0], ease: 'settle' } },
          titles: [say('Hear it first.', { at: [0.5, 0.13], size: 0.07, color: '#ffffff', from: 0.3, width: 0.95 })],
        },
        {
          name: 'Three',
          seconds: 1.8,
          stage: { wallpaper: { id: 'petals', speed: 1.5 } },
          camera: [
            { look: [0, 7.6, 0], distance: 58, angle: [-26, 3], roll: -6, lens: 50, soft: 0.25 },
            { distance: 48, angle: [10, 3], roll: 0 },
          ],
          ease: 'settle',
        },
        {
          name: 'Name',
          seconds: 2.3,
          show: ['phone'],
          stage: { wallpaper: { id: 'rose', speed: 1.5 } },
          camera: [
            { look: 'phone', fill: 0.56, angle: [20, 5], lens: 60, soft: 0.25, place: [0.5, 0.6] },
            { fill: 0.64, angle: [0, 3] },
          ],
          ease: 'settle',
          titles: [say('yourapp.com', { at: [0.5, 0.15], size: 0.064, color: '#ffffff', from: 0.5, width: 0.95 })],
        },
      ],
    },
  },
]
