'use strict';
/* =====================================================================
   FINAL FURLONG — SKY, SUN AND AIR (graphics update 1 of 4)
   One light model for every outdoor scene (races, the farm, race day): from the time of day and the weather it works out
     • the sun's path for southern Australia (rises in the east, stands in the NORTH at noon, sets in the west), its colour and strength after the air has taken its share
     • the sky, by marching rays through a Rayleigh + Mie + ozone atmosphere once into a small texture; the dome, the haze over distance and the reflections all read that texture,
       so land fades into exactly the sky behind it and never meets a hard horizon
     • two layers of drifting cloud with their own light and shade (a short march through the cloud on High and Ultra), the matching cloud shadows on the ground
     • the environment map (sky, a ground that is lit by the same sun, a far line of trees) that lights everything from around
     • exposure and the colour grade that go with that light
   LIGHT.apply(scene, params, lights) → the scene remembers its light; LIGHT.use(scene) switches the shared uniforms when another scene is drawn.
   Purely visual. ATMO (atmosphere.js) still decides which time and weather it is.
   ===================================================================== */
const LIGHT = (() => {
  const T = THREE, U = FFR.U, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, D2R = Math.PI / 180;
  // sun: [elevation, compass bearing east of north] per time of day — a spring day at about 35° south. World north is +z (stable fronts face it, as they should here), east is −x.
  const PATH = { early_morning: [17, 78], mid_morning: [36, 58], midday: [66, 6], afternoon: [50, -50], late_afternoon: [26, -70], golden_hour: [12, -80], dusk: [1.2, -88], evening: [-7, -95] };
  const KEYH = ATMO.KEYH;
  const NORTH = 6;
  function sunAt(p) {                                                // the farm clock moves the sun smoothly along the same arc
    let e, b; if (p.live && p.hour != null) { let i = 0; while (i < KEYH.length - 2 && p.hour >= KEYH[i + 1][1]) i++; const [ta, ha] = KEYH[i], [tb, hb] = KEYH[i + 1], u = clamp((p.hour - ha) / (hb - ha), 0, 1); e = lerp(PATH[ta][0], PATH[tb][0], u); b = lerp(PATH[ta][1], PATH[tb][1], u); }
    else [e, b] = PATH[p.tod] || PATH.afternoon;
    const el = e * D2R, az = (NORTH - b) * D2R; return { el: e, d: [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)] };
  }
  // ---- the air: optical depth straight up for red, green, blue
  const TR = [0.0465, 0.108, 0.265], TO = [0.0168, 0.0466, 0.0021], airmass = el => 1 / (Math.sin(Math.max(el, 0.3) * D2R) + 0.50572 * Math.pow(Math.max(el, 0.3) + 6.07995, -1.6364));
  const sunThrough = (el, tm) => { const m = airmass(el); return TR.map((r, i) => Math.exp(-(r + TO[i] + tm * 1.1) * m)); };
  const LUT_W = 192, LUT_H = 96, SUN0 = 3.7;                         // SUN0: sunlight above the air, in the game's light units (a white wall facing it = this bright)
  const FSQ = new T.PlaneGeometry(2, 2), CAMQ = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const lutMat = new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { sd: { value: new T.Vector3() }, tm: { value: 0.05 }, grey: { value: 0 }, greyL: { value: 0.4 }, base: { value: new T.Vector3() }, glow: { value: new T.Vector3() } },
    vertexShader: "varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `varying vec2 vU; uniform vec3 sd, base, glow; uniform float tm, grey, greyL;
      const float R = 6360.0, TOP = 60.0; const vec3 BR = vec3(5.8e-3, 13.5e-3, 33.1e-3), BO = vec3(0.67e-3, 1.86e-3, 0.085e-3);     // per km
      float am(float mu) { float e = degrees(asin(clamp(mu, -1.0, 1.0))); return 1.0 / (max(mu, 0.0) + 0.50572 * pow(max(e, -4.0) + 6.07995, -1.6364)); }
      void main() {
        float az = (vU.x - 0.5) * 6.2831853, t = vU.y * 2.0 - 1.0, el = max(sign(t) * t * t, 0.0) * 1.5707963; vec3 d = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el));
        float mu = d.y, c = dot(d, sd), BM = tm / 1.2;
        float pr = 0.0596831 * (1.0 + c * c), g = 0.76, pm = 0.1193662 * (1.0 - g * g) * (1.0 + c * c) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * c, 1.5));
        float b = R * mu, L = -b + sqrt(b * b + (R + TOP) * (R + TOP) - R * R); L = min(L, 340.0);
        vec3 S = vec3(0.0), od = vec3(0.0); float x0 = 0.0; const int N = 28;
        for (int i = 0; i < N; i++) { float f = (float(i) + 1.0) / float(N), x1 = L * f * f, x = 0.5 * (x0 + x1), dx = x1 - x0; x0 = x1; float h = max(sqrt(R * R + x * x + 2.0 * R * x * mu) - R, 0.0);
          float rr = exp(-h / 8.0), rm = exp(-h / 1.2), oz = max(0.0, 1.0 - abs(h - 25.0) / 15.0); vec3 e = BR * rr + vec3(BM * 1.1 * rm) + BO * oz * 1.0; vec3 od1 = od + e * dx * 0.5;
          vec3 up = normalize(vec3(d.x * x, R + d.y * x, d.z * x)); float ms = dot(up, sd), m = am(ms), sh = smoothstep(-0.10, 0.02, ms); vec3 ts = exp(-(BR * 8.0 * rr + vec3(BM * 1.1 * 1.2 * rm) + BO * 15.0) * m) * sh;
          vec3 s1 = (BR * rr * pr + vec3(BM * rm * pm)) * ts, ms2 = (BR * rr + vec3(BM * rm)) * 0.0796 * (0.34 * ts + 0.10 * sh * exp(-BR * 8.0));      // single scattering + an even share of light that has bounced about in the air
          S += (s1 + ms2) * exp(-od1) * dx; od += e * dx; }
        vec3 col = S * ${(SUN0 * Math.PI).toFixed(3)};
        vec3 ov = vec3(0.93, 0.97, 1.03) * greyL * (1.0 + 1.3 * d.y) * 0.60 * (0.93 + 0.22 * pow(max(c, 0.0), 3.0));                                // a covered sky: brightest overhead, a faint light where the sun is
        col = mix(col, ov, grey) + base * (0.35 + 0.65 * (1.0 - d.y)) + glow * pow(1.0 - d.y, 5.0) * (0.25 + 0.75 * pow(max(dot(normalize(d.xz + 1e-4), normalize(sd.xz + 1e-4)), 0.0), 2.0));
        gl_FragColor = vec4(min(col, 24.0), 1.0); }` });
  const lutScene = new T.Scene(); { const m = new T.Mesh(FSQ, lutMat); m.frustumCulled = false; lutScene.add(m); }
  const HALF = renderer.capabilities.isWebGL2 && !!renderer.extensions.get("EXT_color_buffer_float") || !!renderer.extensions.get("EXT_color_buffer_half_float");
  function rtSize(w, h, o) { return new T.WebGLRenderTarget(w, h, Object.assign({ type: HALF ? T.HalfFloatType : T.UnsignedByteType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false }, o)); }
  // draws one full-screen material into a target without disturbing the counters or the current state
  function blit(sc, rt) { const r = renderer, old = r.getRenderTarget(), ac = r.autoClear, sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(rt); (r.__ffRaw || r.render).call(r, sc, CAMQ); r.setRenderTarget(old); r.autoClear = ac; r.shadowMap.autoUpdate = sh; }

  // ---------------------------------------------------------------- one look: numbers + textures, cached
  const cache = new Map();
  const HAZE = { clear: 0.00019, partly_cloudy: 0.00021, overcast: 0.00036, light_rain: 0.00055, rain: 0.00075 };
  function build(p) {
    const s = sunAt(p), c = p.cloud, night = p.tod === "evening" ? 1 : p.tod === "dusk" ? 0.35 : 0, dir = s.d, el = s.el;
    const tm = 0.055 + 0.05 * c + (p.tod === "early_morning" ? 0.03 : p.tod === "golden_hour" || p.tod === "late_afternoon" ? 0.02 : 0);
    const thr = sunThrough(el, tm), lum = thr[0] * 0.2627 + thr[1] * 0.678 + thr[2] * 0.0593, cov = c > 0.6 ? clamp((c - 0.6) / 0.4 * 0.35 + 0.65, 0, 1) : 0;    // cov: share of the sky under one unbroken deck
    // sunlight: strength from the air it has crossed, colour eased a little towards white (the eye, and a camera, adapt), and what the cloud lets through
    const soft = 0.30 + 0.5 * cov + 0.36 * clamp((8 - el) / 8, 0, 1) * (1 - cov), sc = thr.map(v => lerp(v / Math.max(lum, 1e-4), 1, soft)), direct = c > 0.6 ? [0.10, 0.045, 0.012][p.wx === "overcast" ? 0 : p.wx === "light_rain" ? 1 : 2] : 1 - 0.12 * c;
    let sunI = SUN0 * lum * direct * (el > 0 ? clamp(el / 3, 0.25, 1) : 0), sunC = sc.slice(), ldir = dir.slice();
    // the total light under a covered sky: a quarter of the clear day's, all of it from above
    const horizClear = SUN0 * lum * Math.max(0.05, dir[1]) + 0.5, greyL = 0.50 * horizClear * (p.wx === "rain" ? 0.62 : p.wx === "light_rain" ? 0.80 : 1) * 0.62 + 0.03;
    if (p.tod === "evening") { sunI = 1.55 * (1 - 0.4 * c); sunC = [0.93, 0.97, 1.05]; ldir = [0.22 / 0.96685, 0.92 / 0.96685, 0.2 / 0.96685]; }                              // floodlights
    const st = { key: null, p, el, dir, ldir, sunI, sunC, cloud: c, cov, tod: p.tod, wx: p.wx, night };
    st.base = night ? [0.010 + 0.02 * (1 - night), 0.015 + 0.018 * (1 - night), 0.036 + 0.03 * (1 - night)] : [0, 0, 0];
    st.glow = p.tod === "evening" ? [0.05, 0.035, 0.05] : p.tod === "dusk" ? [0.24 * (1 - cov), 0.10 * (1 - cov), 0.07 * (1 - cov)] : [0, 0, 0];
    st.greyL = greyL; st.tm = tm;
    // average light of the sky on level ground (the same sums as the shader, coarse): for exposure and the few materials without an environment map
    st.skyAvg = skyMean(st); const E = sunI * Math.max(ldir[1], 0.03) + st.skyAvg[1] * 1.0; st.E = E;
    st.expo = 0.86 * Math.pow(2.55 / Math.max(E, 0.05), 0.62) * (p.tod === "evening" ? 0.80 : p.tod === "dusk" ? 0.62 : 1) * (p.wx === "rain" ? 0.82 : p.wx === "light_rain" ? 0.88 : p.wx === "overcast" ? 0.92 : 1);
    st.glare = (1 - cov) * clamp((38 - el) / 26, 0, 1) * (night ? 0.5 : 1);                                                     // how much a low sun dazzles when looked at                               // exposure follows the light most of the way: dull days stay duller than bright ones
    st.haze = HAZE[p.wx] || HAZE.clear; if (p.tod === "early_morning") st.haze *= 1.5; if (p.tod === "golden_hour" || p.tod === "dusk") st.haze *= 1.25;
    st.mist = p.tod === "early_morning" ? (c > 0.85 ? 0.0010 : 0.0032) : p.wx === "rain" ? 0.0007 : p.wx === "light_rain" ? 0.0007 : 0;
    st.wet = p.wet || 0; st.rain = p.rain || 0; st.cloudShadow = c > 0.2 && c < 0.6 && el > 4 ? 0.62 : 0;
    st.soft = c > 0.6 ? 0.34 : 0.055 + (el < 15 ? 0.03 : 0);                                                    // half-width of a shadow's edge, metres
    st.wind = { clear: 0.45, partly_cloudy: 0.65, overcast: 0.6, light_rain: 0.8, rain: 1.15 }[p.wx] || 0.45; if (p.tod === "early_morning") st.wind *= 0.5;
    // the grade: [contrast, saturation, warmth, lift]
    st.grade = p.rain > 0.2 ? [1.04, 0.86, -0.035, 0.0] : c > 0.6 ? [1.05, 0.90, -0.02, 0.0] : p.tod === "early_morning" ? [1.03, 0.96, 0.015, 0.006] : p.tod === "golden_hour" ? [1.05, 1.0, 0.02, 0] : p.tod === "late_afternoon" ? [1.05, 1.02, 0.02, 0] : p.tod === "evening" ? [1.06, 0.95, -0.01, 0] : [1.06, 1.03, 0.0, 0];
    return st;
  }
  function skyMean(st) {                                             // mean radiance over the upper half, cosine weighted
    const clear = [0, 0, 0], e = Math.max(st.el, 0), k = Math.pow(Math.sin(Math.max(e, 1.5) * D2R), 0.55); clear[0] = 0.27 * k; clear[1] = 0.40 * k; clear[2] = 0.70 * k; const g = st.greyL * 1.05;
    return [0, 1, 2].map(i => lerp(clear[i] * (1 + 0.5 * st.cloud), g * [0.95, 0.98, 1.03][i], st.cov) + st.base[i] + st.glow[i] * 0.2);
  }
  const keyOf = p => p.live ? "L" + Math.round(p.hour * 4) + "/" + p.wx : p.tod + "/" + p.wx;
  // One sky texture for the whole game: every compiled material keeps a reference to it, so it is painted again when another scene (or another hour) is drawn, never replaced.
  const LUT = rtSize(LUT_W, LUT_H); LUT.texture.wrapS = T.RepeatWrapping; FFR.share(LUT.texture); U.ffSky.value = LUT.texture; let lutKey = null;
  function textures(st) {
    const key = st.key; if (lutKey !== key) { lutKey = key; const u = lutMat.uniforms; u.sd.value.fromArray(st.dir); u.tm.value = st.tm; u.grey.value = st.cov; u.greyL.value = st.greyL; u.base.value.fromArray(st.base); u.glow.value.fromArray(st.glow); blit(lutScene, LUT); }
    let hit = cache.get(key); if (hit) { hit.t = ++tick; return hit; }
    hit = { lut: LUT, env: null, t: ++tick }; cache.set(key, hit);
    if (cache.size > 5) { let ok = null, o = null; for (const [k, v] of cache) if (k !== key && !inUse(k) && (!o || v.t < o.t)) { o = v; ok = k; } if (o) { if (o.env) o.env.dispose(); cache.delete(ok); } }
    return hit;
  }
  let tick = 0; const scenes = new Set(), inUse = k => { for (const s of scenes) if (s.userData.ffLight && s.userData.ffLight.key === k) return true; return false; };

  // ---------------------------------------------------------------- the dome (and, with ENV, the picture of the surroundings used for reflections)
  const SKYF = env => `
    varying vec3 vW; uniform sampler2D uLut, uNz; uniform vec3 uSun, uSunC; uniform vec4 uK, uK2; uniform vec3 uGround;      // uK: cloud amount, deck, time, quality; uK2: stars, disc, wind
    vec2 suv(vec3 d) { float el = asin(clamp(d.y, -1.0, 1.0)) / 1.5707963; return vec2(atan(d.z, d.x) / 6.2831853 + 0.5, 0.5 + 0.5 * sign(el) * sqrt(abs(el))); }
    vec3 sky(vec3 d) { return texture2D(uLut, suv(vec3(d.x, max(d.y, 0.0), d.z))).rgb; }
    float nz(vec2 p) { return texture2D(uNz, p).r; }
    float dens(vec2 p, float cov) { vec2 w = uK2.zw * uK.z; float a = nz(p * 0.021 + w * 0.00022), b = nz(p * 0.073 + w * 0.00031 + 0.31), c = nz(p * 0.29 - w * 0.0004), n = a * 0.62 + b * 0.27 + c * 0.11; return smoothstep(cov, cov + 0.30, n); }
    void main() {
      vec3 d = normalize(vW); vec3 c = sky(d); float mu = max(dot(d, uSun), 0.0);
      ${env ? "" : `float dith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));`}
      if (d.y > 0.0) {
        ${env ? "" : `if (uK2.x > 0.0) { vec3 q = floor(d * 240.0); float h = fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); c += vec3(0.9, 0.95, 1.05) * step(0.9986, h) * (0.3 + 0.7 * fract(h * 917.0)) * 0.35 * uK2.x * smoothstep(0.05, 0.4, d.y); }
        c += uSunC * uK2.y * (smoothstep(0.99994, 0.999975, dot(d, uSun)) * 60.0 + 0.9 * pow(mu, 1400.0) + 0.16 * pow(mu, 90.0));`}
        // cirrus: thin, high, combed out by the wind
        if (uK.y < 0.9) { vec2 p = d.xz / (d.y + 0.10); float a = nz(vec2(p.x * 0.10 + p.y * 0.05, p.y * 0.34 - p.x * 0.12) + uK2.zw * uK.z * 0.00006), b = nz(p * 0.047 + 0.7); float ci = smoothstep(0.52, 0.95, a * 0.55 + b * 0.50) * smoothstep(0.02, 0.25, d.y) * (0.35 + 0.4 * uK.x); vec3 lit = (sky(vec3(d.x, 0.55, d.z)) * 1.1 + uSunC * (0.16 + 0.5 * pow(mu, 12.0))); c = mix(c, lit, ci * 0.62); }
        // cumulus, or the grey deck
        { float cov = mix(0.63, 0.22, FFC(uK.x)); vec2 p = d.xz / (d.y + 0.06) * 7.0; float fade = smoothstep(0.012, 0.13, d.y);
          float n = dens(p, cov);
          if (n > 0.001 && fade > 0.0) {
            vec2 L = normalize(uSun.xz + 1e-4) * (1.2 / max(uSun.y + 0.25, 0.3)); float sh = 0.0, a = n;
            if (uK.w > 1.5) { // march up through the cloud: the view ray slides sideways as it climbs, so cloud gets sides, not just an outline
              vec2 st = d.xz / (d.y + 0.06) * 0.085; float T0 = 1.0, S = 0.0; int N = uK.w > 2.5 ? 10 : 6; float fN = float(N); float jit = ${env ? "0.5" : "dith"};
              for (int i = 0; i < 10; i++) { if (i >= N) break; float h = (float(i) + jit) / fN; vec2 q = p + st * h * 6.0; float de = dens(q, cov + 0.26 * abs(h - 0.25)) * (1.0 - 0.4 * h); if (de > 0.01) { float s2 = dens(q + L * 0.9, cov + 0.10 + 0.2 * h) * 0.9 + (uK.w > 2.5 ? dens(q + L * 2.2, cov + 0.16) * 0.7 : 0.4 * n); float k = exp(-de * 4.2 / fN * 2.4); S += T0 * (1.0 - k) * (exp(-s2 * 1.9) * 0.85 + 0.15 + 0.22 * h); T0 *= k; } } a = 1.0 - T0; sh = a > 0.001 ? S / a : 1.0; }
            else sh = exp(-(uK.w > 0.5 ? dens(p + L, cov + 0.05) * 1.7 : n * 0.9)) * 0.9 + 0.1;
            vec3 amb = sky(vec3(d.x * 0.2, 0.75, d.z * 0.2)) * 0.95 + sky(vec3(d.x, 0.03, d.z)) * 0.38, silver = uSunC * pow(mu, 10.0) * (1.0 - a) * 0.8;
            vec3 lit = amb * (0.55 + 0.45 * sh) + uSunC * sh * (0.30 + 0.30 * pow(mu, 4.0)) + silver;
            if (uK.y > 0.0) { float dk = nz(p * 0.05 + uK2.zw * uK.z * 0.0002 + 0.4) * 0.6 + nz(p * 0.17 - 0.2) * 0.4; lit = mix(lit, sky(d) * (0.70 + 0.46 * dk) , uK.y); a = mix(a, 1.0, uK.y * 0.9); }
            c = mix(c, lit, a * fade * (0.94 - 0.0 * uK.y)); } }
      }
      ${env ? `// what a horse, a car or a pane of glass sees below and around: ground lit by this sun, a dark belt of trees
      float az = atan(d.z, d.x), tr = 0.055 + 0.05 * nz(vec2(az * 0.7, 0.3)) ; if (d.y < tr) { vec3 trees = uGround * vec3(0.42, 0.50, 0.36) + sky(vec3(d.x, 0.02, d.z)) * 0.16; c = mix(c, trees, smoothstep(tr, tr - 0.03, d.y)); } if (d.y < 0.0) c = mix(c, uGround * (0.82 + 0.36 * nz(d.xz / (0.06 - d.y) * 0.05)), smoothstep(0.0, -0.05, d.y)); c = min(c, 6.0);`
      : `if (d.y < 0.0) c = sky(vec3(d.x, 0.0, d.z)) * mix(1.0, 0.72, smoothstep(0.0, -0.3, d.y));`}
      gl_FragColor = vec4(c, 1.0);
      ${env ? "" : "#include <tonemapping_fragment>"}
      #include <encodings_fragment>
    }`.replace("FFC(uK.x)", "smoothstep(0.0, 0.9, uK.x)");
  const mkU = () => ({ uLut: { value: null }, uNz: { value: FFR.noise.a }, uSun: { value: new T.Vector3() }, uSunC: { value: new T.Vector3() }, uK: { value: new T.Vector4() }, uK2: { value: new T.Vector4() }, uGround: { value: new T.Vector3() } });
  const DU = mkU();
  function dome(radius) {
    const m = new T.ShaderMaterial({ uniforms: DU, side: T.BackSide, depthWrite: false, fog: false, vertexShader: "varying vec3 vW; void main() { vW = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }", fragmentShader: SKYF(false) });
    const mesh = new T.Mesh(new T.SphereGeometry(radius, 48, 24), m); mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.name = "sky"; mesh.onBeforeRender = (r, s, cam) => { mesh.position.copy(cam.position); mesh.updateMatrixWorld(); mesh.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, mesh.matrixWorld); }; return mesh;
  }
  function fillU(u, st, lut) { const c = st.sunC, k = st.tod === "evening" ? 0 : 1; u.uLut.value = lut; u.uSun.value.fromArray(st.dir); const s = st.cov > 0.5 ? 0 : st.sunI * k; u.uSunC.value.set(c[0] * s, c[1] * s, c[2] * s); u.uK.value.set(st.cloud, st.cov, performance.now() / 1000, FFR.S.get("clouds")); u.uK2.value.set(st.tod === "evening" ? 1 : st.tod === "dusk" ? 0.3 * (1 - st.cloud) : 0, st.cov > 0.5 || st.el < -1 ? 0 : 1, 8, 3);
    const E = st.E, g = [0.150, 0.146, 0.092]; u.uGround.value.set(g[0] * E * lerp(1, c[0], 0.5), g[1] * E, g[2] * E * lerp(1, c[2], 0.5)); }
  let PM = null;                                                     // one generator for the whole game: disposing it between skies left the blurred levels of later maps empty
  function envFor(p) {
    const st = state(p), h = textures(st); if (h.env) return h.env.texture;
    const u = mkU(); fillU(u, st, h.lut.texture); u.uK.value.w = Math.min(1, u.uK.value.w); const es = new T.Scene(), em = new T.ShaderMaterial({ uniforms: u, side: T.BackSide, depthWrite: false, toneMapped: false, vertexShader: "varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: SKYF(true) });
    es.add(new T.Mesh(new T.SphereGeometry(50, 48, 24), em)); const pm = PM || (PM = new T.PMREMGenerator(renderer)), tm = renderer.toneMapping, raw = renderer.render, sh = renderer.shadowMap.autoUpdate; renderer.toneMapping = T.NoToneMapping; if (renderer.__ffRaw) renderer.render = renderer.__ffRaw;
    try { h.env = pm.fromScene(es, 0, 0.1, 100); } finally { renderer.toneMapping = tm; renderer.render = raw; renderer.shadowMap.autoUpdate = sh; } em.dispose(); es.children[0].geometry.dispose(); return h.env.texture;
  }
  const states = new Map();
  function state(p) { const k = keyOf(p); let s = states.get(k); if (s) return s; s = build(p); s.key = k; states.set(k, s); if (states.size > 60) states.delete(states.keys().next().value); return s; }

  // ---------------------------------------------------------------- applying it
  // o: { sun, hemi, fill } the scene's lights; o.far: the scene closes at this distance (fog.far); o.outdoor === false → rooms with their own lamps
  function apply(scene, p, o) {
    const st = state(p); scenes.add(scene); scene.userData.ffLight = st; scene.userData.ffO = o = Object.assign(scene.userData.ffO || {}, o);
    if (o.sun) { o.sun.color.setRGB(st.sunC[0], st.sunC[1], st.sunC[2]); o.sun.intensity = st.sunI; } if (o.fill) o.fill.intensity = 0; if (o.hemi) o.hemi.intensity = 0;             // everything from the sky comes through the environment map
    scene.environment = envFor(p); if (scene.fog) { const s = st.skyAvg; scene.fog.color.setRGB(s[0], s[1], s[2]); }
    cur = null; return st;
  }
  let cur = null;
  function use(scene, camera) {
    const t = performance.now() / 1000; U.ffCam.value.x = camera.position.x; U.ffCam.value.y = camera.position.y; U.ffCam.value.z = camera.position.z; if (camera.parent) { const e = camera.matrixWorld.elements; U.ffCam.value.x = e[12]; U.ffCam.value.y = e[13]; U.ffCam.value.z = e[14]; } U.ffCam.value.w = t % 10000; U.ffWet.value.w = t % 1000;
    const st = scene.userData.ffLight; DU.uK.value.z = t; if (!st) { if (cur !== scene) { cur = scene; FFR.clearRooms(); U.ffAir.value.x = U.ffAir.value.y = U.ffAir.value.w = 0; U.ffSunCol.value.w = 0; U.ffWet.value.x = U.ffWet.value.y = U.ffWet.value.z = 0; U.ffSh.value.x = 0; } return null; }
    if (cur !== scene || st !== curSt) { cur = scene; curSt = st; const h = textures(st); if (!h.env) scene.environment = envFor(st.p); fillU(DU, st, h.lut.texture); FFR.clearRooms(); const rm = (scene.userData.ffO || {}).rooms; if (rm) rm.forEach((q, i) => { if (i < FFR.ROOMS) { const k = 0.20 + (st.night ? 0.10 : 0), b = 0.060 * st.E * (st.night ? 0.3 : 1); FFR.room(i, q.a, q.b, q.dark, q.open > 0, [k * 1.0 + b, k * 0.80 + b * 0.92, k * 0.55 + b * 0.78]); } }); }
    const a = FFR.S.get("atmos"), o = scene.userData.ffO || {}; DU.uK.value.w = FFR.S.get("clouds");
    U.ffSun.value.x = st.ldir[0]; U.ffSun.value.y = st.ldir[1]; U.ffSun.value.z = st.ldir[2]; U.ffSun.value.w = 1 - st.cov; U.ffSunCol.value.w = FFR.S.get("clouds") > 0 ? st.cloudShadow : 0;
    U.ffAir.value.x = st.haze * (a === 0 ? 0.7 : 1); U.ffAir.value.y = a > 0 ? st.mist * (o.mist != null ? o.mist : 1) : 0; U.ffAir.value.z = 0.16; U.ffAir.value.w = 1;
    const w = wetNow(scene, st); U.ffWet.value.x = w; U.ffWet.value.y = Math.max(0, w * 1.15 - 0.15); U.ffWet.value.z = st.rain;
    const W = wind(t, st); U.ffWind.value.x = W.x; U.ffWind.value.y = W.z; U.ffWind.value.z = W.s; U.ffWind.value.w = W.g; DU.uK2.value.z = W.x * 9; DU.uK2.value.w = W.z * 9;
    return st;
  }
  let curSt = null;
  // rain soaks the ground over a couple of minutes and dries far more slowly; arriving somewhere it is already as wet as the day has been
  function wetNow(scene, st) { const u = scene.userData, t = performance.now() / 1000; if (u.ffWetV == null || u.ffWetK !== st.p.tod + st.wx && !st.p.live) u.ffWetV = st.wet * 0.86; u.ffWetK = st.p.tod + st.wx; const dt = clamp(t - (u.ffWetT || t), 0, 0.2); u.ffWetT = t; u.ffWetV += (st.wet - u.ffWetV) * (st.wet > u.ffWetV ? dt / 45 : dt / 240); return u.ffWetV; }
  // the wind: one direction and strength for grass, leaves, flags, water, cloud, rain and hair, with gusts that come and go
  const WD = [0.86, 0.51], wv = { x: 0.86, z: 0.51, s: 0.5, g: 0.5 };
  function wind(t, st) { const q = FFR.S.get("wind"), g = 0.5 + 0.28 * Math.sin(t * 0.31) + 0.16 * Math.sin(t * 0.83 + 1.7) + 0.06 * Math.sin(t * 2.1 + 0.4), a = 0.10 * Math.sin(t * 0.07); wv.x = WD[0] * Math.cos(a) - WD[1] * Math.sin(a); wv.z = WD[0] * Math.sin(a) + WD[1] * Math.cos(a); wv.g = g; wv.s = st.wind * (0.55 + 0.9 * g) * (q === 0 ? 0.35 : q === 1 ? 1 : 1.25); return wv; }
  function reflOf(m) { return m; }
  function flushEnv() { for (const [, v] of cache) if (v.env) { v.env.dispose(); v.env = null; } for (const s of scenes) if (s.userData.ffLight) s.environment = envFor(s.userData.ffLight.p); cur = null; }
  return { apply, use, state, envFor, dome, wind: wv, PATH, sunAt, get cur() { return curSt; }, scenes, forget(scene) { scenes.delete(scene); if (cur === scene) cur = null; }, blit, rt: rtSize, HALF, cache, flushEnv, SUN0 };
})();
