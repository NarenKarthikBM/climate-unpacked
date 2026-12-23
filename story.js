// The story: what the picture looks like at each scroll position.
// Yearly global temperature, 1850 to 2025, in degrees C above the 1850-1900 average (HadCRUT5, Met Office, from github.com/datasets/global-temp)
const YEARS = [-0.07,0.09,0.13,0.10,0.06,0.07,0.03,-0.11,-0.04,0.07,-0.05,-0.11,-0.20,-0.03,-0.14,-0.03,-0.04,-0.04,-0.01,0.04,0.03,-0.02,0.05,0.04,-0.01,-0.01,-0.05,0.27,0.37,0.07,0.05,0.14,0.09,0.03,-0.12,-0.10,-0.05,-0.13,-0.02,0.11,-0.14,-0.04,-0.15,-0.14,-0.12,-0.08,0.08,0.10,-0.12,0.01,0.13,0.07,-0.08,-0.18,-0.24,-0.05,0.04,-0.14,-0.15,-0.18,-0.16,-0.18,-0.12,-0.11,0.10,0.17,-0.06,-0.19,-0.07,0.02,0.05,0.12,0.02,0.04,0.05,0.08,0.24,0.13,0.15,-0.03,0.19,0.25,0.21,0.03,0.18,0.14,0.19,0.34,0.34,0.32,0.43,0.39,0.36,0.36,0.50,0.40,0.23,0.26,0.23,0.20,0.12,0.29,0.37,0.43,0.24,0.16,0.09,0.32,0.34,0.31,0.24,0.34,0.30,0.33,0.06,0.16,0.21,0.24,0.19,0.33,0.27,0.15,0.27,0.41,0.19,0.25,0.15,0.46,0.36,0.45,0.55,0.60,0.39,0.58,0.40,0.40,0.45,0.60,0.63,0.53,0.71,0.69,0.48,0.52,0.58,0.73,0.63,0.77,0.93,0.68,0.68,0.84,0.89,0.90,0.82,0.96,0.92,0.94,0.82,0.95,1.03,0.89,0.93,0.98,1.03,1.18,1.28,1.19,1.11,1.24,1.27,1.12,1.16,1.47,1.53,1.41];

{
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  // Temperature -> colour, cold to hot
  const SCALE = [[-.25, 64, 143, 196], [0, 140, 195, 226], [.25, 198, 225, 240], [.45, 246, 226, 212], [.7, 248, 180, 146], [1, 236, 112, 82], [1.25, 201, 50, 46], [1.55, 134, 16, 32]];
  const colour = t => { let i = 0; while (i < SCALE.length - 2 && SCALE[i + 1][0] < t) i++; const a = SCALE[i], b = SCALE[i + 1], k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1); return [1, 2, 3].map(n => Math.round(lerp(a[n], b[n], k))); };
  const smooth = y => { let s = 0, w = 0; for (let i = 0; i < YEARS.length; i++) { const d = (1850 + i - y) / 4, g = Math.exp(-d * d); s += YEARS[i] * g; w += g; } return s / w; }; // the sky follows the trend, not single years
  const WHITE = [252, 253, 253], DARK = [13, 38, 48], INK = [2, 6, 8], PALE = [255, 255, 255]; // INK is dark enough that small text always passes 4.5:1 on the sky
  const lum = c => { const [r, g, b] = c.map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const readable = bg => 1.05 / (lum(bg) + .05) > (lum(bg) + .05) / (lum(INK) + .05) ? PALE : INK;

  const FONT = '800 %px "Sofia Sans Extra Condensed", "Arial Narrow", Impact, sans-serif', paint = () => scene.load(YEARS.map(colour), FONT);
  let ready = false;
  let scene = window.gsap && window.ScrollTrigger ? (() => { try { return createScene($('#stage')); } catch (e) { console.error(e); return null; } })() : null;
  if (scene) { // the words and scrolling start at once; the picture appears when its files are in
    start();
    paint().then(() => { ready = true; }).catch(e => { console.error(e); document.body.classList.add('plain'); });
    $('#stage').addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; }); // phones can drop the 3D view in the background
    $('#stage').addEventListener('webglcontextrestored', () => { scene = createScene($('#stage')); dispatchEvent(new Event('resize')); paint().then(() => { ready = true; }).catch(console.error); });
  } // otherwise the page stays in its plain form

  function start() {
    document.body.classList.remove('plain'); gsap.registerPlugin(ScrollTrigger);
    const steps = $$('.step'), len = steps.map(s => parseFloat(s.style.getPropertyValue('--len'))), at = len.map((_, i) => len.slice(0, i).reduce((a, b) => a + b, 0) - (i ? .5 : 0)), end = len.reduce((a, b) => a + b, 0) - 1; // step start times, in screens of scroll
    const s = { year: 1850, ring: 1, halo: 0, apart: 0, grid: 0, white: 0, lon: 76, tags: 0 };
    const T = gsap.timeline({ paused: true, defaults: { ease: 'none' } }), mid = i => at[i] + len[i] / 2;
    T.to(s, { year: 1954, duration: at[2] - .4 }, .4).to(s, { year: 1958, duration: .25 }, at[2]).to(s, { year: 2019, duration: len[3] + .8, ease: 'power1.in' }, at[2] + .9).to(s, { year: 2025, duration: 1.1 }, at[4] + .1);
    T.to(s, { halo: 1, duration: .35 }, at[5] + .1).to(s, { halo: 0, duration: .3 }, at[6] - .2);
    T.to(s, { ring: 0, duration: .35 }, at[6] - .15).to(s, { white: 1, duration: .5 }, at[6] - .1).to(s, { apart: 1, duration: .9, ease: 'power2.inOut' }, at[6] + .15).to(s, { tags: 1, duration: .2 }, at[6] + .95);
    T.to(s, { grid: 1, duration: .8 }, at[7] + .1).to(s, { tags: 0, duration: .15 }, at[7] + 1).to(s, { apart: 0, duration: .7, ease: 'power2.inOut' }, at[7] + 1.1);
    T.set(s, { year: 2025 }, at[8] - .2).to(s, { ring: 1, duration: .4 }, at[8] - .1).to(s, { year: 2034, duration: .9 }, at[8]);
    T.to(s, { lon: 12, duration: at[2] }, 0).to(s, { lon: -62, duration: at[5] - at[2] }, at[2]).to(s, { lon: -284, duration: at[6] + 1 - at[5], ease: 'sine.inOut' }, at[5]); // starts over India and comes back to it

    let W, H, g, dirty = true, on = -1, dpr = Math.min(devicePixelRatio || 1, 1.75), still = false;
    const probe = $('#stage');
    function layout() {
      W = probe.clientWidth; H = probe.clientHeight; const wide = W >= 900 || W >= 560 && W / H >= 1.3, r = wide ? Math.min(W * .185, H * .33) : Math.min(W / 3, H * .19), x = wide ? W * .7 : W / 2, y = wide ? H * .47 : Math.max(H * .37, r * 1.5 + 74);
      const pr = wide ? Math.min(W * .098, H * .185) : Math.min(W * .2, H * .108), dx = wide ? W * .125 : W * .235, dy = wide ? H * .245 : pr + 27, py = wide ? y - 14 : Math.max(H * .355, dy + pr + 62), spot = (i, j) => [x + dx * i, py + dy * j, pr];
      g = { x, y, r, dpr, parts: [spot(1, -1), spot(-1, 1), spot(1, 1), spot(-1, -1)] }; scene.resize(W, H, dpr); dirty = true;
      $$('.tag[data-i]').forEach(t => { const [px, py, q] = g.parts[t.dataset.i]; t.style.transform = `translate(${px}px,${py + q + 7}px) translateX(-50%)`; });
      $('#low').style.transform = `translate(${x}px,${y - r * 1.11}px) translate(-50%,-50%)`; $('#high').style.transform = `translate(${x}px,${y - r * 1.29}px) translate(-50%,-50%)`;
    }
    function words() { const y = scrollY / H + .5; let i = 0, sum = 0; while (i < len.length - 1 && y >= sum + len[i]) sum += len[i++]; if (i !== on) { on = i; steps.forEach((e, n) => e.classList.toggle('on', n === i)); } }
    addEventListener('scroll', words, { passive: true });
    $('#story').addEventListener('focusin', e => { const i = steps.indexOf(e.target.closest('.step')); if (i >= 0 && i !== on) scrollTo(0, (len.slice(0, i).reduce((a, b) => a + b, 0) + len[i] / 2 - .5) * H); });

    let last = 0, idle = 0, slow = 0, shown = '';
    function frame(now) {
      requestAnimationFrame(frame); const dt = Math.min(100, now - last); last = now; if (document.hidden || scrollY > $('#story').offsetHeight) return;
      if (!still) idle += dt * .0022; else if (!dirty || !ready) return; // a slow drift, unless motion is turned off
      dirty = false; const y = clamp(s.year, 1850, 2025), t = smooth(y), hot = colour(t), bg = hot.map((v, i) => lerp(v, WHITE[i], s.white)), ink = readable(bg), exact = YEARS[Math.round(y) - 1850];
      if (ready) scene.draw({ ...s, lon: (s.lon + idle) * Math.PI / 180, bg, ink: s.white > .5 ? DARK : ink }, g);
      const css = `rgb(${bg.map(Math.round)})`; if (css !== shown) { shown = css; document.documentElement.style.setProperty('--bg', css); document.documentElement.style.setProperty('--ink', `rgb(${ink})`); }
      $('#brand').style.opacity = clamp((T.duration() - T.time() - 1.35) * 5, 0, 1); $('#brand').style.visibility = T.time() > T.duration() - 1.35 ? 'hidden' : ''; // the closing scene shows the logo large
      $('#brand').style.setProperty('--piece', s.white > .9 ? '#d8402f' : 'currentColor');
      $('#now').style.opacity = clamp((s.year - 1850.5) * 2, 0, 1) * (1 - clamp(s.white * 3, 0, 1)); $('#yr').textContent = Math.round(y); $('#deg').textContent = (exact < 0 ? '−' : '+') + Math.abs(exact).toFixed(2) + ' °C';
      $$('.tag[data-i]').forEach(e => { e.style.opacity = s.tags; }); $('#low').style.opacity = $('#high').style.opacity = clamp(s.halo * 2 - 1, 0, 1);
      if (dt > 34 && ++slow > 40 && dpr > 1) { dpr = Math.max(1, dpr - .35); slow = 0; layout(); } else if (dt < 24) slow = Math.max(0, slow - 1); // drop resolution on slower phones
    }
    let lw = 0; addEventListener('resize', () => { if (!ready || probe.clientWidth !== lw || Math.abs(probe.clientHeight - H) > 1) { lw = probe.clientWidth; layout(); ScrollTrigger.refresh(); words(); dirty = true; } });
    layout(); lw = W; words();
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => { still = false; const tl = gsap.to(T, { time: T.duration(), ease: 'none', scrollTrigger: { trigger: '#story', start: 0, end: () => end * H, invalidateOnRefresh: true, scrub: .4 }, onUpdate: () => { dirty = true; } }); return () => tl.kill(); });
    mm.add('(prefers-reduced-motion: reduce)', () => { still = true; const hold = i => [0, at[2] - .1, at[2] + .5, at[3] + .8, at[4] + .5, mid(5), at[7], at[7] + .95, T.duration()][i], show = () => { words(); T.time(hold(on)); dirty = true; }; const st = ScrollTrigger.create({ trigger: '#story', start: 0, end: () => end * H, onUpdate: show }); show(); return () => st.kill(); }); // one still picture for each step

    ScrollTrigger.refresh(); requestAnimationFrame(frame);
  }
}
