/** Inverse of an affine column-major 4x4. */
export function inv(m: ArrayLike<number>): number[] {
  const [a, b, c, d, e, f, g, h, i] = [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]],
    A = e * i - f * h,
    B = f * g - d * i,
    C = d * h - e * g,
    k = 1 / (a * A + b * B + c * C),
    r = [
      A * k,
      B * k,
      C * k,
      0,
      (c * h - b * i) * k,
      (a * i - c * g) * k,
      (b * g - a * h) * k,
      0,
      (b * f - c * e) * k,
      (c * d - a * f) * k,
      (a * e - b * d) * k,
      0,
      0,
      0,
      0,
      1,
    ]
  for (let x = 0; x < 3; x++) r[12 + x] = -(r[x] * m[12] + r[x + 4] * m[13] + r[x + 8] * m[14])
  return r
}
