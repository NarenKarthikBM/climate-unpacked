// The upright profile that stands on the cell's centre, drawn over the 3D scene with the same camera.
// createColumn(canvas, view) returns { range(list), draw(s, q, {mode, grow, centre}), clear() }
// s is a sounding and q a parcel, both from air.js. mode: 'temp' (skewed temperature) or 'energy' (static energy).
function createColumn(cv, view) {
  const c = cv.getContext('2d'), TOPZ = 18000, L = -12, R = 8.4, WIND = 10.4, SKEW = 5.5; // chart edges in km from the centre, wind column, °C per km of tilt
  const WHITE = '#ffffff', ICE = '#86d6ee', SAND = '#f5cf83', HOT = '#ff8062', SOFT = '#b9d6de', BACK = '#041a23';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), km = z => (z / 1000).toFixed(1) + ' km';
  let W = 1, H = 1, dpr = 1, ax = { temp: [-20, 40], energy: [300, 400] }, F = '14px Barlow, system-ui, sans-serif';
  const size = () => { const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (w !== W || h !== H || d !== dpr || cv.width !== Math.round(w * d)) { W = w; H = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); } };

  // One set of axes for the whole period, so nothing jumps while scrubbing
  function range(list) {
    let a = 1e9, b = -1e9, e = 1e9, f = -1e9;
    for (const [s, q] of list) for (let i = 0; i < s.n; i += 6) {
      if (s.z[i] > TOPZ) break; const k = SKEW * (s.z[i] - s.z[0]) / 1000, t = [s.T[i] + k]; if (i >= q.i0) t.push(q.path[i - q.i0] + k); a = Math.min(a, ...t); b = Math.max(b, ...t); e = Math.min(e, s.dse[i] / 1000); if (s.z[i] < Math.max(12000, (q.el?.z ?? 0) + 1500)) f = Math.max(f, s.mse[i] / 1000, q.h / 1000, s.z[i] - s.z[0] > 1500 ? s.hs[i] / 1000 : 0); // the stratosphere may run off the side
    }
    ax = { temp: [Math.min(a - 14, b - 48), b + 4], energy: [Math.floor(e - 2), Math.ceil(f + 6)] };
  }

  function draw(s, q, { mode = 'temp', grow = 1, centre = s.z[0] } = {}) {
    size(); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); if (grow <= 0) return;
    const z0 = s.z[0], b = view.map.getBearing() * Math.PI / 180, up = z => z0 + (z - z0) * grow, at = (d, z) => view.project(d * Math.cos(b), -d * Math.sin(b), up(z)); // the sheet always faces the camera
    const [lo, hi] = ax[mode], dOf = v => L + (v - lo) / (hi - lo) * (R - L), tx = (T, z) => dOf(T + SKEW * (z - z0) / 1000), X = mode === 'temp' ? tx : v => dOf(v / 1000);
    const line = (pts, col, w = 2.6, dash = []) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.setLineDash(dash); c.strokeStyle = col; c.lineWidth = w; c.lineJoin = c.lineCap = 'round'; c.stroke(); c.setLineDash([]); };
    const fill = (pts, col) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.closePath(); c.fillStyle = col; c.fill(); };
    const text = (t, p, col = WHITE, al = 'left', dx = 0, dy = 0, bold = 1) => { c.font = (bold ? '600 ' : '500 ') + F; c.textAlign = al; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = 'rgba(4,26,35,.9)'; c.lineWidth = 4; c.strokeText(t, p.x + dx, p.y + dy); c.fillStyle = col; c.fillText(t, p.x + dx, p.y + dy); };
    const tickStep = () => { const w = (at(R, z0).x - at(L, z0).x) / (hi - lo); return [5, 10, 20, 50].find(g => g * w > 38) || 100; };
    const end = s.z.findIndex(z => z > TOPZ), n = end < 0 ? s.n : end, top = Math.min(TOPZ, s.z[n - 1]);

    // The edges of the grid cell, extended upwards: this is the model's column of air
    const [e, f] = view.half(), cs = [[-e, f], [e, f], [e, -f], [-e, -f]], C = (k, z) => view.project(cs[k][0], cs[k][1], up(z));
    for (let k = 0; k < 4; k++) line([C(k, z0), C(k, TOPZ)], 'rgba(234,246,248,.32)', 1); line([0, 1, 2, 3, 0].map(k => C(k, TOPZ)), 'rgba(234,246,248,.32)', 1);
    line([view.project(0, 0, centre), at(0, z0)], 'rgba(255,128,98,.9)', 2, [3, 4]); // ties the chart to the real ground at the cell's centre

    // Backing sheet, heights and value lines
    fill([at(L, z0), at(R, z0), at(R, TOPZ), at(L, TOPZ)], 'rgba(4,26,35,.66)');
    for (let z = Math.ceil((z0 + 900) / 3000) * 3000; z < TOPZ; z += 3000) { line([at(L, z), at(R, z)], 'rgba(185,214,222,.2)', 1); text(z / 1000 + ' km', at(L, z), SOFT, 'right', -5, 0, 0); }
    c.save(); c.beginPath(); [at(L, z0), at(R, z0), at(R, TOPZ), at(L, TOPZ)].forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.clip();
    const marks = [], tops = []; // value labels down the right edge and along the top
    if (mode === 'temp') { const g = Math.max(10, tickStep()); for (let T = -120; T <= 50; T += g) { const zl = z0 + (lo - T) / SKEW * 1000, zr = z0 + (hi - T) / SKEW * 1000, a = Math.max(z0, zl), d = Math.min(TOPZ, zr); if (d <= a) continue; line([at(tx(T, a), a), at(tx(T, d), d)], T === 0 ? 'rgba(134,214,238,.75)' : 'rgba(185,214,222,.36)', 1); if (zr < TOPZ - 1100 && zr > z0 + 700) marks.push([(T < 0 ? '−' : '') + Math.abs(T) + '°', at(R, zr)]); if (zr >= TOPZ && zl < TOPZ) tops.push([(T < 0 ? '−' : '') + Math.abs(T) + '°', at(tx(T, TOPZ), TOPZ)]); } }
    else { const g = tickStep(); for (let v = Math.ceil(lo / g) * g; v < hi; v += g) { line([at(dOf(v), z0), at(dOf(v), TOPZ)], 'rgba(185,214,222,.3)', 1); tops.push([String(v), at(dOf(v), TOPZ)]); } }

    // Shading: warm where the parcel is lighter than the air around it, cold where it is heavier
    const env = [], dew = [], par = [], dry = [], wet = [], sat = []; for (let i = 0; i < n; i += 2) { const z = s.z[i]; if (mode === 'temp') { env.push(at(tx(s.T[i], z), z)); dew.push(at(Math.max(L - 2, tx(s.Td[i], z)), z)); if (i >= q.i0 && z < (q.el ? q.el.z + 1500 : q.lcl.z + 5000)) par.push([at(tx(q.path[i - q.i0], z), z), i]); } else { dry.push(at(X(s.dse[i]), z)); wet.push(at(X(s.mse[i]), z)); sat.push(at(X(s.hs[i]), z)); } }
    const band = (z1, z2, col, warm) => { if (z2 <= z1) return; const a = [], d = []; for (let i = q.i0; i < n; i++) { const z = s.z[i]; if (z < z1 || z > z2) continue; const dv = q.b[i - q.i0]; if (warm ? dv < 0 : dv > 0) { if (a.length > 1) fill([...a, ...d.reverse()], col); a.length = d.length = 0; continue; } a.push(mode === 'temp' ? at(tx(q.path[i - q.i0], z), z) : at(X(q.h), z)); d.push(mode === 'temp' ? at(tx(s.T[i], z), z) : at(Math.min(R + 1, X(s.hs[i])), z)); } if (a.length > 1) fill([...a, ...d.reverse()], col); };
    if (q.lfc) { band(q.lfc.z, q.el.z, 'rgba(255,128,98,.5)', true); band(s.z[q.i0], q.lfc.z, 'rgba(134,214,238,.4)', false); }
    if (mode === 'temp') { line(dew, ICE); line(env, WHITE); line(par.map(p => p[0]), HOT, 2.6, [7, 5]); }
    else { line(dry, WHITE); line(sat, SAND); line(wet, ICE); line([at(X(q.h), s.z[q.i0]), at(X(q.h), q.el ? Math.min(TOPZ, q.el.z + 700) : Math.min(TOPZ, q.lcl.z + 2500))], HOT, 2.6, [7, 5]); }
    // A dot at every level where the data has a value. The lines between them are only drawn straight.
    const dot = (p, col) => { c.beginPath(); c.arc(p.x, p.y, 3.6, 0, 7); c.fillStyle = col; c.strokeStyle = BACK; c.lineWidth = 1.6; c.fill(); c.stroke(); };
    for (const l of s.levels) {
      if (l.z > TOPZ) break; if (mode === 'temp') { dot(at(tx(l.Td, l.z), l.z), ICE); dot(at(tx(l.T, l.z), l.z), WHITE); continue; }
      let i = 0; while (i < s.n - 2 && s.p[i + 1] > l.p) i++; const k = clamp(Math.log(l.p / s.p[i]) / Math.log(s.p[i + 1] / s.p[i]), 0, 1), v = a => a[i] + (a[i + 1] - a[i]) * k; dot(at(X(v(s.dse)), l.z), WHITE); dot(at(X(v(s.hs)), l.z), SAND); dot(at(X(v(s.mse)), l.z), ICE);
    }
    c.restore();
    for (const [t, p] of marks) text(t, p, SOFT, 'right', -5, 0, 0);

    // Names beside the curves
    const idx = z => { let i = 0; while (i < n - 1 && s.z[i] < z) i++; return i; }, span = top - z0, put = (t, v, z, col, right) => text(t, at(clamp(v, L + .3, R - .3), z), col, right ? 'left' : 'right', right ? 8 : -8);
    if (grow > .98) {
      if (mode === 'temp') {
        const a = z0 + span * .24, i = idx(a); put('Td', tx(s.Td[i], a), a, ICE, tx(s.Td[i], a) < L + 5);
        const g = z0 + span * .8, j = idx(g); put('T', tx(s.T[j], g), g, WHITE, true);
        const m = q.el ? (q.lfc.z + q.el.z) / 2 : q.lcl.z + 2500, k = Math.max(q.i0, idx(m)), v = tx(q.path[k - q.i0], m), rt = q.path[k - q.i0] >= s.T[k]; if (v > L && v < R) put('Parcel', v, m, HOT, rt && v < R - 4);
      } else {
        const a = z0 + span * .62, i = idx(a); put('Dry', X(s.dse[i]), a, WHITE, false); const g = z0 + span * .3, j = idx(g); put('Moist', X(s.mse[j]), g, ICE, false); put('Saturated', X(s.hs[j]), g, SAND, X(s.hs[j]) < R - 6);
      }
    }
    const x0 = at(L, TOPZ).x, x1 = at(R, TOPZ).x; for (const [t, p] of tops) if (p.x > x0 + 8 && p.x < x1 - 8) { line([p, { x: p.x, y: p.y - 5 }], SOFT, 1.2); text(t, p, SOFT, 'center', 0, -14, 0); }
    text(mode === 'temp' ? 'Temperature, °C' : 'Static energy, kJ/kg', at((L + R) / 2, TOPZ), WHITE, 'center', 0, -33);

    // Cloud base, free convection and storm top
    const lv = (z, t, col, below, dx = 6) => { line([at(L, z), at(R, z)], col, 1.6); if (grow > .98) text(t + ' ' + km(z), at(L, z), col, 'left', dx, below ? 10 : -10); }, gap = (a, b) => Math.abs(at(L, a).y - at(L, b).y);
    if (q.lfc && gap(q.lfc.z, q.lcl.z) < 3) lv(q.lcl.z, 'LCL and LFC', WHITE, false); else { const low = gap(q.lcl.z, z0) < 22; lv(q.lcl.z, 'LCL', WHITE, !low); if (q.lfc) lv(q.lfc.z, 'LFC', SAND, false, low && gap(q.lfc.z, q.lcl.z) < 18 ? 96 : 6); } // a low cloud base is named above its line, clear of the ground's name
    if (q.el && q.el.z < TOPZ) lv(q.el.z, 'EL', HOT, false);
    if (grow > .98) text('Model ground ' + km(z0), at(L, z0), SOFT, 'left', 0, 14, 0);

    // Wind barbs in knots, north upwards
    for (const l of s.levels) {
      if (l.z > TOPZ - 200) break; const p = at(WIND, l.z), kt = Math.round(Math.hypot(l.u, l.v) * 1.944 / 5) * 5; c.strokeStyle = c.fillStyle = WHITE; c.lineWidth = 1.5; c.lineCap = 'round'; c.lineJoin = 'miter';
      if (l !== s.levels[0] && Math.abs(p.y - (draw.y ?? 1e9)) < 17) continue; draw.y = p.y;
      if (kt < 5) { c.beginPath(); c.arc(p.x, p.y, 3, 0, 7); c.stroke(); continue; }
      const w = Math.hypot(l.u, l.v), ux = -l.u / w, uy = l.v / w, S = 21, px = -uy * (l.north === false ? -1 : 1), py = ux * (l.north === false ? -1 : 1); // staff points to where the wind comes from
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + ux * S, p.y + uy * S); c.stroke(); let k = kt, o = S; const J = (o, m) => [p.x + ux * (o + 2.5) + px * m, p.y + uy * (o + 2.5) + py * m];
      while (k >= 50) { c.beginPath(); c.moveTo(p.x + ux * o, p.y + uy * o); c.lineTo(...J(o - 2.5, 9)); c.lineTo(p.x + ux * (o - 5), p.y + uy * (o - 5)); c.fill(); o -= 6.5; k -= 50; }
      if (kt < 10) o -= 3.5; while (k >= 10) { c.beginPath(); c.moveTo(p.x + ux * o, p.y + uy * o); c.lineTo(...J(o, 9)); c.stroke(); o -= 3.6; k -= 10; } if (k >= 5) { c.beginPath(); c.moveTo(p.x + ux * o, p.y + uy * o); c.lineTo(...J(o, 5)); c.stroke(); }
    }
    draw.y = undefined; if (grow > .98) text('Wind, kt', at(WIND, TOPZ), SOFT, 'center', 6, 9, 0);
  }
  // The same levels as see-through sheets across the cell, for the 3D scene
  const sheets = (s, q) => [{ h: s.z[0], rgb: [1, 1, 1], a: .24 }, { h: q.lcl.z, rgb: [.92, .97, .98], a: .13 }, ...(q.lfc && q.lfc.z - q.lcl.z > 60 ? [{ h: q.lfc.z, rgb: [.96, .81, .51], a: .09 }] : []), ...(q.el && q.el.z < TOPZ ? [{ h: q.el.z, rgb: [1, .5, .38], a: .11 }] : [])];
  return { range, draw, sheets, clear() { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); } };
}
