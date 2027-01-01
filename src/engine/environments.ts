/** Places a device can stand in. Each is a photographed panorama (Poly Haven, CC0): `public/env/<id>.webp` is the picture, `<id>.hdr` a small map of how bright it really was. */
export interface Sun {
  az: number
  el: number
  color: string
  /** 0 an even sky, 1 a naked sun */ hard: number
}
export interface EnvDef {
  id: string
  name: string
  note: string
  /** where most of its light comes from, for the lamp that casts the shadow */ sun: Sun
  /** turns the place so its best side is behind the device and its light comes from the front */ turn: number
  /** how far the view is tipped up, so sky rather than ground fills the picture */ lift: number
}
export const ENVS: EnvDef[] = [
  {
    id: 'studio',
    name: 'Photo studio',
    note: 'White sweep and two softboxes',
    turn: -90,
    lift: 0,
    sun: { az: 39, el: 28, color: '#fcfcff', hard: 0.55 },
  },
  {
    id: 'blackbox',
    name: 'Black studio',
    note: 'One big octagon in the dark, clean edges on metal',
    turn: -150,
    lift: 0,
    sun: { az: -96, el: 39, color: '#f1f9ff', hard: 0.6 },
  },
  {
    id: 'room',
    name: 'Bright room',
    note: 'Empty flat, one wide window',
    turn: 70,
    lift: -0.15,
    sun: { az: 51, el: 24, color: '#deeaff', hard: 0.53 },
  },
  {
    id: 'loft',
    name: 'Green loft',
    note: 'Old windows, wood and brick',
    turn: -90,
    lift: 0,
    sun: { az: 62, el: 24, color: '#e4f3ff', hard: 0.6 },
  },
  {
    id: 'sky',
    name: 'Blue sky',
    note: 'Midday sun and small clouds',
    turn: 60,
    lift: 0.4,
    sun: { az: 39, el: 51, color: '#fffaf0', hard: 1 },
  },
  {
    id: 'clouds',
    name: 'Golden clouds',
    note: 'Low sun behind soft cloud',
    turn: 150,
    lift: 0.28,
    sun: { az: 28, el: 20, color: '#ffe9cf', hard: 0.4 },
  },
  {
    id: 'dusk',
    name: 'Dusk',
    note: 'Pink haze, hardly any contrast',
    turn: 150,
    lift: 0.2,
    sun: { az: 28, el: 24, color: '#ffdad9', hard: 0.38 },
  },
  {
    id: 'beach',
    name: 'Beach',
    note: 'Hard sun on pale sand',
    turn: -60,
    lift: 0.18,
    sun: { az: 39, el: 34, color: '#fff6e2', hard: 1 },
  },
  {
    id: 'forest',
    name: 'Forest',
    note: 'Green light through leaves',
    turn: 180,
    lift: 0,
    sun: { az: 96, el: 62, color: '#e9f2d8', hard: 0.55 },
  },
  {
    id: 'city',
    name: 'City at night',
    note: 'Coloured lights by the river',
    turn: 180,
    lift: 0.25,
    sun: { az: -152, el: 24, color: '#f5f0e5', hard: 0.5 },
  },
]
/** How an environment is written in a document: `env:beach`. Anything else is the id of a file in the library. */
export const ENV = 'env:'
export const envDef = (media?: string) => ENVS.find(e => ENV + e.id === media)
