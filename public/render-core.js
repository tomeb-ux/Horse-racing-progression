'use strict';
/* =====================================================================
   FINAL FURLONG — RENDER CORE (graphics update 1 of 4)
   Loaded straight after three.js and before anything makes a material. One place controls how EVERYTHING is lit and shaded:
     FFR.S         graphics settings: presets (Low / Medium / High / Ultra) + individual overrides, saved in ff_gfx
     FFR.U         uniforms shared by every built-in material (sun, air, wind, wetness, rooms, quality): changing one number changes the whole game, no recompiling
     shader chunks patched once in THREE.ShaderChunk: aerial perspective instead of flat fog, two shadow cascades with softer filtering, cloud shadows, rooms that
                   keep the open sky out, wet surfaces, and a library of surface kinds (timber, iron, leather, cloth, paint …) chosen with FFR.kind(material, "timber")
     FFR.noise     two small tiling noise textures (Perlin fBm, cells, water erosion, grain + their slopes) that every material samples
   three.js r128, WebGL 2 where there is one; WebGL 1 falls back to the simple path.
   Nothing here is read by the race simulation.
   ===================================================================== */
const FFR = (() => {
  const T = THREE, C = T.ShaderChunk;

  // ---------------------------------------------------------------- settings
  const KEYS = {            // every individual control: [values, Low, Medium, High, Ultra]
    res:     [[0.75, 1, 1.25, 1.5, 2], 1, 1.5, 1.5, 2],            // render resolution: the most device pixels drawn per screen point
    scale:   [[0.6, 0.7, 0.8, 0.9, 1], 1, 1, 1, 1],                // … and a share of that
    tex:     [[0, 1, 2, 3], 0, 1, 2, 3],
    mat:     [[0, 1, 2, 3], 0, 1, 2, 3],
    shadow:  [[0, 1, 2, 3, 4], 1, 2, 3, 4],
    shDist:  [[0, 1, 2], 0, 1, 1, 2],
    ao:      [[0, 1, 2, 3], 0, 1, 2, 3],
    aa:      [[0, 1, 2, 4], 1, 2, 4, 4],                           // 0 off, 1 FXAA, 2/4 multisampling
    refl:    [[0, 1, 2, 3], 0, 1, 2, 3],
    veg:     [[0, 1, 2, 3], 0, 1, 2, 3],
    atmos:   [[0, 1, 2, 3], 0, 1, 2, 3],
    clouds:  [[0, 1, 2, 3], 0, 1, 2, 3],
    parts:   [[0, 1, 2], 0, 1, 2, 2],
    wind:    [[0, 1, 2], 0, 1, 2, 2],
    blur:    [[0, 0.35, 0.65, 1], 0, 0, 0, 0],
    bloom:   [[0, 1, 2], 0, 1, 1, 1],
    dof:     [[0, 1], 0, 1, 1, 1],
    vol:     [[0, 1, 2, 3], 0, 1, 2, 3],
    grade:   [[0, 1], 1, 1, 1, 1],
    fps:     [[0, 30, 60, 120], 0, 0, 0, 0],
    dyn:     [[0, 1], 0, 0, 0, 0],
    showFps: [[0, 1], 0, 0, 0, 0],
  };
  const PRESETS = ["low", "medium", "high", "ultra"], NOPRESET = ["fps", "dyn", "showFps", "blur", "scale"];      // these stay as chosen when the preset changes
  let over = {}; try { over = JSON.parse(localStorage.getItem("ff_gfx") || "{}") || {}; } catch (e) { over = {}; }
  for (const k of Object.keys(over)) if (!KEYS[k] || !KEYS[k][0].includes(over[k])) delete over[k];
  const presetName = () => { let v = null; try { v = typeof settings !== "undefined" ? settings.quality : JSON.parse(localStorage.getItem("ff_quality") || "null"); } catch (e) {} return PRESETS.includes(v) ? v : "medium"; };
  const S = {
    KEYS, PRESETS,
    get(k) { return over[k] != null ? over[k] : KEYS[k][1 + PRESETS.indexOf(presetName())]; },
    set(k, v) { if (!KEYS[k]) return; if (v === KEYS[k][1 + PRESETS.indexOf(presetName())]) delete over[k]; else over[k] = v; save(); apply(); },
    preset() { return presetName(); },
    clear(all) { for (const k of Object.keys(over)) if (all || !NOPRESET.includes(k)) delete over[k]; save(); apply(); },
    get over() { return Object.assign({}, over); }, get custom() { return Object.keys(over).some(k => !NOPRESET.includes(k)); },
  };
  function save() { try { if (Object.keys(over).length) localStorage.setItem("ff_gfx", JSON.stringify(over)); else localStorage.removeItem("ff_gfx"); } catch (e) {} }
  const listeners = [], ANI = new Set();                              // textures whose sharpness at a glancing angle follows the texture setting
  function apply() {
    U.ffQ.value.x = S.get("mat"); U.ffQ.value.y = S.get("shadow"); U.ffQ.value.z = S.get("refl"); U.ffQ.value.w = S.get("veg"); U.ffQ2.value.x = S.get("atmos"); U.ffQ2.value.y = S.get("clouds"); U.ffQ2.value.w = S.get("tex");
    const an = Math.min([1, 4, 8, 16][S.get("tex")], typeof renderer !== "undefined" ? renderer.capabilities.getMaxAnisotropy() : 1); for (const t of ANI) if (t && t.anisotropy !== an) { t.anisotropy = an; if (t.image) t.needsUpdate = true; }
    for (const f of listeners) { try { f(S); } catch (e) { console.error(e); } }
  }

  // ---------------------------------------------------------------- shared uniforms: plain objects, so three's per-material clone keeps the reference
  const v4 = (x, y, z, w) => ({ value: { x: x || 0, y: y || 0, z: z || 0, w: w || 0 } });
  const ROOMS = 4;
  const U = {
    ffSun: v4(0.55, 0.62, 0.56, 1),         // xyz towards the sun; w how much of the sun gets through (0 = grey sky)
    ffSunCol: v4(1, 1, 1, 0),               // sunlight colour × strength; w cloud-shadow strength
    ffCam: v4(0, 2, 0, 0),                  // camera, time in seconds
    ffAir: v4(0.00012, 0, 0, 0),            // x haze per metre, y ground-mist strength per metre, z 1 / mist height, w how much of the old far limit is used to close the horizon
    ffAirT: v4(0.8, 1, 1.35, 1),            // haze per colour; w sky light strength in the haze
    ffWind: v4(1, 0, 0.5, 0.5),             // xz direction (unit), strength 0..1.6, gustiness
    ffWet: v4(0, 0, 0, 0),                  // wet surfaces 0..1, puddles 0..1, rain 0..1, rain-ring time
    ffQ: v4(1, 2, 1, 1), ffQ2: v4(1, 1, 1, 1),
    ffSh: v4(0, 0.03, 230, 0),              // x second cascade on, y softness, z depth range of the near cascade, w shadow strength lost to cloud
    ffRoomA: { value: new Float32Array(ROOMS * 4) }, ffRoomB: { value: new Float32Array(ROOMS * 4) }, ffRoomC: { value: new Float32Array(ROOMS * 4) },      // min.xyz + how dark | max.xyz + open side (±z) | lamp colour + on
    ffSky: { value: null }, ffN1: { value: null }, ffN2: { value: null },
  };
  for (const k of Object.keys(T.ShaderLib)) { const u = T.ShaderLib[k].uniforms; if (u && u.fogColor) Object.assign(u, U); }
  Object.assign(T.UniformsLib.fog, U);
  const share = t => { if (t) t.isTexture = undefined; return t; };       // three clones uniforms that say isTexture; the shared ones must stay shared

  // ---------------------------------------------------------------- noise: gradient fBm, cells, a height field worn by running water, grain; plus the slopes of two of them for relief
  const N = 256, noise = {};
  function buildNoise() {
    const perm = new Uint8Array(512), r = (a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(20261), p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    const GX = new Float32Array(256), GY = new Float32Array(256); for (let i = 0; i < 256; i++) { const a = i / 256 * Math.PI * 2; GX[i] = Math.cos(a); GY[i] = Math.sin(a); }
    // Perlin gradient noise that repeats every `per` cells
    const perlin = (x, y, per, s) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), X0 = ((x0 % per) + per) % per, X1 = (X0 + 1) % per, Y0 = ((y0 % per) + per) % per, Y1 = (Y0 + 1) % per;
      const g = (X, Y, dx, dy) => { const h = perm[perm[(X + s) & 255] + Y & 255]; return GX[h] * dx + GY[h] * dy; }, a = g(X0, Y0, fx, fy), b = g(X1, Y0, fx - 1, fy), c = g(X0, Y1, fx, fy - 1), d = g(X1, Y1, fx - 1, fy - 1); return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v; };
    const fbm = (x, y, per, s, oct, ridge) => { let t = 0, a = 0.5, f = 1; for (let o = 0; o < oct; o++) { const q = perlin(x * f, y * f, per * f, s + o * 31); t += a * (ridge ? 1 - Math.abs(q) * 2.4 : q * 1.5); a *= 0.5; f *= 2; } return ridge ? t : t * 0.9 + 0.5; };
    const F = new Float32Array(N * N), W = new Float32Array(N * N), E = new Float32Array(N * N), G = new Float32Array(N * N);
    // fBm with its own domain warped by more fBm: no grid, no obvious repeats
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * 6, v = y / N * 6, wx = perlin(u, v, 6, 5) * 0.9, wy = perlin(u, v, 6, 77) * 0.9; F[y * N + x] = fbm(u + wx, v + wy, 6, 11, 5); }
    // cellular (Voronoi) distance on a jittered 20 × 20 grid: pebbles, granite, cracked paint
    { const K = 20, px = new Float32Array(K * K), py = new Float32Array(K * K); for (let i = 0; i < K * K; i++) { px[i] = r(); py[i] = r(); }
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * K, v = y / N * K, cx = Math.floor(u), cy = Math.floor(v); let d1 = 9, d2 = 9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = (cx + i + K) % K, Y = (cy + j + K) % K, dx = cx + i + px[Y * K + X] - u, dy = cy + j + py[Y * K + X] - v, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } W[y * N + x] = Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) * 1.35); } }
    // water erosion: drops run down a ridged height field on a torus, cut where they are fast and drop their load where they slow
    { const H = new Float32Array(N * N), cut = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = 0.55 * fbm(x / N * 4, y / N * 4, 4, 41, 4) + 0.3 * fbm(x / N * 5, y / N * 5, 5, 91, 4, true);
      for (let k = 0; k < 14000; k++) { let x = r() * N, y = r() * N, dx = 0, dy = 0, sp = 1, load = 0; for (let s = 0; s < 34; s++) { const i = Math.floor(x) & 255, j = Math.floor(y) & 255, h = H[j * N + i], gx = H[j * N + ((i + 1) & 255)] - H[j * N + ((i + 255) & 255)], gy = H[((j + 1) & 255) * N + i] - H[((j + 255) & 255) * N + i]; dx = dx * 0.35 - gx * 0.65; dy = dy * 0.35 - gy * 0.65; const l = Math.hypot(dx, dy) || 1e-6; dx /= l; dy /= l; x += dx; y += dy; const i2 = Math.floor(x) & 255, j2 = Math.floor(y) & 255, dh = H[j2 * N + i2] - h; if (dh > 0) { const q = Math.min(load, dh); H[j * N + i] += q; load -= q; if (load <= 0) break; continue; } const cap = Math.max(-dh, 0.002) * sp * 3.2; if (load > cap) { const q = (load - cap) * 0.3; H[j * N + i] += q; load -= q; cut[j * N + i] -= q * 14; } else { const q = Math.min((cap - load) * 0.3, -dh); H[j * N + i] -= q; load += q; cut[j * N + i] += q * 14; } sp = Math.sqrt(Math.max(0.05, sp * sp - dh * 4)) * 0.98; } }
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) a += cut[((y + j) & 255) * N + ((x + i) & 255)] * (i || j ? 0.09 : 0.28); E[y * N + x] = 0.5 + a * 1.1; } }
    for (let i = 0; i < N * N; i++) G[i] = r();
    const norm = A => { let a = 1e9, b = -1e9; const s = Float32Array.from(A).sort(); a = s[Math.floor(s.length * 0.01)]; b = s[Math.floor(s.length * 0.99)]; for (let i = 0; i < A.length; i++) A[i] = Math.max(0, Math.min(1, (A[i] - a) / (b - a || 1))); }; norm(F); norm(W); norm(E);
    const d1 = new Uint8Array(N * N * 4), d2 = new Uint8Array(N * N * 4), H2 = new Float32Array(N * N); for (let i = 0; i < N * N; i++) H2[i] = F[i] * 1.0 + G[i] * 0.10;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, k = i * 4, l = y * N + ((x + 255) & 255), q = y * N + ((x + 1) & 255), u = ((y + 255) & 255) * N + x, d = ((y + 1) & 255) * N + x; d1[k] = F[i] * 255; d1[k + 1] = W[i] * 255; d1[k + 2] = E[i] * 255; d1[k + 3] = G[i] * 255;
      const b = v => Math.max(0, Math.min(255, 127.5 + v * 127.5)); d2[k] = b((H2[l] - H2[q]) * 3); d2[k + 1] = b((H2[u] - H2[d]) * 3); d2[k + 2] = b((W[l] - W[q]) * 1.6); d2[k + 3] = b((W[u] - W[d]) * 1.6); }
    const mk = d => { const t = new T.DataTexture(d, N, N, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; ANI.add(t); t.needsUpdate = true; return share(t); };
    noise.a = mk(d1); noise.b = mk(d2); noise.F = F; noise.W = W; noise.E = E; U.ffN1.value = noise.a; U.ffN2.value = noise.b;
  }
  buildNoise();

  // ---------------------------------------------------------------- the shader library
  const DECL = `
    uniform vec4 ffSun, ffSunCol, ffCam, ffAir, ffAirT, ffWind, ffWet, ffQ, ffQ2, ffSh; uniform sampler2D ffSky, ffN1, ffN2;
    #define FF_ROOMS ${ROOMS}
    uniform vec4 ffRoomA[ FF_ROOMS ]; uniform vec4 ffRoomB[ FF_ROOMS ]; uniform vec4 ffRoomC[ FF_ROOMS ];`;
  const SKYMAP = `
    vec2 ffSkyUV(vec3 d) { float el = asin(clamp(d.y, -1.0, 1.0)) / 1.5707963; return vec2(atan(d.z, d.x) / 6.2831853 + 0.5, 0.5 + 0.5 * sign(el) * sqrt(abs(el))); }
    vec3 ffSkyAt(vec3 d) { return texture2D(ffSky, ffSkyUV(d)).rgb; }`;
  // distance haze: what is lost on the way (more blue than red) and what the air adds (the sky's own colour in that direction, so land melts into the sky exactly at the horizon)
  const AIR = `
    vec3 ffAirApply(vec3 c, vec3 wp, float nearF, float farF) {
      vec3 v = wp - ffCam.xyz; float d = length(v); if (ffAir.x + ffAir.y <= 0.0) return c; vec3 dir = v / max(d, 0.001);
      float k = ffAir.z, y0 = max(ffCam.y, 0.0), y1 = max(wp.y, 0.0), dy = y1 - y0, m = ffAir.y > 0.0 ? ffAir.y * d * (abs(dy * k) > 0.01 ? (exp(-y0 * k) - exp(-y1 * k)) / (dy * k) : exp(-y0 * k)) : 0.0;
      float hz = ffAir.x;
      if (ffQ2.x > 1.5) {                                                    // Advanced: the air is not the same everywhere: haze and mist lie in slow drifting banks. Maximum adds smaller wisps close to the ground
        vec2 q = (ffCam.xz + v.xz * 0.6) * 0.0021 - ffWind.xy * ffCam.w * 0.0012; float bk = texture2D(ffN1, q).r - 0.5; if (ffQ2.x > 2.5) bk = bk * 0.8 + (texture2D(ffN1, q * 5.3 + 0.4).r - 0.5) * 0.55 * exp(-y1 * 0.12);
        hz *= 1.0 + 0.55 * bk; m *= max(0.25, 1.0 + 1.3 * bk); }
      vec3 tr = exp(-(ffAirT.xyz * hz * d + vec3(m)));
      float edge = smoothstep(farF * 0.62, farF, d) * ffAir.w; tr *= 1.0 - edge;
      vec3 sky = ffSkyAt(normalize(vec3(dir.x, max(dir.y, 0.012) + 0.02, dir.z))) * ffAirT.w;
      // the glow round the sun belongs to the far distance: over nearby ground it would only be a white veil
      float gl = dot(sky, vec3(0.2627, 0.678, 0.0593)) * ffQ2.z; sky *= mix(1.0, 0.75 / max(gl, 0.75), smoothstep(0.35, 0.95, tr.g));
      return c * tr + sky * (1.0 - tr); }`;
  // surface kinds: each changes colour, roughness, metal and relief in its own way, from noise in world (or the object's own) space
  const LIB = DECL + SKYMAP + AIR + `
    #define FF_SAT(x) clamp(x, 0.0, 1.0)
    float ffLum(vec3 c) { return dot(c, vec3(0.2627, 0.678, 0.0593)); }
    vec2 ffPlane(vec3 p, vec3 n) { vec3 a = abs(n); return a.y > a.x && a.y > a.z ? p.xz : a.x > a.z ? p.zy : p.xy; }
    vec3 ffTilt(vec3 n, vec2 g) { vec3 a = abs(n); return a.y > a.x && a.y > a.z ? vec3(g.x, 0.0, g.y) : a.x > a.z ? vec3(0.0, g.y, g.x) : vec3(g.x, g.y, 0.0); }
    vec2 ffG1(vec2 p) { return texture2D(ffN2, p).rg * 2.0 - 1.0; }
    vec2 ffG2(vec2 p) { return texture2D(ffN2, p).ba * 2.0 - 1.0; }
    // hides the repeat of a tiling texture: two copies, turned and shifted, chosen patch by patch
    vec4 ffBreak(sampler2D t, vec2 p) { float k = texture2D(ffN1, p * 0.071).r; vec4 a = texture2D(t, p), b = texture2D(t, mat2(0.80, 0.60, -0.60, 0.80) * p * 0.83 + 0.37); return mix(a, b, smoothstep(0.42, 0.58, k)); }
    // wind-driven rings where rain meets standing water
    vec2 ffRings(vec2 p) { vec2 g = vec2(0.0); for (int i = 0; i < 2; i++) { vec2 q = p * (i == 0 ? 3.1 : 4.7) + float(i) * 7.3, c = floor(q), f = fract(q) - 0.5; vec3 h = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))) * 43758.5); float t = fract(ffWet.w * 1.3 + h.z); vec2 o = f - (h.xy - 0.5) * 0.6; float d = length(o), w = sin((d - t * 0.42) * 46.0) * smoothstep(0.10, 0.0, abs(d - t * 0.42)) * (1.0 - t); g += o / max(d, 0.01) * w; } return g * ffWet.z; }`;
  const V = "varying vec3 vFFW; varying vec3 vFFO;";

  C.fog_pars_vertex = `
    #ifdef USE_FOG
      varying float fogDepth; ${V} uniform vec4 ffCam, ffWind, ffQ;
      // how far a plant leans and shakes at height h above its root: long gusts that travel with the wind, a quicker flutter on top (metres, world space)
      vec3 ffSway(vec3 root, float h, float flut) { float t = ffCam.w, ph = dot(root.xz, ffWind.xy) * 0.075, g = 0.5 + 0.5 * sin(t * 0.85 - ph) , q = sin(t * 2.4 - ph * 2.3 + root.x * 0.7) , r = sin(t * 6.1 + root.z * 3.1 + h * 5.0); flut *= (ffQ.w < 2.5 ? ffQ.w : 2.6) * 0.6; float a = ffWind.z * h * (ffQ.w < 0.5 ? 0.6 : 1.0); vec2 d = ffWind.xy * a * (0.35 + 0.75 * g + 0.22 * q) + vec2(-ffWind.y, ffWind.x) * a * 0.22 * sin(t * 1.7 + root.z * 0.5) + ffWind.xy * r * flut * ffWind.z; return vec3(d.x, 0.0, d.y); }
    #endif`;
  C.fog_vertex = `
    #ifdef USE_FOG
      fogDepth = - mvPosition.z; vFFW = ffCam.xyz + mvPosition.xyz * mat3(viewMatrix); vFFO = position;
    #endif`;
  C.fog_pars_fragment = `
    #ifdef USE_FOG
      uniform vec3 fogColor; uniform float fogNear, fogFar; varying float fogDepth; ${V}
      ${LIB}
      float ffOccl = 1.0, ffSunVis = 1.0; vec3 ffLamp = vec3(0.0), ffSunRad = vec3(0.0), ffSunV = vec3(0.0, 1.0, 0.0);
    #endif`;
  C.fog_fragment = "";                                                  // the haze is added in linear light, before the tone curve (below)
  C.tonemapping_fragment = `
    #ifdef USE_FOG
      gl_FragColor.rgb = ffAirApply(gl_FragColor.rgb, vFFW, fogNear, fogFar);
    #endif
    #if defined( TONE_MAPPING )
      gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
    #endif`;
  // the film curve (AgX, after Troy Sobotka / the three.js port): highlights lose colour gently instead of clipping, white stays white, blacks keep detail
  const TONE = `
    vec3 ffAgx(vec3 c) {
      c = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104) * max(c, 0.0);
      c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0); vec3 x2 = c * c, x4 = x2 * x2;
      c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = pow(max(c, 0.0), vec3(1.22)); l = pow(l, 1.22); c = max(l + (c - l) * 1.24, 0.0);        // a little more contrast and colour than the flat film
      c = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116) * c;
      return pow(clamp(c, 0.0, 1.0), vec3(2.2)); }`;
  C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/, TONE + "\n vec3 CustomToneMapping( vec3 color ) { return ffAgx( toneMappingExposure * color ); }");

  // ---- shadows: near cascade + far cascade, tent filter (Medium) or a turned disc that widens with distance from the caster (High, Ultra)
  { const a = C.shadowmap_pars_fragment, i0 = a.indexOf("float getShadow("), i1 = a.indexOf("vec2 cubeToUV(");
    // written as short loops on purpose: the library's own filter is fifty unrolled look-ups in every shader, and preparing those was most of the start-up time
    C.shadowmap_pars_fragment = a.slice(0, i0) + `
      float ffTent(sampler2D map, vec2 size, vec2 uv, float z) {               // near: 4 × 4 texels under a tent, a smooth edge three texels wide
        vec2 tx = 1.0 / size, f = fract(uv * size + 0.5); uv -= f * tx; float s = 0.0;
for (int j = 0; j < 4; j++) { vec4 d; float y = float(j) - 1.0; for (int i = 0; i < 4; i++) d[i] = unpackRGBAToDepth(texture2D(map, uv + vec2(float(i) - 1.0, y) * tx)); s += dot(step(vec4(z), d), vec4(1.0 - f.x, 1.0, 1.0, f.x)) * (j == 0 ? 1.0 - f.y : j == 3 ? f.y : 1.0); }
        return s / 9.0; }
      float ffFour(sampler2D map, vec2 size, vec2 uv, float z) {               // distance: four texels, blended
        vec2 tx = 1.0 / size, f = fract(uv * size - 0.5); uv -= (f - 0.0) * tx; float s = 0.0;
        vec4 d; for (int i = 0; i < 4; i++) d[i] = unpackRGBAToDepth(texture2D(map, uv + vec2(i == 1 || i == 3 ? 1.0 : 0.0, i > 1 ? 1.0 : 0.0) * tx)); s = dot(step(vec4(z), d), vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y));
        return s; }
      float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
        vec3 c = shadowCoord.xyz / shadowCoord.w; c.z += shadowBias; if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
        #if defined( USE_FOG ) && defined( SHADOWMAP_TYPE_PCF )                 // High and Ultra: a turned disc; Ultra widens it with the distance from the caster
          float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853, R = shadowRadius; vec2 tx = 1.0 / shadowMapSize;
          if (ffQ.y > 3.5) { float zb = 0.0, n = 0.0; for (int i = 0; i < 8; i++) { float f = float(i) + 0.5, r = sqrt(f / 8.0), t = f * 2.3999632 + a; float z = unpackRGBAToDepth(texture2D(shadowMap, c.xy + vec2(cos(t), sin(t)) * r * R * 1.6 * tx)); if (z < c.z) { zb += z; n += 1.0; } } if (n < 0.5) return 1.0; R *= clamp((c.z - zb / n) * ffSh.z * 0.35, 0.30, 1.7); }
          R = max(R, 0.9); float s = 0.0; for (int i = 0; i < 14; i++) { float f = float(i) + 0.5, r = sqrt(f / 14.0), t = f * 2.3999632 + a; s += texture2DCompare(shadowMap, c.xy + vec2(cos(t), sin(t)) * r * R * tx, c.z); } return s / 14.0;
        #else
          return ffTent(shadowMap, shadowMapSize, c.xy, c.z);
        #endif
      }
      ` + a.slice(i1); }

  // ---- lights: the sun is always the first directional light; the second shadow light (if any) only carries the far cascade
  { const a = C.lights_fragment_begin, i0 = a.indexOf("#if ( NUM_DIR_LIGHTS > 0 )"), i1 = a.indexOf("#if ( NUM_RECT_AREA_LIGHTS > 0 )");
    C.lights_fragment_begin = a.slice(0, i0).replace("IncidentLight directLight;", `IncidentLight directLight;
      #ifdef USE_FOG
      { // rooms: the sky's light fades with the distance from the open side, lamps and the light off the floor take over
        for (int i = 0; i < FF_ROOMS; i++) { vec4 A = ffRoomA[i], B = ffRoomB[i]; if (A.w <= 0.0) continue; vec3 q = min(vFFW - A.xyz, B.xyz - vFFW); float inN = FF_SAT(min(q.x, min(q.y, q.z)) * 2.2 + 0.5); if (inN <= 0.0) continue;
          float dp = B.w > 0.0 ? B.z - vFFW.z : vFFW.z - A.z, open = exp(-max(dp, 0.0) * 0.34); ffOccl *= 1.0 - inN * A.w * (1.0 - open); ffLamp += ffRoomC[i].rgb * inN * (0.55 + 0.45 * (1.0 - open)); } }
      #endif`) + `
      #if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
        DirectionalLight directionalLight;
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          DirectionalLightShadow directionalLightShadow;
        #endif
        #pragma unroll_loop_start
        for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
          #if defined( USE_FOG ) && UNROLLED_LOOP_INDEX == 1
          if (ffSh.x < 0.5) {
          #else
          {
          #endif
          directionalLight = directionalLights[ i ];
          getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );
          #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
            directionalLightShadow = directionalLightShadows[ i ];
            if (receiveShadow) {
            #if UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS > 1 && defined( USE_FOG )
              if (ffSh.x > 0.5) {
                vec2 e = abs(vDirectionalShadowCoord[ 0 ].xy - 0.5) * 2.0; float w = smoothstep(0.80, 0.97, max(e.x, e.y)), s0 = 1.0, s1 = 1.0;
                if (w < 1.0) s0 = getShadow( directionalShadowMap[ 0 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 0 ] );
                if (w > 0.0) { DirectionalLightShadow f = directionalLightShadows[ 1 ]; vec3 fc = vDirectionalShadowCoord[ 1 ].xyz / vDirectionalShadowCoord[ 1 ].w; fc.z += f.shadowBias; if (fc.z <= 1.0 && fc.x > 0.0 && fc.x < 1.0 && fc.y > 0.0 && fc.y < 1.0) s1 = ffFour( directionalShadowMap[ 1 ], f.shadowMapSize, fc.xy, fc.z ); }
                ffSunVis = mix(s0, s1, w);
              } else
            #endif
              {
                float s = all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
                #if UNROLLED_LOOP_INDEX == 0 && defined( USE_FOG )
                  ffSunVis = s;
                #else
                  directLight.color *= s;
                #endif
              }
            }
          #endif
          #if UNROLLED_LOOP_INDEX == 0 && defined( USE_FOG )
            if (ffSunCol.w > 0.0) { vec2 cq = (vFFW.xz + ffSun.xz / max(ffSun.y, 0.2) * 300.0) / 1450.0 + ffWind.xy * ffCam.w * 0.0016; ffSunVis *= 1.0 - ffSunCol.w * smoothstep(0.50, 0.66, texture2D(ffN1, cq).r); }      // the shadows of drifting cloud
            directLight.color *= ffSunVis; ffSunRad = directLight.color; ffSunV = directLight.direction;
          #endif
          RE_Direct( directLight, geometry, material, reflectedLight );
          }
        }
        #pragma unroll_loop_end
      #endif
      ` + a.slice(i1); }
  // the mirror lookup (eight texture reads) is skipped, not thrown away, when reflections are off
  C.lights_fragment_maps = C.lights_fragment_maps.replace(/\t(radiance \+= getLightProbeIndirectRadiance[^;]*;)/, "\n#ifdef USE_FOG\n if (ffQ.z > 0.5 && material.specularRoughness < 0.86)\n#endif\n { $1 }").replace(/\t(clearcoatRadiance \+= getLightProbeIndirectRadiance[^;]*;)/, "\n#ifdef USE_FOG\n if (ffQ.z > 0.5)\n#endif\n { $1 }");
  C.lights_fragment_maps += `
    #if defined( USE_FOG ) && defined( RE_IndirectDiffuse )
      irradiance *= ffOccl; irradiance += ffLamp * PI * (0.75 + 0.25 * inverseTransformDirection( geometry.normal, viewMatrix ).y);
      #if defined( STANDARD )
        iblIrradiance *= ffOccl;
        #if defined( USE_ENVMAP )
        radiance = mix(radiance, iblIrradiance / PI, ffQ.z < 0.5 ? 1.0 : smoothstep(0.74, 0.86, material.specularRoughness)); if (ffQ.z < 0.5) radiance *= mix(0.55, 1.0, material.specularRoughness);     // reflections off, or a very rough surface: only an even sheen
        radiance = radiance * mix(1.0, ffOccl, 0.9) + ffLamp * 0.22;
        #ifdef CLEARCOAT
          clearcoatRadiance = clearcoatRadiance * mix(1.0, ffOccl, 0.9) + ffLamp * 0.22;
        #endif
        #endif
      #endif
    #endif`;

  // ---- the surface kinds, applied just before the light is worked out (every colour, normal and roughness map has been read by then)
  const KINDS = { none: 0, timber: 1, painted: 2, metal: 3, iron: 4, concrete: 5, brick: 6, gravel: 7, leather: 8, cloth: 9, carpaint: 10, rubber: 11, plastic: 12, leaf: 13, glass: 14, steel: 15, straw: 16, water: 17, own: 18, asphalt: 19, tile: 20, skin: 21, rail: 22 };
  const SURF = `
    #if defined( USE_FOG ) && !defined( FF_OWN )
    {
      #ifndef FF_KIND
        #define FF_KIND 0
      #endif
      #if FF_KIND == 8 || FF_KIND == 9 || FF_KIND == 10 || FF_KIND == 11 || FF_KIND == 12 || FF_KIND == 21
        vec3 fp = vFFO;
      #else
        vec3 fp = vFFW;
      #endif
      float fd = length(vViewPosition); vec3 wn = inverseTransformDirection(normal, viewMatrix), wt = vec3(0.0); float soak = 0.6, sheet = 0.55;     // soak: how much darker when wet; sheet: how smooth the film of water is
      vec2 pl = ffPlane(fp, wn); float near = 1.0 - smoothstep(6.0, ffQ.x < 1.5 ? 34.0 : ffQ.x < 2.5 ? 62.0 : 105.0, fd), mid = 1.0 - smoothstep(40.0, 160.0, fd);
      #ifdef FF_SATUR
        diffuseColor.rgb = mix(vec3(ffLum(diffuseColor.rgb)), diffuseColor.rgb, FF_SATUR);
      #endif
      if (ffQ.x > 0.5) {
      vec4 big = texture2D(ffN1, pl * 0.11 + 0.31);
      #if FF_KIND == 1                                             // raw / oiled timber: silvered where the weather reaches it, darker near the ground, splits along the grain
        float up = FF_SAT(wn.y), gy = FF_SAT(1.0 - vFFW.y * 1.1), grain = texture2D(ffN1, vec2(pl.x * 2.6, pl.y * 0.34)).r;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(ffLum(diffuseColor.rgb)) * vec3(1.16, 1.10, 1.02), FF_SAT(0.16 + 0.55 * up + 0.5 * (big.r - 0.5)) * 0.62);
        diffuseColor.rgb *= (0.84 + 0.32 * grain) * (1.0 - 0.34 * gy * (0.4 + big.b)); roughnessFactor = FF_SAT(roughnessFactor + 0.10 * (grain - 0.4)); wt = ffTilt(wn, ffG1(vec2(pl.x * 2.6, pl.y * 0.34))) * 0.30 * near; soak = 0.55;
      #elif FF_KIND == 2                                           // painted boards: chalking, rain streaks under the eaves, paint lost at the bottom
        float st = texture2D(ffN1, vec2(pl.x * 0.9, pl.y * 0.06)).r, gy = FF_SAT(1.0 - vFFW.y * 0.9), chip = smoothstep(0.70, 0.80, big.g * 0.35 + texture2D(ffN1, pl * 0.9).r * 0.65 + gy * 0.14) * step(1.5, ffQ.x);
        diffuseColor.rgb *= 0.90 + 0.16 * st - 0.16 * gy * big.b; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.155, 0.115), chip * near * 0.55); roughnessFactor = FF_SAT(roughnessFactor + 0.16 * (st - 0.5) + 0.3 * chip); wt = ffTilt(wn, ffG1(pl * 1.7)) * 0.10 * near; soak = 0.28;
      #elif FF_KIND == 3 || FF_KIND == 22                          // painted steel / running rail: gloss with fine dust and the odd scuff
        float s1 = texture2D(ffN1, pl * 0.7).r, sc = smoothstep(0.76, 0.86, texture2D(ffN1, pl * 2.3 + 0.2).r); diffuseColor.rgb *= 0.95 + 0.08 * s1 - 0.12 * sc * near; roughnessFactor = FF_SAT(roughnessFactor * (0.75 + 0.5 * s1) + 0.18 * sc); soak = 0.05; sheet = 0.7;
      #elif FF_KIND == 4                                           // corrugated / galvanised iron: spangle, run-off streaks, rust that starts at laps and creeps down
        float sp = texture2D(ffN1, pl * 1.9).g, st = texture2D(ffN1, vec2(pl.x * 0.8, pl.y * 0.05)).r, rust = smoothstep(0.66, 0.92, st * 0.55 + big.b * 0.55 + 0.05 * sp);
        diffuseColor.rgb *= 0.86 + 0.14 * sp * near + 0.14 * st; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.23, 0.105, 0.045), rust * 0.20); roughnessFactor = FF_SAT(roughnessFactor * (0.78 + 0.4 * sp) + 0.35 * rust); metalnessFactor *= 1.0 - 0.7 * rust; soak = 0.08; sheet = 0.65;
      #elif FF_KIND == 5 || FF_KIND == 19                          // concrete / asphalt: cloudy, pitted, stained along the joins; tyre-polished patches on tar
        vec4 km1 = texture2D(ffN1, pl * 0.42), km2 = texture2D(ffN1, pl * 2.7); float stain = smoothstep(0.55, 0.85, big.b * 0.6 + km1.r * 0.45), vert = 1.0 - FF_SAT(abs(wn.y) * 1.4), run = vert * smoothstep(0.52, 0.80, texture2D(ffN1, vec2(pl.x * 0.35, pl.y * 0.03)).r);
        diffuseColor.rgb *= (0.86 + 0.20 * km1.r + 0.08 * (km2.a - 0.5) * near) * (1.0 - 0.26 * stain - 0.30 * run); roughnessFactor = FF_SAT(roughnessFactor + 0.12 * (km1.r - 0.5)); wt = ffTilt(wn, ffG1(pl * 2.7) + 0.6 * ffG2(pl * 3.3)) * (FF_KIND == 19 ? 0.34 : 0.15) * near; soak = 0.50; sheet = 0.85;
      #elif FF_KIND == 6                                           // brick: each course its own burn, soot and lime
        float bk = fract(sin(dot(floor(vec2(pl.x * 4.0, pl.y * 11.6)), vec2(12.99, 78.23))) * 43758.5); diffuseColor.rgb *= (0.82 + 0.30 * bk) * (0.88 + 0.22 * big.r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.59, 0.54), 0.20 * smoothstep(0.62, 0.86, big.b)); wt = ffTilt(wn, ffG1(pl * 3.1)) * 0.22 * near; soak = 0.5;
      #elif FF_KIND == 7                                           // loose gravel piled or spread by hand
        vec4 km1 = texture2D(ffN1, pl * 1.9); diffuseColor.rgb *= 0.70 + 0.42 * km1.g + 0.16 * big.r; wt = ffTilt(wn, ffG2(pl * 1.9)) * 0.55 * near;
      #elif FF_KIND == 8                                           // leather: pebbled grain, creases, burnished where it is handled
        vec2 lp = pl * 9.0; vec4 g1 = texture2D(ffN1, lp); float burn = smoothstep(0.35, 0.75, texture2D(ffN1, pl * 1.3).r), cr = smoothstep(0.62, 0.72, texture2D(ffN1, pl * vec2(2.0, 6.0) + 0.4).r); diffuseColor.rgb *= (0.78 + 0.26 * g1.g) * (0.86 + 0.28 * burn) * (1.0 - 0.25 * cr); roughnessFactor = FF_SAT(roughnessFactor * (1.10 - 0.42 * burn) + 0.10 * (1.0 - g1.g)); wt = ffTilt(wn, ffG2(lp)) * 0.30 * (1.0 - smoothstep(2.0, 9.0, fd)); soak = 0.35;
      #elif FF_KIND == 9                                           // cloth: a visible weave close up, soft folds, no hard shine
        vec2 cp = pl * 260.0; float wv = 1.0 - smoothstep(1.2, 5.0, fd), th = sin(cp.x) * sin(cp.y); diffuseColor.rgb *= 0.93 + 0.12 * texture2D(ffN1, pl * 2.2).r + 0.07 * th * wv; roughnessFactor = FF_SAT(roughnessFactor + 0.05 * th * wv); wt = ffTilt(wn, vec2(cos(cp.x) * sin(cp.y), sin(cp.x) * cos(cp.y))) * 0.10 * wv + ffTilt(wn, ffG1(pl * 1.2)) * 0.22 * near; soak = 0.5; sheet = 0.2;
      #elif FF_KIND == 10                                          // car paint: metal flake under a clear coat, road dust low on the doors and round the wheels
        float fl = texture2D(ffN1, pl * 23.0).a, low = FF_SAT(1.0 - (vFFO.y - 0.25) * 1.5), du = FF_SAT(low * (0.35 + 0.9 * texture2D(ffN1, pl * 0.9).r) - 0.10) * (1.0 - 0.75 * ffWet.x); diffuseColor.rgb *= 0.94 + 0.16 * fl * (1.0 - smoothstep(3.0, 14.0, fd)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.245, 0.18), 0.62 * du); roughnessFactor = FF_SAT(mix(roughnessFactor, 0.85, du)); soak = 0.0;
      #elif FF_KIND == 11                                          // rubber: matt, dusty in the tread
        float kr1 = texture2D(ffN1, pl * 3.1).r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.17, 0.135), 0.22 * kr1); roughnessFactor = FF_SAT(0.80 + 0.18 * kr1); wt = ffTilt(wn, ffG2(pl * 5.0)) * 0.12 * near; soak = 0.25; sheet = 0.75;
      #elif FF_KIND == 12                                          // plastic: clean, faintly scuffed
        float kr1 = texture2D(ffN1, pl * 2.1).r; roughnessFactor = FF_SAT(roughnessFactor + 0.14 * (kr1 - 0.5)); diffuseColor.rgb *= 0.95 + 0.08 * kr1; soak = 0.02; sheet = 0.7;
      #elif FF_KIND == 15                                          // bare or polished metal
        float kr1 = texture2D(ffN1, pl * vec2(6.0, 0.8)).r; roughnessFactor = FF_SAT(roughnessFactor * (0.72 + 0.62 * kr1)); diffuseColor.rgb *= 0.92 + 0.12 * kr1; soak = 0.0; sheet = 0.8;
      #elif FF_KIND == 16                                          // straw and shavings
        vec4 km1 = texture2D(ffN1, vec2(pl.x * 3.0, pl.y * 0.7)), km2 = texture2D(ffN1, vec2(pl.x * 0.6 + pl.y * 0.6, pl.y * 3.1)); diffuseColor.rgb *= 0.62 + 0.40 * km1.r + 0.34 * km2.r; wt = ffTilt(wn, ffG1(vec2(pl.x * 3.0, pl.y * 0.7)) + ffG1(vec2(pl.x * 0.6 + pl.y * 0.6, pl.y * 3.1))) * 0.35 * near;
      #elif FF_KIND == 20                                          // roof tiles
        diffuseColor.rgb *= 0.78 + 0.22 * big.r + 0.18 * fract(sin(dot(floor(pl * vec2(3.2, 2.6)), vec2(12.99, 78.23))) * 43758.5); wt = ffTilt(wn, vec2(0.0, sin(pl.y * 16.3) * 0.6)) * 0.3 * mid; soak = 0.45;
      #elif FF_KIND == 13                                          // leaves: every clump its own green
        diffuseColor.rgb *= 0.84 + 0.30 * texture2D(ffN1, vFFW.xz * 0.045).r; soak = 0.16; sheet = 0.35;
      #elif FF_KIND == 17                                          // still water: small wind ripples, rain rings
        roughnessFactor = 0.045; vec2 wv = ffWind.xy * ffCam.w; wt = vec3(1.0, 0.0, 1.0) * vec3((ffG1(pl * 0.9 - wv * 0.045) + ffG1(pl * 2.3 + wv.yx * 0.06)).x, 0.0, (ffG1(pl * 0.9 - wv * 0.045) + ffG1(pl * 2.3 + wv.yx * 0.06)).y) * (0.05 + 0.16 * ffWind.z); if (ffWet.z > 0.01) { vec2 rg = ffRings(pl); wt += vec3(rg.x, 0.0, rg.y) * 0.5; } soak = 0.0;
      #elif FF_KIND == 0                                           // anything unnamed: only the faint unevenness every real surface has
        roughnessFactor = FF_SAT(roughnessFactor + 0.10 * (big.r - 0.5)); diffuseColor.rgb *= 0.955 + 0.09 * big.r;
        #ifndef FF_SATUR
          diffuseColor.rgb = mix(vec3(ffLum(diffuseColor.rgb)), diffuseColor.rgb, 0.84);
        #endif
      #endif
      }
      diffuseColor.rgb *= 0.80 / max(0.80, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));                  // nothing in the world is whiter than fresh paint
      wt *= ffQ.x < 1.5 ? 1.0 : ffQ.x < 2.5 ? 1.25 : 1.45;      // Detailed and Maximum: relief reads further away and a little deeper
      // rain: porous things darken, everything takes on a film of water; level places gather it
      if (ffWet.x > 0.003) { float op = ffRoomCover(vFFW), top = FF_SAT(wn.y * 0.75 + 0.45), w = ffWet.x * op * mix(0.45, 1.0, top); 
        diffuseColor.rgb *= 1.0 - soak * 0.62 * w; roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 1.0 - 0.80 * sheet), w * (0.55 + 0.45 * top));
        #if FF_KIND == 5 || FF_KIND == 19 || FF_KIND == 11
          float pd = smoothstep(0.52, 0.66, texture2D(ffN1, vFFW.xz * 0.16).r * 0.7 + texture2D(ffN1, vFFW.xz * 0.047 + 0.5).b * 0.3) * smoothstep(0.93, 0.985, wn.y) * ffWet.y * op; diffuseColor.rgb *= 1.0 - 0.45 * pd; roughnessFactor = mix(roughnessFactor, 0.05, pd); wt *= 1.0 - 0.95 * pd; if (ffWet.z > 0.01 && fd < 40.0) { vec2 rg = ffRings(vFFW.xz); wt += vec3(rg.x, 0.0, rg.y) * 0.35 * pd; }
        #endif
      }
      if (dot(wt, wt) > 1e-7) normal = normalize(normal + (viewMatrix * vec4(wt, 0.0)).xyz);
    }
    #endif
    `;
  // what the picture passes need to know, carried in the frame's alpha: 0.5 = never smear this (horses, riders), 0.80–0.99 = standing water, so much
  C.dithering_fragment = (C.dithering_fragment || "") + `
    #if defined( USE_FOG ) && defined( FF_KEEP )
      if (ffSh.w > 0.5) gl_FragColor.a = 0.5;
    #endif
    #if defined( USE_FOG ) && defined( FF_GROUND )
      if (ffSh.w > 0.5) gl_FragColor.a = 1.0 - 0.2 * ffPud;
    #endif`;
  C.lights_physical_fragment = SURF + C.lights_physical_fragment;
  C.fog_pars_fragment = C.fog_pars_fragment.replace("float ffOccl = 1.0", `
      float ffRoomCover(vec3 p) { float c = 1.0; for (int i = 0; i < FF_ROOMS; i++) { vec4 A = ffRoomA[i], B = ffRoomB[i]; if (A.w <= 0.0) continue; vec3 q = min(p - A.xyz, B.xyz - p); c *= 1.0 - step(0.0, min(q.x, min(q.y, q.z))); } return c; }
      float ffOccl = 1.0`);
  // ---- light through leaves and cloth held against the sun
  C.lights_fragment_end += `
    #if defined( USE_FOG ) && defined( STANDARD ) && defined( FF_LEAF )
      { float th = pow(FF_SAT(dot(-geometry.normal, ffSunV)) * 0.7 + 0.3 * FF_SAT(dot(-geometry.viewDir, ffSunV)), 1.4); reflectedLight.directDiffuse += ffSunRad * material.diffuseColor * vec3(1.05, 1.18, 0.55) * th * float(FF_LEAF) * 0.1; }
    #endif`;

  // ---- grass: looking towards the sun the blades glow a little, away from it they show their dark sides
  C.lights_fragment_end += `
    #if defined( USE_FOG ) && defined( FF_GRASS ) && defined( FF_GROUND )
      { float bk = pow(FF_SAT(dot(-geometry.viewDir, ffSunV)), 4.0) * FF_SAT(1.0 - gHard) * (1.0 - ffPud); reflectedLight.directDiffuse += ffSunRad * material.diffuseColor * vec3(1.15, 1.10, 0.45) * bk * 0.55; }
    #endif`;

  // ---------------------------------------------------------------- materials: a "defines" set and the shader additions survive cloning (three's own copy drops both, which left copies of the turf flat green)
  { const P = T.MeshStandardMaterial.prototype, cp = P.copy; P.copy = function (s) { cp.call(this, s); if (s.defines) this.defines = Object.assign({}, s.defines); if (Object.prototype.hasOwnProperty.call(s, "onBeforeCompile")) { this.onBeforeCompile = s.onBeforeCompile; if (Object.prototype.hasOwnProperty.call(s, "customProgramCacheKey")) this.customProgramCacheKey = s.customProgramCacheKey; } return this; }; }
  function kind(m, name, opt) {
    if (!m || !m.isMeshStandardMaterial) return m; m.defines = Object.assign({}, m.defines);
    if (name === "own") m.defines.FF_OWN = 1; else if (KINDS[name] != null) m.defines.FF_KIND = KINDS[name];
    if (name === "leaf") m.defines.FF_LEAF = (opt && opt.thin) || 8; if (opt && opt.sat) m.defines.FF_SATUR = opt.sat < 0.76 ? "0.70" : "0.85";      // (two steps only: every extra value would be another shader to compile)
    if (opt && opt.set) m.setValues(opt.set); return m;
  }
  // the old per-vertex Lambert surfaces take the same physically based path as everything else (matt, not metal), so nothing in a scene is lit by different rules
  T.MeshLambertMaterial = function MeshLambertMaterial(o) { const m = new T.MeshStandardMaterial(Object.assign({ roughness: 0.92, metalness: 0 }, o)); return m; };
  T.MeshPhongMaterial = function MeshPhongMaterial(o) { o = Object.assign({}, o); const sh = o.shininess == null ? 30 : o.shininess; delete o.shininess; delete o.specular; return new T.MeshStandardMaterial(Object.assign({ roughness: Math.max(0.12, Math.sqrt(2 / (sh + 2))), metalness: 0 }, o)); };

  function room(i, a, b, dark, openPlusZ, lamp) { const A = U.ffRoomA.value, B = U.ffRoomB.value, L = U.ffRoomC.value, k = i * 4; A.set([a[0], a[1], a[2], dark], k); B.set([b[0], b[1], b[2], openPlusZ ? 1 : -1], k); L.set([lamp[0], lamp[1], lamp[2], 1], k); }
  return { S, U, noise, share, kind, KINDS, GLSL: { DECL, SKYMAP, AIR, LIB, TONE }, room, clearRooms() { U.ffRoomA.value.fill(0); }, ROOMS, ANI, onApply(f) { listeners.push(f); }, apply };
})();
