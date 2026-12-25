// The city of the landing page: boxes, light and fog, drawn straight with WebGL2. Every picture depends only on the
// place in the flight (0 to 1) and the clock, so scrolling back plays it backwards.
import { NIGHT, SUNSET, type Look } from '../src/pages/scene.ts';

/** Just before sunrise: still dark, so the lit windows carry the picture. */
const FIRST_LIGHT: Look = { ...SUNSET, sky: ['#04061a', '#0d1240', '#2a1f66', '#7a3580', '#ff8f62'], glow: '255 170 120', rows: ['#2a1c50', '#1c1644', '#0c0b22'] };

type V3 = [number, number, number];
export interface Sign { text: [string, string, string]; z: number }
const SIGN_Z = [-190, -420, -650];
const SIGN_Y = 20, SIGN_W = 41;
const FAR = 2400;
/** Site names on roofs: x, z, height of the building, width of the sign. */
type Roof = [string, number, number, number, number, string];
const WIDE_ROOFS: Roof[] = [
  ['YouTube', -62, -905, 84, 58, '#ff6a5c'], ['Netflix', 66, -935, 78, 52, '#ffd84a'],
  ['Crunchyroll', -178, -985, 104, 84, '#ffa552'], ['Hotstar', 180, -1000, 98, 60, '#8fe3ff'],
];
/** On a tall, narrow screen they stand along the avenue instead, one behind the other. */
const TALL_ROOFS: Roof[] = [
  ['YouTube', -43, -925, 58, 42, '#ff6a5c'], ['Netflix', 43, -950, 62, 38, '#ffd84a'],
  ['Crunchyroll', -44, -1050, 84, 62, '#ffa552'], ['Hotstar', 44, -1075, 88, 46, '#8fe3ff'],
];

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const ramp = (p: number, from: number, to: number) => { const t = clamp((p - from) / (to - from)); return t * t * t * (t * (t * 6 - 15) + 10); };
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const rgb = (hex: string): V3 => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as V3; // light adds up correctly only when linear

// ---------- Camera ----------
/** [place, x, y, z, looking at x, y, z, tilt]. near: how close to a subtitle still shows all of it. */
const path = (near: number): number[][] => {
  const [a, b, c] = SIGN_Z;
  return [
    [0, 0, 4.2, 70, 0, 25, -200, 0], [0.1, 0, 7, 24, 0, 22, -200, 0],
    [0.17, -5, 12, a + near + 26, 0, 19, a, -0.02], [0.3, 4, 16, a + near, 0, 19, a, 0.012],
    [0.335, 0, 19, a - 4, 1, 19, b, 0.05], [0.37, 6, 13, b + near + 26, 0, 19, b, 0.03], [0.5, -5, 16, b + near, 0, 19, b, -0.012],
    [0.535, 0, 19, b - 4, -1, 19, c, -0.05], [0.57, -6, 13, c + near + 26, 0, 19, c, -0.03], [0.7, 4, 16, c + near, 0, 19, c, 0.012],
    [0.74, 0, 30, c - 6, 0, 46, c - 260, 0.03], [0.82, 0, 128, c - 40, 0, 46, c - 330, 0], [0.92, -16, 146, c - 74, 0, 44, c - 350, -0.015],
    [1, 0, 190, c + 40, 0, 104, c - 420, 0],
  ];
};
/** A smooth line through the points that never swings past them. */
function curve(keys: number[][], channel: number) {
  const x = keys.map((k) => k[0]), y = keys.map((k) => k[channel]), n = x.length;
  const slope = x.slice(1).map((v, i) => (y[i + 1] - y[i]) / (v - x[i]));
  const m = x.map((_, i) => (i === 0 || i === n - 1 ? 0 : slope[i - 1] * slope[i] <= 0 ? 0 : 2 / (1 / slope[i - 1] + 1 / slope[i])));
  return (p: number) => {
    let i = 0;
    while (i < n - 2 && p > x[i + 1]) i++;
    const h = x[i + 1] - x[i], t = clamp((p - x[i]) / h), t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * y[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

// ---------- Matrices (column by column, as WebGL wants them) ----------
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function camera(eye: V3, to: V3, roll: number, tan: number, aspect: number) {
  const f = unit(sub(to, eye)), r0 = unit(cross(f, [0, 1, 0])), u0 = cross(r0, f), c = Math.cos(roll), s = Math.sin(roll);
  const r: V3 = [r0[0] * c + u0[0] * s, r0[1] * c + u0[1] * s, r0[2] * c + u0[2] * s];
  const u = cross(r, f), near = 1, far = FAR * 1.5;
  const px = 1 / (tan * aspect), py = 1 / tan, a = -(far + near) / (far - near), b = (-2 * far * near) / (far - near);
  const d = [-dot(r, eye), -dot(u, eye), dot(f, eye)];
  return { f, r, u, m: new Float32Array([0, 1, 2].flatMap((i) => [px * r[i], py * u[i], -a * f[i], f[i]]).concat([px * d[0], py * d[1], a * d[2] + b, -d[2]])) };
}

// ---------- Shaders ----------
const SKY = `
uniform vec3 uSky[5], uDisc, uGlow, uSun, uEye; uniform float uNight; uniform sampler2D uDim;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
vec3 sky(vec3 d, float disc) {
  float t = 1. - pow(clamp(d.y, 0., 1.), .56);
  vec3 c = mix(uSky[0], uSky[1], smoothstep(0., .4, t));
  c = mix(c, uSky[2], smoothstep(.4, .68, t)); c = mix(c, uSky[3], smoothstep(.68, .88, t)); c = mix(c, uSky[4], smoothstep(.88, 1., t));
  float a = acos(clamp(dot(normalize(d), uSun), -1., 1.));
  c += uGlow * (.42 * exp(-a * 5.5) + .5 * exp(-a * 17.));
  if (disc > 0. && d.y > 0.) {
    vec2 q = vec2(d.x / max(.25, -d.z), d.y) * vec2(3., 26.);
    float cloud = smoothstep(.5, .78, noise(q + 3.) * .65 + noise(q * vec2(2.7, 1.9)) * .35) * smoothstep(.03, .12, d.y) * smoothstep(.62, .2, d.y);
    c = mix(c, uDisc * 1.5, smoothstep(.071, .069, a) * disc);
    c = mix(c, mix(uSky[2], uSky[1], .55), cloud * .62);
    vec2 g = vec2(atan(d.x, -d.z), d.y) * 170.; vec2 id = floor(g);
    float star = step(.988, hash(id)) * smoothstep(.45, .0, length(fract(g) - .5));
    c += star * smoothstep(.18, .5, d.y) * (.35 + uNight);
  }
  return c;
}
vec3 dim(vec3 d) { return textureLod(uDim, vec2(d.x * .5 + .5, d.y), 0.).rgb; }
vec3 fogged(vec3 c, vec3 world, float amount) {
  vec3 d = world - uEye; float l = length(d); d /= l;
  return mix(c, dim(vec3(d.x, max(d.y, .012), d.z)) * .9, amount * (1. - exp(-pow(l / 1250., 1.6))));
}`;
const HEAD = '#version 300 es\nprecision highp float;\n';
const PROGRAMS: Record<string, [string, string]> = {
  dim: [`out vec2 v; void main() { v = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(v * 2. - 1., 0, 1); }`,
    `${SKY} in vec2 v; out vec4 o; void main() { float x = v.x * 2. - 1.; o = vec4(sky(vec3(x, v.y, -sqrt(max(0., 1. - x * x - v.y * v.y))), 0.), 1); }`],
  sky: [`out vec2 v; void main() { v = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(v, 1, 1); }`,
    `${SKY} in vec2 v; uniform vec3 uF, uR, uU; uniform vec2 uTan; out vec4 o; void main() { o = vec4(sky(normalize(uF + uR * v.x * uTan.x + uU * v.y * uTan.y), 1.), 1); }`],
  box: [`layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 a; layout(location=3) in vec2 b;
    uniform mat4 uM; uniform float uFlip; out vec3 w; out vec2 uv; flat out vec3 nn; flat out vec2 s;
    void main() { w = vec3(a.x + p.x * a.z, p.y * b.x, a.y + p.z * a.w); uv = vec2(abs(n.x) > .5 ? p.z * a.w : p.x * a.z, w.y); nn = n; s = vec2(b.y + n.x * .13 + n.z * .29, b.x); w.y *= uFlip; gl_Position = uM * vec4(w, 1); }`,
    `${SKY} in vec3 w; in vec2 uv; flat in vec3 nn; flat in vec2 s; uniform vec3 uWall, uWall2; uniform vec3 uWave[4]; uniform float uTime; out vec4 o;
    void main() {
      float high = abs(w.y) / 130.;
      vec3 c = mix(uWall, uWall2, clamp(high, 0., 1.) * .7) * (.35 + .65 * smoothstep(0., 26., abs(w.y)));
      vec3 warm = uSky[3] + uSky[4];
      c += warm * (abs(nn.x) > .5 ? .02 + .075 * smoothstep(.15, 1.1, high) : .006);
      if (nn.y > .5) c = mix(uWall2, uSky[1], .5) * .8 + warm * .05;
      else {
        vec2 cell = vec2(uv.x + s.x * 40., uv.y) / vec2(3.5, 3.9), id = floor(cell), f = fract(cell), fw = min(fwidth(cell), 4.); // a wall seen from its edge has no useful size
        float aa = max(fw.x, fw.y), r = hash(id + s.x * 917.), r2 = hash(id * 1.7 + s.x * 311.), r3 = hash(id * 2.3 + s.x * 77.);
        // A wave of light spreads from each word. Windows it has passed may stay on.
        float reach = .05, flash = 0.;
        for (int i = 0; i < 4; i++) {
          float d = distance(w.xz, uWave[i].xy) + (r2 - .5) * 46. + abs(w.y) * .5, gone = uWave[i].z - d;
          reach += .3 * step(0., gone) * step(1., uWave[i].z);
          flash += step(0., gone) * exp(-max(gone, 0.) / 26.) * step(1., uWave[i].z);
        }
        reach = min(reach + .12 * step(1., uWave[3].z), .74);
        float on = step(r, reach) * step(.04, abs(sin(uTime * .11 * (r3 + .2) + r3 * 90.)));
        vec2 e = smoothstep(vec2(.2, .22) - fw, vec2(.2, .22) + fw, f) * smoothstep(vec2(.8, .78) + fw, vec2(.8, .78) - fw, f);
        float pane = e.x * e.y * step(1., id.y) * step(uv.y, s.y - 3.);
        vec3 tint = r3 < .5 ? vec3(1., .62, .13) : r3 < .76 ? vec3(1., .42, .12) : r3 < .92 ? vec3(1., .85, .5) : vec3(.28, .68, .95);
        vec3 light = tint * (.55 + .8 * r2) * (1. + flash * 2.6);
        vec3 near = mix(c * .55 + dim(reflect(normalize(w - uEye), nn)) * .1, light, on);
        vec3 fine = mix(c, near, pane), blur = c + vec3(1., .6, .24) * reach * .32 * (.75 + flash * 2.6) * step(uv.y, s.y);
        c = mix(fine, blur, smoothstep(.3, .85, aa));
      }
      o = vec4(fogged(c, w, 1.), 1);
    }`],
  ground: [`uniform mat4 uM; uniform vec3 uEye; out vec3 w; void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; w = vec3(q.x * 2400., 0, uEye.z - 1100. + q.y * 1500.); gl_Position = uM * vec4(w, 1); }`,
    `${SKY} in vec3 w; uniform vec3 uWall, uWave[4]; out vec4 o;
    void main() {
      vec3 d = normalize(w - uEye); float grazing = pow(1. - abs(d.y), 5.), rough = noise(w.xz * .09) * .6 + noise(w.xz * .55) * .4;
      vec3 c = uWall * .42 + vec3(.004, .004, .01);
      float road = smoothstep(17., 16.6, abs(w.x)), aa = fwidth(w.z) * .5 + .05, ax = fwidth(w.x) + .03;
      float dash = smoothstep(aa, -aa, abs(mod(w.z, 14.) - 7.) - 2.3) * smoothstep(ax, 0., abs(abs(w.x) - 5.6) - .11) + smoothstep(ax, 0., abs(abs(w.x) - 16.8) - .12) * .6;
      c += dash * vec3(.32, .29, .3) * exp(-length(w - uEye) / 160.) * road;
      for (int i = 0; i < 3; i++) c += vec3(1., .66, .16) * .32 * step(1., uWave[i].z) * exp(-distance(w.xz, uWave[i].xy) / 17.);
      float shine = clamp(.16 + .62 * grazing - rough * .34, 0., .8) * exp(-uEye.y / 70.);
      c += dim(vec3(d.x, -d.y, d.z)) * shine * .3;
      o = vec4(fogged(c, w, 1.), 1. - shine * .8);
    }`],
  sign: [`uniform mat4 uM; uniform vec3 uAt; uniform vec2 uSize; uniform float uFlip; out vec2 v; out vec3 w; void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); v = vec2(q.x, 1. - q.y); w = uAt + vec3((q - .5) * uSize, 0); w.y *= uFlip; gl_Position = uM * vec4(w, 1); }`,
    `${SKY} in vec2 v; in vec3 w; uniform sampler2D uText; uniform float uLit, uBar, uFade; uniform vec3 uInk; out vec4 o;
    void main() {
      vec4 t = texture(uText, v);
      vec3 c = uBar > .5 ? mix(vec3(1.15), uInk * (1. + uLit * 1.5), t.g * uLit) * max(t.r, t.g) : uInk * uLit * 2.1 * t.r;
      float a = uBar > .5 ? t.a : mix(.62, 1., t.r) * min(1., uLit * 1.4); // site names glow on a dark board
      o = vec4(fogged(c, w, .5), a * uFade);
    }`],
  dot: [`layout(location=0) in vec4 a; layout(location=1) in vec2 b; uniform mat4 uM; uniform vec3 uEye; uniform float uTime, uFlip, uPx; out vec4 c;
    void main() {
      vec3 w = a.xyz; float s = 1.;
      if (b.x < .5) { w.z = uEye.z + 60. - mod(uEye.z + 60. - (a.z + uTime * a.w), 1500.); c = a.w > 0. ? vec4(1., .86, .66, 1.) : vec4(1., .06, .03, .85); s = 1.15; }
      else { c = vec4(1., .05, .03, smoothstep(.55, .95, sin(uTime * 1.7 + b.y * 40.))); s = 1.5; }
      w.y *= uFlip; gl_Position = uM * vec4(w, 1); float l = distance(w, uEye);
      gl_PointSize = clamp(uPx * s / l, 1.5, 90.); c.a *= exp(-l / 700.) * smoothstep(3., 16., l) * (uFlip < 0. ? .5 : 1.);
    }`, `in vec4 c; out vec4 o; void main() { float d = length(gl_PointCoord - .5) * 2.; o = vec4(c.rgb * 2.4 * c.a * (exp(-d * d * 7.) - .001), 0); }`],
  soft: [`out vec2 v; void main() { v = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(v * 2. - 1., 0, 1); }`,
    `in vec2 v; uniform sampler2D uIn; uniform vec2 uStep; uniform float uCut; out vec4 o;
    void main() { vec3 c = vec3(0); float s = 0.; for (int i = -5; i <= 5; i++) { float g = exp(-float(i * i) / 11.); vec3 t = min(texture(uIn, v + uStep * float(i)).rgb, vec3(8)); c += max(t - uCut, 0.) * g; s += g; } o = vec4(c / s, 1); }`],
  last: [`out vec2 v; void main() { v = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(v * 2. - 1., 0, 1); }`,
    `in vec2 v; uniform sampler2D uIn, uSoft, uWide; uniform float uRush, uTime; out vec4 o;
    void main() {
      vec2 q = v - .5; float edge = dot(q, q); vec3 c = vec3(0);
      if (uRush < .02) c = texture(uIn, v).rgb;
      else { for (int i = 0; i < 6; i++) { float k = 1. - uRush * edge * float(i) * .05; c += texture(uIn, q * k + .5).rgb; } c /= 6.; } // the edges streak at speed
      c = c + texture(uSoft, v).rgb * .55 + texture(uWide, v).rgb * .5;
      c *= 1. - edge * .75;
      c = c * (1. + c * .12) / (1. + c * .42); // bright light rolls off instead of clipping
      c = pow(c, vec3(1. / 2.2));
      float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 71., vec2(12.9898, 78.233))) * 43758.5);
      o = vec4(c + (grain - .5) * .022, 1);
    }`],
};

export interface City { draw(place: number, time: number, rush: number): void; resize(): void; quality: number }

export function buildCity(canvas: HTMLCanvasElement, lines: [string, string, string][], font: string): City | null {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })!;
  if (!gl) return null;
  // The most compact way to store bright light that this computer can draw into
  const [store, layout, kind] = gl.getExtension('EXT_color_buffer_float') ? [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT]
    : gl.getExtension('EXT_color_buffer_half_float') ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
  const ROOFS = canvas.clientWidth < canvas.clientHeight * 0.8 ? TALL_ROOFS : WIDE_ROOFS;

  const programs = Object.fromEntries(Object.entries(PROGRAMS).map(([name, sources]) => {
    const program = gl.createProgram()!;
    sources.forEach((source, i) => {
      const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!;
      gl.shaderSource(shader, HEAD + source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`${name}: ${gl.getShaderInfoLog(shader)}`);
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`${name}: ${gl.getProgramInfoLog(program)}`);
    const at = new Map<string, WebGLUniformLocation | null>();
    const find = (key: string) => { if (!at.has(key)) at.set(key, gl.getUniformLocation(program, key)); return at.get(key)!; };
    return [name, { use: () => gl.useProgram(program), set(key: string, ...v: number[]) { const l = find(key); if (l) [gl.uniform1f, gl.uniform2f, gl.uniform3f][v.length - 1].apply(gl, [l, ...v] as never); }, int: (key: string, v: number) => gl.uniform1i(find(key), v), list: (key: string, v: number[]) => { const l = find(key); if (l) gl.uniform3fv(l, v); }, matrix: (v: Float32Array) => gl.uniformMatrix4fv(find('uM'), false, v) }];
  }));

  // ---------- Buildings ----------
  const random = seeded(4711), boxes: number[] = [], dots: number[] = [];
  const add = (x: number, z: number, w: number, d: number, h: number) => { boxes.push(x, z, w, d, h, random()); };
  for (const [, x, z, h] of ROOFS) add(x, z, 40, 34, h);
  for (let z = 90; z > -FAR; z -= 37) for (const side of [-1, 1]) for (let col = 0, x = 23; col < 13; col++) {
    const w = 25 + random() * 13, d = 25 + random() * 8, tall = random();
    const cx = side * (x + w / 2);
    x += w + (random() < 0.3 ? 9 : 2.5);
    if (random() < 0.05 && col > 0) continue; // a gap here and there
    let h = 20 + tall ** 2.3 * 92 + (col === 0 ? 8 : 0);
    if (z < -700 && z > -1120) h = Math.min(h, 34 + tall * 26); // keep the view to the site names open
    if (ROOFS.some(([, rx, rz]) => Math.abs(rx - cx) < 20 + w / 2 && Math.abs(rz - z) < 18 + d / 2)) continue;
    add(cx, z, w, d, h);
    if (tall > 0.55) add(cx + (random() - 0.5) * w * 0.3, z, w * 0.55, d * 0.55, h + 5 + random() * 12); // a smaller top part
    if (tall > 0.8) { add(cx, z, 0.7, 0.7, h + 34); dots.push(cx, h + 34, z, 0, 1, random()); }
  }
  for (let i = 0; i < 150; i++) { // cars: white lights come towards you, red ones drive ahead
    const towards = i % 2 === 0, lane = (towards ? -1 : 1) * (random() < 0.5 ? 2.9 : 8.6), z = -random() * 1500, speed = (towards ? 17 : -13) * (0.8 + random() * 0.45);
    for (const s of [-0.8, 0.8]) dots.push(lane + s, 0.9, z, speed, 0, 0);
  }
  const buffer = (data: number[]) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); };
  const cube: number[] = [];
  for (const [n, u, v] of [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]]] as V3[][])
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) cube.push(...[0, 1, 2].map((i) => (n[i] + u[i] * a + v[i] * b) / 2 + (i === 1 ? 0.5 : 0)), ...n);
  const boxArray = gl.createVertexArray();
  gl.bindVertexArray(boxArray);
  buffer(cube);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  buffer(boxes);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 24, 16);
  gl.vertexAttribDivisor(2, 1); gl.vertexAttribDivisor(3, 1);
  for (const i of [0, 1, 2, 3]) gl.enableVertexAttribArray(i);
  const dotArray = gl.createVertexArray();
  gl.bindVertexArray(dotArray);
  buffer(dots);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16);
  gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
  const nothing = gl.createVertexArray();

  // ---------- Text ----------
  /** Red holds the plain text, green the hard word, alpha the black bar. */
  function lettering(parts: [string, string, string], bar: boolean) {
    const c = document.createElement('canvas'), x = c.getContext('2d')!, size = 150, face = `${bar ? 600 : 800} ${size}px ${font}`;
    x.font = face;
    const widths = parts.map((p) => x.measureText(p).width), total = widths.reduce((a, b) => a + b), pad = bar ? 62 : 24;
    c.width = Math.ceil(total + pad * 2); c.height = Math.ceil(size * (bar ? 1.55 : 1.25));
    if (bar) { x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); }
    x.font = face; x.textBaseline = 'middle';
    let at = pad;
    parts.forEach((p, i) => { x.fillStyle = i === 1 ? '#0f0' : '#f00'; x.fillText(p, at, c.height * 0.53); at += widths[i]; });
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp) gl.texParameteri(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return { texture, shape: c.height / c.width };
  }
  const signs = lines.map((l, i) => ({ ...lettering(l, true), at: [0, SIGN_Y, SIGN_Z[i]] as V3, width: SIGN_W, ink: rgb('#ffd84a'), bar: 1 }));
  const roofs = ROOFS.map(([name, x, z, h, width, color]) => { const l = lettering([name, '', ''], false); return { ...l, at: [x, h + 3 + (width * l.shape) / 2, z + 17.4] as V3, width, ink: rgb(color), bar: 0 }; });

  // ---------- Pictures to draw into ----------
  let width = 0, height = 0;
  const targets: Record<string, { frame: WebGLFramebuffer; texture: WebGLTexture | null; w: number; h: number }> = {};
  let old: (() => void)[] = [];
  function target(name: string, w: number, h: number, samples = 0) {
    const frame = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    let texture: WebGLTexture | null = null;
    if (samples) {
      const color = gl.createRenderbuffer(), depth = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, color); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, store, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      old.push(() => { gl.deleteRenderbuffer(color); gl.deleteRenderbuffer(depth); });
    } else {
      texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, store, w, h, 0, layout, kind, null);
      for (const [key, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, v);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      old.push(() => gl.deleteTexture(texture));
    }
    old.push(() => gl.deleteFramebuffer(frame));
    targets[name] = { frame, texture, w, h };
  }

  let route: ((p: number) => number)[] = [], tan = 0.5;
  const city: City = {
    quality: 1,
    resize() {
      const ratio = Math.min(1.5, devicePixelRatio) * city.quality;
      const w = Math.max(2, Math.round(canvas.clientWidth * ratio)), h = Math.max(2, Math.round(canvas.clientHeight * ratio));
      if (w === width && h === height) return;
      width = canvas.width = w; height = canvas.height = h;
      for (const drop of old) drop();
      old = [];
      const samples = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, store, gl.SAMPLES)[0] ?? 0);
      target('main', w, h, samples);
      target('flat', w, h);
      target('dim', 128, 64);
      for (const [name, part] of [['a', 4], ['b', 4], ['c', 12], ['d', 12]] as const) target(name, Math.max(2, Math.ceil(w / part)), Math.max(2, Math.ceil(h / part)));
      const aspect = w / h;
      tan = aspect < 0.8 ? 0.78 : 0.52;
      const near = Math.max(31, (SIGN_W * 1.1) / (2 * tan * aspect)); // the whole subtitle has to fit
      const keys = path(near);
      route = [1, 2, 3, 4, 5, 6, 7].map((c) => curve(keys, c));
    },
    draw(p, time, rush) {
      const at = route.map((f) => f(p)), aspect = width / height, sway = 1 - ramp(p, 0.72, 0.82);
      const eye: V3 = [at[0] + Math.sin(time * 0.31) * 0.35 * sway, at[1] + Math.sin(time * 0.43) * 0.22, at[2]];
      const fov = tan * (1 + rush * 0.16);
      const { m, f, r, u } = camera(eye, [at[3], at[4], at[5]], at[6], fov, aspect);

      // Sunset turns to night, and night to dawn
      const night = ramp(p, 0.26, 0.5), dawn = ramp(p, 0.74, 0.86);
      const mix = (pick: (l: Look) => string) => { const [a, b, c] = [SUNSET, NIGHT, FIRST_LIGHT].map((l) => rgb(pick(l))); return a.map((v, i) => (v + (b[i] - v) * night) * (1 - dawn) + c[i] * dawn) as V3; };
      const sky = [0, 1, 2, 3, 4].flatMap((i) => mix((l) => l.sky[i]));
      const glow = [SUNSET, NIGHT, FIRST_LIGHT].map((l) => l.glow.split(' ').map((v) => (Number(v) / 255) ** 2.2));
      const shine = [0, 1, 2].map((i) => (glow[0][i] + (glow[1][i] * 0.55 - glow[0][i]) * night) * (1 - dawn) + glow[2][i] * dawn);
      const sun = unit([0.16 * night * (1 - dawn), 0.075 + (0.27 - 0.075) * night * (1 - dawn) + 0.02 * dawn, -1]);
      // [x, z, radius] of the light that spreads from each word, and at the end over the whole city
      const waves = SIGN_Z.flatMap((z, i) => [0, z, ramp(p, 0.185 + i * 0.2, 0.33 + i * 0.2) * 420]).concat([0, -760, ramp(p, 0.76, 0.93) * 1900]);
      const common = (name: string, flip = 1) => {
        const s = programs[name];
        s.use();
        s.list('uSky', sky); s.set('uDisc', ...mix((l) => l.disc)); s.set('uGlow', ...shine); s.set('uSun', ...sun); s.set('uEye', ...eye); s.set('uNight', night * (1 - dawn));
        s.set('uWall', ...mix((l) => l.rows[2])); s.set('uWall2', ...mix((l) => l.rows[1])); s.list('uWave', waves); s.set('uTime', time); s.set('uFlip', flip);
        s.int('uDim', 1);
        if (name !== 'sky' && name !== 'dim') s.matrix(m);
        return s;
      };
      const buildings = (flip: number) => { common('box', flip); gl.bindVertexArray(boxArray); gl.frontFace(flip > 0 ? gl.CCW : gl.CW); gl.drawArraysInstanced(gl.TRIANGLES, 0, 30, boxes.length / 6); gl.frontFace(gl.CCW); };
      const texts = (flip: number) => {
        const s = common('sign', flip);
        gl.bindVertexArray(nothing);
        gl.activeTexture(gl.TEXTURE0);
        s.int('uText', 0);
        const all = [...roofs.map((o, i) => ({ ...o, lit: ramp(p, 0.79 + i * 0.012, 0.815 + i * 0.012) * (p < 0.86 ? 0.82 + 0.18 * Math.sin(time * 31 + i * 5) : 1), fade: 1 - ramp(p, 0.9, 0.94) })),
          ...signs.map((o, i) => ({ ...o, lit: ramp(p, 0.178 + i * 0.2, 0.196 + i * 0.2), fade: clamp((eye[2] - o.at[2] - 3) / 15) * clamp((330 - (eye[2] - o.at[2])) / 60) }))];
        for (const o of all.sort((a, b) => a.at[2] - b.at[2])) {
          if (o.fade <= 0 || eye[2] < o.at[2]) continue;
          gl.bindTexture(gl.TEXTURE_2D, o.texture);
          s.set('uAt', ...o.at); s.set('uSize', o.width, o.width * o.shape); s.set('uInk', ...o.ink); s.set('uBar', o.bar); s.set('uLit', o.lit); s.set('uFade', o.fade * (o.bar ? 0.94 : 1));
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      };
      const lights = (flip: number) => { common('dot', flip).set('uPx', height * 0.62 / fov * 1.5); gl.bindVertexArray(dotArray); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, 0, dots.length / 6); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE); };

      const quad = () => { gl.bindVertexArray(nothing); gl.drawArrays(gl.TRIANGLES, 0, 3); };
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets.dim.frame); gl.viewport(0, 0, 128, 64);
      common('dim'); quad();
      gl.bindTexture(gl.TEXTURE_2D, targets.dim.texture);

      gl.bindFramebuffer(gl.FRAMEBUFFER, targets.main.frame);
      gl.viewport(0, 0, width, height);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      // Nearest things first, so nothing is worked out that ends up hidden. The wet street mirrors the city:
      // the same buildings upside down, seen through a street that lets some light through.
      const mirror = eye[1] < 120;
      buildings(1);
      if (mirror) buildings(-1);
      gl.disable(gl.CULL_FACE); gl.depthMask(false);
      const s = common('sky');
      s.set('uF', ...f); s.set('uR', ...r); s.set('uU', ...u); s.set('uTan', fov * aspect, fov);
      quad();
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE);
      if (mirror) { texts(-1); lights(-1); }
      common('ground'); gl.bindVertexArray(nothing); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      lights(1); texts(1);
      gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);

      // Glow: keep only the bright parts, blur them small and wide, add them on top
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, targets.main.frame); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, targets.flat.frame);
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      const soft = programs.soft;
      soft.use(); soft.int('uIn', 0); gl.activeTexture(gl.TEXTURE0);
      const blur = (from: string, to: string, x: number, y: number, cut: number) => { const t = targets[to]; gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame); gl.viewport(0, 0, t.w, t.h); gl.bindTexture(gl.TEXTURE_2D, targets[from].texture); soft.set('uStep', x / t.w, y / t.h); soft.set('uCut', cut); gl.drawArrays(gl.TRIANGLES, 0, 3); };
      blur('flat', 'a', 1, 0, 0.72); blur('a', 'b', 0, 1, 0); blur('b', 'c', 1.2, 0, 0); blur('c', 'd', 0, 1.2, 0);
      const last = programs.last;
      last.use();
      ['flat', 'b', 'd'].forEach((name, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, targets[name].texture); last.int(['uIn', 'uSoft', 'uWide'][i], i); });
      last.set('uRush', rush); last.set('uTime', time);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
  city.resize();
  return city;
}
