// The picture: one full-screen shader that draws the Earth, the ring of years, and the Earth's four parts.
// createScene(canvas) -> { load(), draw(state, layout), resize() }. story.js decides what the state is at each scroll position.
const FIRST = 1850, COLS = 16, ROWS = 12; // the year atlas holds 192 years, 1850 to 2041

const SHADER = `#version 300 es
precision highp float;
uniform vec2 uC;            // globe centre in pixels, y up
uniform float uR;           // globe radius in pixels
uniform vec3 uPart[4];      // centre x, y and radius of ocean, land, ice, air once the Earth is apart
uniform float uYear, uHalo, uGrid, uRing, uApart, uLon, uLat, uLod;
uniform vec3 uBg, uInk;
uniform sampler2D uMap, uMask, uText, uTemp;
out vec4 o;

const float RING = 1.42, TILT = .42, DENSE = 4., BULGE = .5;
const float CELL = .1308997; // model grid cell, 7.5 degrees

uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float hash(vec2 p) { uvec2 u = uvec2(ivec2(floor(p)) + 32768); return float(pcg(u.x + pcg(u.y))) / 4294967295.; }

// View direction on the sphere -> longitude, latitude
vec2 placeAt(vec3 n, float lat) { float c = cos(lat), s = sin(lat); return vec2(atan(n.x, n.z * c - n.y * s) + uLon, asin(clamp(n.y * c + n.z * s, -1., 1.))); }
vec2 place(vec3 n) { return placeAt(n, uLat); }
vec2 uvOf(vec2 L) { return vec2(L.x / 6.2831853 + .5, .5 - L.y / 3.1415927); }
float light(vec3 n) { return .62 + .5 * max(dot(n, normalize(vec3(-.5, .62, .6))), 0.); }

// Cells switch on one by one as uGrid rises. A cell shows one colour, the value at its centre.
vec2 toGrid(vec2 L, float nz, float r, out float edge) {
  edge = 0.; if (uGrid <= 0.) return L;
  vec2 c = floor(L / CELL); if (hash(vec2(mod(c.x, 48.), c.y) + 90.) > uGrid * 1.02) return L;
  vec2 f = abs(fract(L / CELL) - .5); vec2 d = (.5 - f) * CELL * vec2(cos(L.y), 1.);
  edge = 1. - smoothstep(.5, 1.5, min(d.x, d.y) * r * max(nz, .25)); return (c + .5) * CELL;
}

// The whole Earth, with cloud, at one point of the disc
vec4 earth(vec2 p) {
  float r2 = dot(p, p), a = clamp((1. - sqrt(r2)) * uR + .5, 0., 1.); if (a <= 0.) return vec4(0.);
  vec3 n = vec3(p, sqrt(max(1. - r2, 0.))); float edge; vec2 L = toGrid(place(n), n.z, uR, edge), t = uvOf(L);
  vec3 c = mix(textureLod(uMap, t, uLod).rgb, vec3(1.), textureLod(uMask, t, uLod).b * .62) * light(n);
  c = mix(c, uInk, edge * .4);
  return vec4(c, a);
}

// One part on its own shell. Where the part has a hole you see through to its far side.
vec4 shell(vec2 f, int i) {
  vec3 P = uPart[i]; vec2 p = (f - P.xy) / P.z; float r2 = dot(p, p), a = clamp((1. - sqrt(r2)) * P.z + .5, 0., 1.); if (a <= 0.) return vec4(0.);
  float z = sqrt(max(1. - r2, 0.)), apart = smoothstep(.05, .5, uApart); vec4 acc = vec4(0.);
  float lat = i == 2 ? mix(uLat, -.95, smoothstep(.1, 1., uApart)) : uLat; // the ice shell tips to show Antarctica
  vec3 clear = i == 2 ? vec3(.33, .60, .74) : i == 3 ? vec3(.45, .72, .88) : vec3(.62, .79, .87);
  acc = vec4(clear, ((i > 1 ? .42 : .16) + .3 * pow(1. - z, 3.)) * apart);
  for (int side = 0; side < 2; side++) {
    if (side == 0 && apart <= 0.) continue;
    vec3 n = vec3(p, side == 0 ? -z : z); float edge; vec2 t = uvOf(toGrid(placeAt(n, lat), z, P.z, edge)); vec3 m = textureLod(uMask, t, uLod + 1. - float(side)).rgb;
    float k = i == 0 ? (1. - m.r) * (1. - m.g) : i == 1 ? m.r * (1. - m.g) : i == 2 ? m.g : pow(m.b, mix(1., .55, apart)) * mix(.62, 1., apart);
    vec3 c = i == 3 ? mix(vec3(1.), vec3(.55, .77, .90), apart * (1. - m.b) * .8) : textureLod(uMap, t, uLod).rgb; if (i == 2) c = mix(c, vec3(1.), .6 * apart);
    c = mix(c * mix(light(n), 1., i > 1 ? .6 * apart : 0.), uInk, edge * .4 * (i == 3 ? .5 : 1.)); if (side == 0) { c = mix(c * .8, clear, .55); k *= .55 * apart; }
    acc = vec4(mix(acc.rgb, c, k), acc.a + (1. - acc.a) * k);
  }
  return vec4(acc.rgb, acc.a * a);
}

// The ring of years, front half (side = 1) or back half (side = -1). Years near the front swell, so the current one reads largest.
vec4 ring(vec2 p, float side) {
  float s2 = RING * RING - p.x * p.x; if (s2 <= 0. || uRing <= 0.) return vec4(0.);
  float s = sqrt(s2) * side, y = p.y / cos(TILT) + s * tan(TILT), th = atan(p.x, s), w = RING / (DENSE * (1. - BULGE * cos(th))), h = w * .37 * uRing;
  float a = clamp((h - abs(y)) * uR + .5, 0., 1.); if (a <= 0.) return vec4(0.);
  float at = uYear + DENSE * (th - BULGE * sin(th)) + .5, yr = floor(at), u = fract(at), n = yr - float(${FIRST}); if (n < 0. || n > 190.) return vec4(0.);
  float gap = min(u, 1. - u) * w * uR * max(abs(s) / RING, .08); a *= clamp(gap - .4, 0., 1.);
  bool blank = n > 175.; vec3 c = blank ? uBg : texelFetch(uTemp, ivec2(int(n), 0), 0).rgb; float lum = dot(c, vec3(.3, .59, .11));
  if (side < 0.) return vec4(mix(c, blank ? uInk : uBg, blank ? .12 : .35), a * (blank ? .5 : .85));
  float v = .5 - y / (2. * h), px = w * uR, glyph = textureLod(uText, vec2((mod(n, ${COLS}.) + u) / ${COLS}., (floor(n / ${COLS}.) + v) / ${ROWS}.), max(log2(256. / px), 0.)).r;
  if (blank) { float line = 1. - clamp(min(min(v, 1. - v) * 2. * h * uR, gap) - 1.2, 0., 1.); return vec4(mix(uBg, uInk, max(line * .55, glyph * .5)), a * .96); }
  return vec4(mix(c, lum > .52 ? vec3(.05, .15, .19) : vec3(1.), glyph), a);
}

void over(inout vec3 c, vec4 s) { c = mix(c, s.rgb, s.a); }

void main() {
  vec2 f = gl_FragCoord.xy, p = (f - uC) / uR; vec3 c = uBg;
  over(c, ring(p, -1.));
  float r = length(p);
  if (uHalo > 0.) { // two layers of air, thickness exaggerated: warmer below, cooler above
    float in1 = smoothstep(1.02, 1.03, r) * (1. - smoothstep(1.19, 1.2, r)), in2 = smoothstep(1.2, 1.21, r) * (1. - smoothstep(1.375, 1.385, r));
    over(c, vec4(vec3(1., .72, .48), in1 * uHalo)); over(c, vec4(vec3(.62, .84, .96), in2 * uHalo));
  }
  if (uApart > 0.) { for (int i = 0; i < 4; i++) over(c, shell(f, i)); }
  else over(c, earth(p));
  over(c, ring(p, 1.));
  o = vec4(c, 1.);
}`;

function createScene(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!gl) return null;
  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram(); gl.attachShader(prog, compile(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}')); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, SHADER)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog)); gl.useProgram(prog); gl.bindVertexArray(gl.createVertexArray());
  const U = {}; for (const n of ['uC', 'uR', 'uPart', 'uYear', 'uHalo', 'uGrid', 'uRing', 'uApart', 'uLon', 'uLat', 'uLod', 'uBg', 'uInk', 'uMap', 'uMask', 'uText', 'uTemp']) U[n] = gl.getUniformLocation(prog, n);
  const texture = (unit, src, { wrap = gl.REPEAT, mip = true, w, h } = {}) => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mip ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
  };
  const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(Error(src + ' did not load')); i.src = src; });

  // colours: one [r, g, b] (0 to 255) per year from 1850. font: a CSS font for the numerals
  async function load(colours, font) {
    const [map, parts] = await Promise.all([picture('map.jpg'), picture('parts.jpg'), document.fonts?.load(font.replace('%', 100), '0123456789').catch(() => 0)]);
    texture(0, map); texture(1, parts);
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = COLS * 256; c.height = ROWS * 192; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.font = font.replace('%', 176); x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    for (let i = 0; i < COLS * ROWS; i++) x.fillText(String(FIRST + i), (i % COLS + .5) * 256, (Math.floor(i / COLS) + .5) * 192 + 61, 236);
    texture(2, c, { wrap: gl.CLAMP_TO_EDGE }); texture(3, new Uint8Array(colours.flatMap(k => [...k, 255])), { wrap: gl.CLAMP_TO_EDGE, mip: false, w: colours.length, h: 1 });
    gl.uniform1i(U.uMap, 0); gl.uniform1i(U.uMask, 1); gl.uniform1i(U.uText, 2); gl.uniform1i(U.uTemp, 3);
  }
  function resize(w, h, dpr) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); gl.viewport(0, 0, canvas.width, canvas.height); }
  // s: story state. g: { x, y, r, parts: [[x, y, r] x4], dpr } in CSS pixels, y down
  function draw(s, g) {
    const d = g.dpr, H = canvas.height, mix = (a, b, t) => a + (b - a) * t;
    gl.uniform2f(U.uC, g.x * d, H - g.y * d); gl.uniform1f(U.uR, g.r * d); gl.uniform3fv(U.uPart, g.parts.flatMap(([x, y, r]) => [mix(g.x, x, s.apart) * d, H - mix(g.y, y, s.apart) * d, mix(g.r, r, s.apart) * d]));
    gl.uniform1f(U.uYear, s.year); gl.uniform1f(U.uHalo, s.halo); gl.uniform1f(U.uGrid, s.grid); gl.uniform1f(U.uRing, s.ring); gl.uniform1f(U.uApart, s.apart); gl.uniform1f(U.uLon, s.lon); gl.uniform1f(U.uLat, .3); gl.uniform1f(U.uLod, Math.max(0, Math.log2(2048 / (6.2832 * mix(g.r, g.parts[0][2], s.apart) * d))));
    gl.uniform3f(U.uBg, ...s.bg.map(v => v / 255)); gl.uniform3f(U.uInk, ...s.ink.map(v => v / 255)); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return { load, draw, resize, gl };
}
