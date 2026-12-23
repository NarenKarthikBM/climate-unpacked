// The page around the globe: what the panel says, the dive into a cell, and the controls over its profile.
const PLACES = [{ name: 'Khumbu', lat: 27.75, lon: 86.75 }, { name: 'Innsbruck', lat: 47.25, lon: 11.5 }]; // shortcuts under the globe. The first one is where the pin starts
const $ = i => document.getElementById(i), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const place = c => `${Math.abs(c.lat).toFixed(2)}° ${c.lat < 0 ? 'S' : 'N'}, ${Math.abs(c.lon).toFixed(2)}° ${c.lon < 0 ? 'W' : 'E'}`;
const step = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, out = v => 1 - (1 - v) ** 3;
const wait = ms => new Promise(r => setTimeout(r, ms)), m = v => Math.round(v).toLocaleString('en');
const globe = createGlobe($('stage'), $('gl'), $('ov'), { lat: 24, lon: 84, zoom: 1, pin: { lat: PLACES[0].lat, lon: PLACES[0].lon } });
const wind = createWind($('wind')), view = createCellView($('cell'), () => { const W = innerWidth, H = innerHeight, b = $('bar').getBoundingClientRect(); return W > 860 ? { l: 400, t: 74, r: W - 20, b: H - 20 } : { l: 30, t: 84, r: W - 6, b: H - Math.max(210, $('read').offsetHeight) - 26 }; }), column = createColumn($('air'), view);
let mode = 'globe', from = null, loading = 'Loading the map', notice = '', shown = '';

// ---- What the panel says on the globe
function tell() {
  if (mode !== 'globe') return; const c = globe.cellAt(globe.state().pin.lat, globe.state().pin.lon), n = globe.gridStep();
  const t = loading || notice || (c.land === false ? 'Ocean cell. Choose one on land to open it' : (n === 1 ? '0.25° grid. ' : `0.25° grid, every ${n}th line shown. `) + 'Double-tap a cell to dive in'), k = place(c) + t + c.land;
  if (k === shown) return; shown = k; $('pos').textContent = place(c); $('msg').textContent = t; $('open').hidden = c.land !== true;
}
globe.onpick = () => { notice = ''; tell(); }; globe.onzoom = tell; globe.onload = t => { loading = t; tell(); if (!t) setTimeout(() => view.load().catch(() => {}), 600); };
globe.onopen = c => c.land && enter(c); tell();

// ---- The profile over the open cell
let data = null, info = null, cur = 0, playing = false, grow = 0, sKey = '', S = null, Q = null;
const fmtTime = t => { const d = new Date(t); return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + t.slice(11, 16); };
function show(force) {
  if (!data || !view.map) return; const key = [cur.toFixed(3), $('kind').value].join();
  if (key !== sKey) { sKey = key; S = Air.sounding(data, cur); Q = Air.parcel(S, $('kind').value); view.sheets(grow > .98 ? column.sheets(S, Q) : []); const z = p => p ? (p.z / 1000).toFixed(1) : '–';
    $('stats').innerHTML = [[Math.round(Q.cape).toLocaleString('en'), 'CAPE<br>J/kg'], [Q.lfc ? String(Math.round(Q.cin)).replace('-', '−') : '–', 'CIN<br>J/kg'], [z(Q.lcl), 'LCL<br>km'], [z(Q.lfc), 'LFC<br>km'], [z(Q.el), 'EL<br>km']].map(([v, t]) => `<div><b>${v}</b>${t}</div>`).join('');
    const i = Math.round(cur), t = fmtTime(data.hourly.time[i]); if ($('when')) $('when').textContent = t; $('hour').setAttribute('aria-valuetext', t); }
  column.draw(S, Q, { mode: pickMode(), grow, centre: info.centre });
}
const pickMode = () => $('mEn').checked ? 'energy' : 'temp';
const axes = () => { const l = []; for (let h = 0; h < data.hourly.time.length; h += 3) { const s = Air.sounding(data, h); l.push([s, Air.parcel(s, $('kind').value)]); } column.range(l); };
view.onmove = () => mode === 'inside' && grow > 0 && show();
let tick = 0; const loop = t => { const d = Math.min(.1, (t - tick) / 1000); tick = t; if (mode !== 'inside' || !data) return requestAnimationFrame(loop);
  const max = data.hourly.time.length - 1; if (playing) { cur += d * 5; if (cur >= max) cur = 0; $('hour').value = Math.round(cur); show(); } else { const g = +$('hour').value; if (Math.abs(g - cur) > .001) { cur = still || Math.abs(g - cur) < .01 ? g : cur + (g - cur) * (1 - Math.exp(-d * 16)); show(); } } requestAnimationFrame(loop); }; requestAnimationFrame(loop);
const run = v => { playing = v; $('run').textContent = v ? 'Pause' : 'Play'; }; $('run').onclick = () => run(!playing); $('hour').addEventListener('input', () => run(false));
const files = v => { $('files').hidden = !v; $('export').setAttribute('aria-expanded', v); if (v) $('saved').textContent = 'Saves a CSV file'; };
$('export').onclick = () => files($('files').hidden);
$('files').onclick = e => {
  const b = e.target.closest('button'); if (!b || !data) return; run(false); const h = Math.round(cur), N = data.hourly.time, k = $('kind').value, c = { lat: data.latitude, lon: data.longitude }, tag = `${Math.abs(c.lat).toFixed(2)}${c.lat < 0 ? 'S' : 'N'}_${Math.abs(c.lon).toFixed(2)}${c.lon < 0 ? 'W' : 'E'}`, all = `${N[0].slice(0, 10)}_${N.length}h`;
  const [name, text] = { now: () => [`profile_${tag}_${N[h].replace('T', '_').replace(':', '')}.csv`, Export.levels(data, [h], k, place(c))], all: () => [`profiles_${tag}_${all}.csv`, Export.levels(data, N.map((_, i) => i), k, place(c))], idx: () => [`cape_${tag}_${all}.csv`, Export.indices(data, place(c))] }[b.dataset.f]();
  Export.save(name, text); $('saved').textContent = 'Downloading ' + name;
};
$('kind').onchange = () => { axes(); sKey = ''; show(); }; for (const i of ['mTemp', 'mEn']) $(i).onchange = () => show();

// ---- One animation: calls draw(progress, seconds since last frame) until it is done
const play = (ms, draw) => new Promise(done => { const t0 = performance.now(); let p = t0; const f = t => { const k = Math.max(0, Math.min(1, (t - t0) / ms)); draw(k, Math.max(0, t - p) / 1000); p = t; k < 1 ? requestAnimationFrame(f) : done(); }; requestAnimationFrame(f); });

async function enter(c) {
  if (mode !== 'globe') return; mode = 'dive'; from = globe.state(); document.body.classList.add('busy'); $('ov').style.opacity = 0;
  let bad = null; info = null; data = null; grow = 0; sKey = ''; run(false); const job = Promise.all([view.prepare(c), Air.load(c)]).then(([i, d]) => { info = i; data = d; }).catch(e => bad = e);
  const z0 = from.zoom, z1 = Math.max(z0, z0 * 220 / globe.cellPixels()), dl = ((c.lon - from.lon + 540) % 360) - 180, fast = still;
  if (!fast) await play(1900, (k, dt) => { // turn to face the cell, then fall towards it
    const a = out(Math.min(1, k / .6)); globe.setView(from.lat + (c.lat - from.lat) * a, from.lon + dl * a, z0 * (z1 / z0) ** (k ** 1.9));
    wind.draw(dt, { speed: .35 + 1.5 * k * k, wind: step(.04, .3, k), cloud: step(.5, .92, k), white: step(.78, 1, k), y: .47 });
  });
  while (!data && !bad) await play(200, (k, dt) => wind.draw(dt, { speed: 1.7, wind: fast ? 0 : 1, cloud: fast ? 0 : 1, white: 1, y: .47 })); // stay in cloud until the terrain is ready
  if (bad) { mode = 'inside'; await leave(true); notice = bad.message === 'stale' ? '' : bad.message; console.warn(bad); shown = ''; tell(); return; }
  view.show(.8); mode = 'inside'; document.body.classList.add('inside'); $('onGlobe').hidden = true; $('inCell').hidden = false;
  $('msg').hidden = true; $('pos').innerHTML = `<span>${place(c)}</span><span id="when"></span>`;
  const now = Date.now(), hrs = Air.clock(data); $('hour').max = hrs.length - 1; cur = hrs.reduce((a, t, i) => Math.abs(t - now) < Math.abs(hrs[a] - now) ? i : a, 0); $('hour').value = cur;
  $('src').innerHTML = `Local time, ${data.timezone_abbreviation}. NOAA GFS forecast, <a href="https://open-meteo.com/">weather data by Open-Meteo.com</a>. Real ground ${m(info.lo)} to ${m(info.hi)} m, from <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain Tiles</a>. Heights stretched ${RELIEF}×. Dots mark the data levels.`; axes(); show(); view.refit(info.lo);
  if (fast) await play(300, (k, dt) => { view.show(1); wind.draw(dt, { speed: 0, wind: 0, cloud: 0, white: 1 - k }); });
  else await play(1300, (k, dt) => { view.show(.8 + .2 * out(k)); wind.draw(dt, { speed: 1.7 * (1 - k) ** 1.5 + .12, wind: 1 - step(0, .6, k), cloud: 1 - step(.25, 1, k), white: 1 - step(0, .55, k), y: .47 }); });
  view.show(1); wind.clear(); document.body.classList.remove('busy'); await play(still ? 1 : 900, k => { grow = out(k); show(); }); grow = 1; sKey = ''; show(); $('back').focus({ preventScroll: true });
}
async function leave(quick) {
  if (mode !== 'inside') return; mode = 'leave'; run(false); files(false); grow = 0; column.clear(); view.sheets([]); document.body.classList.add('busy'); const now = globe.state(), fast = quick || still;
  if (!quick) await play(fast ? 200 : 450, (k, dt) => { if (!fast) view.show(1 - .12 * k * k); wind.draw(dt, { speed: fast ? 0 : -.9, wind: fast ? 0 : k, cloud: fast ? 0 : k, white: step(.2, 1, k), y: .47 }); });
  view.hide(); document.body.classList.remove('inside'); $('onGlobe').hidden = false; $('inCell').hidden = true; $('msg').hidden = false; data = null;
  const end = from || { ...now, zoom: 1 }, z = now.zoom, dl = ((end.lon - now.lon + 540) % 360) - 180;
  await play(fast ? 200 : 1100, (k, dt) => { const a = fast ? 1 : out(k); globe.setView(now.lat + (end.lat - now.lat) * a, now.lon + dl * a, z * (end.zoom / z) ** a); wind.draw(dt, { speed: fast ? 0 : -.9 * (1 - k), wind: fast ? 0 : 1 - step(0, .7, k), cloud: fast ? 0 : 1 - step(0, .8, k), white: 1 - step(0, .5, k), y: .47 }); });
  wind.clear(); $('ov').style.opacity = 1; mode = 'globe'; shown = ''; tell(); document.body.classList.remove('busy');
}

const here = () => { const p = globe.state().pin; return globe.cellAt(p.lat, p.lon); };
$('open').onclick = () => { const c = here(); if (c.land) enter(c); }; $('back').onclick = () => leave(); addEventListener('keydown', e => e.key === 'Escape' && leave());
$('places').innerHTML = PLACES.map((p, i) => `<button data-i="${i}">${p.name}</button>`).join('');
$('places').onclick = e => { const b = e.target.closest('button'); if (!b || mode !== 'globe') return; const { lat, lon } = PLACES[b.dataset.i]; globe.setPin(lat, lon); globe.flyTo(lat, lon, 12); };
$('in').onclick = () => globe.zoomBy(2); $('out').onclick = () => globe.zoomBy(.5);
$('home').onclick = () => { const s = globe.state(); globe.flyTo(s.pin.lat, s.pin.lon, Math.max(s.zoom, 12)); };
