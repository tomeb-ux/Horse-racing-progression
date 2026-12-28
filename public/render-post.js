'use strict';
/* =====================================================================
   FINAL FURLONG — FRAME PIPELINE (graphics update 1 of 4)
   Wraps renderer.render, so every existing scene (race, farm, race day, farmhouse, stable) goes through one path:
     shadows   near cascade held steady on whole texels + a far cascade refreshed only when the camera has moved on
     picture   half-float HDR with multisampling → screen-space ambient occlusion and contact shadows (from depth, half resolution, edge-aware blur)
               → optional motion blur (horses and riders stay sharp) → optional depth of field (cinematics only) → bloom and sun shafts
               → exposure, grade, AgX film curve, light sharpening, vignette (cinematics only), dither
     Low       draws straight to the screen (or through FXAA) with the same film curve and none of the passes above
   Every pass can be switched from the graphics settings at any moment. Purely visual; the race simulation never sees any of it.
   ===================================================================== */
const POST = (() => {
  const T = THREE, S = FFR.S, r = renderer, raw = r.render, gl2 = r.capabilities.isWebGL2, U = FFR.U; r.__ffRaw = raw; r.info.autoReset = false;
  // the counters shown to the player mean what they always meant: the main view. Shadow drawing is counted on its own.
  const shadowCount = { calls: 0, tris: 0 }; { const o = r.shadowMap.render; r.shadowMap.render = function () { const i = r.info.render, c = i.calls, t = i.triangles; o.apply(this, arguments); shadowCount.calls += i.calls - c; shadowCount.tris += i.triangles - t; i.calls = c; i.triangles = t; }; }
  const quad = new T.PlaneGeometry(2, 2), qcam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), qs = new T.Scene(), qm = new T.Mesh(quad); qm.frustumCulled = false; qs.add(qm);
  const VS = "varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  const mat = (u, f) => new T.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: f, depthTest: false, depthWrite: false, toneMapped: false });
  const uv = (v) => ({ value: v }), v2 = () => ({ value: new T.Vector2() });
  const can = gl2 && LIGHT.HALF;                                      // the HDR path needs WebGL 2 and renderable half-float buffers
  let R = null, dyn = 1, W = 0, H = 0;
  const DEPTH = `uniform sampler2D tD; uniform vec4 uP; uniform vec2 uPx;          // uP: near, far, tan(half fov) × aspect, tan(half fov)
    float zv(vec2 u) { float d = texture2D(tD, u).x; return uP.x * uP.y / (uP.y - d * (uP.y - uP.x)); }
    vec3 vp(vec2 u) { float z = zv(u); return vec3((u * 2.0 - 1.0) * uP.zw * z, -z); }`;
  const IGN = "float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }";
  const PU = { tD: uv(null), uP: { value: new T.Vector4() }, uPx: v2() };

  // ---------------------------------------------------------------- ambient occlusion + contact shadows
  const aoM = mat(Object.assign({ uQ: uv(8), uSunV: { value: new T.Vector4() } }, PU), DEPTH + IGN + `
    uniform float uQ; uniform vec4 uSunV; varying vec2 vU;
    void main() {
      vec3 p = vp(vU); float z = -p.z; if (z > 160.0) { gl_FragColor = vec4(1.0); return; }
      vec3 l = vp(vU - vec2(uPx.x, 0.0)), rr = vp(vU + vec2(uPx.x, 0.0)), d = vp(vU - vec2(0.0, uPx.y)), u = vp(vU + vec2(0.0, uPx.y));
      vec3 dx = abs(rr.z - p.z) < abs(p.z - l.z) ? rr - p : p - l, dy = abs(u.z - p.z) < abs(p.z - d.z) ? u - p : p - d, n = normalize(cross(dx, dy));
      float j = ign(gl_FragCoord.xy), R = 0.75 + 0.012 * z, rs = R / (z * uP.w) * 0.5, ao = 0.0; rs = min(rs, 0.22);
      for (int i = 0; i < 24; i++) { if (float(i) >= uQ) break; float f = (float(i) + 0.35 + 0.6 * j) / uQ, a = float(i) * 2.3999632 + j * 6.2831853; vec2 o = vec2(cos(a) * uP.w / uP.z, sin(a)) * rs * f * f + vec2(cos(a), sin(a)) * uPx * 1.2; vec3 v = vp(vU + o) - p; float vv = dot(v, v), vn = dot(v, n) - 0.012 * z * 0.12 - 0.008; ao += max(0.0, vn) / (vv + 0.02) * sqrt(vv + 0.02) * max(0.0, 1.0 - vv / (R * R)); }
      ao = clamp(1.0 - 1.75 * ao / uQ, 0.0, 1.0); ao = mix(ao, 1.0, smoothstep(70.0, 160.0, z));
      float cs = 1.0;                                                // a short ray towards the sun picks up the thin contact the shadow map is too coarse for: hooves, boots, posts, tyres
      if (uSunV.w > 0.0 && z < 34.0 && dot(n, uSunV.xyz) > 0.02) { float len = 0.16 + 0.018 * z; vec3 s = uSunV.xyz * len / 10.0, q = p + n * (0.004 + 0.0012 * z) + s * j; for (int i = 0; i < 10; i++) { q += s; vec2 qu = (q.xy / (-q.z * uP.zw)) * 0.5 + 0.5; if (qu.x < 0.0 || qu.x > 1.0 || qu.y < 0.0 || qu.y > 1.0) break; float dz = -q.z - zv(qu); if (dz > 0.004 + 0.0008 * z && dz < 0.14 + 0.006 * z) { cs = float(i) / 14.0; break; } } cs = mix(1.0, cs, uSunV.w * (1.0 - smoothstep(18.0, 34.0, z))); }
      gl_FragColor = vec4(ao, cs, 0.0, 1.0); }`);
  const blurM = mat(Object.assign({ tA: uv(null), uDir: v2() }, PU), DEPTH + `uniform sampler2D tA; uniform vec2 uDir; varying vec2 vU;
    void main() { float z = zv(vU), w = 1.0; vec2 s = texture2D(tA, vU).rg; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 u = vU + uDir * float(i); float k = exp(-abs(zv(u) - z) / (0.02 * z + 0.02)) * (1.0 - 0.14 * abs(float(i))); s += texture2D(tA, u).rg * k; w += k; } gl_FragColor = vec4(s / w, 0.0, 1.0); }`);
  // ---------------------------------------------------------------- motion blur (camera movement only; anything that marks itself in alpha – horses, riders – is left alone and never smeared)
  const AOF = `uniform sampler2D tC, tA; uniform float uAO; vec4 sc(vec2 u) { vec4 c = texture2D(tC, u); if (uAO > 0.0) { vec2 a = texture2D(tA, u).rg; float l = dot(c.rgb, vec3(0.3, 0.6, 0.1)); c.rgb *= mix(1.0, a.r, uAO * mix(1.0, 0.62, clamp(l * 0.7, 0.0, 1.0))) * mix(1.0, a.g, 0.62); } return c; }`;
  const mbM = mat(Object.assign({ tC: uv(null), tA: uv(null), uAO: uv(0), uPrev: { value: new T.Matrix4() }, uInv: { value: new T.Matrix4() }, uK: uv(0) }, PU), DEPTH + IGN + AOF + `uniform mat4 uPrev, uInv; uniform float uK; varying vec2 vU;
    void main() { vec4 c = sc(vU); if (c.a < 0.75) { gl_FragColor = c; return; } float d = texture2D(tD, vU).x; vec4 w = uInv * vec4(vU * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); w /= w.w; vec4 q = uPrev * w; vec2 v = (vU - (q.xy / q.w * 0.5 + 0.5)) * uK; float l = length(v); if (l < uPx.x * 0.75) { gl_FragColor = c; return; } v *= min(1.0, 0.028 / l);
      float j = ign(gl_FragCoord.xy) - 0.5, n = 1.0; vec3 s = c.rgb; for (int i = 0; i < 9; i++) { vec2 u = vU + v * ((float(i) + 0.5 + j) / 9.0 - 0.5); vec4 t = sc(u); float k = step(0.75, t.a); s += min(t.rgb, vec3(6.0)) * k; n += k; } gl_FragColor = vec4(s / n, c.a); }`);
  // ---------------------------------------------------------------- reflections in standing water: follow the mirrored ray through the frame until it meets something (level surfaces only, so no normals are needed)
  const rfM = mat(Object.assign({ tC: uv(null), tA: uv(null), uAO: uv(0), uUp: { value: new T.Vector3() }, uN: uv(16) }, PU), DEPTH + IGN + AOF + `uniform vec3 uUp; uniform float uN; varying vec2 vU;
    void main() { vec4 c = sc(vU); gl_FragColor = c; float pud = c.a > 0.76 && c.a < 0.995 ? (1.0 - c.a) * 5.0 : 0.0; if (pud < 0.05) return; vec3 p = vp(vU), v = normalize(p), r = reflect(v, uUp); float z0 = -p.z; if (z0 > 90.0) return;
      float j = ign(gl_FragCoord.xy), len = 0.0, st = 0.05 + 0.012 * z0, hit = 0.0; vec2 hu = vU; for (int i = 0; i < 36; i++) { if (float(i) >= uN) break; len += st * (0.6 + 0.8 * j); st *= uN > 20.0 ? 1.17 : 1.36; vec3 q = p + r * len; if (q.z > -0.1) break; vec2 u = (q.xy / (-q.z * uP.zw)) * 0.5 + 0.5; if (u.x < 0.0 || u.x > 1.0 || u.y > 1.0 || u.y < 0.0) break; float d = -q.z - zv(u); if (d > 0.02 && d < st * 1.8 + 0.35) { hit = 1.0; hu = u; break; } }
      if (hit > 0.0) { float fr = 0.03 + 0.97 * pow(1.0 - clamp(dot(-v, uUp), 0.0, 1.0), 5.0), e = min(min(hu.x, 1.0 - hu.x), 1.0 - hu.y); vec3 h = min(sc(hu).rgb, vec3(4.0)); gl_FragColor.rgb = mix(c.rgb, h, clamp(pud * (0.12 + fr * 1.15), 0.0, 0.85) * smoothstep(0.0, 0.08, e) * smoothstep(90.0, 50.0, z0)); } }`);
  // ---------------------------------------------------------------- depth of field: a soft disc, near and far, only when a cinematic asks for it
  const dofM = mat(Object.assign({ tC: uv(null), tA: uv(null), uAO: uv(0), uF: { value: new T.Vector4() } }, PU), DEPTH + IGN + AOF + `uniform vec4 uF; varying vec2 vU;
    float coc(vec2 u) { float z = zv(u); return clamp((abs(z - uF.x) - uF.y) / max(z, 0.1) * uF.z, 0.0, 1.0); }
    void main() { vec4 c = sc(vU); float z0 = zv(vU), k0 = coc(vU), n = 1.0, a0 = ign(gl_FragCoord.xy) * 6.28; vec3 s = c.rgb; float mx = uF.w; for (int i = 0; i < 26; i++) { float f = (float(i) + 0.5) / 26.0, a = float(i) * 2.3999632 + a0; vec2 u = vU + vec2(cos(a) * uP.w / uP.z, sin(a)) * sqrt(f) * mx; float k = coc(u), z = zv(u), w = z > z0 ? min(k, k0) : k; w = smoothstep(0.0, 0.25, w - sqrt(f) * 0.85 + 0.2) * step(0.01, w); s += min(sc(u).rgb, vec3(8.0)) * w; n += w; } gl_FragColor = vec4(s / n, 1.0); }`);
  // ---------------------------------------------------------------- bloom: down four halves, up again
  const dnM = mat({ tC: uv(null), uPx: v2(), uT: uv(0) }, `uniform sampler2D tC; uniform vec2 uPx; uniform float uT; varying vec2 vU;
    void main() { vec3 c = texture2D(tC, vU).rgb * 4.0; vec2 o = uPx; vec3 a = texture2D(tC, vU + o).rgb, b = texture2D(tC, vU - o).rgb, d = texture2D(tC, vU + vec2(o.x, -o.y)).rgb, e = texture2D(tC, vU + vec2(-o.x, o.y)).rgb;
      if (uT > 0.0) { a = min(a, 12.0); b = min(b, 12.0); d = min(d, 12.0); e = min(e, 12.0); c = min(c, 48.0); } c = (c + a + b + d + e) / 8.0; if (uT > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uT * 0.7, uT * 2.2, l); } gl_FragColor = vec4(c, 1.0); }`);
  const upM = mat({ tC: uv(null), tB: uv(null), uPx: v2() }, `uniform sampler2D tC, tB; uniform vec2 uPx; varying vec2 vU;
    void main() { vec3 s = vec3(0.0); vec2 o = uPx; s += texture2D(tC, vU + vec2(-o.x, 0.0) * 2.0).rgb + texture2D(tC, vU + vec2(o.x, 0.0) * 2.0).rgb + texture2D(tC, vU + vec2(0.0, o.y) * 2.0).rgb + texture2D(tC, vU - vec2(0.0, o.y) * 2.0).rgb; s += 2.0 * (texture2D(tC, vU + o).rgb + texture2D(tC, vU - o).rgb + texture2D(tC, vU + vec2(o.x, -o.y)).rgb + texture2D(tC, vU + vec2(-o.x, o.y)).rgb); gl_FragColor = vec4(s / 12.0 * 0.62 + texture2D(tB, vU).rgb, 1.0); }`);
  // ---------------------------------------------------------------- the last step: light to picture
  const outM = mat({ tC: uv(null), tA: uv(null), tB: uv(null), uAO: uv(0), uPx: v2(), uE: uv(1), uB: uv(0), uG: { value: new T.Vector4(1, 1, 0, 0) }, uX: { value: new T.Vector4() }, uSh: { value: new T.Vector4() }, uT: uv(0) }, AOF + IGN + FFR.GLSL.TONE + `
    uniform sampler2D tB; uniform vec2 uPx; uniform float uE, uB, uT; uniform vec4 uG, uX, uSh; varying vec2 vU;            // uX: sharpen, vignette, –, –   uSh: sun on screen, strength
    vec3 w1(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); } vec3 w2(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.02); }
    void main() {
      vec3 c = sc(vU).rgb;
      if (uX.x > 0.0) { vec3 m = w1(c), a = w1(sc(vU + vec2(uPx.x, 0.0)).rgb), b = w1(sc(vU - vec2(uPx.x, 0.0)).rgb), d = w1(sc(vU + vec2(0.0, uPx.y)).rgb), e = w1(sc(vU - vec2(0.0, uPx.y)).rgb), lo = min(m, min(min(a, b), min(d, e))), hi = max(m, max(max(a, b), max(d, e))); c = w2(clamp(m + (m - (a + b + d + e) * 0.25) * uX.x, lo, hi)); }
      vec3 bl = vec3(0.0); if (uB > 0.0) { bl = texture2D(tB, vU).rgb; c += bl * uB; }
      if (uSh.z > 0.0) { vec2 dv = (uSh.xy - vU) / 14.0; vec3 s = vec3(0.0); float j = ign(gl_FragCoord.xy), k = 1.0; for (int i = 0; i < 14; i++) { s += texture2D(tB, vU + dv * (float(i) + j)).rgb * k; k *= 0.93; } c += s / 14.0 * uSh.z; }
      c *= uE; if (uX.y > 0.0) { vec2 q = vU - 0.5; c *= 1.0 - uX.y * smoothstep(0.12, 0.62, dot(q, q) * 1.35); }
      float l = dot(c, vec3(0.2627, 0.678, 0.0593)); c = max(l + (c - l) * uG.y, 0.0); c *= vec3(1.0 + uG.z, 1.0, 1.0 - uG.z); c = pow(c / 0.18, vec3(uG.x)) * 0.18 + uG.w * 0.1;
      c = ffAgx(c); c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); c += (ign(gl_FragCoord.xy + 17.0) - 0.5) / 255.0; gl_FragColor = vec4(c, 1.0); }`);
  const fxM = mat({ tC: uv(null), uPx: v2() }, `uniform sampler2D tC; uniform vec2 uPx; varying vec2 vU; float L(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
    void main() { vec3 m = texture2D(tC, vU).rgb; float a = L(texture2D(tC, vU + vec2(-1.0, -1.0) * uPx).rgb), b = L(texture2D(tC, vU + vec2(1.0, -1.0) * uPx).rgb), c = L(texture2D(tC, vU + vec2(-1.0, 1.0) * uPx).rgb), d = L(texture2D(tC, vU + uPx).rgb), M = L(m), lo = min(M, min(min(a, b), min(c, d))), hi = max(M, max(max(a, b), max(c, d)));
      if (hi - lo < max(0.03, hi * 0.10)) { gl_FragColor = vec4(m, 1.0); return; } vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); float rd = max((a + b + c + d) * 0.03125, 0.0078125), q = 1.0 / (min(abs(dir.x), abs(dir.y)) + rd); dir = clamp(dir * q, -8.0, 8.0) * uPx;
      vec3 A = 0.5 * (texture2D(tC, vU + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tC, vU + dir * (2.0 / 3.0 - 0.5)).rgb), B = A * 0.5 + 0.25 * (texture2D(tC, vU - dir * 0.5).rgb + texture2D(tC, vU + dir * 0.5).rgb); float lb = L(B); gl_FragColor = vec4(lb < lo || lb > hi ? A : B, 1.0); }`);

  function pass(m, rt) { qm.material = m; r.setRenderTarget(rt || null); raw.call(r, qs, qcam); }
  const mode = () => { if (!can) return 0; return S.get("ao") > 0 || S.get("aa") > 1 || S.get("bloom") > 0 || S.get("blur") > 0 || S.get("scale") < 1 || S.get("dyn") ? 2 : S.get("aa") === 1 ? 1 : 0; };        // 2 full pipeline, 1 straight + FXAA, 0 straight to the screen
  const _sz = new T.Vector2();
  function free() { if (!R) return; for (const k of Object.keys(R)) { const v = R[k]; if (Array.isArray(v)) v.forEach(x => x.dispose()); else if (v && v.dispose) v.dispose(); } R = null; }
  function targets(md) {
    r.getDrawingBufferSize(_sz); const k = md === 2 ? S.get("scale") * dyn : 1, w = Math.max(2, Math.round(_sz.x * k)), h = Math.max(2, Math.round(_sz.y * k)), aa = md === 2 && S.get("aa") > 1 ? S.get("aa") : 0, key = [md, w, h, aa, S.get("ao") > 0, S.get("bloom") > 0, S.get("aa") === 1].join(); if (R && R.key === key) return R; free(); R = { key, w, h }; W = w; H = h;
    if (md === 1) { R.main = new T.WebGLRenderTarget(w, h, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false }); R.main.texture.encoding = T.sRGBEncoding; return R; }
    const o = { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, stencilBuffer: false };
    R.main = aa ? new T.WebGLMultisampleRenderTarget(w, h, o) : new T.WebGLRenderTarget(w, h, o); if (aa) R.main.samples = Math.min(aa, r.capabilities.maxSamples || 4); R.depth = R.main.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType); R.main.depthTexture.minFilter = R.main.depthTexture.magFilter = T.NearestFilter;
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2), ldr = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false }, hdr = Object.assign({}, o, { depthBuffer: false });
    if (S.get("ao") > 0) { R.a1 = new T.WebGLRenderTarget(hw, hh, ldr); R.a2 = new T.WebGLRenderTarget(hw, hh, ldr); }
    if (S.get("bloom") > 0) { R.dn = []; R.up = []; for (let i = 0, a = hw, b = hh; i < 5 && Math.min(a, b) > 8; i++) { a = Math.ceil(a / 2); b = Math.ceil(b / 2); R.dn.push(new T.WebGLRenderTarget(a, b, hdr)); R.up.push(new T.WebGLRenderTarget(a, b, hdr)); } }
    if (S.get("aa") === 1) { R.ldr = new T.WebGLRenderTarget(_sz.x, _sz.y, ldr); }
    return R;
  }
  function spare(n) { return R[n] || (R[n] = new T.WebGLRenderTarget(R.w, R.h, { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false })); }

  // ---------------------------------------------------------------- shadows
  const SHQ = [null, { near: 1024, ext: 19, far: 0 }, { near: 2048, ext: 44, far: 1024, fext: 210 }, { near: 2048, ext: 36, far: 2048, fext: 270 }, { near: 4096, ext: 42, far: 2048, fext: 330 }];
  const _a = new T.Vector3(), _b = new T.Vector3(), _d = new T.Vector3(), _c = new T.Vector3();
  function shadowSetup(scene, sun) {
    { const t = S.get("shadow") > 2 ? T.PCFShadowMap : T.PCFSoftShadowMap; if (r.shadowMap.type !== t) { r.shadowMap.type = t; for (const sc of LIGHT.scenes) sc.traverse(m => { if (m.material) for (const x of [].concat(m.material)) x.needsUpdate = true; }); } }      // which filter the shaders carry
    const o = scene.userData.ffO, want = r.shadowMap.enabled && settings.shadows !== false && S.get("shadow") > 0, Q = SHQ[S.get("shadow")] || SHQ[1], ds = [0.72, 1, 1.35][S.get("shDist")], near = Math.min(Q.near, typeof GFX !== "undefined" ? GFX.runtimeParams().shadow || Q.near : Q.near), key = [want, near, ds, S.get("shadow"), o.ext || 1].join(); if (sun.castShadow !== want) sun.castShadow = want;
    if (o.shKey !== key) { o.shKey = key; const c = sun.shadow.camera, e = (o.ext0 = Q.ext * (o.ext || 1)); if (sun.shadow.mapSize.x !== near) { sun.shadow.mapSize.set(near, near); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } Object.assign(c, { left: -e, right: e, top: e, bottom: -e, near: 10, far: 330 }); c.updateProjectionMatrix(); sun.shadow.bias = -0.00035; sun.shadow.normalBias = 0.035;
      if (want && Q.far) { if (!o.sun2) { o.sun2 = new T.DirectionalLight(0xffffff, 0); o.sun2.name = "far shadows"; } const s2 = o.sun2, f = Q.fext * ds; if (!s2.parent) scene.add(s2, s2.target); s2.castShadow = true; s2.shadow.autoUpdate = false; if (s2.shadow.mapSize.x !== Q.far) { s2.shadow.mapSize.set(Q.far, Q.far); if (s2.shadow.map) { s2.shadow.map.dispose(); s2.shadow.map = null; } } Object.assign(s2.shadow.camera, { left: -f, right: f, top: f, bottom: -f, near: 10, far: 1200 }); s2.shadow.camera.updateProjectionMatrix(); s2.shadow.bias = -0.0009; s2.shadow.normalBias = 0.25; o.fext = f; o.farAt = null; }
      else if (o.sun2 && o.sun2.parent) { scene.remove(o.sun2, o.sun2.target); if (o.sun2.shadow.map) { o.sun2.shadow.map.dispose(); o.sun2.shadow.map = null; } } }
    return want;
  }
  function snap(l, at, dir, dist, texel) {                            // moves the light in whole texels of its own map, so the edges of still shadows never crawl
    _a.set(0, 1, 0).cross(dir).normalize(); if (_a.lengthSq() < 0.5) _a.set(1, 0, 0); _b.crossVectors(dir, _a); const x = Math.round(at.dot(_a) / texel) * texel, y = Math.round(at.dot(_b) / texel) * texel, z = at.dot(dir);
    l.target.position.set(0, 0, 0).addScaledVector(_a, x).addScaledVector(_b, y).addScaledVector(dir, z); l.position.copy(l.target.position).addScaledVector(dir, dist); l.updateMatrixWorld(); l.target.updateMatrixWorld();
  }
  function shadows(scene, camera, st) {
    const o = scene.userData.ffO, sun = o && o.sun; if (!sun) { U.ffSh.value.x = 0; return; } const on = shadowSetup(scene, sun);
    if (!on) { U.ffSh.value.x = 0; return; } _d.fromArray(st.ldir); _d.y = Math.max(_d.y, 0.13); _d.normalize(); const mp = sun.shadow.mapSize.x, tex = 2 * o.ext0 / mp;
    camera.getWorldDirection(_c); const fl = Math.hypot(_c.x, _c.z) || 1, at = new T.Vector3(camera.position.x + _c.x / fl * o.ext0 * 0.55, 0, camera.position.z + _c.z / fl * o.ext0 * 0.55); if (o.focus) { const f = o.focus(); if (f) at.copy(f); }
    snap(sun, at, _d, 160, tex); sun.shadow.radius = Math.max(1, st.soft / tex); U.ffSh.value.y = st.soft; U.ffSh.value.z = 320;
    if (o.sun2 && o.sun2.parent) { const f = o.fext; at.set(camera.position.x + _c.x / fl * f * 0.45, 0, camera.position.z + _c.z / fl * f * 0.45); const mv = !o.farAt || o.farAt.distanceTo(at) > f * 0.22 || o.farD.dot(_d) < 0.99995 || o.farN !== (o.farStamp || 0); if (mv) { o.farAt = at.clone(); o.farD = _d.clone(); o.farN = o.farStamp || 0; snap(o.sun2, at, _d, 600, 2 * f / o.sun2.shadow.mapSize.x); o.sun2.shadow.needsUpdate = true; } U.ffSh.value.x = o.sun2.shadow.map || mv ? 1 : 0; } else U.ffSh.value.x = 0;
  }

  // ---------------------------------------------------------------- one frame
  const prevVP = new T.Matrix4(), VP = new T.Matrix4(), IV = new T.Matrix4(), pp = new T.Vector3(), pd = new T.Vector3(), cd = new T.Vector3(); let pScene = null, pT = 0, adapt = 1, cine = null, cineK = 0;
  // the first frame of a new place draws everything once, in view or not, so that no shader or model has to be prepared later in the middle of a race
  function draw(scene, camera) {
    if (scene.userData.ffWarm || !scene.userData.ffLight) return raw.call(r, scene, camera); scene.userData.ffWarm = true;
    const L = []; scene.traverse(m => { if (m.frustumCulled && (m.isMesh || m.isPoints || m.isLine)) { L.push(m); m.frustumCulled = false; } }); try { raw.call(r, scene, camera); } finally { for (const m of L) m.frustumCulled = true; }
  }
  function render(scene, camera) {
    if (r.getRenderTarget() !== null) return raw.call(r, scene, camera);
    r.info.reset(); shadowCount.calls = shadowCount.tris = 0; const now = performance.now(), dt = Math.min(0.1, Math.max(0.001, (now - pT) / 1000)); pT = now; camera.updateMatrixWorld();
    const st = LIGHT.use(scene, camera), o = scene.userData.ffO || {}; if (st) shadows(scene, camera, st); else U.ffSh.value.x = 0;
    // the eye (and the camera) opens up indoors, over about a second
    const md = mode(), inside = st && o.indoors ? o.indoors(camera) : 0, wantA = 1 + 1.7 * inside; adapt = scene !== pScene || now - POST.cutAt < 60 ? wantA : adapt + (wantA - adapt) * Math.min(1, dt * 1.8);
    // looking towards a low sun the picture stops down, as an eye or a camera does; the land in front keeps its colour instead of washing out
    let stop = 1; if (st && st.glare > 0) { _d.fromArray(st.dir); const e = camera.matrixWorld.elements, f = Math.max(0, -(e[8] * _d.x + e[9] * _d.y + e[10] * _d.z)); stop = 1 - 0.58 * st.glare * f * f * (1 - 0.8 * inside); }
    if (st) r.toneMappingExposure = st.expo * adapt * stop * (o.expo || 1); else if (o.lamp) r.toneMappingExposure = o.lamp; U.ffQ2.value.z = r.toneMappingExposure;      // rooms lit by their own lamps say how bright they are
    const g = S.get("grade") && st ? st.grade : [1, 1, 0, 0];
    if (md < 2) { r.toneMapping = T.CustomToneMapping; if (md === 1) { targets(1); r.setRenderTarget(R.main); draw(scene, camera); fxM.uniforms.tC.value = R.main.texture; fxM.uniforms.uPx.value.set(1 / R.w, 1 / R.h); pass(fxM, null); r.setRenderTarget(null); } else draw(scene, camera); pScene = scene; cine = null; return; }
    targets(2); r.toneMapping = T.NoToneMapping; r.setRenderTarget(R.main); U.ffSh.value.w = 1; draw(scene, camera); U.ffSh.value.w = 0; const calls = r.info.render.calls, tris = r.info.render.triangles;
    const th = Math.tan(camera.fov * Math.PI / 360), as = camera.aspect; PU.tD.value = R.depth; PU.uP.value.set(camera.near, camera.far, th * as, th); PU.uPx.value.set(1 / R.w, 1 / R.h);
    const aoQ = S.get("ao"); let ao = 0;
    if (aoQ > 0) { ao = o.ao || 1; aoM.uniforms.uQ.value = [0, 7, 12, 20][aoQ]; _d.fromArray(st ? st.ldir : [0, 1, 0]).transformDirection(camera.matrixWorldInverse); aoM.uniforms.uSunV.value.set(_d.x, _d.y, _d.z, st && aoQ > 1 && st.cov < 0.5 && r.shadowMap.enabled && !o.noContact ? 0.9 : 0); pass(aoM, R.a1); blurM.uniforms.tA.value = R.a1.texture; blurM.uniforms.uDir.value.set(1 / R.a1.width, 0); pass(blurM, R.a2); blurM.uniforms.tA.value = R.a2.texture; blurM.uniforms.uDir.value.set(0, 1 / R.a1.height); pass(blurM, R.a1); }
    let src = R.main.texture, aoN = ao; const aT = aoQ > 0 ? R.a1.texture : null;
    if (S.get("refl") > 1 && st && U.ffWet.value.y > 0.02) { const u = rfM.uniforms; u.tC.value = src; u.tA.value = aT; u.uAO.value = aoN; u.uN.value = S.get("refl") > 2 ? 34 : 16; u.uUp.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse); const b = spare("rf"); pass(rfM, b); src = b.texture; aoN = 0; }
    // motion blur: only the camera's own movement; nothing on the first frame after a cut
    const kb = S.get("blur"); camera.getWorldDirection(cd); VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); const cut = scene !== pScene || pp.distanceTo(camera.position) > 4 || cd.dot(pd) < 0.93 || now - POST.cutAt < 60;
    if (kb > 0 && !cut) { const u = mbM.uniforms; u.tC.value = src; u.tA.value = aT; u.uAO.value = aoN; u.uPrev.value.copy(prevVP); u.uInv.value.copy(IV.copy(VP).invert()); u.uK.value = 0.55 * kb * Math.min(2, (1 / 60) / dt); const b = spare("mb"); pass(mbM, b); src = b.texture; aoN = 0; }
    prevVP.copy(VP); pp.copy(camera.position); pd.copy(cd);
    cineK += ((cine ? 1 : 0) - cineK) * (cut ? 1 : Math.min(1, dt * 4)); const wantDof = cine && cine.focus && S.get("dof");
    if (wantDof) { const u = dofM.uniforms; u.tC.value = src; u.tA.value = aT; u.uAO.value = aoN; u.uF.value.set(cine.focus, cine.range != null ? cine.range : cine.focus * 0.18, (cine.k || 1) * 1.1, 0.0085 * (cine.k || 1)); const b = spare("df"); pass(dofM, b); src = b.texture; aoN = 0; }
    const bq = S.get("bloom"); if (bq) { let t = R.main.texture, w = R.w, h = R.h; const e = r.toneMappingExposure; for (let i = 0; i < R.dn.length; i++) { dnM.uniforms.tC.value = t; dnM.uniforms.uPx.value.set(1 / w, 1 / h); dnM.uniforms.uT.value = i ? 0 : 3.6 / e; pass(dnM, R.dn[i]); t = R.dn[i].texture; w = R.dn[i].width; h = R.dn[i].height; } for (let i = R.dn.length - 2; i >= 0; i--) { upM.uniforms.tC.value = t; upM.uniforms.tB.value = R.dn[i].texture; upM.uniforms.uPx.value.set(1 / w, 1 / h); pass(upM, R.up[i]); t = R.up[i].texture; w = R.up[i].width; h = R.up[i].height; } }
    const u = outM.uniforms; u.tC.value = src; u.tA.value = aT; u.uAO.value = aoN; u.tB.value = bq ? R.up[0].texture : null; u.uB.value = [0, 0.055, 0.12][bq]; u.uPx.value.set(1 / R.w, 1 / R.h); u.uE.value = r.toneMappingExposure; u.uG.value.fromArray(g); u.uX.value.set(R.w < _sz.x ? 0.75 : 0.38, 0.30 * cineK, 0, 0);
    u.uSh.value.z = 0; if (bq && st && S.get("vol") > 0 && st.cov < 0.5 && st.el > -1) { _d.fromArray(st.dir); const fw = _d.dot(cd); if (fw > 0.15) { _a.copy(camera.position).addScaledVector(_d, 1000).project(camera); if (Math.abs(_a.x) < 1.7 && Math.abs(_a.y) < 1.7) u.uSh.value.set(_a.x * 0.5 + 0.5, _a.y * 0.5 + 0.5, [0, 0.030, 0.055, 0.085][S.get("vol")] * Math.min(1, (fw - 0.15) * 2) * (st.mist > 0.002 ? 1.5 : 1), 0); } }
    if (R.ldr) { pass(outM, R.ldr); fxM.uniforms.tC.value = R.ldr.texture; fxM.uniforms.uPx.value.set(1 / _sz.x, 1 / _sz.y); pass(fxM, null); } else pass(outM, null);
    r.setRenderTarget(null); r.info.render.calls = calls; r.info.render.triangles = tris; pScene = scene; cine = null; if (S.get("dyn")) dynamic(dt);
  }
  // dynamic resolution: the 3D picture shrinks a step when frames run long and grows back when there is room; the interface stays sharp
  const DR = { a: 0, n: 0, ok: 0 }; function dynamic(dt) { DR.a += dt * 1000; if (++DR.n < 40) return; const m = DR.a / DR.n, lim = S.get("fps") === 30 ? 33.4 : S.get("fps") === 120 ? 8.4 : 16.8; DR.a = DR.n = 0; if (m > lim * 1.12 && dyn > 0.6) { dyn = Math.max(0.6, dyn - 0.1); DR.ok = 0; } else if (m < lim * 1.03) { if (++DR.ok > 5 && dyn < 1) { dyn = Math.min(1, dyn + 0.1); DR.ok = 0; } } else DR.ok = 0; }
  r.render = render;
  FFR.onApply(() => { if (!S.get("dyn")) dyn = 1; for (const s of LIGHT.scenes) if (s.userData.ffO) s.userData.ffO.shKey = null; });
  return { render, raw, can, cutAt: -1e9, cut() { POST.cutAt = performance.now(); }, cinema(o) { cine = o; }, get mode() { return mode(); }, get size() { return R ? [R.w, R.h] : null; }, get scale() { return S.get("scale") * dyn; }, free, SHQ, shadowCount };
})();
