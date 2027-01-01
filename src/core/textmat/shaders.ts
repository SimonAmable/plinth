/**
 * Clean-room GLSL fragment shaders for Plinth 2D text materials.
 * Every shader here was written from scratch for Plinth under MIT.
 */

export const COMMON_GLSL = `precision highp float;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_in;       // 0 hidden, 1 settled
uniform float u_depth;    // bevel / refraction / relief strength (default 1.0)
uniform float u_size;     // font size in pixels (for scale-invariant bevels)
uniform float u_hasBg;    // 1.0 when u_bg holds the rendered scene behind the text
uniform vec3 u_color;     // primary tint / fill colour (0..1)
uniform vec3 u_color2;    // secondary accent colour (0..1)
uniform sampler2D u_content;
uniform sampler2D u_sdf;  // r: signed distance in px (inside +), gb: inward gradient, a: inflated height^2 / 2
uniform sampler2D u_bg;

vec4 S(vec2 p){ return texture2D(u_sdf, clamp(p / u_resolution, 0.001, 0.999)); }
vec2 dirOf(vec4 s){ return s.gb / max(length(s.gb), 1e-4); }
float h1(float n){ return fract(sin(n * 127.1) * 43758.5453123); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float n2(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x),
    mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm(vec2 p){
  float s = 0.0, a = 0.5;
  for(int i = 0; i < 4; i++){
    s += a * n2(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
    a *= 0.5;
  }
  return s;
}
// Balloon-inflated normal from the Poisson heightfield in S().a
vec3 puff(vec2 p, float lift){
  vec2 g = vec2(S(p + vec2(2.0, 0.0)).a - S(p - vec2(2.0, 0.0)).a,
                S(p + vec2(0.0, 2.0)).a - S(p - vec2(0.0, 2.0)).a) / 4.0;
  float h = sqrt(max(2.0 * S(p).a, 0.0));
  return normalize(vec3(-g * max(u_depth, 0.2), h * lift + 0.6));
}
// Crisp bevel normal based on signed distance near the stroke edge
vec3 bevelNormal(vec2 p, float widthPx, float lift){
  vec4 s = S(p);
  float w = max(2.0, widthPx);
  float t = clamp(s.r / w, 0.0, 1.0);
  float slope = (1.0 - t) * (1.0 - t) * 1.45 * max(u_depth, 0.2);
  vec2 n2d = dirOf(s);
  vec3 Np = puff(p, lift);
  vec3 Nb = normalize(vec3(-n2d * slope, sqrt(max(0.06, 1.0 - min(0.92, slope * slope * 0.5)))));
  return normalize(mix(Nb, Np, smoothstep(0.15, 0.95, t) * 0.55));
}
// Fallback studio gradient when no scene backdrop is available
vec3 fallbackEnv(vec2 uv){
  float g = smoothstep(0.0, 1.0, uv.y);
  vec3 c = mix(vec3(0.08, 0.10, 0.15), vec3(0.24, 0.28, 0.36), g);
  c += 0.14 * exp(-pow(length(uv - vec2(0.35, 0.72)) * 2.4, 2.0));
  return c;
}
vec3 sampleBg(vec2 p){
  vec2 uv = clamp(p / u_resolution, 0.001, 0.999);
  if(u_hasBg > 0.5) return texture2D(u_bg, uv).rgb;
  return fallbackEnv(uv);
}
// Iridescent thin-film cosine palette
vec3 spectrum(float t){
  return 0.5 + 0.5 * cos(6.2831853 * (t + vec3(0.0, 0.33, 0.67)));
}
`

// ── Plinth originals (kept: Mercury, Cast glass, Ribbed glass) ─────────────

export const MERCURY_GLSL = `
// Drops of liquid metal coalesce and set into letters.
float smin(float a, float b, float k){
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * h * k / 6.0;
}
float F(vec2 p){
  float e = smoothstep(0.0, 1.0, u_in);
  vec2 R = u_resolution;
  float sc = max(u_size / 240.0, 0.35);
  float b = 1e4;
  for(int i = 0; i < 12; i++){
    float f = float(i), x = (f + 0.5) / 12.0;
    vec2 c = vec2(
      mix(0.14, 0.86, x) + 0.02 * sin(u_time * 1.3 + f * 2.1),
      0.5 + (h1(f + 3.0) - 0.5) * 0.34 * (1.0 - e) + 0.03 * sin(u_time * 1.7 + f * 1.3)
    );
    float r = (18.0 + 30.0 * h1(f + 9.0)) * sc * (0.25 + 0.75 * smoothstep(0.0, 0.35, u_in));
    b = smin(b, length(p - c * R) - r, 54.0 * sc);
  }
  float d = -b;
  float wob = (1.0 - e) * 4.5 * sc * sin(p.x * 0.021 / sc + u_time * 2.0) * sin(p.y * 0.027 / sc - u_time * 1.6);
  return mix(d, S(p).r, smoothstep(0.12, 1.0, u_in)) + wob;
}
float U(vec2 p){
  float d = max(F(p), 0.0), e = smoothstep(0.12, 1.0, u_in);
  float sc = max(u_size / 240.0, 0.35);
  float cap = 30.0 * sc, q = min(d, cap);
  float drop = q * cap - q * q * 0.5;
  return max(mix(drop, S(p).a, e), min(d, 5.0 * sc) * 9.0 * (1.0 - e));
}
vec3 room(vec3 r){
  float y = r.y + 0.18 * sin(r.x * 2.2 + u_time * 0.5);
  float v = mix(0.03, 0.22, smoothstep(-1.0, -0.1, y));
  v = mix(v, 0.02, smoothstep(-0.12, 0.02, y));
  v = mix(v, 0.94, smoothstep(0.10, 0.34, y));
  v = mix(v, 0.44, smoothstep(0.5, 0.95, y));
  v += 1.15 * smoothstep(0.11, 0.0, abs(r.x - 0.55 - 0.25 * sin(u_time * 0.4))) * smoothstep(-0.2, 0.3, r.y);
  vec3 tint = mix(vec3(1.0), u_color * 1.12, 0.42);
  return v * mix(vec3(0.90, 0.95, 1.04), vec3(1.05, 1.0, 0.94), smoothstep(-0.4, 0.6, y)) * tint;
}
void main(){
  vec2 p = gl_FragCoord.xy;
  float d = F(p), o = 2.0;
  vec2 g = vec2(U(p + vec2(o, 0.0)) - U(p - vec2(o, 0.0)),
                U(p + vec2(0.0, o)) - U(p - vec2(0.0, o))) / (2.0 * o);
  vec3 N = normalize(vec3(-g * max(u_depth, 0.25), sqrt(2.0 * U(p)) + 0.6));
  N.xy += 0.05 * vec2(sin(p.y * 0.02 + u_time * 1.1), sin(p.x * 0.017 - u_time * 0.9));
  N = normalize(N);
  vec3 c = room(reflect(vec3(0.0, 0.0, -1.0), N));
  c = c / (1.0 + c * 0.25);
  c = pow(max(c, 0.0), vec3(0.8));
  float a = smoothstep(-0.7, 0.7, d) * smoothstep(0.0, 0.06, u_in);
  gl_FragColor = vec4(c * a, a);
}
`

export const CAST_GLASS_GLSL = `
// Clear cast glass that bends and magnifies the rendered scene behind it.
void main(){
  vec2 p = gl_FragCoord.xy;
  vec4 s = S(p);
  float d = s.r;
  vec2 n = dirOf(s);
  float e = smoothstep(0.0, 1.0, u_in);
  vec3 N = puff(p, 1.12);
  float slope = length(N.xy);
  float slope2 = slope * slope;
  float sc = max(u_size / 220.0, 0.4) * max(u_depth, 0.2);
  vec2 bend = -N.xy * (26.0 + 62.0 * slope2) * sc * e;
  vec2 ctr = u_resolution * 0.5;
  vec2 q = ctr + (p - ctr) * mix(1.0, 1.0 - 0.06 * min(u_depth, 1.6), e);

  vec3 g = vec3(0.0);
  for(int i = 0; i < 6; i++){
    float f = float(i) / 5.0;
    vec3 w = vec3(
      max(0.0, 1.0 - abs(f - 0.08) * 2.2),
      max(0.0, 1.0 - abs(f - 0.50) * 2.2),
      max(0.0, 1.0 - abs(f - 0.92) * 2.2)
    );
    g += sampleBg(q + bend * (0.85 + f * 0.36)) * w;
  }
  g /= vec3(1.72, 2.1, 1.72);

  float ang = 0.9 + 0.5 * sin(u_time * 0.55);
  vec3 L = normalize(vec3(cos(ang + 0.9) * 0.9, 0.75, 0.55));
  vec3 R = reflect(vec3(0.0, 0.0, -1.0), N);
  float sp = pow(max(dot(R, L), 0.0), 26.0);
  float low = pow(max(dot(R, normalize(vec3(-L.xy, 0.5))), 0.0), 14.0);
  float fres = pow(1.0 - max(N.z, 0.0), 3.0);

  vec3 tint = mix(vec3(1.0), u_color, 0.22);
  g = g * tint * (1.10 - 0.45 * slope2 * slope2) + 0.04 + 0.12 * slope;
  g += sp * 1.45 + low * 0.42 * vec3(0.76, 0.95, 1.0);
  g += fres * 0.25 * vec3(0.88, 0.96, 1.0);
  g += exp(-pow((d - 1.4) / 1.1, 2.0)) * (0.28 + 0.62 * max(dot(-n, L.xy), 0.0));

  float m = smoothstep(-0.65, 0.65, d) * e;
  float sh = smoothstep(-22.0 * sc, 4.0, S(p + vec2(-4.0, 12.0) * sc).r) * (1.0 - m) * 0.34 * e;
  float outA = clamp(m + sh, 0.0, 1.0);
  vec3 outCol = g * m; // shadow contributes dark alpha with 0 premult RGB
  gl_FragColor = vec4(outCol, outA);
}
`

export const RIBBED_GLASS_GLSL = `
// Fluted glass ribs refract the letters with optical dispersion and glass highlights.
float T(vec2 p){ return texture2D(u_content, clamp(p / u_resolution, 0.001, 0.999)).a; }
void main(){
  vec2 p = gl_FragCoord.xy, R = u_resolution;
  float sc = max(u_size / 200.0, 0.35);
  float W = max(12.0, 32.0 * sc / max(u_depth, 0.35));
  float edge = mix(-0.15, 1.25, u_in) * R.x;
  float g = smoothstep(edge - R.x * 0.32, edge, p.x);
  // When settled (u_in == 1), a soft fluted glass band drifts continuously across the letters
  float band = exp(-pow((p.x / R.x - fract(u_time * 0.12) * 1.7 + 0.35) / 0.24, 2.0));
  float flute = max(1.0 - smoothstep(0.0, 0.99, u_in), 0.28 + 0.72 * band) * (1.0 - g * (1.0 - smoothstep(0.85, 1.0, u_in)));
  flute = mix(max(g, band), 0.35 + 0.65 * band, smoothstep(0.95, 1.0, u_in));

  float f = fract(p.x / W) - 0.5;
  float prof = f * 2.0;
  float off = prof * abs(prof) * W * 2.2 * flute * u_depth;

  vec3 c = vec3(0.0);
  for(int i = -3; i <= 3; i++){
    float j = float(i) * 2.1 * flute;
    c += vec3(
      T(p + vec2(off * 1.14 + j, 0.0)),
      T(p + vec2(off + j, 0.0)),
      T(p + vec2(off * 0.86 + j, 0.0))
    );
  }
  c /= 7.0;

  float cov = max(c.r, max(c.g, c.b));
  float nearLetter = smoothstep(-28.0 * sc, 2.0, S(p + vec2(off * 0.5, 0.0)).r);
  float rib = pow(max(1.0 - abs(prof + 0.42) * 2.5, 0.0), 2.2) * 0.38 * flute * nearLetter;
  float dark = pow(abs(prof), 4.5) * 0.32 * flute;

  vec3 bgRef = sampleBg(p + vec2(off * 0.65, 0.0));
  vec3 letterCol = mix(u_color, mix(u_color, u_color2, 0.35), smoothstep(-0.6, 0.6, prof));
  vec3 body = c * letterCol * (1.0 - dark) + rib * vec3(0.95, 0.98, 1.0);
  // Subtle glass tint from background inside the flutes
  float glassA = nearLetter * 0.14 * flute;
  vec3 col = body + bgRef * glassA * (1.0 - cov);
  float a = clamp(cov + rib * 0.85 + glassA, 0.0, 1.0) * smoothstep(0.0, 0.08, u_in);
  gl_FragColor = vec4(col * smoothstep(0.0, 0.08, u_in), a);
}
`

// ── Clean-room original implementations of the 8 styles on the Pen canvas ──

export const CHROME_STUDIO_GLSL = `
// Crisp studio-lit beveled chrome with softbox horizon bands and soft drop shadow.
vec3 studioChromeEnv(vec3 r){
  float ang = u_time * 0.45;
  float sweep = sin(ang) * 0.35;
  float y = r.y + 0.12 * sin(r.x * 2.4 + ang * 0.7);
  // Studio dark cards / horizon band + bright overhead softboxes
  float sky = mix(0.14, 0.34, smoothstep(-0.9, -0.18, y));
  sky = mix(sky, 0.035, smoothstep(-0.14, -0.02, y));       // sharp horizon dark flag
  sky = mix(sky, 0.98, smoothstep(0.01, 0.14, y));          // crisp main studio bank
  sky = mix(sky, 0.56, smoothstep(0.24, 0.52, y));
  sky = mix(sky, 0.86, smoothstep(0.68, 0.92, y));          // overhead fill strip
  // Moving specular key reflection
  float key = exp(-pow((r.x - 0.32 - sweep) * 3.8, 2.0)) * smoothstep(-0.25, 0.45, r.y) * 0.85;
  float rim = exp(-pow((r.x + 0.62 + sweep * 0.5) * 4.5, 2.0)) * smoothstep(-0.5, 0.2, r.y) * 0.48;
  vec3 cool = vec3(0.86, 0.92, 1.00);
  vec3 warm = vec3(1.03, 0.98, 0.93);
  vec3 base = mix(cool, warm, smoothstep(-0.35, 0.55, y)) * (sky + key + rim);
  // Subtle tint from user colour (pure white stays classic neutral chrome)
  return base * mix(vec3(1.0), u_color * 1.08, 0.38);
}
void main(){
  vec2 p = gl_FragCoord.xy;
  vec4 s = S(p);
  float d = s.r;
  float e = smoothstep(0.0, 1.0, u_in);
  float sc = max(u_size / 220.0, 0.35);
  float bw = 15.0 * sc * max(u_depth, 0.25);

  vec3 N = bevelNormal(p, bw, 1.05);
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 R = reflect(-V, N);
  vec3 col = studioChromeEnv(R);

  // Subtle chamfer crease sheen along the bevel shoulder
  float crease = exp(-pow((d - bw * 0.72) / max(1.8, bw * 0.22), 2.0));
  col += crease * 0.26 * (0.5 + 0.5 * N.y);

  // Fresnel edge polish
  float fres = pow(1.0 - max(N.z, 0.0), 3.0);
  col += fres * 0.32 * vec3(0.95, 0.97, 1.0);
  // Filmic shoulder
  col = col / (1.0 + col * 0.22);
  col = pow(max(col, 0.0), vec3(0.88));

  float m = smoothstep(-0.7, 0.7, d) * e;
  // Multi-soft studio shadow beneath letters
  float sh1 = smoothstep(-8.0 * sc, 2.0, S(p + vec2(0.0, 5.0) * sc).r) * 0.26;
  float sh2 = smoothstep(-24.0 * sc, 4.0, S(p + vec2(0.0, 16.0) * sc).r) * 0.16;
  float sh = clamp(sh1 + sh2, 0.0, 0.38) * (1.0 - m) * e;
  float outA = clamp(m + sh, 0.0, 1.0);
  gl_FragColor = vec4(col * m, outA);
}
`

export const SPECTRAL_GLASS_GLSL = `
// Prismatic spectral glass with thin-film rainbow dispersion and scene refraction.
void main(){
  vec2 p = gl_FragCoord.xy;
  vec4 s = S(p);
  float d = s.r;
  vec2 n = dirOf(s);
  float e = smoothstep(0.0, 1.0, u_in);
  float sc = max(u_size / 220.0, 0.35);
  float bw = 18.0 * sc * max(u_depth, 0.25);

  vec3 N = normalize(mix(bevelNormal(p, bw, 1.2), puff(p, 1.25), 0.45));
  float slope = length(N.xy);
  float fres = pow(1.0 - max(N.z, 0.0), 2.2);

  // Chromatic dispersion across 5 spectral wavelengths
  vec2 refractDir = -N.xy * (22.0 + 54.0 * slope * slope) * sc * u_depth;
  vec3 refr = vec3(0.0);
  for(int i = 0; i < 5; i++){
    float f = float(i) / 4.0;
    vec3 w = spectrum(f * 0.72 + 0.08);
    w = max(w, 0.08);
    refr += sampleBg(p + refractDir * (0.76 + f * 0.52)) * w;
  }
  refr /= 2.7;

  // Thin-film iridescent prism colour along the beveled rim
  float phase = dot(N.xy, vec2(0.85, 0.55)) * 1.35 + fres * 1.65 - u_time * 0.25;
  vec3 prism = pow(spectrum(phase), vec3(0.82));
  vec3 prism2 = pow(spectrum(phase + 0.30), vec3(0.82));

  // Dual studio speculars
  vec3 L1 = normalize(vec3(0.55 * cos(u_time * 0.4) + 0.35, 0.78, 0.62));
  vec3 L2 = normalize(vec3(-0.65, -0.45, 0.55));
  vec3 R = reflect(vec3(0.0, 0.0, -1.0), N);
  float sp1 = pow(max(dot(R, L1), 0.0), 30.0);
  float sp2 = pow(max(dot(R, L2), 0.0), 14.0);

  // Rim dispersion glow
  float rimBand = exp(-pow((d - 2.6 * sc) / max(2.6, 5.2 * sc), 2.0));
  vec3 col = refr * (0.72 + 0.16 * u_color);
  col = mix(col, col * 0.55 + prism * 0.95, 0.32 + 0.68 * fres);
  col += rimBand * (prism * 1.05 + 0.28);
  col += sp1 * (vec3(1.0) + prism2 * 0.45) * 1.35;
  col += sp2 * prism2 * 0.68;
  col = col / (1.0 + col * 0.2);

  float m = smoothstep(-0.7, 0.7, d) * e;
  // Soft prismatic caustic shadow outside the letters
  float sh = smoothstep(-18.0 * sc, 3.0, S(p + vec2(-3.0, 10.0) * sc).r) * (1.0 - m) * 0.28 * e;
  vec3 shTint = prism * 0.18 * sh;
  float outA = clamp(m + sh, 0.0, 1.0);
  gl_FragColor = vec4(col * m + shTint, outA);
}
`

export const AURO_BEVEL_GLSL = `
// Sculpted warm golden/amber bevel with flowing luminous anisotropic sheen.
void main(){
  vec2 p = gl_FragCoord.xy;
  vec4 s = S(p);
  float d = s.r;
  float e = smoothstep(0.0, 1.0, u_in);
  float sc = max(u_size / 220.0, 0.35);
  float bw = 16.0 * sc * max(u_depth, 0.25);

  vec3 N = bevelNormal(p, bw, 1.0);
  vec2 uv = p / u_resolution;

  // Flowing golden light wave across the bevel
  float flow = sin(uv.x * 5.2 - u_time * 1.25 + sin(uv.y * 4.0 + u_time * 0.7) * 0.8 + N.x * 2.2);
  float wave = 0.5 + 0.5 * flow;
  float ridge = exp(-pow((d - bw * 0.55) / max(1.8, bw * 0.32), 2.0));

  vec3 R = reflect(vec3(0.0, 0.0, -1.0), N);
  float envY = clamp(R.y * 0.5 + 0.5 + 0.18 * sin(R.x * 2.6 + u_time * 0.6), 0.0, 1.0);

  // Rich champagne-gold & warm amber palette driven by u_color and u_color2
  vec3 deep = u_color2 * 0.22 + vec3(0.10, 0.05, 0.02);
  vec3 mid = mix(u_color, u_color2, 0.35 + 0.3 * wave);
  vec3 bright = mix(u_color, vec3(1.0, 0.97, 0.88), 0.62);

  vec3 col = mix(deep, mid, smoothstep(0.08, 0.58, envY));
  col = mix(col, bright, smoothstep(0.56, 0.94, envY));

  vec3 L = normalize(vec3(cos(u_time * 0.55) * 0.75, 0.68, 0.58));
  float spec = pow(max(dot(R, L), 0.0), 28.0);
  float aniso = pow(max(1.0 - abs(dot(N.xy, normalize(vec2(cos(u_time * 0.35), sin(u_time * 0.35))))), 0.0), 4.0);
  float fres = pow(1.0 - max(N.z, 0.0), 2.6);

  col += ridge * mix(u_color, vec3(1.0, 0.95, 0.80), 0.55) * (0.28 + 0.45 * wave);
  col += spec * 1.15 * vec3(1.0, 0.96, 0.86);
  col += aniso * 0.18 * bright * wave;
  col += fres * u_color2 * 0.35;
  col = col / (1.0 + col * 0.22);

  float m = smoothstep(-0.7, 0.7, d) * e;
  float glow = smoothstep(-14.0 * sc, 2.0, d) * (1.0 - m) * 0.22 * e;
  float outA = clamp(m + glow, 0.0, 1.0);
  gl_FragColor = vec4(col * m + u_color2 * glow * 0.45, outA);
}
`

export const ROUNDED_METAL_GLSL = `
// Thick pillowy 3D rounded brushed/polished metal with studio env & ground bounce.
void main(){
  vec2 p = gl_FragCoord.xy;
  vec4 s = S(p);
  float d = s.r;
  float e = smoothstep(0.0, 1.0, u_in);
  float sc = max(u_size / 220.0, 0.35);

  // Full balloon dome for lush 3D rounded geometry
  vec3 N = puff(p, 0.88);
  // Subtle micro-brushed anisotropy
  float grain = (n2(vec2(p.x * 0.06, p.y * 0.45)) - 0.5) * 0.035;
  N = normalize(N + vec3(0.0, grain, 0.0));

  vec3 R = reflect(vec3(0.0, 0.0, -1.0), N);
  float ang = u_time * 0.38;
  float rx = R.x * cos(ang) - R.z * sin(ang);
  float y = R.y;

  // Ground reflection below horizon, smooth studio dome above
  vec3 ground = mix(vec3(0.06, 0.065, 0.075), vec3(0.22, 0.23, 0.25), smoothstep(-0.85, -0.04, y));
  // Subtle horizon line & studio softbox dome
  float hor = smoothstep(-0.04, 0.06, y);
  vec3 sky = mix(vec3(0.32, 0.34, 0.38), vec3(0.96, 0.97, 0.99), smoothstep(0.02, 0.42, y));
  sky = mix(sky, vec3(0.70, 0.73, 0.78), smoothstep(0.55, 0.95, y));
  // Two overhead studio strips
  float strip1 = exp(-pow((rx - 0.35) * 3.0, 2.0)) * smoothstep(0.0, 0.5, y) * 0.55;
  float strip2 = exp(-pow((rx + 0.55) * 3.6, 2.0)) * smoothstep(-0.1, 0.4, y) * 0.35;

  vec3 env = mix(ground, sky, hor) + strip1 + strip2;
  // Warm ground bounce tint from u_color2 on underside, metal tint from u_color
  env += smoothstep(0.15, -0.75, N.y) * u_color2 * 0.22;
  vec3 col = env * mix(vec3(1.0), u_color * 1.1, 0.48);

  // Subtle rim occlusion & Fresnel sheen
  float ao = smoothstep(0.0, 10.0 * sc, d);
  col *= 0.86 + 0.14 * ao;
  float fres = pow(1.0 - max(N.z, 0.0), 3.2);
  col += fres * 0.26 * mix(vec3(1.0), u_color, 0.3);
  col = col / (1.0 + col * 0.24);

  float m = smoothstep(-0.7, 0.7, d) * e;
  float sh = smoothstep(-22.0 * sc, 4.0, S(p + vec2(0.0, 15.0) * sc).r) * (1.0 - m) * 0.34 * e;
  float outA = clamp(m + sh, 0.0, 1.0);
  gl_FragColor = vec4(col * m, outA);
}
`

export const LIQUID_RAMP_GLSL = `
// Glossy contoured letterforms draped in flowing multi-stop liquid colour folds.
void main(){
  vec2 p = gl_FragCoord.xy;
  vec4 s = S(p);
  float d = s.r;
  float e = smoothstep(0.0, 1.0, u_in);
  float sc = max(u_size / 220.0, 0.35);

  vec3 N = puff(p, 0.95);
  vec2 q = (p / max(u_size, 40.0)) * 1.35;
  float t = u_time * 0.65;

  // Domain-warped fluid folds modulated by the inflated letter normal
  vec2 w1 = vec2(
    sin(q.y * 2.1 + t + N.x * 2.4),
    cos(q.x * 1.9 - t * 0.85 + N.y * 2.4)
  );
  vec2 w2 = vec2(
    sin((q.x + w1.x * 0.65) * 3.1 - t * 1.1),
    cos((q.y + w1.y * 0.65) * 2.8 + t * 0.9)
  );
  float fold = sin((q.x + w2.x * 0.55) * 2.6 + (q.y + w2.y * 0.55) * 1.8 + N.x * 2.2 - N.y * 1.6);
  float band = 0.5 + 0.5 * fold;

  // Perturbed liquid surface normal for wet clearcoat speculars
  vec3 Nliq = normalize(N + vec3(w2.x, w2.y, 0.0) * 0.28 * u_depth);
  vec3 R = reflect(vec3(0.0, 0.0, -1.0), Nliq);

  // Deep shadow -> primary colour -> bright accent -> crisp highlight crest
  vec3 dark = u_color * 0.10 + vec3(0.01, 0.02, 0.05);
  vec3 mid = u_color;
  vec3 hi = u_color2;
  vec3 crest = mix(hi, vec3(1.0), 0.72);

  vec3 col = mix(dark, mid, smoothstep(0.08, 0.48, band));
  col = mix(col, hi, smoothstep(0.46, 0.80, band));
  col = mix(col, crest, smoothstep(0.80, 0.98, band));

  // Crisp wet speculars + rim sheen
  vec3 L1 = normalize(vec3(0.45, 0.75, 0.65));
  vec3 L2 = normalize(vec3(-0.65, -0.35, 0.65));
  float sp1 = pow(max(dot(R, L1), 0.0), 36.0);
  float sp2 = pow(max(dot(R, L2), 0.0), 16.0);
  float fres = pow(1.0 - max(Nliq.z, 0.0), 2.8);

  col += sp1 * 1.25 + sp2 * hi * 0.42 + fres * hi * 0.45;
  col = col / (1.0 + col * 0.18);

  float m = smoothstep(-0.7, 0.7, d) * e;
  float sh = smoothstep(-16.0 * sc, 3.0, S(p + vec2(0.0, 10.0) * sc).r) * (1.0 - m) * 0.28 * e;
  float outA = clamp(m + sh, 0.0, 1.0);
  gl_FragColor = vec4(col * m, outA);
}
`

export const INFLATED_PLASTIC_GLSL = `
// Balloon-puffed glossy vinyl plastic with soft subsurface glow and crisp softbox highlights.
void main(){
  vec2 p = gl_FragCoord.xy;
  vec4 s = S(p);
  float d = s.r;
  float e = smoothstep(0.0, 1.0, u_in);
  float sc = max(u_size / 220.0, 0.35);

  // Plush inflated balloon surface
  vec3 N = puff(p, 0.78);
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 R = reflect(-V, N);

  float ang = u_time * 0.4;
  vec3 Lkey = normalize(vec3(-0.35 + 0.18 * sin(ang), 0.72, 0.62));
  vec3 Lfill = normalize(vec3(0.65, -0.55, 0.48));

  // Wrapped diffuse + juicy subsurface scattering through the thin edges
  float diff = clamp(dot(N, Lkey) * 0.55 + 0.52, 0.0, 1.0);
  float sss = pow(1.0 - max(N.z, 0.0), 1.8) * 0.55 + smoothstep(14.0 * sc, 0.0, d) * 0.25;

  vec3 base = u_color;
  vec3 deep = base * base * 0.52;
  vec3 glowCol = mix(base, u_color2, 0.45);
  vec3 col = mix(deep, base, diff);
  col += glowCol * sss * 0.58;

  // Wide glossy studio softbox reflection (characteristic vinyl/toy plastic sheen)
  float box = smoothstep(0.68, 0.90, dot(R, Lkey));
  float sharp = pow(max(dot(R, Lkey), 0.0), 42.0);
  float bounce = pow(max(dot(R, Lfill), 0.0), 8.0);
  float fres = pow(1.0 - max(N.z, 0.0), 3.4);

  col += box * 0.52 + sharp * 0.85;
  col += bounce * u_color2 * 0.34;
  col += fres * mix(vec3(1.0), u_color2, 0.35) * 0.42;

  // Subtle internal cushion shading near stroke core
  float dome = clamp(sqrt(max(2.0 * s.a, 0.0)) / max(18.0 * sc, 1.0), 0.0, 1.0);
  col *= 0.92 + 0.14 * dome;
  col = col / (1.0 + col * 0.16);

  float m = smoothstep(-0.7, 0.7, d) * e;
  float sh = smoothstep(-20.0 * sc, 3.0, S(p + vec2(2.0, 12.0) * sc).r) * (1.0 - m) * 0.30 * e;
  float outA = clamp(m + sh, 0.0, 1.0);
  gl_FragColor = vec4(col * m, outA);
}
`

export const MERCURY_FLOW_GLSL = `
// Sleek dark-chrome silhouette with sinuous internal fluid ripples and luminous tinted rims.
void main(){
  vec2 p = gl_FragCoord.xy;
  vec4 s = S(p);
  float d = s.r;
  float e = smoothstep(0.0, 1.0, u_in);
  float sc = max(u_size / 220.0, 0.35);

  vec3 N = puff(p, 1.05);
  vec2 q = p / max(u_size, 40.0);
  float t = u_time * 0.85;

  // Sinuous mercury ripple across the letter interior
  float r1 = sin(q.x * 4.4 + sin(q.y * 3.1 - t) * 1.4 + t * 1.2);
  float r2 = cos(q.y * 5.2 - sin(q.x * 2.8 + t * 0.9) * 1.2 - t * 0.8);
  vec3 Nflow = normalize(N + vec3(r1, r2, 0.0) * 0.22 * u_depth);
  vec3 R = reflect(vec3(0.0, 0.0, -1.0), Nflow);

  float fres = pow(1.0 - max(Nflow.z, 0.0), 2.1);
  // Sharp liquid reflection ribbons
  float ribbon = smoothstep(0.35, 0.88, abs(sin(R.y * 3.6 + R.x * 2.4 + t * 0.6)));
  float spec = pow(max(dot(R, normalize(vec3(0.4, 0.72, 0.56))), 0.0), 32.0);

  // Dark obsidian chrome core with electric violet/accent rim light
  vec3 core = vec3(0.04, 0.04, 0.07) + u_color * 0.14;
  vec3 mid = mix(u_color, u_color2, 0.5 + 0.5 * R.x);
  vec3 col = mix(core, mid * 1.15, ribbon * (0.28 + 0.72 * fres));
  col += fres * mix(u_color2, vec3(0.95, 0.96, 1.0), 0.45) * 0.95;
  col += spec * mix(vec3(1.0), u_color2, 0.25) * 1.25;

  // Razor-bright rim contour
  float rim = exp(-pow((d - 1.5 * sc) / max(1.1, 2.0 * sc), 2.0));
  col += rim * mix(u_color2, vec3(1.0), 0.55) * 0.85;
  col = col / (1.0 + col * 0.22);

  float m = smoothstep(-0.7, 0.7, d) * e;
  float halo = smoothstep(-12.0 * sc, 1.0, d) * (1.0 - m) * 0.24 * e;
  float outA = clamp(m + halo, 0.0, 1.0);
  gl_FragColor = vec4(col * m + u_color2 * halo * 0.55, outA);
}
`

export const SILVER_SPARK_GLSL = `
// Bright satin-to-mirror silver metal with animated 4-point star sparkles gated on highlights.
float starGlint(vec2 d, float size, float rot){
  float c = cos(rot), s = sin(rot);
  vec2 q = mat2(c, -s, s, c) * d / max(size, 1.0);
  float ax = exp(-abs(q.x) * 9.0) * exp(-abs(q.y) * 1.35);
  float ay = exp(-abs(q.y) * 9.0) * exp(-abs(q.x) * 1.35);
  float core = exp(-dot(q, q) * 18.0);
  return clamp((ax + ay) * 0.85 + core * 1.25, 0.0, 1.8);
}
void main(){
  vec2 p = gl_FragCoord.xy;
  vec4 s = S(p);
  float d = s.r;
  float e = smoothstep(0.0, 1.0, u_in);
  float sc = max(u_size / 220.0, 0.35);

  vec3 N = normalize(mix(bevelNormal(p, 14.0 * sc, 1.0), puff(p, 1.05), 0.5));
  vec3 R = reflect(vec3(0.0, 0.0, -1.0), N);

  // Smooth directional studio silver gradient (cool silver top to slate shadow bottom)
  float grad = clamp(R.y * 0.55 + 0.52 + 0.14 * sin(R.x * 2.0 + u_time * 0.5), 0.0, 1.0);
  vec3 darkSilver = vec3(0.14, 0.15, 0.19);
  vec3 midSilver = vec3(0.68, 0.71, 0.77);
  vec3 hiSilver = vec3(0.98, 0.99, 1.00);

  vec3 col = mix(darkSilver, midSilver, smoothstep(0.08, 0.52, grad));
  col = mix(col, hiSilver, smoothstep(0.50, 0.92, grad));
  // Subtle user tint
  col *= mix(vec3(1.0), u_color * 1.06, 0.32);

  vec3 L = normalize(vec3(0.5 * cos(u_time * 0.45) + 0.25, 0.72, 0.58));
  float spec = pow(max(dot(R, L), 0.0), 26.0);
  float fres = pow(1.0 - max(N.z, 0.0), 2.8);
  col += spec * 0.95 + fres * 0.35 * u_color2;

  // Highlight-gated animated star sparkles along the bright specular shoulders
  float cell = max(20.0, 34.0 * sc);
  vec2 gid = floor(p / cell);
  float glint = 0.0;
  for(int j = -1; j <= 1; j++){
    for(int i = -1; i <= 1; i++){
      vec2 cid = gid + vec2(float(i), float(j));
      vec2 jitter = vec2(h2(cid + 1.7), h2(cid + 9.3)) * 0.72 + 0.14;
      vec2 cp = (cid + jitter) * cell;
      float cd = S(cp).r;
      // Only spawn sparkles on the outer/bright rim of letters
      if(cd > -1.5 && cd < 16.0 * sc){
        vec3 cN = puff(cp, 1.0);
        vec3 cR = reflect(vec3(0.0, 0.0, -1.0), cN);
        float gate = smoothstep(0.28, 0.76, max(cR.y * 0.5 + 0.5, dot(cR, L)));
        float phase = u_time * (1.1 + 1.0 * h2(cid + 21.1)) + h2(cid + 4.2) * 6.2831;
        float pulse = pow(max(0.0, sin(phase)), 3.2);
        float sz = (14.0 + 18.0 * h2(cid + 31.7)) * sc * max(u_depth, 0.45);
        glint += starGlint(p - cp, sz, h2(cid + 13.5) * 0.4 + u_time * 0.15) * pulse * gate;
      }
    }
  }

  float m = smoothstep(-0.7, 0.7, d) * e;
  vec3 sparkCol = mix(vec3(1.0), u_color2, 0.22) * glint * 1.45 * e;
  col = col / (1.0 + col * 0.2);

  float outA = clamp(m + glint * 0.95 * e, 0.0, 1.0);
  gl_FragColor = vec4(col * m + sparkCol, outA);
}
`
