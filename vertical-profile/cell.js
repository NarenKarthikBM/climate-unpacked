// The view of one grid cell: MapLibre GL with 3D terrain, seen from a fixed, tilted camera.
// createCellView(element, free) returns { load(), prepare({lat, lon}) -> Promise<{lo, hi, centre}>, in metres, show(), hide(),
//   project(east, north, height), sheets(list), onmove }
// free() gives the part of the screen to fit the air column into: {l, t, r, b} in CSS pixels.
// project() takes km from the cell centre and metres above sea level, and returns a place on the screen.

const CELL = .25;                                   // grid spacing in degrees (Open-Meteo pressure levels, GFS)
const CAMERA = w => ({ pitch: 67, bearing: w > 860 ? -20 : -9 }); // pitch 0 would look straight down
const RELIEF = 1.5;                                 // heights are stretched this much, for the ground and the air alike
const TOP = 18000;                                  // top of the air column, in metres

const TERRAIN = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'; // Terrain Tiles, open data on AWS. Zoom 11 has a height about every 70 m

// ---------- The map ----------
function createCellView(el, free) {
  let map = null, lib = null; // MapLibre comes from this site, in the build that needs no outside or inline code, because the site's security header allows neither
  const load = () => lib ??= new Promise((ok, no) => {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'maplibre/maplibre-gl.css'; document.head.append(l);
    const s = document.createElement('script'); s.src = 'maplibre/maplibre-gl-csp.js'; s.onload = ok; s.onerror = () => { lib = null; s.remove(); no(Error('The 3D map didn’t load. Reload the page to try again')); }; document.head.append(s);
  }).then(() => { maplibregl.setWorkerUrl(new URL('maplibre/maplibre-gl-csp-worker.js', document.baseURI).href); maplibregl.addProtocol('dem', tile); });
  // The ground is used twice, for its shape and for its colour. Each tile is fetched once and shared.
  const tiles = new Map(), fetchTile = async (id, again = 2) => { const [z, x, y] = id.split('/'); try { const r = await fetch(TERRAIN.replace('{z}', z).replace('{x}', x).replace('{y}', y)); if (!r.ok) throw 0; return await r.blob(); } catch { if (!again) throw Error('A terrain tile didn’t load'); return fetchTile(id, again - 1); } };
  async function tile({ url }, stop) {
    await new Promise(r => setTimeout(r, 40)); if (stop.signal.aborted) throw new DOMException('Not needed any more', 'AbortError'); // skips tiles that the camera only passed over
    const id = url.slice(6); if (!tiles.has(id)) { if (tiles.size > 240) tiles.delete(tiles.keys().next().value); const job = fetchTile(id); tiles.set(id, job); job.catch(() => tiles.delete(id)); }
    return { data: await createImageBitmap(await tiles.get(id)) };
  }
  const ring = ({ lat, lon }) => { const h = CELL / 2, r = []; for (const [a, b, c, d] of [[-h, -h, h, -h], [h, -h, h, h], [h, h, -h, h], [-h, h, -h, -h]]) for (let i = 0; i < 16; i++) r.push([lon + a + (c - a) * i / 16, lat + b + (d - b) * i / 16]); r.push(r[0]); return r; };
  const shapes = c => { const r = ring(c), W = 30; return { type: 'FeatureCollection', features: [
    { type: 'Feature', properties: { k: 'shade' }, geometry: { type: 'Polygon', coordinates: [[[c.lon - W, Math.max(-85, c.lat - W)], [c.lon + W, Math.max(-85, c.lat - W)], [c.lon + W, Math.min(85, c.lat + W)], [c.lon - W, Math.min(85, c.lat + W)], [c.lon - W, Math.max(-85, c.lat - W)]], [...r].reverse()] } },
    { type: 'Feature', properties: { k: 'edge' }, geometry: { type: 'LineString', coordinates: r } }] }; };
  const ramp = (lo, hi) => { const m = Math.max(40, hi - lo), at = k => lo + m * k; return ['interpolate', ['linear'], ['elevation'], ...(lo > 1 ? [] : [-50, '#1b6175', -1, '#4597a2']), ...[[.0, '#a3b084'], [.18, '#c6c49b'], [.4, '#d8bf8e'], [.62, '#b98a60'], [.82, '#96684c'], [1, '#efe9e3']].flatMap(([k, c]) => [Math.max(lo > 1 ? -1e4 : 0, at(k)) + k * .01, c])]; };
  const KM = 111.32, place = (e, n) => [cell.lon + e / (KM * Math.cos(cell.lat * Math.PI / 180)), cell.lat + n / KM];
  // The matrix that MapLibre draws with, shifted so that positions are measured from the cell centre
  let mat = null, sheets = [], o0 = null, gls = null;
  const project = (e, n, h) => {
    if (!mat) return { x: 0, y: 0, w: 0 }; const [lo, la] = place(e, n), m = maplibregl.MercatorCoordinate.fromLngLat([lo, la], h * RELIEF), v = [m.x - o0.x, m.y - o0.y, m.z, 1], q = k => mat[k] * v[0] + mat[k + 4] * v[1] + mat[k + 8] * v[2] + mat[k + 12], w = q(3);
    return { x: (q(0) / w + 1) / 2 * el.clientWidth, y: (1 - q(1) / w) / 2 * el.clientHeight, w };
  };
  const half = () => [CELL / 2 * KM * Math.cos(cell.lat * Math.PI / 180), CELL / 2 * KM];
  // See-through level sheets, drawn inside the 3D scene so that mountains stand through them
  const sheetLayer = {
    id: 'sheets', type: 'custom', renderingMode: '3d',
    onAdd(m, gl) { const p = gl.createProgram(); for (const [t, c] of [[gl.VERTEX_SHADER, 'attribute vec3 a;uniform mat4 m;void main(){gl_Position=m*vec4(a,1.);}'], [gl.FRAGMENT_SHADER, 'precision mediump float;uniform vec4 c;void main(){gl_FragColor=vec4(c.rgb*c.a,c.a);}']]) { const h = gl.createShader(t); gl.shaderSource(h, c); gl.compileShader(h); gl.attachShader(p, h); } gl.linkProgram(p); gls = { p, b: gl.createBuffer(), a: gl.getAttribLocation(p, 'a'), m: gl.getUniformLocation(p, 'm'), c: gl.getUniformLocation(p, 'c') }; },
    render(gl, args) {
      if (!cell) return; const M = args.defaultProjectionData.mainMatrix; o0 = maplibregl.MercatorCoordinate.fromLngLat([cell.lon, cell.lat]); mat = Array.from(M); for (let k = 0; k < 4; k++) mat[12 + k] = M[k] * o0.x + M[4 + k] * o0.y + M[12 + k];
      if (!sheets.length) return; const [a, b] = half(), P = (e, n, h) => { const [lo, la] = place(e, n), q = maplibregl.MercatorCoordinate.fromLngLat([lo, la], h * RELIEF); return [q.x - o0.x, q.y - o0.y, q.z]; };
      gl.useProgram(gls.p); gl.uniformMatrix4fv(gls.m, false, new Float32Array(mat)); gl.bindBuffer(gl.ARRAY_BUFFER, gls.b); gl.enableVertexAttribArray(gls.a); gl.vertexAttribPointer(gls.a, 3, gl.FLOAT, false, 0, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      for (const s of sheets) { gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([P(-a, -b, s.h), P(a, -b, s.h), P(a, b, s.h), P(-a, b, s.h)].flat()), gl.DYNAMIC_DRAW); gl.uniform4f(gls.c, ...s.rgb, s.a); gl.drawArrays(gl.TRIANGLE_FAN, 0, 4); gl.uniform4f(gls.c, ...s.rgb, Math.min(1, s.a * 4)); gl.drawArrays(gl.LINE_LOOP, 0, 4); }
    }
  };
  // Move the camera until the whole column, ground to top, just fills the free space
  let zoom = 9.6, shift = null;
  const aim = c => { const f = free(), H = el.clientHeight; shift ??= { x: (f.l + f.r) / 2, y: f.b - (f.b - f.t) * .16 }; return { center: [c.lon, c.lat], zoom, padding: pads(shift.x, shift.y, H), ...CAMERA(el.clientWidth) }; };
  const pads = (x, y, H) => { const W = el.clientWidth; return { left: Math.max(0, 2 * x - W), right: Math.max(0, W - 2 * x), top: Math.max(0, 2 * y - H), bottom: Math.max(0, H - 2 * y) }; }; // puts the camera's centre at (x, y)
  function fit(lo) {
    const f = free(), [a, b] = half();
    for (let k = 0; k < 7; k++) {
      map.jumpTo(aim(cell)); map.redraw(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const e of [-a, a]) for (const n of [-b, b]) for (const h of [lo, TOP]) { const p = project(e, n, h); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
      const q = Math.min((f.r - f.l) / (x1 - x0), (f.b - f.t) / (y1 - y0)); zoom += Math.log2(q) * .8; shift = { x: shift.x + ((f.l + f.r) - (x0 + x1)) / 2, y: shift.y + ((f.t + f.b) - (y0 + y1)) / 2 }; if (Math.abs(q - 1) < .004 && k > 2) break;
    }
    map.jumpTo(aim(cell)); map.redraw();
  }
  const settle = () => new Promise((ok, no) => { const t = setTimeout(() => no(Error('The terrain took too long to load. Try again')), 45000); map.once('idle', () => { clearTimeout(t); ok(); }); map.triggerRepaint(); });
  let cell = null, ground = 0;

  async function prepare(c) {
    await load(); cell = c; sheets = []; zoom = 9.6; shift = null;
    if (!map) {
      const dem = { type: 'raster-dem', encoding: 'terrarium', tileSize: 256, maxzoom: 11, tiles: ['dem://{z}/{x}/{y}'] };
      map = new maplibregl.Map({
        container: el, interactive: false, maxPitch: 80, attributionControl: false, fadeDuration: 0, pixelRatio: Math.min(2, devicePixelRatio || 1), canvasContextAttributes: { antialias: true }, center: [c.lon, c.lat], zoom, ...CAMERA(el.clientWidth),
        style: {
          version: 8, sources: { dem, dem2: { ...dem }, cell: { type: 'geojson', data: shapes(c) } }, terrain: { source: 'dem', exaggeration: RELIEF },
          sky: { 'sky-color': '#0a3a4d', 'horizon-color': '#5fa3b5', 'fog-color': '#356f82', 'sky-horizon-blend': .75, 'horizon-fog-blend': .7, 'fog-ground-blend': .35 },
          layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#0c3d4f' } },
            { id: 'colour', type: 'color-relief', source: 'dem2', paint: { 'color-relief-color': ramp(0, 5000) } },
            { id: 'shade', type: 'hillshade', source: 'dem2', paint: { 'hillshade-method': 'standard', 'hillshade-exaggeration': .55, 'hillshade-illumination-direction': 315, 'hillshade-shadow-color': '#2a2320', 'hillshade-highlight-color': '#fffdf6', 'hillshade-accent-color': '#4a3a30' } },
            { id: 'dim', type: 'fill', source: 'cell', filter: ['==', 'k', 'shade'], paint: { 'fill-color': '#041a23', 'fill-opacity': .58, 'fill-antialias': false } },
            { id: 'edge', type: 'line', source: 'cell', filter: ['==', 'k', 'edge'], layout: { 'line-join': 'round' }, paint: { 'line-color': '#ff8062', 'line-width': 2.5 } }]
        }
      });
      map.jumpTo(aim(c)); // the constructor doesn't take padding
      map.on('render', () => api.onmove());
      map.on('error', e => console.warn(e.error?.message || e));
      await new Promise(r => map.once('style.load', r)); map.addLayer(sheetLayer); if (cell !== c) throw Error('stale'); // a hand-written layer has to be added after the style
    } else { map.resize(); map.getSource('cell').setData(shapes(c)); map.jumpTo(aim(c)); }
    fit(0); await settle(); if (cell !== c) throw Error('stale');
    let lo = 1e9, hi = -1e9; const h = CELL / 2; // read the cell's own height range, then colour the map to match it
    for (let j = 0; j <= 120; j++) for (let i = 0; i <= 120; i++) { const e = map.queryTerrainElevation([c.lon - h + CELL * i / 120, c.lat - h + CELL * j / 120]); if (e !== null) { lo = Math.min(lo, e / RELIEF); hi = Math.max(hi, e / RELIEF); } }
    map.setPaintProperty('colour', 'color-relief-color', ramp(lo, hi)); ground = lo; fit(lo); await settle(); if (cell !== c) throw Error('stale');
    const centre = (map.queryTerrainElevation([c.lon, c.lat]) ?? 0) / RELIEF;
    return { lo, hi, centre };
  }
  const ro = new ResizeObserver(() => { if (map && cell && el.clientWidth) { map.resize(); shift = null; fit(ground); api.onmove(); } }); ro.observe(el);
  const api = { onmove() {}, refit(lo) { if (map && cell) { ground = lo; shift = null; fit(lo); } }, project, half, sheets(l) { sheets = l; map?.triggerRepaint(); }, load, prepare, show(k = 1) { el.style.visibility = 'visible'; el.style.transform = k === 1 ? '' : `scale(${k})`; }, hide() { el.style.visibility = 'hidden'; el.style.transform = ''; cell = null; }, get map() { return map; } };
  return api;
}
