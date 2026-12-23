// The atmosphere above one cell: where the data comes from, and everything worked out from it.
// Air.load(cell)           -> Promise of a forecast from Open-Meteo: three days by the hour, starting yesterday
// Air.sounding(data, hour) -> the profile at that hour on a fine grid (hour may be a fraction while scrubbing)
// Air.parcel(s, kind)      -> path, CAPE, CIN, LCL, LFC and EL. kind: 'surface', 'mixed' or 'unstable'
// Units: hPa, metres above sea level, °C (kelvin where the name ends in K), kg/kg, m/s, J/kg.

const WEATHER = 'https://api.open-meteo.com/v1/forecast', MODEL = 'gfs_global'; // NOAA's GFS: pressure levels on the same 0.25 degree grid that the globe draws

const Air = (() => {
  const LEVELS = [1000, 975, 950, 925, 900, 850, 800, 750, 700, 650, 600, 550, 500, 450, 400, 350, 300, 250, 200, 150, 100, 70]; // up to about 18 km
  const Rd = 287.05, Cp = 1005.7, G = 9.80665, Lv = 2.501e6, EPS = .622, K0 = 273.15, KAP = Rd / Cp;
  const es = T => 6.112 * Math.exp(17.67 * T / (T + 243.5));                       // saturation vapour pressure (Bolton 1980)
  const ratio = (e, p) => EPS * e / Math.max(.1, p - e), rs = (T, p) => ratio(Math.min(es(T), p * .5), p);
  const dewFrom = (T, rh) => { const l = Math.log(Math.max(.5, rh) / 100) + 17.67 * T / (T + 243.5); return 243.5 * l / (17.67 - l); };
  const virt = (TK, r) => TK * (1 + r / EPS) / (1 + r);
  const lclOf = (T, Td, p) => { const a = T + K0, d = Math.min(Td, T) + K0, t = 1 / (1 / (d - 56) + Math.log(a / d) / 800) + 56; return { TK: t, p: p * (t / a) ** (1 / KAP) }; }; // Bolton 1980
  const moist = (TK, p) => { const r = rs(TK - K0, p); return (Rd * TK + Lv * r) / (Cp + Lv * Lv * r * EPS / (Rd * TK * TK)); }; // dT / d ln p along a saturated path
  const thetaE = (T, Td, p) => { const r = rs(Td, p), l = lclOf(T, Td, p), th = (T + K0) * (1000 / p) ** (KAP * (1 - .28 * r)); return th * Math.exp((3.376 / l.TK - .00254) * r * 1000 * (1 + .81 * r)); };
  const mix = (a, b, f) => a + (b - a) * f;

  // ---------- Profile ----------
  // levels: [{p, T, Td, z, u, v}] from the ground up. Values run straight between levels in ln p.
  function build(levels) {
    const top = Math.log(levels[levels.length - 1].p), l0 = Math.log(levels[0].p), n = Math.ceil((l0 - top) / .01), s = { n: n + 1, p: [], T: [], Td: [], z: [], u: [], v: [], r: [], TvK: [], dse: [], mse: [], hs: [], levels };
    for (let i = 0, k = 0; i <= n; i++) {
      const l = l0 + (top - l0) * i / n; while (k < levels.length - 2 && Math.log(levels[k + 1].p) > l) k++;
      const a = levels[k], b = levels[k + 1], f = (l - Math.log(a.p)) / (Math.log(b.p) - Math.log(a.p)), p = Math.exp(l), T = mix(a.T, b.T, f), Td = Math.min(T, mix(a.Td, b.Td, f)), z = mix(a.z, b.z, f), r = rs(Td, p), q = r / (1 + r), rr = rs(T, p);
      s.p.push(p); s.T.push(T); s.Td.push(Td); s.z.push(z); s.u.push(mix(a.u, b.u, f)); s.v.push(mix(a.v, b.v, f)); s.r.push(r); s.TvK.push(virt(T + K0, r));
      const d = Cp * (T + K0) + G * z; s.dse.push(d); s.mse.push(d + Lv * q); s.hs.push(d + Lv * rr / (1 + rr)); // dry, moist and saturated static energy
    }
    return s;
  }
  function sounding(data, hour) {
    const h = data.hourly, n = h.time.length, i = Math.max(0, Math.min(n - 1, Math.floor(hour))), j = Math.min(n - 1, i + 1), f = hour - i, at = k => h[k][i] === null || h[k][j] === null ? NaN : mix(h[k][i], h[k][j], f);
    const wind = (x, t) => { const V = m => { const s = h['wind_speed_' + x][m], d = h['wind_direction_' + x][m] * Math.PI / 180; return [-s * Math.sin(d), -s * Math.cos(d)]; }, a = V(i), b = V(j); return mix(a[t], b[t], f); };
    const all = LEVELS.map(p => { const T = at(`temperature_${p}hPa`); return { p, T, Td: dewFrom(T, at(`relative_humidity_${p}hPa`)), z: at(`geopotential_height_${p}hPa`), u: wind(p + 'hPa', 0), v: wind(p + 'hPa', 1) }; }).filter(l => isFinite(l.T + l.Td + l.z));
    const ps = at('surface_pressure'), over = all.filter(l => l.p < ps - 2); // levels below the ground are not real air
    const k = Math.max(1, all.findIndex(l => l.p < ps)), a = all[k - 1], b = all[k], g = Math.log(ps / a.p) / Math.log(b.p / a.p), z = mix(a.z, b.z, g); // height of the model's own ground
    return build([{ p: ps, T: at('temperature_2m'), Td: at('dew_point_2m'), z, u: wind('10m', 0), v: wind('10m', 1) }, ...over]);
  }

  // ---------- Parcel ----------
  function parcel(s, kind = 'surface') {
    let i0 = 0, T0 = s.T[0], Td0 = s.Td[0];
    if (kind === 'mixed') { let th = 0, r = 0, m = 0; for (let i = 0; s.p[i] >= s.p[0] - 100; i++) { const w = s.p[i]; th += w * (s.T[i] + K0) * (1000 / s.p[i]) ** KAP; r += w * s.r[i]; m += w; } T0 = th / m * (s.p[0] / 1000) ** KAP - K0; const e = Math.log(r / m * s.p[0] / (EPS + r / m) / 6.112); Td0 = Math.min(T0, 243.5 * e / (17.67 - e)); } // lowest 100 hPa, weighted by mass
    if (kind === 'unstable') { let best = -1; for (let i = 0; s.p[i] >= s.p[0] - 300; i++) { const e = thetaE(s.T[i], s.Td[i], s.p[i]); if (e > best) { best = e; i0 = i; } } T0 = s.T[i0]; Td0 = s.Td[i0]; } // highest theta-e in the lowest 300 hPa
    const p0 = s.p[i0], r0 = rs(Td0, p0), l = lclOf(T0, Td0, p0), path = [], b = []; let TK = l.TK, lp = Math.log(l.p);
    for (let i = i0; i < s.n; i++) {
      let t, r; if (s.p[i] >= l.p) { t = (T0 + K0) * (s.p[i] / p0) ** KAP; r = r0; }
      else { const x = Math.log(s.p[i]), d = x - lp, a = moist(TK, Math.exp(lp)), q = moist(TK + a * d / 2, Math.exp(lp + d / 2)), c = moist(TK + q * d / 2, Math.exp(lp + d / 2)), e = moist(TK + c * d, s.p[i]); TK += d * (a + 2 * q + 2 * c + e) / 6; lp = x; t = TK; r = rs(TK - K0, s.p[i]); }
      path.push(t - K0); b.push(virt(t, r) - s.TvK[i]); // buoyancy uses virtual temperature
    }
    const zAt = p => { let i = 0; while (i < s.n - 2 && s.p[i + 1] > p) i++; return mix(s.z[i], s.z[i + 1], Math.log(p / s.p[i]) / Math.log(s.p[i + 1] / s.p[i])); };
    const out = { i0, T0, Td0, path, b, lcl: { p: l.p, z: zAt(l.p) }, lfc: null, el: null, cape: 0, cin: 0, h: Cp * (T0 + K0) + G * s.z[i0] + Lv * r0 / (1 + r0) };
    // First crossing to warm above cloud base is the LFC. The last crossing back to cold is the EL.
    const cross = i => { const f = b[i] / (b[i] - b[i + 1]), p = Math.exp(mix(Math.log(s.p[i0 + i]), Math.log(s.p[i0 + i + 1]), f)); return { p, z: mix(s.z[i0 + i], s.z[i0 + i + 1], f) }; };
    let kf = -1, kl = -1; for (let i = 0; i < b.length; i++) if (s.p[i0 + i] <= l.p && b[i] > 0) { if (kf < 0) kf = i; kl = i; }
    if (kf >= 0) {
      out.lfc = kf && b[kf - 1] <= 0 ? cross(kf - 1) : { ...out.lcl }; if (out.lfc.p > l.p) out.lfc = { ...out.lcl }; out.el = kl < b.length - 1 ? cross(kl) : { p: s.p[s.n - 1], z: s.z[s.n - 1] };
      for (let i = 0; i < b.length - 1; i++) {
        const w = Rd * Math.log(s.p[i0 + i] / s.p[i0 + i + 1]), x = b[i], y = b[i + 1], pos = x > 0 && y > 0 ? (x + y) / 2 : x > 0 || y > 0 ? Math.max(x, y) ** 2 / (2 * Math.abs(x - y)) : 0, neg = (x + y) / 2 - pos, mid = Math.sqrt(s.p[i0 + i] * s.p[i0 + i + 1]);
        if (mid < out.lfc.p) out.cape += w * pos; else out.cin += w * (pos + neg); // like MetPy, warm patches below the LFC count against the lid
      }
      out.cin = Math.min(0, out.cin);
    }
    return out;
  }

  // ---------- Forecast ----------
  async function fetchForecast(cell) {
    const vars = [...LEVELS.flatMap(p => ['temperature', 'relative_humidity', 'geopotential_height', 'wind_speed', 'wind_direction'].map(v => `${v}_${p}hPa`)), 'temperature_2m', 'dew_point_2m', 'surface_pressure', 'wind_speed_10m', 'wind_direction_10m'];
    // elevation=nan keeps the model's own average height instead of adjusting to a finer map
    const q = new URLSearchParams({ latitude: cell.lat, longitude: cell.lon, hourly: vars.join(','), models: MODEL, wind_speed_unit: 'ms', timezone: 'auto', past_days: 1, forecast_days: 2, elevation: 'nan', cell_selection: 'nearest' });
    let r, d; try { r = await fetch(`${WEATHER}?${q}`, { signal: AbortSignal.timeout(20000) }); d = await r.json(); } catch { throw Error('The forecast didn’t load. Check your connection and try again'); }
    if (/limit/i.test(d.reason)) throw Error('Open-Meteo’s free limit is used up on your connection. Try again later');
    if (!r.ok || d.error) throw Error('The forecast didn’t load. Try again in a moment'); return d;
  }
  const cache = new Map(), FRESH = 30 * 60 * 1000; // ask again after half an hour
  function load(cell) { const k = cell.lat + ',' + cell.lon, old = cache.get(k); if (old && Date.now() - old.t < FRESH) return old.job; const job = fetchForecast(cell); cache.set(k, { t: Date.now(), job }); job.catch(() => cache.delete(k)); return job; }
  const clock = data => data.hourly.time.map(t => Date.parse(t + 'Z') - data.utc_offset_seconds * 1000); // the place's local times, as real moments
  return { LEVELS, load, clock, sounding, build, parcel, dewFrom };
})();
if (typeof module !== 'undefined') module.exports = Air;
