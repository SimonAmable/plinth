export const LOOK_SYSTEMS: Record<string, { note: string; look: string; stage: Record<string, unknown> }>
export function beats(
  bpm?: number,
  beatsPerBar?: number
): {
  bpm: number
  spb: number
  beat(n?: number): number
  bar(n?: number): number
  sixteenth(n?: number): number
  at(barIndex: number, beatOffset?: number): number
}
export function screenFocusOffset(deviceName?: string): [number, number, number]
export class FilmBuilder {
  constructor(name?: string, opts?: Record<string, unknown>)
  build(): Record<string, unknown>
}
export function film(name?: string, opts?: Record<string, unknown>): FilmBuilder
export function autoFixFilm(
  filmObj: Record<string, unknown>,
  notes?: string[]
): { film: Record<string, unknown>; fixes: string[] }
