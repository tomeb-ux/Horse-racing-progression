'use strict';
/* =====================================================================
   FINAL FURLONG — HANDS ON THE HORSE
   What the wash, the groom, the tacking up and the feeding share:
   • a surface: a few hundred points of this horse's own near side, followed as it breathes and shifts, which the mouse can point at;
   • coverage: how much of the coat the water or the brush has really been over (this, not a timer, is the progress), painted into the coat as it happens;
   • the grooming place on the verandah, where the horse stands side-on and tied, and the person walks along it and reaches with the brush;
   • tacking up: pad, saddle, girth and bridle are fetched from the stand and go on one after the other;
   • feeding: the bucket is carried over, tipped into the manger, and the horse eats;
   • the lead rope: a rope with weight between the hand and the bit ring.
   Nothing here gives a reward: farm-care.js applies the career's own rules when the job is finished.
   ===================================================================== */
const FARMHANDS = (() => {
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, mix = (a, b, k) => a + (b - a) * k, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const MW = 64, MH = 48, U0 = -1.4, U1 = 1.8, Y1 = 2.4;                                     // the coat map covers this horse's bind pose from the side
  let F = null, G = null, base = null, clock = 0; const _a = V(), _b = V(), _c = V(), _d = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _x = V(1, 0, 0);

  // ---------------------------------------------------------------- the surface
  const cache = new WeakMap();
  function points(mesh) {
    let P = cache.get(mesh.geometry); if (P) return P; const g = mesh.geometry, p = g.attributes.position, n = g.attributes.normal, hr = g.attributes.hair, cell = {}; P = [];
    for (let i = 0; i < p.count; i++) { if (hr && hr.getX(i) > 0.3) continue; const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (z > -0.02 || n.getZ(i) > -0.12 || x > 1.36 || y < 0.1) continue; const k = Math.round(x / 0.055) + "," + Math.round(y / 0.055); if (!cell[k] || cell[k].z > z + 0.02) cell[k] = { i, x, y, z }; }
    for (const k in cell) P.push(cell[k]); cache.set(g, P); return P;
  }
  // regionOf(x, y): which named part a point belongs to. The surface keeps each point's coverage (0…1)
  function surface(g, regionOf, n) {
    const mesh = g.userData.mesh, src = points(mesh), N = src.length, S = { mesh, g, n, N, src, pos: new Float32Array(N * 3), w: new Float32Array(N), r: src.map(q => regionOf(q.x, q.y)), cnt: new Float32Array(n), prog: new Float32Array(n), at: 0, first: true };
    S.r.forEach(r => S.cnt[r]++);
    S.follow = () => { const step = S.first ? 1 : 2; for (let k = S.first ? 0 : S.at; k < N; k += step) { mesh.boneTransform(src[k].i, _a); _a.applyMatrix4(mesh.matrixWorld); S.pos[k * 3] = _a.x; S.pos[k * 3 + 1] = _a.y; S.pos[k * 3 + 2] = _a.z; } S.at ^= 1; S.first = false; };
    // where a ray meets the coat: the point nearest to the ray, smoothed over its neighbours. out: { hit, p, bx, by, r }
    S.pick = (o, d, out) => {
      let bk = -1, bs = 1e9, bt = 0; for (let k = 0; k < N; k++) { const x = S.pos[k * 3] - o.x, y = S.pos[k * 3 + 1] - o.y, z = S.pos[k * 3 + 2] - o.z, t = x * d.x + y * d.y + z * d.z, q = Math.sqrt(Math.max(0, x * x + y * y + z * z - t * t)); if (q > 0.14) continue; const s = q + t * 0.03; if (s < bs) { bs = s; bk = k; bt = t; } }
      out.hit = bk >= 0; if (bk < 0) return out; let W = 0, X = 0, Y = 0, Z = 0, bx = 0, by = 0;
      for (let k = 0; k < N; k++) { const x = S.pos[k * 3] - o.x, y = S.pos[k * 3 + 1] - o.y, z = S.pos[k * 3 + 2] - o.z, t = x * d.x + y * d.y + z * d.z; if (Math.abs(t - bt) > 0.22) continue; const q2 = x * x + y * y + z * z - t * t; if (q2 > 0.02) continue; const w = 1 / (q2 * q2 + 1e-6); W += w; X += w * S.pos[k * 3]; Y += w * S.pos[k * 3 + 1]; Z += w * S.pos[k * 3 + 2]; bx += w * src[k].x; by += w * src[k].y; }
      if (!W) { W = 1; X = S.pos[bk * 3]; Y = S.pos[bk * 3 + 1]; Z = S.pos[bk * 3 + 2]; bx = src[bk].x; by = src[bk].y; }
      out.p.set(X / W, Y / W, Z / W); out.bx = bx / W; out.by = by / W; out.r = S.r[bk]; return out;
    };
    // work the coat round a point of the bind pose: `rate` per second in the middle, less towards the edge
    S.cover = (bx, by, rad, rate, dt) => { const r2 = rad * rad; for (let k = 0; k < N; k++) { const dx = src[k].x - bx, dy = src[k].y - by, d2 = dx * dx + dy * dy; if (d2 < r2) S.w[k] = Math.min(1, S.w[k] + rate * dt * (1.15 - d2 / r2)); } paint(S, bx, by, rad, rate * dt); S.sum(); };
    S.fill = (r, v) => { for (let k = 0; k < N; k++) if (S.r[k] === r && S.w[k] < v) S.w[k] = v; paintAll(S); S.sum(); };                 // a whole part at once (the assisted mode)
    S.sum = () => { S.prog.fill(0); for (let k = 0; k < N; k++) S.prog[S.r[k]] += S.w[k]; for (let r = 0; r < n; r++) S.prog[r] = S.cnt[r] ? Math.min(1, S.prog[r] / S.cnt[r] / 0.86) : 1; };
    return S;
  }
  // ---------------------------------------------------------------- the coat map (red: wet, green: dust) — one small texture for the one horse being worked with
  let map = null;
  function coatMap() { if (!map) { const data = new Uint8Array(MW * MH * 4); map = { data, f: new Float32Array(MW * MH), tex: new THREE.DataTexture(data, MW, MH, THREE.RGBAFormat) }; map.tex.magFilter = map.tex.minFilter = THREE.LinearFilter; } return map; }
  function mapOn(g, kind, v) { const U = horseCoat(g); if (!U) return; const m = coatMap(); U.uCoatMap.value = m.tex; U.uMapOn.value.set(kind === "wet" ? v : 0, kind === "dust" ? v : 0); }
  function mapStart(S, kind) { const m = coatMap(); m.kind = kind; m.f.fill(0); push(); mapOn(S.g, kind, 1); }
  function mapOff(g) { const U = g.userData.coatU; if (U) U.uMapOn.value.set(0, 0); }
  function push() { const m = map, d = m.data; for (let i = 0; i < m.f.length; i++) { const v = m.f[i] * 255 | 0; d[i * 4] = v; d[i * 4 + 1] = 255 - v; d[i * 4 + 3] = 255; } m.tex.needsUpdate = true; }
  function paint(S, bx, by, rad, v) { const m = coatMap(), u = (bx - U0) / (U1 - U0) * MW, w = by / Y1 * MH, ru = rad / (U1 - U0) * MW * 1.15, rw = rad / Y1 * MH * 1.15; for (let j = Math.max(0, w - rw | 0); j <= Math.min(MH - 1, w + rw + 1); j++) for (let i = Math.max(0, u - ru | 0); i <= Math.min(MW - 1, u + ru + 1); i++) { const dx = (i + 0.5 - u) / ru, dy = (j + 0.5 - w) / rw, d = dx * dx + dy * dy; if (d < 1) { const k = j * MW + i; m.f[k] = Math.min(1, m.f[k] + v * (1.15 - d)); } } push(); }
  function paintAll(S) { const m = coatMap(), cu = MW / (U1 - U0) * 0.055, cv = MH / Y1 * 0.055; for (let k = 0; k < S.N; k++) { const q = S.src[k], w = S.w[k]; if (!w) continue; const u = (q.x - U0) / (U1 - U0) * MW, v = q.y / Y1 * MH; for (let j = Math.max(0, Math.floor(v - cv)); j <= Math.min(MH - 1, v + cv); j++) for (let i = Math.max(0, Math.floor(u - cu)); i <= Math.min(MW - 1, u + cu); i++) { const c = j * MW + i; if (m.f[c] < w) m.f[c] = w; } } push(); }

  // ---------------------------------------------------------------- the arms (over whatever pose the figure has): the pose is kept and handed back before the next one
  function keep(fig) { if (base) return; const P = fig.parts; base = [P.torsoG, P.chest, P.neckG, P.headG, P.armR.sh, P.armR.el, P.armR.hand, P.armR.fing, P.armL.sh, P.armL.el, P.armL.hand, P.armL.fing, P.legL.hip, P.legL.knee, P.legL.ankle, P.legR.hip, P.legR.knee, P.legR.ankle].map(b => [b, b.quaternion.clone()]); }
  function pre() { if (!base) return; for (const [b, q] of base) b.quaternion.copy(q); base = null; }
  function ik(arm, T, px, py, pz, w) {
    const sh = arm.sh, el = arm.el, a = el.position.length(), b = arm.hand.position.length(); _m.copy(sh.parent.matrixWorld).invert(); _a.copy(T).applyMatrix4(_m).sub(sh.position); const d = clamp(_a.length(), 0.1, (a + b) * 0.992); _a.normalize();
    const cE = clamp((d * d - a * a - b * b) / (2 * a * b), -1, 1), E = Math.acos(cE); _b.set(0, -a - b * cE, b * Math.sin(E)).normalize(); _q.setFromUnitVectors(_b, _a); _c.set(0, -a, 0).applyQuaternion(_q); _c.addScaledVector(_a, -_c.dot(_a)); _d.set(px, py, pz).transformDirection(_m); _d.addScaledVector(_a, -_d.dot(_a));
    if (_c.lengthSq() > 1e-6 && _d.lengthSq() > 1e-6) { _c.normalize(); _d.normalize(); const an = Math.atan2(_b.crossVectors(_c, _d).dot(_a), _c.dot(_d)); _q2.setFromAxisAngle(_a, an); _q.premultiply(_q2); }
    sh.quaternion.slerp(_q, w); _q.setFromAxisAngle(_x, -E); el.quaternion.slerp(_q, w); sh.updateMatrixWorld(true);
  }
  // bend and crouch by how low the hands have to go, then reach. L may be null
  function reach(fig, face, R, L, k, st, dt, up) {
    keep(fig); const P = fig.parts, low = up ? 0 : clamp((1.25 - R.y) / 1.0, 0, 1) * k, hi = clamp((R.y - 1.55) / 0.5, 0, 1) * k; st.crouch = mix(st.crouch || 0, low * 0.55, Math.min(1, dt * 5)); st.bend = mix(st.bend || 0, 0.1 * k + 0.45 * low - 0.06 * hi, Math.min(1, dt * 5));
    const dq = (b, x) => { _q.setFromAxisAngle(_x, x); b.quaternion.multiply(_q); }, th = st.crouch; if (th > 0.002) { for (const l of [P.legL, P.legR]) { dq(l.hip, -th); dq(l.knee, 2 * th); dq(l.ankle, -th); } P.pelvis.position.y -= 0.86 * (1 - Math.cos(th)); }
    dq(P.torsoG, st.bend); dq(P.neckG, -st.bend * 0.3); dq(P.headG, 0.12 * k + 0.1 * low - 0.1 * hi); fig.root.updateMatrixWorld(true); const rx = Math.cos(face), rz = Math.sin(face);
    ik(P.armR, R, rx * 0.6, -1, rz * 0.6, ease(k)); if (L) ik(P.armL, L, -rx * 0.6, -1, -rz * 0.6, ease(k)); void 0;
  }

  // ---------------------------------------------------------------- grooming, tacking up, feeding: one session at a time, run by farm-care.js
  const REG = ["Neck", "Shoulder", "Back", "Barrel", "Hindquarters", "Legs"];
  const regionOf = (x, y) => y < 0.96 ? 5 : x + 0.45 * (y - 1.45) > 0.75 ? 0 : x > 0.36 ? 1 : x < -0.45 ? 4 : y > 1.42 ? 2 : 3;
  const own = { geo: [], mat: [] }; let stand = null, manger = null, grain = null;
  const M = o => { const m = new THREE.MeshStandardMaterial(o); m.color.convertSRGBToLinear(); own.mat.push(m); return m; }, mesh = (g, m, x, y, z, par, rx, ry, rz) => { own.geo.push(g); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx || 0, ry || 0, rz || 0); o.castShadow = true; o.receiveShadow = true; par.add(o); return o; };
  function props() {
    if (stand) return; const wood = M({ color: 0x7a5a38, roughness: 0.8 }), dark = M({ color: 0x20262a, roughness: 0.7 }), oats = M({ color: 0xc9a35c, roughness: 1 }), steel = M({ color: 0x9aa0a4, roughness: 0.4, metalness: 0.6 });
    stand = new THREE.Group(); stand.visible = false; mesh(new THREE.BoxGeometry(0.1, 0.08, 0.72), wood, 0, 1.0, 0, stand); for (const sx of [-1, 1]) for (const sz of [-0.28, 0.28]) mesh(new THREE.BoxGeometry(0.05, 1.06, 0.05), wood, sx * 0.17, 0.5, sz, stand, 0, 0, sx * 0.3); mesh(new THREE.BoxGeometry(0.42, 0.03, 0.56), wood, 0, 0.36, 0, stand); mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8), steel, 0, 0.86, 0.4, stand, Math.PI / 2, 0, 0); F.scene.add(stand);
    manger = new THREE.Group(); manger.visible = false; { const pr = [[0.02, 0], [0.17, 0], [0.225, 0.26], [0.235, 0.28], [0.21, 0.27], [0.155, 0.03], [0.02, 0.03]].map(q => new THREE.Vector2(q[0], q[1])); mesh(new THREE.LatheGeometry(pr, 22), dark, 0, 0, 0, manger); const oat = mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.05, 20), oats, 0, 0.06, 0, manger); oat.castShadow = false; manger.userData.oat = oat; for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.02, 0.05, 0.12), steel, s * 0.12, 0.27, -0.22, manger); } F.scene.add(manger);
    const n = 70, g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); own.geo.push(g); const pm = new THREE.PointsMaterial({ color: new THREE.Color(0xc9a35c).convertSRGBToLinear(), size: 0.013 }); own.mat.push(pm); grain = new THREE.Points(g, pm); grain.frustumCulled = false; grain.visible = false; grain.userData.d = Array.from({ length: n }, () => ({ t: -1, x: 0, y: 0, z: 0, vx: 0, vz: 0 })); F.scene.add(grain);
  }
  const spot = i => { const s = F.world.stalls[i]; return { x: clamp(s.x, F.world.stalls[0].x, 1e9), z: -20.55, y: 0.13 }; };
  // the horse is brought out of its box to stand side-on under the verandah, with its near side to the yard (a short fade), and put back afterwards
  function begin(kind, o) {
    if (G || !F) return false; props(); const g = o.g, sp = spot(o.i); G = { kind, g, i: o.i, hid: o.hid, fig: F.fig, t: 0, ph: 0, sp, from: [g.position.x, g.position.y, g.position.z, g.rotation.y], out: false, st: {}, sel: 0, u: 0, k: 0, aim: null, held: false, pk: { p: V(), hit: false, bx: 0, by: 0, r: 0 }, tgt: V(sp.x, 1.4, sp.z + 0.4), rx: sp.x + 0.4, step: 0, stt: 0, hurry: 1, done: false, quick: !!o.quick, tier: o.tier | 0, rev: !!o.reverse };
    G.led = !!o.led; if (kind === "feed") { const s = F.world.stalls[o.i]; G.bx = g.position.x; G.bz = g.position.z; manger.position.set(s.x + 0.02, 0.99, s.door + 0.25); manger.visible = true; manger.userData.oat.scale.setScalar(0.2); manger.userData.oat.position.y = 0.05; F.P.x = s.x + 3.4; F.P.z = -20.6; F.P.face = -Math.PI / 2 - 0.4; G.out = true; } return true;
  }
  function place() {
    const g = G.g, sp = G.sp; if (!G.led || Math.abs(g.position.z - sp.z) > 0.01) { g.position.set(sp.x, sp.y, sp.z); g.rotation.y = Math.PI; } g.updateMatrixWorld(true); G.out = true; F.P.x = sp.x + 0.9; F.P.z = sp.z + 1.05; F.P.face = 0;
    if (G.kind === "groom") { G.S = surface(g, regionOf, 6); G.S.follow(); mapStart(G.S, "dust"); }
    if (G.kind === "tack") { stand.position.set(sp.x - 2.15, sp.y, sp.z + 0.75); stand.visible = true; const T = g.userData.tack, body = g.userData.B.body; G.items = T.map((m, k) => { const h = new THREE.Mesh(m.geometry, m.material); h.scale.copy(m.scale); h.castShadow = true; h.position.set(stand.position.x + (k === 2 ? 0.02 : 0), stand.position.y + (k === 0 ? 0.62 : k === 1 ? 0.7 : 0.36), stand.position.z); h.rotation.y = Math.PI; if (k === 2) { h.scale.setScalar(0.35); h.position.y += 0.22; } F.scene.add(h); return h; }); void body;
      if (G.rev) { T.forEach(m => { m.visible = true; }); G.items.forEach(h => { h.visible = false; }); } else { T.forEach(m => { m.visible = false; }); reins(g, false); } }
  }
  function unplace() {
    const g = G.g, f = G.from; if (!G.led) { g.position.set(f[0], f[1], f[2]); g.rotation.y = f[3]; } if (G.S) mapOff(g); if (G.items) { G.items.forEach(h => F.scene.remove(h)); const T = g.userData.tack; if (G.girth) { T[2].geometry = G.girth; G.girth = null; } } if (stand) stand.visible = false; F.P.x = F.world.stalls[G.i].x + 0.72; F.P.z = -21.74; F.P.face = 0;
  }
  function end() { if (!G) return; pre(); if (G.kind === "feed") { const f = G.from; G.g.position.set(f[0], f[1], f[2]); G.g.rotation.y = f[3]; } if (G.out && G.kind !== "feed") unplace(); if (G.kind === "feed") { manger.visible = false; grain.visible = false; } const g = G.g; G = null; F.fade(0); FARMPEOPLE.act(F.fig, null); if (g.userData.coatU) { const w = typeof FARMWASH !== "undefined" && FARMWASH.wetHorses.has(g); if (!w) horseCoat(g, true); } }
  function walk(x, z, v, dt, face) { const P = F.P, dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); let sp = 0, want = face; if (d > 0.03) { sp = Math.min(v, d * 4 + 0.15); const s = Math.min(d, sp * dt); P.x += dx / d * s; P.z += dz / d * s; if (d > 0.3) want = Math.atan2(dx, -dz); } G.sp2 = mix(G.sp2 || 0, sp, Math.min(1, dt * 9)); if (want != null) P.face += wrap(want - P.face) * Math.min(1, dt * 8); return d < 0.12; }

  // one frame: the person's legs and position (the arms follow in late(), after the figure has its pose)
  function frame(dt) {
    if (!G) return "none"; clock += dt; const v = dt * G.hurry; G.t += v; const fadeT = 0.26;
    if (G.kind !== "feed" && !G.led) { if (!G.out) { F.fade(clamp(G.t / fadeT, 0, 1)); FARMPEOPLE.pose(F.fig, dt, 0, 0); if (G.t < fadeT) return "in"; place(); cam(9); } else if (!G.closing) F.fade(clamp(1 - (G.t - fadeT) / 0.3, 0, 1)); } else if (!G.out) place();
    if (G.closing) { G.ct += dt; if (!G.led && G.kind !== "feed") F.fade(clamp(G.ct / 0.24, 0, 1)); FARMPEOPLE.pose(F.fig, dt, 0, 0); if (G.ct > 0.26 || G.led || G.kind === "feed") { end(); return "gone"; } return "out"; }
    cam(3);
    if (G.kind === "groom") {
      G.S.follow(); const S = G.S, P = F.P; if (G.aim) { S.pick(G.aim.o, G.aim.d, G.pk); if (G.pk.hit) { G.tgt.lerp(G.pk.p, Math.min(1, dt * 14)); G.sel = G.pk.r; } }
      else { G.u += (G.held ? 1 : 0.15) * dt * 0.42; let n = 0, k0 = -1; const pts = G.path && G.path.r === G.sel ? G.path : (G.path = sweep(S, G.sel)); if (pts.length) { const f = (G.u % 1) * pts.length, i = Math.floor(f), a = pts[i % pts.length], b = pts[(i + 1) % pts.length], q = ease(f - i); _a.set(mix(S.pos[a * 3], S.pos[b * 3], q), mix(S.pos[a * 3 + 1], S.pos[b * 3 + 1], q), mix(S.pos[a * 3 + 2], S.pos[b * 3 + 2], q)); G.tgt.lerp(_a, Math.min(1, dt * 9)); G.pk.bx = mix(S.src[a].x, S.src[b].x, q); G.pk.by = mix(S.src[a].y, S.src[b].y, q); G.pk.hit = true; } void n; void k0; }
      const low = G.tgt.y < 0.95; G.rx = clamp(G.tgt.x + (low ? 0.28 : 0.2), G.sp.x - 1.5, G.sp.x + 1.35); G.near = Math.abs(G.rx - P.x); walk(G.rx, G.tgt.z + (low ? 0.62 : 0.56), 1.3, dt, null); const want = Math.atan2(G.tgt.x - P.x, -(G.tgt.z - P.z)); P.face += wrap(want - P.face) * Math.min(1, dt * 7);
      G.k = mix(G.k, G.held || G.aim ? 1 : 0.85, Math.min(1, dt * 6)); G.work = G.held && G.pk.hit && G.near < 0.5; if (G.work && G.aim) S.cover(G.pk.bx, G.pk.by, 0.17, 3.4, dt); G.contact = G.work;
      FARMPEOPLE.pose(F.fig, dt, G.sp2, 0); if (G.work) { G.snd = (G.snd || 0) - dt; if (G.snd <= 0) { G.snd = 0.34; try { audio.brush && audio.brush(); } catch (e) {} } }
    } else if (G.kind === "tack") tackFrame(v, dt); else feedFrame(v, dt);
    return "work";
  }
  // the brush's own tidy path over a part: rows from top to bottom
  function sweep(S, r) { const L = []; for (let k = 0; k < S.N; k++) if (S.r[k] === r) L.push(k); const out = []; if (!L.length) { out.r = r; return out; } let y0 = 9, y1 = -9; for (const k of L) { y0 = Math.min(y0, S.src[k].y); y1 = Math.max(y1, S.src[k].y); } const rows = r === 5 ? 6 : 4; for (let j = 0; j < rows; j++) { const y = y1 - (y1 - y0) * (0.08 + 0.84 * j / (rows - 1)), row = L.filter(k => Math.abs(S.src[k].y - y) < 0.05).sort((a, b) => S.src[a].x - S.src[b].x); if (!row.length) continue; const pick = [0.1, 0.5, 0.9].map(u => row[Math.min(row.length - 1, Math.floor(u * row.length))]); if (j % 2) pick.reverse(); out.push(...pick); } out.r = r; return out; }

  // ---- tack: 0 pad, 1 saddle, 2 girth, 3 bridle; the same steps run backwards when the tack comes off
  const LAB = ["Saddle pad", "Saddle", "Girth", "Bridle"];
  function tackFrame(v, dt) {
    const g = G.g, B = g.userData.B, T = g.userData.tack, sp = G.sp, P = F.P, n = G.step, item = G.rev ? 3 - n : n; if (n > 3) { FARMPEOPLE.pose(F.fig, dt, 0, 0); G.done = true; return; } G.stt += v; G.item = item; const t = G.stt, side = { x: sp.x + 0.12, z: sp.z + 0.72 };
    if (item < 2) {                                                                          // fetched from the stand, carried over in both hands, laid on the back
      const D = [0.4, 0.55, 0.45], h = G.items[item], seat = T[item]; seat.updateWorldMatrix(true, false); const sq = G.sq || (G.sq = new THREE.Quaternion()), sv = G.sv || (G.sv = V()), ss = G.ss || (G.ss = V()); seat.matrixWorld.decompose(sv, sq, ss); const back = G.rev, tt = back ? D[0] + D[1] + D[2] - t : t;
      const atS = [stand.position.x + 0.62, stand.position.z + 0.1]; if (tt < D[0]) { walk(atS[0], atS[1], 3.2, dt, -Math.PI / 2); G.hand = ease(tt / D[0]); } else if (tt < D[0] + D[1]) { walk(side.x, side.z, 3.6, dt, back ? -Math.PI / 2 : 0); G.hand = 1; } else { walk(side.x, side.z - 0.08, 2, dt, 0); G.hand = 1; }
      h.visible = back ? tt < D[0] + D[1] + D[2] - 0.01 : true; seat.visible = back ? tt >= D[0] + D[1] + D[2] - 0.01 : tt >= D[0] + D[1] + D[2]; if (seat.visible) h.visible = false;
      const fx = Math.sin(P.face), fz = -Math.cos(P.face), car = _c.set(P.x + fx * 0.42, 1.12, P.z + fz * 0.42), h0 = G["h" + item] || (G["h" + item] = { p: h.position.clone(), q: h.quaternion.clone() }); const off = item ? 0.28 : 0.3;
      if (tt < D[0]) { h.position.copy(h0.p); h.quaternion.copy(h0.q); } else if (tt < D[0] + D[1]) { const u = ease((tt - D[0]) / 0.25); h.position.lerpVectors(h0.p, car, u); h.position.y -= off * u; } else { const u = ease((tt - D[0] - D[1]) / D[2]); car.y -= off; h.position.lerpVectors(car, sv, u); h.position.y += Math.sin(u * Math.PI) * 0.32; h.quaternion.copy(sq); }
      G.hold = h.position; if (tt >= D[0] && tt < D[0] + D[1]) { _q.setFromAxisAngle(_b.set(0, 1, 0), Math.PI - P.face + Math.PI / 2); h.quaternion.slerp(_q, 0.2); }
      if (t > D[0] + D[1] + D[2]) { if (back) { h.visible = true; h.position.copy(h0.p); h.quaternion.copy(h0.q); seat.visible = false; } next(); }
    } else if (item === 2) {                                                                 // reach under the barrel, bring the girth up, draw it tight
      const D = 0.85, s = T[2]; if (!G.girth) { G.girth = s.geometry; s.geometry = s.geometry.clone(); own.geo.push(s.geometry); } G.items[2].visible = false; walk(side.x, side.z - 0.1, 2, dt, 0); const u = G.rev ? 1 - ease(t / D) : ease(t / D), N = s.geometry.index.count; s.visible = u > 0.01; s.geometry.setDrawRange(0, Math.floor(N * u / 18) * 18); G.hand = 1; G.low = u; if (t > D) { s.geometry = G.girth; G.girth = null; s.visible = !G.rev; next(); }
    } else {                                                                                 // the bridle: at the head, over the ears, the reins back over the neck
      const D = 0.85; walk(sp.x - 1.32, sp.z + 0.62, 3.2, dt, 0.15); G.hand = 1; G.low = 0; const u = G.rev ? 1 - t / D : t / D; G.reinU = u; reins(g, u > 0.6); if (t > D) next();
    }
    FARMPEOPLE.pose(F.fig, dt, G.sp2, 0);
  }
  function next() { G.step++; G.stt = 0; try { audio.tapGood(0.25, 0); } catch (e) {} }

  // ---- feed: carry, pour, stand back while the horse eats
  const FD = [1.35, 1.35, 1.9];
  function feedFrame(v, dt) {
    const s = F.world.stalls[G.i], mp = manger.position, P = F.P, t = G.t; const pour = clamp((t - FD[0]) / FD[1], 0, 1); if (t < FD[0]) walk(mp.x + 0.42, mp.z + 0.5, 3.4, dt, -0.55); else if (t < FD[0] + FD[1]) walk(mp.x + 0.42, mp.z + 0.5, 1.5, dt, -0.55); else walk(mp.x + 1.05, mp.z + 0.75, 1.1, dt, -0.95);
    G.pour = t >= FD[0] ? Math.sin(Math.PI * clamp(pour * 1.02, 0, 1)) : 0; G.eat = ease((t - FD[0] - 0.75) / 0.6); { const a = ease((t - 0.5) / 0.9); G.g.position.z = G.bz + 0.3 * a; G.g.position.x = G.bx + (s.x - G.bx) * a; G.g.rotation.y = mix(G.from[3], -Math.PI / 2, a); } const oat = manger.userData.oat, lv = t < FD[0] + FD[1] ? pour : 1 - 0.35 * clamp((t - FD[0] - FD[1]) / FD[2], 0, 1); oat.scale.set(0.8 + 0.2 * lv, 1, 0.8 + 0.2 * lv); oat.position.y = 0.05 + 0.16 * lv; oat.visible = lv > 0.03;
    FARMPEOPLE.pose(F.fig, dt, G.sp2, 0); if (t > FD[0] + FD[1] + FD[2]) { G.done = true; }
  }
  function grains(dt) { const on = G && G.kind === "feed" && G.pour > 0.45, D = grain.userData.d, A = grain.geometry.attributes.position.array; let any = false, spawn = on ? Math.min(3, Math.ceil(dt * 90)) : 0; for (let i = 0; i < D.length; i++) { const d = D[i]; if (d.t < 0 && spawn > 0) { spawn--; d.t = 0; d.x = G.lip.x + (Math.random() - 0.5) * 0.07; d.y = G.lip.y; d.z = G.lip.z + (Math.random() - 0.5) * 0.07; d.vy = -0.2; } if (d.t >= 0) { any = true; d.t += dt; d.vy -= 9.8 * dt; d.y += d.vy * dt; if (d.y < manger.position.y + 0.12) d.t = -1; } A[i * 3] = d.x; A[i * 3 + 1] = d.t >= 0 ? d.y : -9; A[i * 3 + 2] = d.z; } grain.visible = any; grain.geometry.attributes.position.needsUpdate = true; }

  // the arms, after the pose
  function late(dt) {
    if (!G || !G.out || G.closing) return; const f = F.fig, P = f.parts, p = F.P, fx = Math.sin(p.face), fz = -Math.cos(p.face), rx = Math.cos(p.face), rz = Math.sin(p.face); f.root.position.set(p.x, p.y, p.z); f.root.rotation.y = Math.PI - p.face; f.root.updateMatrixWorld(true);
    const R = G.R || (G.R = V()), L = G.L || (G.L = V()), curl = (h, z) => { _q.setFromAxisAngle(_b.set(0, 0, 1), z); h.quaternion.slerp(_q, 1); };
    if (G.kind === "groom") {                                                                // long strokes along the coat, down the legs
      const s = G.work ? Math.sin(clock * 8.5) : 0, leg = G.tgt.y < 0.95; R.copy(G.tgt); R.x += leg ? 0 : s * 0.1; R.y += leg ? s * 0.08 : s * -0.02; R.z += 0.065; L.set(p.x + fx * 0.44 - rx * 0.24, Math.max(0.8, R.y - 0.12), p.z + fz * 0.44 - rz * 0.24); if (!leg) { L.z = Math.min(L.z, G.tgt.z + 0.09); L.y = Math.min(1.45, Math.max(1.05, R.y - 0.16)); L.x = R.x - 0.42; }
      reach(f, p.face, R, L, G.k, G.st, dt); curl(P.armR.fing, -0.7); f.props.brush.visible = true;
    } else if (G.kind === "tack") {
      const k = G.hand || 0; if (G.item < 2) { const h = G.hold; R.set(h.x + rx * 0.17, h.y + (G.item ? 0.26 : 0.27), h.z + rz * 0.17); L.set(h.x - rx * 0.17, R.y, h.z - rz * 0.17); R.x -= fx * 0.05; R.z -= fz * 0.05; L.x -= fx * 0.05; L.z -= fz * 0.05; } else if (G.item === 2) { const y = 0.82 + 0.5 * G.low; R.set(G.sp.x + 0.08, y, G.sp.z + 0.3); L.set(G.sp.x - 0.12, y + 0.05, G.sp.z + 0.31); }
      else { G.g.userData.bit.getWorldPosition(R); const e = Math.sin(Math.PI * clamp(G.reinU, 0, 1)); L.copy(R); R.y += 0.3 * e; R.z += 0.1; R.x += 0.1; L.y += 0.3 * e + 0.02; L.z += 0.13; L.x -= 0.06; }
      reach(f, p.face, R, L, k, G.st, dt); curl(P.armR.fing, -0.9); curl(P.armL.fing, 0.9);
    } else {
      const po = G.pour || 0, bk = f.props.bucket; bk.visible = true; const near = ease((G.t - FD[0] + 0.35) / 0.35) * (1 - ease((G.t - FD[0] - FD[1] + 0.1) / 0.35)); const m = manger.position; keep(f); f.root.updateMatrixWorld(true); R.set(p.x + rx * 0.26, 0.86, p.z + rz * 0.26); _d.set(m.x + 0.2, m.y + 0.56, m.z + 0.16); R.lerp(_d, near); L.set(R.x - rx * 0.18, R.y - 0.12, R.z - rz * 0.18); reach(f, p.face, R, near > 0.05 ? L : null, 1, G.st, dt, true); curl(P.armR.fing, -1.2);
      const h = P.armR.hand; h.updateMatrixWorld(true); h.getWorldQuaternion(_q).invert(); _q2.setFromAxisAngle(_b.set(0, 1, 0), Math.PI - p.face); bk.quaternion.copy(_q).multiply(_q2); _q2.setFromAxisAngle(_x, 1.9 * po); bk.quaternion.multiply(_q2); _a.set(0, -0.2, 0.0).applyQuaternion(bk.quaternion); bk.position.set(0, -0.07, 0.02).add(_a); bk.updateMatrixWorld(true); (G.lip || (G.lip = V())).set(0, 0.1, 0.1).applyMatrix4(bk.matrixWorld); grains(dt);
    }
    P.armR.hand.updateMatrixWorld(true);
  }
  // the head of a horse that is being worked with (called by farm-care's animation, after the idle)
  function headPose(g) { if (!G || G.g !== g) return false; const B = g.userData.B, t = clock; if (G.kind === "feed") { const k = G.eat || 0, c = Math.sin(t * 6.5) * k; B.neck1.rotation.z -= 0.52 * k; B.neck2.rotation.z -= 0.2 * k; B.head.rotation.z += -0.12 * k + 0.035 * c; B.neck1.rotation.z += 0.02 * Math.sin(t * 1.7) * k; if (B.earL) { B.earL.rotation.x += 0.2 * k; B.earR.rotation.x -= 0.2 * k; } return true; }
    if (!G.out) return true; const r = G.kind === "groom" ? clamp(G.t / 14, 0, 1) : 0.15; B.neck1.rotation.z -= 0.26 * r + 0.08; B.head.rotation.z -= 0.08 * r; if (G.work && G.sel < 2) B.head.rotation.y += -0.12 * Math.sin(t * 0.9); if (G.kind === "tack" && G.item === 2) B.head.rotation.y -= 0.28 * Math.sin(Math.PI * clamp(G.low || 0, 0, 1)); return true; }
  let yaw = 0, yawT = 0;
  function cam(k) {
    if (!G) return; const sp = G.sp; yaw += (yawT - yaw) * 0.08;
    if (G.kind === "feed") { const m = manger.position; F.cineCam.set([m.x - 1.5, 1.8, m.z + 2.7], [m.x + 0.25, 1.3, m.z - 0.2], 48, 4); return; }
    const c = Math.cos(yaw), s = Math.sin(yaw), tx = G.kind === "groom" ? clamp(G.tgt.x, sp.x - 0.9, sp.x + 0.7) : sp.x - 0.35, lx = mix(sp.x - 0.1, tx, G.aim ? 0 : 0.12), low = G.kind === "groom" && G.sel === 5; let dx = -0.75, dz = 2.95; const nx = dx * c + dz * s, nz = -dx * s + dz * c; F.cineCam.set([lx + nx, 1.72, Math.min(sp.z + 0.2 + nz, -17.35)], [lx, G.kind === "groom" ? 0.74 : 1.0, sp.z + 0.1], 62, k);
  }
  const close = () => { if (G && !G.closing) { G.closing = true; G.ct = 0; pre(); if (G.items) { const T = G.g.userData.tack; if (G.girth) { T[2].geometry = G.girth; G.girth = null; } T.forEach(m => { m.visible = !G.rev; }); reins(G.g, !G.rev); G.items.forEach(h => { h.visible = false; }); } if (!G.out) { end(); } } };

  // ---------------------------------------------------------------- the lead rope: weight, slack and a taut line when the horse hangs back
  function rope() {
    const N = 14, tubeN = N * 2 - 1, sides = 6, pos = new Float32Array(tubeN * sides * 3), nor = new Float32Array(tubeN * sides * 3), idx = []; for (let i = 0; i < tubeN - 1; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + (j + 1) % sides, c = a + sides, d = b + sides; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); geo.setIndex(idx); const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0xb0803f).convertSRGBToLinear(), roughness: 0.9 }), m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.castShadow = true; m.visible = false; m.name = "leadRope";
    const h = new Float32Array(N * 3), o = new Float32Array(N * 3), s = new Float32Array(tubeN * 3); let live = false;
    const step = (dt, a, b, floor, len) => {                                                // a: the hand, b: the bit ring
      if (!live) { for (let i = 0; i < N; i++) { const u = i / (N - 1); h[i * 3] = mix(a.x, b.x, u); h[i * 3 + 1] = mix(a.y, b.y, u) - Math.sin(u * Math.PI) * 0.2; h[i * 3 + 2] = mix(a.z, b.z, u); } o.set(h); live = true; }
      dt = Math.min(dt, 0.033); const sg = Math.max(len, a.distanceTo(b) * 1.005) / (N - 1), g = -9.8 * dt * dt; for (let i = 1; i < N - 1; i++) for (let c = 0; c < 3; c++) { const k = i * 3 + c, v = (h[k] - o[k]) * 0.95; o[k] = h[k]; h[k] += v + (c === 1 ? g : 0); }
      const L = N - 1; for (let it = 0; it < 14; it++) { h[0] = a.x; h[1] = a.y; h[2] = a.z; h[L * 3] = b.x; h[L * 3 + 1] = b.y; h[L * 3 + 2] = b.z; for (let i = 0; i < L; i++) { const p = i * 3, q = p + 3; let x = h[q] - h[p], y = h[q + 1] - h[p + 1], z = h[q + 2] - h[p + 2]; const d = Math.sqrt(x * x + y * y + z * z) || 1e-6, e = (d - sg) / d * 0.5; x *= e; y *= e; z *= e; h[p] += x; h[p + 1] += y; h[p + 2] += z; h[q] -= x; h[q + 1] -= y; h[q + 2] -= z; } for (let i = 1; i < L; i++) if (h[i * 3 + 1] < floor + 0.015) h[i * 3 + 1] = floor + 0.015; }
      h[0] = a.x; h[1] = a.y; h[2] = a.z; h[L * 3] = b.x; h[L * 3 + 1] = b.y; h[L * 3 + 2] = b.z;
      for (let i = 0; i < N; i++) { const k = i * 3, q = i * 6; s[q] = h[k]; s[q + 1] = h[k + 1]; s[q + 2] = h[k + 2]; if (i < L) { const p0 = Math.max(0, i - 1) * 3, p3 = Math.min(L, i + 2) * 3; for (let c = 0; c < 3; c++) s[q + 3 + c] = (9 * (h[k + c] + h[k + 3 + c]) - h[p0 + c] - h[p3 + c]) / 16; } }
      const u = _c.set(0.3, 1, 0.2).normalize(), t = _a, w = _b; for (let i = 0; i < tubeN; i++) { const p = Math.max(0, i - 1) * 3, q = Math.min(tubeN - 1, i + 1) * 3; t.set(s[q] - s[p], s[q + 1] - s[p + 1], s[q + 2] - s[p + 2]); if (t.lengthSq() < 1e-10) t.set(0, 0, 1); t.normalize(); u.addScaledVector(t, -u.dot(t)); if (u.lengthSq() < 1e-6) u.set(t.y, -t.x, 0.01); u.normalize(); w.crossVectors(t, u); for (let j = 0; j < sides; j++) { const an = j / sides * 6.2832, c = Math.cos(an), sn = Math.sin(an), k = (i * sides + j) * 3; nor[k] = u.x * c + w.x * sn; nor[k + 1] = u.y * c + w.y * sn; nor[k + 2] = u.z * c + w.z * sn; pos[k] = s[i * 3] + nor[k] * 0.0095; pos[k + 1] = s[i * 3 + 1] + nor[k + 1] * 0.0095; pos[k + 2] = s[i * 3 + 2] + nor[k + 2] * 0.0095; } }
      geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true; m.visible = true;
    };
    return { mesh: m, step, rest() { live = false; }, dispose() { geo.dispose(); mat.dispose(); } };
  }
  // the reins of a tacked-up horse without a rider: laid over the neck in front of the saddle
  function reins(g, on) {
    const u = g.userData, m = u.jk && u.jk.reins && u.jk.reins[0]; if (!m) return; m.visible = !!on; if (!on) return; const J = u.hg.joints.body, w = u._rw || (u._rw = [V(0.4 - J[0], 1.6 - J[1], 0.07), V(0.4 - J[0], 1.6 - J[1], -0.07), V()]); u.bit.getWorldPosition(w[2]); u.B.body.worldToLocal(w[2]); poseReins(m, w[0], w[1], w[2], 0.85);
  }
  const _ro = V(), _rd = V();
  function ray(cx, cy) { const c = F.cam; _ro.setFromMatrixPosition(c.matrixWorld); _rd.set(cx / innerWidth * 2 - 1, 1 - cy / innerHeight * 2, 0.5).unproject(c).sub(_ro).normalize(); return { o: _ro.clone(), d: _rd.clone() }; }

  function init(ctx) { F = ctx; if (F.scene) props(); }
  function dispose() { if (G) end(); for (const o of [stand, manger, grain]) if (o && o.parent) o.parent.remove(o); own.geo.forEach(g => g.dispose()); own.mat.forEach(m => m.dispose()); own.geo = []; own.mat = []; stand = manger = grain = null; if (map) { map.tex.dispose(); map = null; } F = null; }
  return { init, dispose, surface, points, regionOf, REG, mapStart, mapOn, mapOff, begin, frame, late, pre, end, close, headPose, rope, ray, reins, LAB,
    turn(d) { yawT = clamp(yawT + d, -0.75, 0.75); }, aim(r) { if (G) G.aim = r; }, hold(v) { if (G) G.held = !!v; }, select(i) { if (G) { G.sel = i; G.aim = null; } }, hurry(v) { if (G) G.hurry = v; },
    get on() { return !!G; }, get state() { return G; }, get ready() { return !!G && !!G.S; } };
})();
if (typeof module !== "undefined" && module.exports) module.exports = FARMHANDS;
