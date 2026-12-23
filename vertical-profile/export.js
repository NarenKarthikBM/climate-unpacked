// Turns the open cell's data into CSV files. Only real data levels are written, never the smooth line between them.
// Export.levels(data, hours, kind, place) -> one row per level per hour
// Export.indices(data, place)             -> one row per hour, with CAPE, CIN, LCL, LFC and EL for all three parcels
// Export.save(name, text)                 -> downloads the file
const Export = (() => {
  const KIND = { surface: 'surface-based (SB)', mixed: 'mixed-layer (ML), lowest 100 hPa', unstable: 'most unstable (MU), lowest 300 hPa' };
  const f = (v, d) => v === null || v === undefined || !isFinite(v) ? '' : (+v.toFixed(d)).toString();
  const about = (data, place, more) => [`Grid cell ${place}, 0.25 degree grid`, 'Weather: NOAA GFS forecast, by Open-Meteo.com (CC BY 4.0). A model forecast, not a measurement', 'Worked out here from that forecast: dew point above 2 m, mixing ratio, potential temperature, static energies, parcel, CAPE, CIN and levels', `Times: local, ${data.timezone} (${data.timezone_abbreviation})`, ...more].map(t => '# ' + t).join('\n') + '\n';
  const at = (s, a, p) => { let i = 0; while (i < s.n - 2 && s.p[i + 1] > p) i++; const k = Math.log(p / s.p[i]) / Math.log(s.p[i + 1] / s.p[i]); return a(i) + (a(i + 1) - a(i)) * Math.max(0, Math.min(1, k)); };
  function levels(data, hours, kind, place) {
    const rows = [];
    for (const h of hours) {
      const s = Air.sounding(data, h), q = Air.parcel(s, kind);
      s.levels.forEach((l, i) => {
        const es = T => 6.112 * Math.exp(17.67 * T / (T + 243.5)), spd = Math.hypot(l.u, l.v), dir = (Math.atan2(-l.u, -l.v) * 180 / Math.PI + 360) % 360, r = at(s, k => s.r[k], l.p);
        rows.push([data.hourly.time[h], i ? l.p : 'surface', f(l.p, 1), f(l.z, 0), f(l.T, 1), f(l.Td, 1), f(100 * es(l.Td) / es(l.T), 0), f(spd, 1), spd < .05 ? '' : f(dir, 0), f(r * 1000, 2), f((l.T + 273.15) * (1000 / l.p) ** .2854, 1),
          f(at(s, k => s.dse[k], l.p) / 1000, 2), f(at(s, k => s.mse[k], l.p) / 1000, 2), f(at(s, k => s.hs[k], l.p) / 1000, 2), l.p <= s.p[q.i0] + .01 ? f(at(s, k => q.path[Math.max(0, k - q.i0)], l.p), 1) : ''].join(','));
      });
    }
    return about(data, place, [`Parcel: ${KIND[kind]}`, 'Surface row: 2 m temperature and dew point, 10 m wind, height of the model ground']) + 'time,level,pressure_hPa,height_m,temperature_C,dew_point_C,relative_humidity_pct,wind_speed_ms,wind_from_deg,mixing_ratio_g_per_kg,potential_temperature_K,dse_kJ_per_kg,mse_kJ_per_kg,saturated_mse_kJ_per_kg,parcel_temperature_C\n' + rows.join('\n') + '\n';
  }
  function indices(data, place) {
    const K = [['sb', 'surface'], ['ml', 'mixed'], ['mu', 'unstable']], rows = data.hourly.time.map((t, h) => { const s = Air.sounding(data, h); return [t, f(s.p[0], 1), f(s.T[0], 1), f(s.Td[0], 1), ...K.flatMap(([, k]) => { const q = Air.parcel(s, k); return [f(q.cape, 0), q.lfc ? f(q.cin, 0) : '', f(q.lcl.z, 0), f(q.lfc?.z, 0), f(q.el?.z, 0)]; })].join(','); });
    return about(data, place, ['sb = surface-based, ml = mixed-layer (lowest 100 hPa), mu = most unstable (lowest 300 hPa)', 'Heights are metres above sea level. CIN, LFC and EL are blank when the parcel never becomes buoyant']) + 'time,surface_pressure_hPa,temperature_2m_C,dew_point_2m_C,' + K.flatMap(([k]) => ['cape_J_per_kg', 'cin_J_per_kg', 'lcl_m', 'lfc_m', 'el_m'].map(v => k + '_' + v)).join(',') + '\n' + rows.join('\n') + '\n';
  }
  function save(filename, text) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  return { levels, indices, save };
})();
