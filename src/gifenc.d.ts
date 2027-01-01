declare module 'gifenc' {
  export function GIFEncoder(): {
    writeFrame(
      i: Uint8Array,
      w: number,
      h: number,
      o: { palette: number[][]; delay?: number; transparent?: boolean }
    ): void
    finish(): void
    bytes(): Uint8Array
  }
  export function quantize(p: Uint8ClampedArray | Uint8Array, n: number): number[][]
  export function applyPalette(p: Uint8ClampedArray | Uint8Array, pal: number[][]): Uint8Array
}
