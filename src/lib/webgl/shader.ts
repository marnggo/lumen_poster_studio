// Fullscreen triangle from gl_VertexID: no vertex buffers needed.
export const VERT = /* glsl */ `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/*
 * Style shader template (see fragFor). Invariant for seamless 6s loops: there is NO u_time.
 * Every time-dependent term is a function of cos/sin(k * u_loopPhase) with integer k,
 * so frame(phase = 2π) == frame(phase = 0) exactly. u_speed scales orbit radius, not rate.
 */
const FRAG_SRC = /* glsl */ `#version 300 es
precision highp float;

uniform vec2  u_resolution;
uniform float u_loopPhase;
uniform float u_scale;
uniform float u_speed;
uniform float u_distortion;
uniform float u_contrast;
uniform vec3  u_colors[4];
uniform vec2  u_seed;
// Playground layers (all optional; neutral values are no-ops).
uniform float u_fold;     // 0 off, 1 mirror, n kaleidoscope wedges
uniform float u_twist;
uniform float u_spin;     // integer turns per loop
uniform int   u_mapping;  // 0 plane, 1 polar, 2 tiles
uniform float u_pixel;

out vec4 outColor;

// --- 3D simplex noise: Ashima Arts / Stefan Gustavson (MIT) ---
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

// Closed 3D orbit through noise space: periodic in u_loopPhase.
vec3 orbit(float r) {
  float a = u_loopPhase;
  return vec3(cos(a), sin(a), cos(a + 1.7)) * r * u_speed;
}

float fbm(vec2 p, vec3 o) {
  float s = 0.0, a = 0.5, f = 1.0;
  for (int i = 0; i < 4; i++) {
    s += a * snoise(vec3(p * f + float(i) * 17.31, 0.0) + o);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}

float tri(float x) { return abs(fract(x) * 2.0 - 1.0); }

// Branch-free: chained mixes give the same piecewise-smoothstep ramp, and avoid a driver
// miscompile seen when the early-return version was inlined twice in one style.
vec3 ramp(float t) {
  t = clamp(t, 0.0, 1.0) * 3.0;
  vec3 c = mix(u_colors[0], u_colors[1], smoothstep(0.0, 1.0, clamp(t, 0.0, 1.0)));
  c = mix(c, u_colors[2], smoothstep(0.0, 1.0, clamp(t - 1.0, 0.0, 1.0)));
  return mix(c, u_colors[3], smoothstep(0.0, 1.0, clamp(t - 2.0, 0.0, 1.0)));
}

float curve(float t) { return clamp((t - 0.5) * u_contrast + 0.5, 0.0, 1.0); }

// 0 — Grain Gradient: domain-warped bilinear mesh between the 4 stops.
vec3 styleGrain(vec2 p) {
  vec3 o = orbit(0.5);
  p *= 0.6;
  vec2 q = vec2(fbm(p, o), fbm(p + vec2(5.2, 1.3), o.yzx));
  vec2 r = p + u_distortion * 1.8 * q;
  float t1 = curve(snoise(vec3(r * 0.8, 1.0) + o) * 0.5 + 0.5);
  float t2 = curve(snoise(vec3(r * 0.8 + 9.1, 2.0) + o.zxy) * 0.5 + 0.5);
  t1 = smoothstep(0.0, 1.0, t1);
  t2 = smoothstep(0.0, 1.0, t2);
  return mix(mix(u_colors[0], u_colors[1], t1), mix(u_colors[2], u_colors[3], t1), t2);
}

// 1 — Flow Field: particles advected through a noise angle field -> ribbon bands.
vec3 styleFlow(vec2 p) {
  vec3 o = orbit(0.6);
  vec2 w = p;
  float viscosity = 0.15 + u_distortion * 0.45;
  for (int i = 0; i < 5; i++) {
    float a = snoise(vec3(w * 0.6, 0.0) + o) * 6.2831853;
    w += viscosity * vec2(cos(a), sin(a));
  }
  float f = w.y * 1.5 + 0.35 * snoise(vec3(w * 1.3, 3.0) + o);
  float s = sin(f * 12.0);
  float edge = 0.6 / max(u_contrast, 0.01);
  float band = smoothstep(-edge, edge, s);
  vec3 col = ramp(tri(f * 0.25));
  col *= 0.55 + 0.45 * band;
  col += pow(max(s, 0.0), 18.0 * u_contrast) * 0.25;
  return col;
}

// 2 — Halftone Dots: two rotated screens sampling a noise field at cell centers (moiré).
float screenLayer(vec2 p, float ang, vec3 o, vec2 bias) {
  float c = cos(ang), s = sin(ang);
  mat2 R = mat2(c, -s, s, c);
  vec2 g = R * p * 4.0;
  vec2 id = floor(g) + 0.5;
  vec2 center = transpose(R) * (id / 4.0);
  vec2 warp = u_distortion * 0.5 * vec2(snoise(vec3(center * 0.5, 5.0) + o), snoise(vec3(center * 0.5, 9.0) + o));
  float v = fbm((center + warp) * 0.35 + bias, o) * 0.5 + 0.5;
  v = clamp((v - 0.5) * u_contrast * 1.6 + 0.5, 0.0, 1.0);
  float d = length(g - id);
  float r = sqrt(v) * 0.62;
  float aa = max(length(fwidth(g)) * 0.75, 1e-4); // fwidth is 0 inside a pixelated cell
  return 1.0 - smoothstep(r - aa, r + aa, d);
}
vec3 styleHalftone(vec2 p) {
  vec3 o = orbit(0.5);
  float a = screenLayer(p, 0.26, o, vec2(0.0));
  float b = screenLayer(p, 0.26 + 0.52 - u_distortion * 0.4, o, vec2(3.7, 1.9));
  vec3 col = u_colors[3];
  col = mix(col, u_colors[1], a);
  col = mix(col, u_colors[2], b * 0.85);
  return mix(col, u_colors[0], a * b);
}

// 3 — Liquid Chrome: normal-mapped height field, striped studio env + iridescent fresnel.
float heightField(vec2 p, vec3 o) {
  vec2 q = p + 0.5 * vec2(snoise(vec3(p * 0.5, 7.0) + o), snoise(vec3(p * 0.5, 11.0) + o));
  return fbm(q * 0.7, o);
}
vec3 styleChrome(vec2 p) {
  vec3 o = orbit(0.5);
  const float e = 0.02;
  float h = heightField(p, o);
  vec2 grad = vec2(heightField(p + vec2(e, 0.0), o) - h, heightField(p + vec2(0.0, e), o) - h) / e;
  vec3 n = normalize(vec3(-grad * (0.15 + u_distortion * 0.6), 1.0));
  vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
  float hz = r.y + 0.25 * sin(r.x * 2.5 + h * 2.0);
  vec3 env = mix(u_colors[0] * 0.25, mix(u_colors[2], vec3(1.0), 0.5), smoothstep(-0.02, 0.06, hz));
  env = mix(env, u_colors[1], 0.35 * smoothstep(0.35, 0.5, tri(hz * 1.5)));
  float F = clamp(pow(1.0 - clamp(n.z, 0.0, 1.0), 1.5) * 3.0, 0.0, 1.0);
  vec3 irid = ramp(tri(h * 1.5 + F * 1.2));
  float spec = pow(max(dot(r, normalize(vec3(-0.4, 0.6, 0.7))), 0.0), 10.0 + u_contrast * 60.0);
  return mix(env, irid, F * 0.75) + spec * 0.9;
}

vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}

// 4 — Topo Contours: iso-lines of a warped height field over terraced fills.
vec3 styleContour(vec2 p) {
  vec3 o = orbit(0.5);
  vec2 q = p * 0.5 + u_distortion * 0.9 * vec2(snoise(vec3(p * 0.3, 4.0) + o), snoise(vec3(p * 0.3, 8.0) + o));
  float h = fbm(q, o) * 0.5 + 0.5;
  float f = h * 16.0;
  float d = min(fract(f), 1.0 - fract(f));
  float w = max(fwidth(f), 1e-4);
  bool major = mod(floor(f + 0.5), 5.0) < 0.5;
  float line = 1.0 - smoothstep(w * (major ? 1.0 : 0.4), w * (major ? 2.2 : 1.2), d);
  vec3 col = mix(ramp(curve(h)), ramp(curve(floor(f) / 16.0)), 0.55);
  return mix(col, major ? u_colors[3] : mix(u_colors[2], u_colors[3], 0.5), line * 0.9);
}

// 5 — Glass Cells: drifting Voronoi; each cell takes a ramp colour, lead lines between them.
vec3 styleCells(vec2 p) {
  vec3 o = orbit(0.4);
  p *= 1.2;
  p += u_distortion * 0.7 * vec2(snoise(vec3(p * 0.4, 2.0) + o), snoise(vec3(p * 0.4, 6.0) + o));
  vec2 g = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  vec2 id = vec2(0.0);
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 b = vec2(float(x), float(y));
      vec2 h = hash2(g + b);
      // Static jitter plus a closed orbit (k = 1) scaled by speed: periodic in the loop.
      vec2 pt = b + 0.5 + 0.25 * sin(6.2831853 * h) + 0.2 * u_speed * vec2(cos(u_loopPhase + 6.2831853 * h.x), sin(u_loopPhase + 6.2831853 * h.y));
      float d = length(pt - f);
      if (d < d1) { d2 = d1; d1 = d; id = g + b; }
      else if (d < d2) d2 = d;
    }
  vec3 col = ramp(curve(hash2(id + 3.1).x));
  col *= 0.7 + 0.55 * (1.0 - d1);
  col += pow(max(1.0 - d1 * 1.6, 0.0), 5.0) * 0.18;
  float edge = d2 - d1;
  return mix(u_colors[0] * 0.5, col, smoothstep(0.02, 0.02 + 0.07 / max(u_contrast, 0.01), edge));
}

// 6 — Ripple Moiré: three orbiting wave sources interfere.
vec3 styleRipple(vec2 p) {
  vec2 q = (p - u_seed) * 0.8;
  float s = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float a = u_loopPhase + fi * 2.0944;
    vec2 c = vec2(cos(fi * 2.4 + u_seed.x), sin(fi * 2.4 + u_seed.y)) * 1.6 + vec2(cos(a), sin(a)) * u_speed * 0.8;
    float d = length(q - c) + u_distortion * 0.5 * snoise(vec3(q * 0.6, fi * 3.0) + orbit(0.3));
    s += sin(d * 9.0);
  }
  return ramp(curve(tri(s * 0.25 + 0.5)));
}

// 7 — Truchet Weave: quarter-circle arcs, randomly flipped per cell, colour flowing along them.
vec3 styleTruchet(vec2 p) {
  vec3 o = orbit(0.4);
  p *= 1.1;
  vec2 w = p + u_distortion * 0.35 * vec2(snoise(vec3(p * 0.3, 1.0) + o), snoise(vec3(p * 0.3, 3.0) + o));
  vec2 g = floor(w), f = fract(w) - 0.5;
  vec2 h = hash2(g + floor(u_seed));
  if (h.x < 0.5) f.x = -f.x;
  // Nearest of the cell's two arcs (no diagonal split, so thick tubes never get clipped).
  float d = min(abs(length(f - 0.5) - 0.5), abs(length(f + 0.5) - 0.5));
  float aa = max(fwidth(d), 1e-4);
  float thick = 0.07 + 0.08 / max(u_contrast, 0.01);
  float band = 1.0 - smoothstep(thick - aa, thick + aa, d);
  // Colour comes from a continuous field (not per cell), so paths never change colour at tile edges.
  float n = snoise(vec3(w * 0.22, 4.0) + o) * 0.5 + 0.5;
  float tube = max(1.0 - (d / thick) * (d / thick), 0.0); // pow() of a negative base is undefined in GLSL
  vec3 hue = ramp(curve(n));
  vec3 path = hue * (0.55 + 0.45 * tube) + pow(tube, 8.0) * 0.18;
  vec3 bg = mix(u_colors[0], hue, 0.2);
  bg *= 1.0 - 0.6 * (1.0 - smoothstep(thick, thick + 0.1, d)); // soft shadow along the path
  return mix(bg, path, band);
}

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

// Space layers, in order: spin -> twist -> symmetry -> mapping.
vec2 space(vec2 q) {
  q = rot(u_spin * u_loopPhase) * q; // integer turns: rot(2πk) == identity, loop stays seamless
  if (abs(u_twist) > 0.001) q = rot(u_twist * 3.0 * length(q)) * q;
  if (u_fold > 1.5) {
    float seg = 6.2831853 / u_fold;
    float a = abs(mod(atan(q.y, q.x), seg) - seg * 0.5); // mirrored wedge: no seams
    q = vec2(cos(a), sin(a)) * length(q);
  } else if (u_fold > 0.5) {
    q.x = abs(q.x);
  }
  if (u_mapping == 1) {
    // Log-polar tunnel; abs(angle) mirrors the atan seam away.
    q = vec2(abs(atan(q.y, q.x)) / 3.1415927 * 1.4, log(max(length(q), 1e-3)) * 0.7);
  } else if (u_mapping == 2) {
    q = (abs(fract(q * 1.4 + 0.5) * 2.0 - 1.0) - 0.5) * 0.7; // mirrored repeat: no seams
  }
  return q;
}

uniform float u_weight;

void main() {
  float minRes = min(u_resolution.x, u_resolution.y);
  // Pixelate: snap to cells sized relative to the frame, so exports match the preview.
  float cell = max(1.0, u_pixel * u_pixel * minRes * 0.06);
  vec2 fc = (floor(gl_FragCoord.xy / cell) + 0.5) * cell;
  vec2 uv = (fc - 0.5 * u_resolution) / minRes; // resolution-independent
  vec2 p = space(uv) * u_scale * 2.5 + u_seed;
  // Additively blended into a float buffer: sum of weight * style == mix(mix(A, B, m), H, hm).
  outColor = vec4(/*STYLE*/(p) * u_weight, 1.0);
}`;

/** Post pass over the blended styles: hue, levels, grain, dither. */
export const POST = /* glsl */ `#version 300 es
precision highp float;

uniform vec2  u_resolution;
uniform float u_loopPhase;
uniform int   u_frame;
uniform float u_grain;
uniform float u_levels;
uniform float u_hue;
uniform float u_cycle;
uniform highp sampler2D u_mix;

out vec4 outColor;

vec3 hueRotate(vec3 c, float a) {
  const vec3 k = vec3(0.57735027);
  float ca = cos(a);
  return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca);
}

float ign(vec2 v) { return fract(52.9829189 * fract(dot(v, vec2(0.06711056, 0.00583715)))); }

void main() {
  float minRes = min(u_resolution.x, u_resolution.y);
  vec3 col = texelFetch(u_mix, ivec2(gl_FragCoord.xy), 0).rgb;

  float hueA = 6.2831853 * u_hue + u_cycle * u_loopPhase;
  if (abs(hueA) > 1e-4) col = clamp(hueRotate(col, hueA), 0.0, 1.0);
  if (u_levels > 0.001) {
    float n = floor(mix(12.0, 2.0, u_levels));
    col = floor(col * (n - 1.0) + 0.5) / (n - 1.0);
  }

  // Film grain sized relative to a 1080px reference so 4K exports match the preview.
  // Clamp to >= 1px: IGN needs consecutive integer coords or it aliases into streaks.
  vec2 gp = floor(gl_FragCoord.xy / max(minRes / 1080.0, 1.0));
  col += (ign(gp + 5.588238 * float(u_frame)) - 0.5) * u_grain * 0.22;
  col += (ign(gl_FragCoord.xy + 31.7) - 0.5) / 255.0; // anti-banding dither

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

const STYLE_FNS = ['styleGrain', 'styleFlow', 'styleHalftone', 'styleChrome', 'styleContour', 'styleCells', 'styleRipple', 'styleTruchet'];

/**
 * One small program per style (~0.3s to compile) instead of one holding them all: a big
 * compile stalls the browser's GPU process, which freezes the whole window, not just this page.
 */
export const fragFor = (style: number) => FRAG_SRC.replace('/*STYLE*/', STYLE_FNS[style]);

export const STYLE_COUNT = STYLE_FNS.length;
export const GLSL_BYTES = new TextEncoder().encode(VERT + FRAG_SRC + POST).length;
