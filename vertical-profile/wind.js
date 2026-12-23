// The dive: wind streaks and cloud rushing past the camera.
// createWind(canvas) returns { draw(dt, {speed, wind, cloud, white, y}), clear() }. Every amount runs from 0 to 1.
// speed: how fast the air comes at you. y: height of the vanishing point, as a share of the canvas.
function createWind(cv) {
  const c = cv.getContext('2d'), rnd = (a, b) => a + Math.random() * (b - a), ss = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
  let W = 1, H = 1, dpr = 1, time = 0;
  const ro = new ResizeObserver(() => { W = cv.clientWidth; H = cv.clientHeight; dpr = Math.min(1.5, devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }); ro.observe(cv);

  // Three soft cloud pictures, each built from overlapping blobs
  const puffs = [0, 1, 2].map(() => {
    const p = document.createElement('canvas'); p.width = p.height = 256; const g = p.getContext('2d');
    for (let i = 0; i < 26; i++) { const a = rnd(0, 6.28), d = rnd(0, 62), r = rnd(26, 62), x = 128 + Math.cos(a) * d * 1.05, y = 128 + Math.sin(a) * d * .7, f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, 'rgba(232,243,246,.2)'); f.addColorStop(.6, 'rgba(222,237,242,.09)'); f.addColorStop(1, 'rgba(215,232,238,0)'); g.fillStyle = f; g.fillRect(0, 0, 256, 256); }
    return p;
  });
  // Everything lives in a tunnel: an angle, a distance from the axis, and a depth z that shrinks towards the camera
  const streaks = [...Array(230)].map(() => ({ a: rnd(0, 6.28), r: rnd(.1, 1), z: rnd(.08, 1.2), k: rnd(.6, 1.5) }));
  const clouds = [...Array(20)].map((_, i) => ({ a: rnd(0, 6.28), r: rnd(.15, .8), z: .1 + i / 20 * 1.2, s: rnd(.5, 1), p: puffs[i % 3], t: rnd(-.5, .5) }));

  function draw(dt, { speed = 1, wind = 1, cloud = 1, white = 0, y = .5 }) {
    dt = Math.min(.05, dt); time += dt; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const R = Math.hypot(W, H) * .32, cx = W / 2 + Math.sin(time * 5.1) * 5 * wind, cy = H * y + Math.cos(time * 4.3) * 4 * wind;
    if (white > .003) { c.globalAlpha = white; c.fillStyle = '#b4ccd6'; c.fillRect(0, 0, W, H); } // the haze goes behind, so cloud and wind keep moving while terrain loads
    if (cloud > .003) for (const q of clouds) {
      q.z -= speed * dt * .75; if (q.z < .07) { q.z += 1.25; q.a = rnd(0, 6.28); q.r = rnd(.15, .8); }
      const d = q.r * R / q.z, s = q.s * R / q.z * 1.1; c.globalAlpha = cloud * .8 * ss(1.3, .8, q.z) * ss(.07, .2, q.z);
      c.save(); c.translate(cx + Math.cos(q.a) * d, cy + Math.sin(q.a) * d); c.rotate(q.t + q.a); c.drawImage(q.p, -s, -s, 2 * s, 2 * s); c.restore();
    }
    if (wind > .003) for (const q of streaks) {
      q.z -= speed * dt * 1.5 * q.k; if (q.z < .06) { q.z += 1.15; q.a = rnd(0, 6.28); q.r = rnd(.1, 1); }
      const z2 = q.z + .05 + speed * .13 * q.k, r1 = q.r * R / q.z, r2 = q.r * R / z2; if (r2 > R * 3.4) continue;
      const a1 = q.a + .5 / (q.z + .6), a2 = q.a + .5 / (z2 + .6), am = (a1 + a2) / 2 + .02, rm = (r1 + r2) / 2; // the slight twist makes it read as wind, not stars
      const w = Math.min(9, .8 / q.z), x1 = cx + Math.cos(a1) * r1, y1 = cy + Math.sin(a1) * r1, nx = -Math.sin(a1) * w / 2, ny = Math.cos(a1) * w / 2, mx = cx + Math.cos(am) * rm, my = cy + Math.sin(am) * rm;
      c.globalAlpha = wind * ss(1.2, .7, q.z) * .85; c.fillStyle = '#eaf6f8'; c.beginPath(); c.moveTo(cx + Math.cos(a2) * r2, cy + Math.sin(a2) * r2); c.quadraticCurveTo(mx + nx, my + ny, x1 + nx, y1 + ny); c.lineTo(x1 - nx, y1 - ny); c.quadraticCurveTo(mx - nx, my - ny, cx + Math.cos(a2) * r2, cy + Math.sin(a2) * r2); c.fill();
    }
    c.globalAlpha = 1;
  }
  return { draw, clear() { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); } };
}
