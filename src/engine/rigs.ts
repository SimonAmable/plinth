import { newLight as L, type Doc, type LightItem } from '../core/doc'
/** Lighting rigs. Sizes and distances are multiples of the subject radius, so one rig fits a watch or a monitor. */
export interface Rig {
  id: string
  name: string
  note: string
  sky: string
  ground: string
  ambient: number
  cards?: number
  lights: Partial<LightItem>[]
  tone?: Doc['grade']['tone']
}
export const RIGS: Rig[] = [
  {
    id: 'daylight',
    name: 'Daylight studio',
    note: 'Large soft key, crisp edge',
    sky: '#dfe4ea',
    ground: '#6b6660',
    ambient: 0.85,
    cards: 0.9,
    lights: [
      { name: 'Key', az: -52, el: 46, dist: 7.5, w: 4.4, h: 6, power: 14 },
      { name: 'Edge strip', az: 95, el: 22, dist: 6, w: 1.4, h: 7, power: 7.5, edge: 0.5 },
      { name: 'Top back', az: 180, el: 70, dist: 7, w: 6, h: 2, power: 6 },
    ],
  },
  {
    id: 'rake',
    name: 'Hard rake',
    note: 'Low sun across the metal',
    sky: '#30343c',
    ground: '#0a0a0b',
    ambient: 0.35,
    tone: 'film',
    lights: [
      { name: 'Rake', az: 176, el: 24, dist: 6, w: 1.6, h: 0.8, power: 170, edge: 0.3 },
      { name: 'Top fill', az: 160, el: 78, dist: 4.5, w: 3, h: 1.4, power: 1.6, edge: 0.6 },
      { name: 'Side kiss', az: -80, el: 20, dist: 4.5, w: 0.9, h: 3, power: 3, edge: 0.6 },
    ],
  },
  {
    id: 'noir',
    name: 'Noir rim',
    note: 'Edges out of black',
    sky: '#16171a',
    ground: '#000000',
    ambient: 0.4,
    tone: 'film',
    lights: [
      { name: 'Rim left', az: -128, el: 14, dist: 4.4, w: 1, h: 4.4, power: 22, edge: 0.6 },
      { name: 'Rim right', az: 124, el: 20, dist: 4.4, w: 0.8, h: 4.4, power: 15, edge: 0.6 },
      { name: 'Soft top', az: -20, el: 64, dist: 5, w: 3, h: 2, power: 5, edge: 0.9, gradient: 0.7 },
    ],
  },
  {
    id: 'window',
    name: 'Morning window',
    note: 'Panes of light on the set',
    sky: '#8996a8',
    ground: '#3a332c',
    ambient: 1,
    cards: 0.6,
    lights: [
      {
        name: 'Sun',
        az: -58,
        el: 34,
        dist: 9,
        w: 0.24,
        h: 0.24,
        power: 11500,
        color: '#ffe0b8',
        edge: 0.2,
        gobo: 1,
        goboDist: 7.2,
        goboScale: 1.15,
      },
      { name: 'Room', az: 60, el: 40, dist: 7, w: 5, h: 5, power: 3.4, color: '#dce8ff' },
    ],
  },
  {
    id: 'palm',
    name: 'Palm shade',
    note: 'Leaf shadows, warm sun',
    sky: '#a9bccd',
    ground: '#5a4636',
    ambient: 0.7,
    cards: 0.6,
    lights: [
      {
        name: 'Sun',
        az: -42,
        el: 44,
        dist: 9,
        w: 0.2,
        h: 0.2,
        power: 17500,
        color: '#ffdcae',
        edge: 0.2,
        gobo: 3,
        goboDist: 7.2,
        goboScale: 1.5,
      },
      { name: 'Sky', az: 70, el: 50, dist: 7, w: 5, h: 5, power: 1.7, color: '#cfe3ff' },
    ],
  },
  {
    id: 'foliage',
    name: 'Dappled',
    note: 'Light through trees',
    sky: '#9fb2b4',
    ground: '#46503c',
    ambient: 0.75,
    cards: 0.6,
    lights: [
      {
        name: 'Sun',
        az: -30,
        el: 52,
        dist: 9,
        w: 0.9,
        h: 0.9,
        power: 1050,
        color: '#fff0cf',
        edge: 0.2,
        gobo: 4,
        goboDist: 7,
        goboScale: 0.8,
      },
      { name: 'Sky', az: 80, el: 50, dist: 7, w: 5, h: 5, power: 1.6, color: '#d6e8ff' },
    ],
  },
  {
    id: 'blinds',
    name: 'Blinds',
    note: 'Late sun through slats',
    sky: '#5d6678',
    ground: '#3b322c',
    ambient: 1.1,
    tone: 'film',
    lights: [
      {
        name: 'Low sun',
        az: -64,
        el: 26,
        dist: 9,
        w: 0.2,
        h: 0.2,
        power: 15000,
        color: '#ffc48a',
        edge: 0.2,
        gobo: 2,
        goboDist: 7.2,
        goboScale: 1.2,
      },
      { name: 'Fill', az: 50, el: 40, dist: 6, w: 4, h: 4, power: 3.2, color: '#b4c8ee' },
    ],
  },
  {
    id: 'golden',
    name: 'Golden hour',
    note: 'Warm key, cool sky',
    sky: '#7f97bd',
    ground: '#5b3f2e',
    ambient: 0.7,
    cards: 0.6,
    lights: [
      { name: 'Sun', az: 112, el: 16, dist: 8, w: 1.4, h: 1.4, power: 200, color: '#ffb46a', edge: 0.4 },
      { name: 'Bounce', az: -60, el: 30, dist: 6, w: 4.5, h: 4.5, power: 3, color: '#ffd9b8', edge: 0.8 },
    ],
  },
  {
    id: 'duo',
    name: 'Two-tone gels',
    note: 'Coloured light from both sides',
    sky: '#15131f',
    ground: '#050507',
    ambient: 0.4,
    tone: 'film',
    lights: [
      { name: 'Gel A', az: -98, el: 18, dist: 5, w: 2, h: 5, power: 20, color: '#ff6f4c', edge: 0.6 },
      { name: 'Gel B', az: 98, el: 18, dist: 5, w: 2, h: 5, power: 21, color: '#6488ff', edge: 0.6 },
      { name: 'Front', az: 0, el: 60, dist: 7, w: 4, h: 3, power: 1.3, edge: 0.8 },
    ],
  },
  {
    id: 'catalog',
    name: 'Catalogue white',
    note: 'Even and shadow light',
    sky: '#ffffff',
    ground: '#d8d8d6',
    ambient: 0.9,
    cards: 0.8,
    lights: [
      { name: 'Overhead', az: 0, el: 82, dist: 7, w: 8, h: 8, power: 5, edge: 0.6 },
      { name: 'Left', az: -80, el: 25, dist: 7, w: 4, h: 7, power: 3.2, edge: 0.5 },
      { name: 'Right', az: 80, el: 25, dist: 7, w: 4, h: 7, power: 2.6, edge: 0.5 },
    ],
  },
  {
    id: 'overhead',
    name: 'Overhead slot',
    note: 'One bar, long falloff',
    sky: '#23252a',
    ground: '#08080a',
    ambient: 0.4,
    tone: 'film',
    lights: [
      { name: 'Bar', az: 172, el: 66, dist: 5.4, w: 7, h: 0.9, power: 34, edge: 0.5 },
      { name: 'Lip', az: -40, el: 20, dist: 6, w: 6, h: 1.4, power: 12, edge: 0.5 },
    ],
  },
  {
    id: 'water',
    name: 'Pool light',
    note: 'Rippling caustics',
    sky: '#7fb4c9',
    ground: '#1f4a5c',
    ambient: 0.7,
    cards: 0.5,
    lights: [
      {
        name: 'Sun',
        az: -36,
        el: 56,
        dist: 9,
        w: 0.12,
        h: 0.12,
        power: 45000,
        color: '#eafcff',
        edge: 0.2,
        gobo: 7,
        goboDist: 7,
        goboScale: 1.1,
      },
      { name: 'Sky', az: 70, el: 40, dist: 7, w: 5, h: 5, power: 1.6, color: '#bfe9ff' },
    ],
  },
]
export const applyRig = (d: Doc, id: string) => {
  const r = RIGS.find(q => q.id === id) ?? RIGS[0]
  d.rig = {
    ...d.rig,
    preset: r.id,
    sky: r.sky,
    ground: r.ground,
    ambient: r.ambient,
    cards: r.cards ?? 0,
    rotate: 0,
    lights: r.lights.map(l => L(l)),
  }
  if (r.tone) d.grade.tone = r.tone
  else if (d.grade.tone === 'film') d.grade.tone = 'neutral'
  for (const k of Object.keys(d.tracks)) if (k.startsWith('light:')) delete d.tracks[k]
}
