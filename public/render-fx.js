'use strict';
/* =====================================================================
   FINAL FURLONG — LIGHT IN THE AIR (graphics update 1 of 4)
   Soft shafts of daylight through the open fronts of the stables, and the dust that hangs in them. Two draws for the whole building.
   Both follow the same sun as everything else (LIGHT) and the "Light shafts and dust" setting. Purely visual.
   ===================================================================== */
const RFX = (() => {
  const T = THREE, U = FFR.U;
  // o: { rooms: [{a,b}], bays: [[x0, x1, y0, y1, z]] } — the openings, all facing +z
  function stables(scene, o) {
    const g = new T.Group(); g.name = "stable light"; const S = { sun: { value: new T.Vector3(0, 1, 0) }, col: { value: new T.Vector3() }, k: { value: 0 }, dust: { value: new T.Vector3() }, t: { value: 0 }, h: { value: 700 }, n: { value: FFR.noise.a } };
    const N = 5, pos = [], bay = [], end = [], idx = [];                                   // each opening: a few thin sheets, one behind the other across its width, swept along the light
    for (const [x0, x1, y0, y1, z] of o.bays) for (let i = 0; i < N; i++) { const x = x0 + (x1 - x0) * (i + 0.5) / N, b = pos.length / 3; for (const [y, e] of [[y0, 0], [y1, 0], [y0, 1], [y1, 1]]) { pos.push(x, y, z); end.push(e); bay.push(i / N, y); } idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
    const sg = new T.BufferGeometry(); sg.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); sg.setAttribute("aE", new T.Float32BufferAttribute(end, 1)); sg.setAttribute("aB", new T.Float32BufferAttribute(bay, 2)); sg.setIndex(idx);
    const back = Math.min(...o.rooms.map(r => r.a[2])), sm = new T.ShaderMaterial({ uniforms: S, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      vertexShader: `attribute float aE; attribute vec2 aB; uniform vec3 sun; varying vec3 vP; varying float vE; varying vec2 vB; void main() { vec3 p = position, d = -sun; float len = min((position.z - (${back.toFixed(2)})) / max(-d.z, 0.05), (p.y + 1.2) / max(-d.y, 0.05)); p += d * len * aE; vP = p; vE = aE; vB = aB; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform vec3 col; uniform float k, t; uniform sampler2D n; varying vec3 vP; varying float vE; varying vec2 vB; void main() { if (vP.y < 0.05) discard; float a = texture2D(n, vec2(vB.x * 2.7 + vP.y * 0.13 + t * 0.004, vP.z * 0.11 - t * 0.006)).r; float f = smoothstep(0.0, 0.10, vE) * smoothstep(1.0, 0.25, vE) * smoothstep(0.05, 0.6, vP.y); gl_FragColor = vec4(col * k * f * (0.35 + 1.1 * a), 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }` });
    const shafts = new T.Mesh(sg, sm); shafts.frustumCulled = false; shafts.renderOrder = 8; g.add(shafts);
    const M = 420, dp = new Float32Array(M * 3), ds = new Float32Array(M * 2); let s = 4242; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296, w = o.rooms.map(q => q.b[0] - q.a[0]), W = w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < M; i++) { let q = r() * W, j = 0; while (j < w.length - 1 && q > w[j]) q -= w[j++]; const m = o.rooms[j]; dp[i * 3] = m.a[0] + r() * w[j]; dp[i * 3 + 1] = 0.3 + r() * 2.5; dp[i * 3 + 2] = m.a[2] + r() * (m.b[2] - m.a[2]); ds[i * 2] = r(); ds[i * 2 + 1] = 0.5 + r(); }
    const dg = new T.BufferGeometry(); dg.setAttribute("position", new T.BufferAttribute(dp, 3)); dg.setAttribute("aS", new T.BufferAttribute(ds, 2));
    const dm = new T.ShaderMaterial({ uniforms: S, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: `attribute vec2 aS; uniform float t, h; varying float vA; void main() { vec3 p = position; float q = t * 0.05 * aS.y + aS.x * 6.28; p += vec3(sin(q * 2.1 + aS.x * 9.0) * 0.35, sin(q * 1.3) * 0.28, cos(q * 1.7 + aS.y * 5.0) * 0.35); vec4 m = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; float d = -m.z; gl_PointSize = clamp(h * 0.0052 * aS.y / max(d, 0.4), 1.0, 5.0); vA = smoothstep(9.0, 3.0, d) * smoothstep(0.3, 0.9, d) * (0.35 + 0.65 * abs(sin(q * 5.0 + aS.x * 40.0))); }`,
      fragmentShader: `uniform vec3 dust; varying float vA; void main() { vec2 q = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(q)) * vA; if (a < 0.01) discard; gl_FragColor = vec4(dust * a, 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }` });
    const dust = new T.Points(dg, dm); dust.frustumCulled = false; dust.renderOrder = 9; g.add(dust); scene.add(g);
    function update(cam, st) {
      const v = FFR.S.get("vol"); g.visible = v > 0 && !!st; if (!g.visible) return; let near = 1e9; for (const q of o.rooms) { const x = Math.max(q.a[0] - cam.position.x, 0, cam.position.x - q.b[0]), z = Math.max(q.a[2] - cam.position.z, 0, cam.position.z - q.b[2]); near = Math.min(near, Math.hypot(x, z)); } g.visible = near < 26; if (!g.visible) return;
      S.t.value = performance.now() / 1000; S.h.value = renderer.domElement.height; S.sun.value.fromArray(st.dir); const on = st.cov < 0.5 && st.el > 3 && st.dir[2] > 0.12, c = st.sunC, b = st.sunI * [0, 0.010, 0.017, 0.024][v]; shafts.visible = on && v > 1; S.col.value.set(c[0], c[1], c[2]); S.k.value = b;
      dust.visible = near < 6; const l = (on ? st.sunI * 0.10 : 0) + st.E * 0.020; S.dust.value.set(l, l * 0.94, l * 0.82); dg.setDrawRange(0, [0, 140, 280, 420][v]);
    }
    return { update, dispose() { scene.remove(g); sg.dispose(); dg.dispose(); sm.dispose(); dm.dispose(); } };
  }
  return { stables };
})();
