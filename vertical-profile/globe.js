// A small WebGL2 globe with no libraries.
// createGlobe(stage, glCanvas, overlayCanvas, {lat, lon, zoom, pin}) returns
//   { onpick(cell), onopen(cell), onload(message), onzoom(), state(), flyTo(lat, lon, zoom), zoomBy(factor), setView(lat, lon, zoom),
//     setPin(lat, lon), cellAt(lat, lon), cellPixels(), gridStep(), project(lat, lon), unproject(x, y) }
// Angles are in degrees. Screen positions are CSS pixels inside the stage.
// The data grid: cells are 0.25 degrees wide and centred on multiples of 0.25. cells.json says which ones are land.
function createGlobe(stage, cv, ov, start) {
  const RAD = Math.PI / 180, MINZ = .8, STEP = .25, NX = 1440, NY = 721, wrap = l => ((l + 180) % 360 + 360) % 360 - 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let lat = start.lat, lon = start.lon, zoom = start.zoom, pin = { ...start.pin }, W = 1, H = 1, dpr = 1, dirty = true, fly = null, vel = null, land = null;
  const api = { onpick() {}, onopen() {}, onload() {}, onzoom() {} };

  const CITIES = [ // name, lat, lon, zoom at which it appears
    ['Delhi', 28.61, 77.21, 1.5], ['Mumbai', 19.08, 72.88, 1.5], ['Kolkata', 22.57, 88.36, 2], ['Chennai', 13.08, 80.27, 2], ['Bengaluru', 12.97, 77.59, 2.6], ['Hyderabad', 17.39, 78.49, 2.6], ['Bhopal', 23.26, 77.41, 2.6], ['Ahmedabad', 23.02, 72.57, 3.2], ['Jaipur', 26.91, 75.79, 3.2], ['Nagpur', 21.15, 79.09, 3.2], ['Lucknow', 26.85, 80.95, 3.2], ['Patna', 25.59, 85.14, 3.8], ['Guwahati', 26.14, 91.74, 3.2], ['Srinagar', 34.08, 74.80, 3.2], ['Leh', 34.15, 77.58, 3.8], ['Kochi', 9.93, 76.27, 3.8], ['Visakhapatnam', 17.69, 83.22, 3.8],
    ['Kathmandu', 27.72, 85.32, 2.6], ['Dhaka', 23.81, 90.41, 2], ['Colombo', 6.93, 79.86, 2.6], ['Karachi', 24.86, 67.01, 2], ['Lahore', 31.55, 74.34, 3.2], ['Kabul', 34.56, 69.21, 2.6], ['Lhasa', 29.65, 91.14, 2.6], ['Yangon', 16.87, 96.20, 2.6], ['Tashkent', 41.30, 69.24, 2.6], ['Tehran', 35.69, 51.39, 1.8], ['Dubai', 25.20, 55.27, 2], ['Riyadh', 24.71, 46.68, 2], ['Baghdad', 33.32, 44.37, 2.6], ['Istanbul', 41.01, 28.98, 1.8],
    ['Bangkok', 13.76, 100.50, 1.8], ['Singapore', 1.35, 103.82, 1.5], ['Jakarta', -6.21, 106.85, 1.5], ['Manila', 14.60, 120.98, 1.8], ['Hanoi', 21.03, 105.85, 2.6], ['Hong Kong', 22.32, 114.17, 1.8], ['Shanghai', 31.23, 121.47, 1.8], ['Beijing', 39.90, 116.41, 1.5], ['Chengdu', 30.57, 104.07, 2.6], ['Urumqi', 43.83, 87.62, 2.6], ['Ulaanbaatar', 47.89, 106.91, 2.2], ['Seoul', 37.57, 126.98, 2], ['Tokyo', 35.68, 139.69, 1.5], ['Vladivostok', 43.12, 131.89, 2.6], ['Yakutsk', 62.03, 129.73, 2.2], ['Novosibirsk', 55.03, 82.92, 2.2],
    ['Moscow', 55.76, 37.62, 1.5], ['Kyiv', 50.45, 30.52, 2.2], ['Berlin', 52.52, 13.41, 2], ['Paris', 48.86, 2.35, 1.8], ['London', 51.51, -.13, 1.5], ['Madrid', 40.42, -3.70, 1.8], ['Rome', 41.90, 12.50, 2], ['Athens', 37.98, 23.73, 2.6], ['Stockholm', 59.33, 18.07, 2], ['Oslo', 59.91, 10.75, 2.6], ['Reykjavik', 64.15, -21.94, 1.8],
    ['Cairo', 30.04, 31.24, 1.5], ['Algiers', 36.75, 3.06, 2.2], ['Casablanca', 33.57, -7.59, 2.2], ['Dakar', 14.72, -17.47, 2], ['Lagos', 6.52, 3.38, 1.5], ['Khartoum', 15.50, 32.56, 2.2], ['Addis Ababa', 9.03, 38.74, 2], ['Nairobi', -1.29, 36.82, 1.5], ['Kinshasa', -4.44, 15.27, 1.8], ['Luanda', -8.84, 13.23, 2.6], ['Johannesburg', -26.20, 28.05, 1.8], ['Cape Town', -33.92, 18.42, 1.8], ['Antananarivo', -18.88, 47.51, 2.2],
    ['New York', 40.71, -74.01, 1.5], ['Chicago', 41.88, -87.63, 2], ['Toronto', 43.65, -79.38, 2.6], ['Miami', 25.76, -80.19, 2.2], ['Houston', 29.76, -95.37, 2.2], ['Denver', 39.74, -104.99, 2.2], ['Los Angeles', 34.05, -118.24, 1.5], ['Vancouver', 49.28, -123.12, 2], ['Anchorage', 61.22, -149.90, 2], ['Mexico City', 19.43, -99.13, 1.5], ['Havana', 23.11, -82.37, 2.6], ['Honolulu', 21.31, -157.86, 1.8],
    ['Bogotá', 4.71, -74.07, 1.8], ['Lima', -12.05, -77.04, 1.8], ['Quito', -.18, -78.47, 2.6], ['La Paz', -16.50, -68.15, 2.4], ['Manaus', -3.12, -60.02, 2.2], ['Brasília', -15.79, -47.88, 2], ['São Paulo', -23.55, -46.63, 1.5], ['Buenos Aires', -34.60, -58.38, 1.5], ['Santiago', -33.45, -70.67, 2], ['Punta Arenas', -53.16, -70.91, 2.2],
    ['Perth', -31.95, 115.86, 1.8], ['Darwin', -12.46, 130.85, 2], ['Alice Springs', -23.70, 133.88, 2.2], ['Sydney', -33.87, 151.21, 1.5], ['Melbourne', -37.81, 144.96, 2.4], ['Auckland', -36.85, 174.76, 1.8], ['Port Moresby', -9.44, 147.18, 2.4], ['Suva', -18.14, 178.44, 2.4]
  ];

  // ---------- Geometry ----------
  const base = () => Math.min(W * .45, H * .4), radius = () => base() * zoom, maxz = () => 60 / (STEP * RAD * base()), // stop zooming when a cell is 60 px wide
    cx = () => W / 2, cy = () => H * .47;
  api.project = (a, o) => { // to screen; z < 0 means it is on the far side
    const p = a * RAD, d = (o - lon) * RAD, c = lat * RAD, R = radius();
    const x = Math.cos(p) * Math.sin(d), y = Math.cos(c) * Math.sin(p) - Math.sin(c) * Math.cos(p) * Math.cos(d), z = Math.sin(c) * Math.sin(p) + Math.cos(c) * Math.cos(p) * Math.cos(d);
    return { x: cx() + x * R, y: cy() - y * R, z };
  };
  api.unproject = (sx, sy) => { // from screen; null when off the globe
    const R = radius(), x = (sx - cx()) / R, y = -(sy - cy()) / R, r2 = x * x + y * y; if (r2 > 1) return null;
    const z = Math.sqrt(1 - r2), c = lat * RAD;
    return { lat: Math.asin(clamp(y * Math.cos(c) + z * Math.sin(c), -1, 1)) / RAD, lon: wrap(lon + Math.atan2(x, z * Math.cos(c) - y * Math.sin(c)) / RAD) };
  };

  api.cellPixels = () => radius() * STEP * RAD;
  api.cellAt = (a, o) => { const iy = clamp(Math.round(a / STEP), -360, 360), ix = ((Math.round(o / STEP) % NX) + NX) % NX, c = { lat: iy * STEP, lon: wrap(ix * STEP), ix, iy }; c.land = land ? land[(iy + 360) * NX + (ix + NX / 2) % NX] > 0 : null; return c; };
  api.gridStep = () => { const s = api.cellPixels(); return s >= 7 ? 1 : s * 4 >= 7 ? 4 : 16; }; // which lines are showing: every 1st, 4th or 16th

  // ---------- WebGL ----------
  const gl = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) { setTimeout(() => api.onload('This browser can’t draw the globe, because WebGL 2 is off')); }
  const prog = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, '#version 300 es\nprecision highp float;\n' + s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u };
  };
  let ball, coast, vao, coastVao, coastN = 0, tex = null, fade = 0;
  function setup() {
    ball = prog(`void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`, `
      uniform vec2 mid;uniform float R,lat0,lon0,has,ready,cellPx;uniform ivec2 sel;uniform sampler2D map,cells;out vec4 o;
      const float PI=3.14159265;
      float line(float v,float w){float f=abs(fract(v-.5)-.5)/w;return 1.-smoothstep(.4,1.4,f);}
      // smooth reading of the map when it is magnified
      vec3 cubic(vec2 uv){vec2 s=vec2(4096.,2048.),p=uv*s-.5,f=fract(p),b=p-f;vec2 g=1.-f,w0=g*g*g/6.,w1=(4.-3.*f*f*(2.-f))/6.,w2=(4.-3.*g*g*(2.-g))/6.,w3=f*f*f/6.,a=w0+w1,c=w2+w3,u=b-.5+w1/a,v=b+1.5+w3/c;
        return mix(mix(textureLod(map,vec2(v.x,v.y)/s,0.).rgb,textureLod(map,vec2(u.x,v.y)/s,0.).rgb,a.x),mix(textureLod(map,vec2(v.x,u.y)/s,0.).rgb,textureLod(map,vec2(u.x,u.y)/s,0.).rgb,a.x),a.y);}
      float rule(vec2 c,vec2 w,float n,float t){vec2 d=abs(fract(c/n-.5)-.5)*n/w;return 1.-smoothstep(t-.5,t+.5,min(d.x,d.y));}
      void main(){
        vec2 q=(gl_FragCoord.xy-mid)/R;float r=length(q);
        float halo=r>1.?exp(-(r-1.)*16.)*.55:0.;vec3 air=vec3(.38,.72,.82);
        if(r>1.+1.5/R){o=vec4(air*halo,halo);return;}
        float z=sqrt(max(0.,1.-min(1.,r*r)));
        float s=sin(lat0),c=cos(lat0),sl=clamp(q.y*c+z*s,-1.,1.);
        float la=asin(sl),dl=atan(q.x,z*c-q.y*s),lo=lon0+dl;
        vec2 uv=vec2(fract(lo/(2.*PI)+.5),.5-la/PI);
        float lod=log2(max(1.,4096./(2.*PI*R)/max(z,.12)));
        vec3 base=mix(vec3(.066,.30,.376),lod<=0.?cubic(uv):textureLod(map,uv,lod).rgb,has);
        float cl=max(cos(la),.02),px=1./(R*max(z,.08));
        float g=max(line(la/PI*12.,px/PI*12.),line(lo/PI*12.,px/cl/PI*12.)*smoothstep(.12,.3,cl));
        // cell coordinates: whole numbers fall on cell edges
        vec2 cc=vec2(lo,la)*(180./PI)/.25+.5,cw=vec2(px/cl,px)*(180./PI)/.25;ivec2 ci=ivec2(floor(cc));ci.x=((ci.x%1440)+1440)%1440;ci.y=clamp(ci.y,-360,360);
        float ld=texelFetch(cells,ivec2((ci.x+720)%1440,ci.y+360),0).r*ready;
        if(ld>.5){ // up close, each land cell takes its own average colour: one value per box, as the model holds it
          vec2 mid2=vec2(fract((floor(cc.x)*.25)/360.+.5),clamp(.5-floor(cc.y)*.25/180.,.001,.999));
          base=mix(base,textureLod(map,mid2,1.4).rgb*mix(.985,1.015,mod(float(ci.x+ci.y),2.)),has*smoothstep(7.,15.,cellPx));}
        base=mix(base,vec3(.93,.98,1.),g*.17*(1.-ld)*(1.-smoothstep(3.,10.,cellPx)));
        if(ld>.5){
          float e=max(max(rule(cc,cw,16.,.75)*smoothstep(4.,9.,cellPx*16.),rule(cc,cw,4.,.7)*smoothstep(5.,12.,cellPx*4.)),rule(cc,cw,1.,.6)*smoothstep(4.,10.,cellPx));
          base=mix(base,vec3(.03,.17,.22),e*.42*smoothstep(.02,.3,z));}
        if(ci==sel&&cellPx>3.){float e=rule(cc,cw,1.,2.6);base=mix(mix(base,vec3(1.,.5,.38),.3),vec3(1.,.5,.38),e);}
        float light=.62+.46*clamp(z*.8-q.x*.3+q.y*.34,0.,1.);
        base=base*light;base=mix(base,air,pow(1.-z,3.)*.55);
        float edge=smoothstep(1.+1./R,1.-1./R,r);
        o=mix(vec4(air*halo,halo),vec4(base,1.),edge);
      }`);
    coast = prog(`in vec2 ll;uniform vec2 mid,size;uniform float R,lat0,lon0;out float z;
      void main(){float a=radians(ll.y*.01),d=radians(ll.x*.01)-lon0,s=sin(lat0),c=cos(lat0);
        vec2 q=vec2(cos(a)*sin(d),c*sin(a)-s*cos(a)*cos(d));z=s*sin(a)+c*cos(a)*cos(d);
        gl_Position=vec4((mid+q*R)/size*2.-1.,0,1);}`, `in float z;uniform float k;out vec4 o;void main(){if(z<0.)discard;float a=k*smoothstep(0.,.25,z);o=vec4(vec3(.02,.13,.18)*a,a);}`);
    vao = gl.createVertexArray(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([17, 77, 96, 255]));
    if (img) useMap(); if (coastPts) useCoast(); if (land) useCells();
  }
  let img = null, coastPts = null, arrived = 0, cellTex = null;
  function useCells() {
    cellTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, cellTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, NX, NY, 0, gl.RED, gl.UNSIGNED_BYTE, land); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); gl.activeTexture(gl.TEXTURE0); dirty = true;
  }
  function useMap() {
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    arrived = arrived || performance.now(); dirty = true;
  }
  function useCoast() {
    coastVao = gl.createVertexArray(); gl.bindVertexArray(coastVao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, coastPts, gl.STATIC_DRAW);
    const l = gl.getAttribLocation(coast.p, 'll'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.SHORT, false, 0, 0); gl.bindVertexArray(null); coastN = coastPts.length / 2; dirty = true;
  }
  if (gl) {
    setup();
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); coastN = 0; }); cv.addEventListener('webglcontextrestored', () => { setup(); dirty = true; });
    (async () => { // the relief map, with real progress
      try {
        const r = await fetch('earth.jpg'), rd = r.body.getReader(), parts = []; if (!r.ok) throw 0; let n = 0;
        for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; api.onload(`Loading the map, ${Math.round(n / 1024)} KB`); }
        img = await createImageBitmap(new Blob(parts, { type: 'image/jpeg' })); useMap(); api.onload('');
      } catch { api.onload('The map didn’t load. Reload the page to try again'); }
    })();
    fetch('cells.json').then(r => r.json()).then(rows => { // run lengths, sea first, from the south pole up
      land = new Uint8Array(NX * NY); rows.forEach((row, j) => { let x = 0, v = 0; for (const n of row) { if (v) land.fill(255, j * NX + x, j * NX + x + n); x += n; v ^= 1; } }); useCells(); api.onpick(api.cellAt(pin.lat, pin.lon));
    }).catch(() => api.onload('The grid didn’t load. Reload the page to try again'));
    fetch('coast.json').then(r => r.json()).then(ls => { // pairs of points, in hundredths of a degree
      const out = []; for (const l of ls) { let x = l[0], y = l[1]; for (let i = 2; i < l.length; i += 2) { const a = x + l[i], b = y + l[i + 1]; out.push(x, y, a, b); x = a; y = b; } }
      coastPts = new Int16Array(out); useCoast();
    }).catch(() => {});
  }

  // ---------- Drawing ----------
  const cx2 = ov.getContext('2d');
  function draw(t) {
    if (gl && !gl.isContextLost()) {
      const R = radius() * dpr, mx = cx() * dpr, my = (H - cy()) * dpr; fade = arrived ? (still ? 1 : clamp((t - arrived) / 500, 0, 1)) : 0; if (arrived && fade < 1) dirty = true;
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      const set = q => { gl.useProgram(q.p); gl.uniform2f(q.u.mid, mx, my); gl.uniform1f(q.u.R, R); gl.uniform1f(q.u.lat0, lat * RAD); gl.uniform1f(q.u.lon0, lon * RAD); };
      set(ball); gl.uniform1f(ball.u.has, fade); gl.uniform1f(ball.u.ready, cellTex && land ? 1 : 0); gl.uniform1f(ball.u.cellPx, api.cellPixels()); gl.uniform1i(ball.u.cells, 1); const sc = api.cellAt(pin.lat, pin.lon); gl.uniform2i(ball.u.sel, sc.ix, sc.iy); gl.bindTexture(gl.TEXTURE_2D, tex); gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (coastN) { set(coast); gl.uniform2f(coast.u.size, cv.width, cv.height); gl.uniform1f(coast.u.k, clamp(.25 + zoom * .14, .3, .8)); gl.bindVertexArray(coastVao); gl.drawArrays(gl.LINES, 0, coastN); }
    }
    const c = cx2, boxes = []; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); c.lineJoin = 'round';
    const P = api.project(pin.lat, pin.lon); if (P.z > 0) boxes.push([P.x - 14, P.y - 36, P.x + 14, P.y + 6]);
    c.font = '600 14px Barlow, system-ui, sans-serif'; c.textBaseline = 'middle';
    for (const [n, a, o, z] of CITIES) {
      if (zoom < z) continue; const p = api.project(a, o); if (p.z < .25 || p.x < -60 || p.x > W + 60 || p.y < 0 || p.y > H) continue;
      const w = c.measureText(n).width, b = [p.x - 4, p.y - 9, p.x + 9 + w, p.y + 9]; if (boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue; boxes.push(b);
      c.fillStyle = '#fff'; c.strokeStyle = 'rgba(4,26,35,.85)'; c.lineWidth = 3.5; c.beginPath(); c.arc(p.x, p.y, 2.6, 0, 7); c.stroke(); c.fill(); c.strokeText(n, p.x + 8, p.y); c.fillText(n, p.x + 8, p.y);
    }
    if (P.z > 0) { // the pin: a drop shape standing on its point
      const pa = clamp(P.z * 6, 0, 1) * clamp((30 - api.cellPixels()) / 10, 0, 1); /* the outlined cell takes over from the pin up close */ c.globalAlpha = pa; c.fillStyle = 'rgba(2,14,20,.45)'; c.beginPath(); c.ellipse(P.x, P.y + 1, 7, 3, 0, 0, 7); c.fill();
      c.fillStyle = '#ff8062'; c.strokeStyle = '#041a23'; c.lineWidth = 2; c.beginPath(); c.moveTo(P.x, P.y); c.bezierCurveTo(P.x - 4, P.y - 10, P.x - 11, P.y - 14, P.x - 11, P.y - 22); c.arc(P.x, P.y - 22, 11, Math.PI, 0); c.bezierCurveTo(P.x + 11, P.y - 14, P.x + 4, P.y - 10, P.x, P.y); c.closePath(); c.stroke(); c.fill();
      c.fillStyle = '#041a23'; c.beginPath(); c.arc(P.x, P.y - 22, 4, 0, 7); c.fill(); c.globalAlpha = 1;
    }
  }
  function frame(t) {
    if (fly) { const k = still ? 1 : clamp((t - fly.t) / fly.d, 0, 1), e = k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2; lat = fly.a[0] + (fly.b[0] - fly.a[0]) * e; lon = wrap(fly.a[1] + fly.dl * e); zoom = fly.a[2] * (fly.b[2] / fly.a[2]) ** e; if (k === 1) fly = null; dirty = true; }
    if (vel) { const d = Math.min(40, t - vel.t); vel.t = t; lat = clamp(lat + vel.y * d, -88, 88); lon = wrap(lon + vel.x * d); const f = Math.exp(-d / 320); vel.x *= f; vel.y *= f; if (Math.hypot(vel.x, vel.y) * radius() * RAD < .012) vel = null; dirty = true; }
    if (dirty) { dirty = false; draw(t); api.onzoom(); }
    requestAnimationFrame(frame);
  }
  const ro = new ResizeObserver(() => { W = stage.clientWidth; H = stage.clientHeight; dpr = Math.min(2, devicePixelRatio || 1); for (const c of [cv, ov]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); } draw(performance.now()); }); ro.observe(stage);
  document.fonts?.ready.then(() => dirty = true);

  // ---------- Touch, mouse and keys ----------
  const at = e => { const b = stage.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const pan = (dx, dy) => { const R = radius() * RAD; lon = wrap(lon - dx / (R * Math.max(.25, Math.cos(lat * RAD)))); lat = clamp(lat + dy / R, -88, 88); dirty = true; };
  function zoomAt(f, x, y) { // keep the place under the finger still
    const g = api.unproject(x, y); zoom = clamp(zoom * f, MINZ, maxz()); for (let k = 0; g && k < 4; k++) { const n = api.unproject(x, y); if (n) { lat = clamp(lat + g.lat - n.lat, -88, 88); lon = wrap(lon + wrap(g.lon - n.lon)); } } dirty = true;
  }
  const pts = new Map(); let last = { t: -1e9 }, moved = 0, trail = [], pinch = 0;
  stage.addEventListener('pointerdown', e => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, at(e)); vel = fly = null; if (pts.size === 1) { moved = 0; trail = []; } else { moved = 99; pinch = 0; } stage.classList.add('drag'); });
  stage.addEventListener('pointermove', e => {
    const o = pts.get(e.pointerId); if (!o) return; const p = at(e); pts.set(e.pointerId, p);
    if (pts.size === 1) { moved += Math.hypot(p.x - o.x, p.y - o.y); if (moved > 6) { pan(p.x - o.x, p.y - o.y); trail.push([performance.now(), lat, lon]); if (trail.length > 6) trail.shift(); } }
    else if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; pan((p.x - o.x) / 2, (p.y - o.y) / 2); if (pinch) zoomAt(d / pinch, mx, my); pinch = d; trail = []; }
  });
  const up = e => {
    if (!pts.delete(e.pointerId)) return; pinch = 0; if (pts.size) { trail = []; return; } stage.classList.remove('drag');
    if (e.type === 'pointerup' && moved <= 6) { const p = at(e), now = performance.now();
      if (now - last.t < 380 && Math.hypot(p.x - last.x, p.y - last.y) < 30) { last = { t: -1e9 }; api.onopen(api.cellAt(pin.lat, pin.lon)); return; } // the first tap already chose the cell
      const g = api.unproject(p.x, p.y); if (g) { api.setPin(g.lat, g.lon); last = { t: now, ...p }; } return; }
    const a = trail[0], b = trail[trail.length - 1], now = performance.now(); if (!still && a && b !== a && now - b[0] < 80) { const d = Math.max(8, b[0] - a[0]); vel = { x: wrap(b[2] - a[2]) / d, y: (b[1] - a[1]) / d, t: now }; }
  };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => { e.preventDefault(); vel = fly = null; const p = at(e); zoomAt(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * (e.ctrlKey ? .01 : .0022)), p.x, p.y); }, { passive: false });
  stage.addEventListener('keydown', e => {
    const m = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
    if (m) pan(...m); else if (e.key === '+' || e.key === '=') api.zoomBy(1.3); else if (e.key === '-') api.zoomBy(1 / 1.3); else if (e.key === 'Enter') { const a = api.cellAt(lat, lon), b = api.cellAt(pin.lat, pin.lon); if (a.ix === b.ix && a.iy === b.iy) api.onopen(b); else api.setPin(lat, lon); } else return; e.preventDefault();
  });

  // ---------- For the page ----------
  api.state = () => ({ lat, lon, zoom, pin: { ...pin } });
  api.setPin = (a, o) => { const c = api.cellAt(a, o); pin = { lat: c.lat, lon: c.lon }; dirty = true; api.onpick(c); }; // the pin always stands on a grid point
  api.setView = (a, o, z) => { vel = fly = null; lat = clamp(a, -89.9, 89.9); lon = wrap(o); zoom = z; dirty = true; };
  api.flyTo = (a, o, z = zoom) => { vel = null; fly = { a: [lat, lon, zoom], b: [clamp(a, -88, 88), o, clamp(z, MINZ, maxz())], dl: wrap(o - lon), t: performance.now(), d: 900 }; };
  api.zoomBy = f => { vel = null; const z = fly ? fly.b[2] : zoom, t = fly || { b: [lat, lon] }; api.flyTo(t.b[0], t.b[1], z * f); fly.d = 280; };
  requestAnimationFrame(frame);
  return api;
}
