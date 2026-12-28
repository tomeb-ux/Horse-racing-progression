/* What lies beyond the rails. Every course gets countryside (or city edge) that looks laid out rather than sprinkled: groves and shrub banks with open ground
   between them, paddocks with fences and stock, a public road with traffic, parked cars, low ranges on the horizon, a service vehicle following the field, and
   photographers and officials at the post. It is presentation only: nothing here touches the course, its rails or the simulation.
   Everything repeated is one instanced mesh; the paddocks, fences and ranges are single merged meshes. */
const LANDSCAPE = (() => {
  const TAU2 = Math.PI * 2, clampL = (v, a, b) => v < a ? a : v > b ? b : v;
  const PLANS = new WeakMap(), live = [];                                  // live: { G, tick } for the venue on show
  const lam = (hex, o) => FFR.kind(new THREE.MeshLambertMaterial(Object.assign({ color: hex }, o || {})), "none", { sat: 0.72 });
  const vc = (o) => FFR.kind(new THREE.MeshLambertMaterial(Object.assign({ vertexColors: true }, o || {})), "none", { sat: 0.72 });
  const detail = () => typeof SCN === "undefined" ? 2 : SCN;

  // ---- the plan of a course: which ground is taken, and where the road runs
  function plan(trk, chutes) {
    if (PLANS.has(trk)) return PLANS.get(trk);
    const line = [], W = trk.W, lap = trk.lap, Q = {}; let cx = 0, cz = 0;
    for (let s = 0; s < lap; s += 10) { const p = trk.point(s, W / 2, Q); line.push(p.x, p.z); cx += p.x; cz += p.z; } const n0 = line.length / 2; cx /= n0; cz /= n0;
    for (const c of chutes || []) for (let d = 0; d < (c.len || 430); d += 10) line.push(c.x - c.hx * d + c.nx * W / 2, c.z - c.hz * d + c.nz * W / 2);
    const clear = (x, z) => { let b = 1e12; for (let i = 0; i < line.length; i += 2) { const dx = line[i] - x, dz = line[i + 1] - z, d = dx * dx + dz * dz; if (d < b) b = d; } return Math.sqrt(b) - W / 2; };
    // a straight public road, parallel to the back straight and well outside it
    const bs = trk.marks && trk.marks.back != null ? (trk.marks.back + trk.marks.back_end) / 2 : lap / 2, m = trk.point(bs, W, {}); let D = 78;
    const at = (t, off) => ({ x: m.x + m.nx * off + m.hx * t, z: m.z + m.nz * off + m.hz * t });
    for (; D < 420; D += 8) { let ok = true; for (let t = -900; t <= 900 && ok; t += 30) { const p = at(t, D); if (clear(p.x, p.z) < 34) ok = false; } if (ok) break; }
    const road = { at: (t, lat) => at(t, D + (lat || 0)), hx: m.hx, hz: m.hz, nx: m.nx, nz: m.nz, x: m.x + m.nx * D, z: m.z + m.nz * D, D };
    const offRoad = (x, z) => Math.abs((x - road.x) * road.nx + (z - road.z) * road.nz);
    const taken = []; const free = (x, z, r) => { for (const t of taken) if ((t.x - x) ** 2 + (t.z - z) ** 2 < (t.r + r) ** 2) return false; return offRoad(x, z) > 7 + r && clear(x, z) > 5 + r; };
    const P = { trk, clear, road, free, taken, cx, cz, trees: [], shrubs: [] }; PLANS.set(trk, P); return P;
  }

  // ---- planting. Groves of mixed size, each mostly one species, with understorey at the edges and clear ground in between
  // o: { s0, s1, off0, off1, n (groves), sp: [[species, weight]…], size: [min, max] trees, skip: s => bool }
  function groves(P, o, rng) {
    const pick = () => { let a = 0; const r = rng(); for (const [sp, w] of o.sp) { a += w; if (r < a) return sp; } return o.sp[o.sp.length - 1][0]; }, out = [], len = o.s1 - o.s0; let s = o.s0 + rng() * 20;
    const step = len / o.n;
    for (let g = 0; g < o.n; g++) {
      const gs = o.s0 + step * (g + 0.15 + 0.7 * rng()); if (o.skip && o.skip(((gs % P.trk.lap) + P.trk.lap) % P.trk.lap)) continue;
      const p = P.trk.point(gs, o.off0 + (o.off1 - o.off0) * rng(), {}), main = pick(), big = rng(), n = Math.round(o.size[0] + (o.size[1] - o.size[0]) * big * big), rx = 6 + n * 2.1, rz = 5 + n * 1.0, rot = Math.atan2(p.hz, p.hx) + (rng() - 0.5) * 0.7;
      grove(P, p.x, p.z, n, rx, rz, rot, main, pick, rng, out);
    }
    return out;
  }
  function grove(P, x, z, n, rx, rz, rot, main, pick, rng, out) {
    const mine = [], c = Math.cos(rot), s = Math.sin(rot);
    for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) {
      const a = rng() * TAU2, r = Math.sqrt(rng()), ux = Math.cos(a) * r * rx, uz = Math.sin(a) * r * rz, tx = x + ux * c - uz * s, tz = z + ux * s + uz * c; if (!P.free(tx, tz, 4)) continue;
      const sp = rng() < 0.82 ? main : pick(), gap = sp === "fig" ? 9 : sp === "cypress" ? 3.4 : 5.2; let ok = true; for (const t of mine) if ((t.x - tx) ** 2 + (t.z - tz) ** 2 < gap * gap) { ok = false; break; } if (!ok) continue;
      const t = { x: tx, z: tz, s: (1.18 - 0.42 * r) * (0.78 + 0.5 * rng()), sp }; mine.push(t); out.push(t); i++;              // tallest in the middle, younger trees at the edge
    }
    const nb = Math.round(1 + mine.length * 0.8); for (let i = 0; i < nb; i++) { const a = rng() * TAU2, ux = Math.cos(a) * rx * (0.8 + rng() * 0.5), uz = Math.sin(a) * rz * (0.8 + rng() * 0.6), bx = x + ux * c - uz * s, bz = z + ux * s + uz * c; if (P.free(bx, bz, 1)) shrubClump(P, bx, bz, 1 + Math.floor(rng() * 3), rng); }
  }
  function shrubClump(P, x, z, n, rng) { const k = rng(); for (let i = 0; i < n; i++) P.shrubs.push([x + (rng() - 0.5) * 3.4, z + (rng() - 0.5) * 2.6, 0.55 + rng() * 0.85, k]); }
  // open infield planting: copses inside a ring, away from the racing surface
  function copses(P, inside, n, margin, sp, rng, size) {
    const out = []; for (let k = 0, m = 0; k < n * 14 && m < n; k++) {
      const x = P.cx + (rng() - 0.5) * 1100, z = P.cz + (rng() - 0.5) * 560; if (!inside(x, z) || P.clear(x, z) < margin) continue; let far = true; for (const t of out) if ((t.x - x) ** 2 + (t.z - z) ** 2 < 900) { far = false; break; } if (!far) continue;
      let a = 0; const r = rng(); let main = sp[0][0]; for (const [q, w] of sp) { a += w; if (r < a) { main = q; break; } } const c = 2 + Math.floor(rng() * (size || 6));
      grove(P, x, z, c, 5 + c * 1.6, 4 + c, rng() * 3, main, () => main, rng, out); m++; }
    return out;
  }

  // ---- merged strips and boxes with vertex colours
  function up(pos, idx) { for (let i = 0; i < idx.length; i += 3) { const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3; if ((pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a]) - (pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]) < 0) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } } return idx; }   // flat ground: every triangle faces the sky
  function geoOf(pos, col, idx, uv) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); if (uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }
  const C = new THREE.Color(), lin = h => new THREE.Color(h).convertSRGBToLinear();
  function boxG(w, h, d, x, y, z, hex) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return GFX.paint(g, c => c.copy(lin(hex))); }

  // ranges on the horizon: three soft ridges, each paler than the one before
  function ranges(G, P, o, rng) {
    const pos = [], col = [], idx = [], seed = rng() * 90, N = 110;
    [[o.r || 1150, 1, 0], [(o.r || 1150) * 1.35, 1.7, 0.1], [(o.r || 1150) * 1.8, 2.6, 0.25]].forEach(([r, k, hz], L) => {
      const b0 = pos.length / 3; for (let i = 0; i <= N; i++) { const a = i / N * TAU2, q = i / N * 16; const n = GFX.fbm(q + seed + L * 7, L * 3.1, 1e6, 7 + L, 4), h = Math.max(1.5, o.h * k * (0.18 + 1.5 * Math.max(0, n - 0.28))), rr = r * (1 + 0.1 * Math.sin(a * 3 + L));
        [[0, -4], [0.045, h * 0.55], [0.11, h]].forEach(([dr, y], j) => { pos.push(P.cx + Math.cos(a) * rr * (1 + dr), y, P.cz + Math.sin(a) * rr * (1 + dr)); C.copy(lin(o.hill)).multiplyScalar(0.46 + 0.16 * j + 0.22 * GFX.fbm(i * 0.9, j * 3 + L, 1e6, 3, 2)).lerp(lin(0x7f95a2), hz); col.push(C.r, C.g, C.b); }); }
      for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) { const a = b0 + i * 3 + j, b = a + 3; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    });
    const m = new THREE.Mesh(geoOf(pos, col, idx), vc({ side: THREE.DoubleSide })); m.name = "ranges"; m.frustumCulled = false; G.add(m);
  }

  // paddocks: a patchwork of pasture, stubble, crop and fallow with post-and-wire fences, hedgerows and stock
  let ROWS = null;
  const rowTex = () => ROWS || (ROWS = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"); g.fillStyle = "#e4e4e4"; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 1500; i++) { const v = 190 + Math.random() * 65 | 0; g.fillStyle = `rgba(${v},${v},${v},.6)`; g.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 3, 1 + Math.random() * 6); } g.fillStyle = "rgba(0,0,0,.09)"; for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 5, 128); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; })());
  function paddocks(G, P, o, rng) {
    const pos = [], col = [], idx = [], uv = [], posts = [], rails = [], stock = [], rot = Math.atan2(P.road.hz, P.road.hx), ca = Math.cos(rot), sa = Math.sin(rot), X = (u, v) => P.cx + u * ca - v * sa, Z = (u, v) => P.cz + u * sa + v * ca;
    const PAL = o.fields, cu = 210, cv = 165, R = 6;
    for (let i = -R; i < R; i++) for (let j = -R; j < R; j++) {
      const j0 = (GFX.hash(i, 3, 5) - 0.5) * 60, u0 = i * cu, u1 = (i + 1) * cu, v0 = j * cv + j0, v1 = v0 + cv, mu = (u0 + u1) / 2, mv = (v0 + v1) / 2; let near = 1e9; for (const [a, b] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1], [mu, mv], [mu, v0], [mu, v1], [u0, mv], [u1, mv]]) near = Math.min(near, P.clear(X(a, b), Z(a, b)));
      if (near < 62 || Math.hypot(mu, mv) > 1180) continue; const f = PAL[Math.floor(rng() * PAL.length)], b0 = pos.length / 3, q = lin(f[0]), k = 0.88 + rng() * 0.22, turn = rng() < 0.5;
      if (P.standSide && P.standSide(X(mu, mv), Z(mu, mv))) continue;
      const y = 0.0, ins = 1.5; [[u0 + ins, v0 + ins], [u1 - ins, v0 + ins], [u1 - ins, v1 - ins], [u0 + ins, v1 - ins]].forEach(([a, b]) => { pos.push(X(a, b), y, Z(a, b)); col.push(q.r * k, q.g * k, q.b * k); uv.push((turn ? b : a) / f[1], (turn ? a : b) / f[1]); }); idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2);
      for (let e = 0; e < 2; e++) { const n = Math.round((e ? cv : cu) / 7); for (let t = 0; t < n; t++) { const a = e ? u0 : u0 + (t / n) * cu, b = e ? v0 + (t / n) * cv : v0, x = X(a, b), z = Z(a, b); if (P.free(x, z, 1)) posts.push([x, z]); } rails.push([X(u0, v0), Z(u0, v0), e ? X(u0, v1) : X(u1, v0), e ? Z(u0, v1) : Z(u1, v0)]); }
      if (rng() < 0.42) for (let t = 0; t < cu; t += 5 + rng() * 9) { const x = X(u0 + t, v0 + 2), z = Z(u0 + t, v0 + 2); if (P.free(x, z, 2)) { shrubClump(P, x, z, 1 + (rng() < 0.4 ? 1 : 0), rng); if (rng() < 0.16) P.trees.push({ x, z, s: 0.7 + rng() * 0.6, sp: o.sp[0][0] }); } }
      if (rng() < 0.5) { const x = X(mu + (rng() - .5) * 90, mv + (rng() - .5) * 70), z = Z(mu, mv); grove(P, x, z, 1 + Math.floor(rng() * 4), 9, 7, rng() * 3, o.sp[0][0], () => o.sp[o.sp.length - 1][0], rng, P.trees); }
      if (f[2] && rng() < 0.75) { const n = 5 + Math.floor(rng() * 10), sx = mu + (rng() - 0.5) * 90, sz = mv + (rng() - 0.5) * 60, white = rng() < 0.6; for (let t = 0; t < n; t++) stock.push([X(sx + (rng() - 0.5) * 60, sz + (rng() - 0.5) * 42), Z(sx + (rng() - 0.5) * 60, sz + (rng() - 0.5) * 42), rng() * TAU2, white]); }
    }
    if (idx.length) { const m = new THREE.Mesh(geoOf(pos, col, up(pos, idx), uv), new THREE.MeshLambertMaterial({ vertexColors: true, map: rowTex(), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })); m.name = "paddocks"; m.receiveShadow = true; m.renderOrder = 0.5; G.add(m); }
    if (detail() < 1) return;
    const dm = new THREE.Object3D(), inst = (geo, mat, n, set, name) => { if (!n) return null; const m = new THREE.InstancedMesh(geo, mat, n); for (let i = 0; i < n; i++) { dm.rotation.set(0, 0, 0); dm.scale.set(1, 1, 1); set(i, dm, m); dm.updateMatrix(); m.setMatrixAt(i, dm.matrix); } if (m.instanceColor) m.instanceColor.needsUpdate = true; m.frustumCulled = false; m.name = name; G.add(m); return m; };
    inst(new THREE.BoxGeometry(0.14, 1.25, 0.14).translate(0, 0.6, 0), lam(0x7d7264), posts.length, (i, d) => d.position.set(posts[i][0], 0, posts[i][1]), "fence posts");
    { const p = [], c = [], ix = []; for (const [x0, z0, x1, z1] of rails) for (const y of [0.55, 1.05]) { const b = p.length / 3; p.push(x0, y, z0, x1, y, z1, x1, y + 0.035, z1, x0, y + 0.035, z0); for (let i = 0; i < 4; i++) c.push(0.42, 0.40, 0.36); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); } if (ix.length) { const m = new THREE.Mesh(geoOf(p, c, ix), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.name = "fence wires"; G.add(m); } }
    if (stock.length) { const cow = GFX.merge([boxG(1.5, 0.75, 0.62, 0, 1.0, 0, 0xffffff), boxG(0.5, 0.42, 0.34, 0.98, 1.02, 0, 0xe8e0d6), boxG(0.13, 0.7, 0.13, 0.6, 0.35, 0.2, 0xb8aea2), boxG(0.13, 0.7, 0.13, 0.6, 0.35, -0.2, 0xb8aea2), boxG(0.13, 0.7, 0.13, -0.6, 0.35, 0.2, 0xb8aea2), boxG(0.13, 0.7, 0.13, -0.6, 0.35, -0.2, 0xb8aea2)]);
      inst(cow, vc(), stock.length, (i, d, m) => { const s = stock[i], k = s[3] ? 0.62 : 1.15; d.position.set(s[0], 0, s[1]); d.rotation.y = s[2]; d.scale.setScalar(k * (0.9 + 0.2 * GFX.hash(i, 2, 2))); m.setColorAt(i, s[3] ? C.setRGB(0.82, 0.78, 0.68) : GFX.hash(i, 1, 1) < 0.5 ? C.setRGB(0.05, 0.045, 0.04) : C.setRGB(0.24, 0.11, 0.05)); }, "stock"); }
  }

  // the public road: seal, verge, centre line, posts — and traffic that keeps moving
  let CARG = null, VANG = null;
  function carGeo() { return CARG || (CARG = GFX.merge([boxG(4.35, 0.62, 1.78, 0, 0.62, 0, 0xffffff), boxG(1.15, 0.16, 1.66, 1.55, 0.96, 0, 0xf4f4f4), boxG(2.25, 0.56, 1.52, -0.42, 1.2, 0, 0x10161c), boxG(1.75, 0.07, 1.48, -0.42, 1.5, 0, 0xffffff), boxG(0.1, 0.16, 1.5, 2.17, 0.72, 0, 0xfff6d8), boxG(0.1, 0.14, 1.5, -2.17, 0.76, 0, 0x8a1010),
    ...[[1.35, 0.86], [1.35, -0.86], [-1.35, 0.86], [-1.35, -0.86]].map(([x, z]) => { const w = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10); w.rotateX(Math.PI / 2); w.translate(x, 0.34, z); return GFX.paint(w, c => c.setRGB(0.012, 0.012, 0.013)); })])); }
  function vanGeo() { return VANG || (VANG = GFX.merge([boxG(3.7, 1.75, 1.95, -0.7, 1.4, 0, 0xffffff), boxG(1.3, 1.1, 1.85, 1.75, 0.98, 0, 0xffffff), boxG(0.75, 0.6, 1.8, 1.45, 1.72, 0, 0x10161c), boxG(3.74, 0.28, 1.99, -0.7, 1.25, 0, 0xc4201c), boxG(0.5, 0.18, 1.5, 0.6, 2.38, 0, 0x2f5fe0),
    ...[[1.6, 0.95], [1.6, -0.95], [-1.6, 0.95], [-1.6, -0.95]].map(([x, z]) => { const w = new THREE.CylinderGeometry(0.38, 0.38, 0.26, 10); w.rotateX(Math.PI / 2); w.translate(x, 0.38, z); return GFX.paint(w, c => c.setRGB(0.012, 0.012, 0.013)); })])); }
  const PAINTS = [0xf4f4f2, 0xf4f4f2, 0xc9cdd0, 0x8c9297, 0x23262a, 0x23262a, 0x7e1518, 0x1d3a66, 0x31555c, 0xb8a67a];
  function road(G, P, o, rng) {
    const R = P.road, L = 1500, pos = [], col = [], idx = []; const strip = (a, b, y, hex) => { const q = lin(hex), b0 = pos.length / 3; for (const [t, l] of [[-L, a], [L, a], [L, b], [-L, b]]) { const p = R.at(t, l); pos.push(p.x, y, p.z); col.push(q.r, q.g, q.b); } idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3); };
    strip(-6.2, 6.2, 0.0, o.verge || 0x9a9070); strip(-3.7, 3.7, 0.015, 0x4d4f50);
    for (let t = -L; t < L; t += 12) { const q = 0.62, b0 = pos.length / 3; for (const [a, l] of [[t, -0.09], [t + 4, -0.09], [t + 4, 0.09], [t, 0.09]]) { const p = R.at(a, l); pos.push(p.x, 0.03, p.z); col.push(q, q, q); } idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3); }
    const m = new THREE.Mesh(geoOf(pos, col, up(pos, idx)), vc({ polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 })); m.name = "road"; m.receiveShadow = true; m.renderOrder = 0.6; { const nr = m.geometry.attributes.normal; for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 1, 0); } G.add(m);
    const n = detail() ? (o.traffic || 12) : 0; if (!n) return null;
    const cars = new THREE.InstancedMesh(carGeo(), vc(), n), dm = new THREE.Object3D(), st = []; cars.instanceMatrix.setUsage(THREE.DynamicDrawUsage); cars.frustumCulled = false; cars.name = "traffic"; const h = Math.atan2(-R.hz, R.hx);
    for (let i = 0; i < n; i++) { st.push({ t: -L + rng() * 2 * L, v: (rng() < 0.5 ? -1 : 1) * (14 + rng() * 8) }); cars.setColorAt(i, C.copy(lin(PAINTS[Math.floor(rng() * PAINTS.length)]))); } G.add(cars);
    return dt => { for (let i = 0; i < n; i++) { const c = st[i]; c.t += c.v * dt; if (c.t > L) c.t -= 2 * L; if (c.t < -L) c.t += 2 * L; const p = R.at(c.t, c.v > 0 ? -1.85 : 1.85); dm.position.set(p.x, 0.02, p.z); dm.rotation.y = c.v > 0 ? h : h + Math.PI; dm.updateMatrix(); cars.setMatrixAt(i, dm.matrix); } cars.instanceMatrix.needsUpdate = true; };
  }
  function carPark(G, P, s0, s1, off0, rows, fill, rng) {
    const cars = [], W = P.trk.W; for (let r = 0; r < rows; r++) for (let s = s0; s < s1; s += 2.9) if (rng() < fill) { const p = P.trk.point(s, W + off0 + r * 7.4 + (rng() - 0.5) * 0.5, {}); if (P.clear(p.x, p.z) > 8) cars.push([p.x, p.z, Math.atan2(-p.nz, p.nx) + (rng() < 0.5 ? Math.PI : 0) + (rng() - 0.5) * 0.06]); }
    if (!cars.length) return; const m = new THREE.InstancedMesh(carGeo(), vc(), cars.length), dm = new THREE.Object3D(); cars.forEach((c, i) => { dm.position.set(c[0], 0, c[1]); dm.rotation.y = c[2]; dm.scale.set(1, 0.92 + rng() * 0.3, 1); dm.updateMatrix(); m.setMatrixAt(i, dm.matrix); m.setColorAt(i, C.copy(lin(PAINTS[Math.floor(rng() * PAINTS.length)]))); }); m.name = "car park"; m.castShadow = true; m.computeBoundingSphere && m.computeBoundingSphere(); m.frustumCulled = false; G.add(m);
  }

  // shrubs: every bank and hedgerow of a venue in chunked, culled instances
  function plantShrubs(G, P) {
    const L = P.shrubs; if (!L.length) return; const keep = [0.3, 0.6, 1][detail()], g0 = new THREE.IcosahedronGeometry(1, 1), a = g0.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = 0.8 + 0.45 * GFX.fbm(x * 1.6 + 4, y * 1.6 + z * 1.3, 1e6, 9, 2); a.setXYZ(i, x * k * 1.15, y * k * 0.78 + 0.42, z * k); } g0.computeVertexNormals();
    const gg = GFX.paint(g0, (c, x, y) => { const t = clampL(y / 1.1, 0, 1); c.setRGB(0.45 + 0.55 * t, 0.45 + 0.55 * t, 0.45 + 0.5 * t); }), items = [], cols = [], dm = new THREE.Object3D(), HUE = [0x5d7a3e, 0x4a6436, 0x74804a, 0x3f5c38];
    L.forEach((b, i) => { if (GFX.hash(i, 5, 9) > keep) return; dm.position.set(b[0], 0, b[1]); dm.rotation.set(0, i * 2.4, 0); dm.scale.set(b[2] * (1 + 0.5 * GFX.hash(i, 1, 1)), b[2], b[2]); dm.updateMatrix(); items.push({ m: dm.matrix.clone(), x: b[0], y: 0, z: b[1] }); C.copy(lin(HUE[Math.floor(b[3] * 3.99)])).multiplyScalar(0.85 + 0.35 * GFX.hash(i, 3, 3)); cols.push(C.r, C.g, C.b); });
    GFX.chunked(G, items, [gg], vc({ flatShading: false }), { cell: 800, colors: new Float32Array(cols), cy: 0.5, rad: 3, shadow: false, name: "shrubs" });
  }

  // people with a job to do at the post: photographers down at the inside rail, stewards and an ambulance crew outside; they lift the camera and fire as the field comes in
  function finishStaff(G, P, rng) {
    const W = P.trk.W, man = (top, hat, kneel) => GFX.merge([boxG(0.2, kneel ? 0.45 : 0.82, 0.17, 0, kneel ? 0.22 : 0.41, 0.1, 0x22262c), boxG(0.2, kneel ? 0.45 : 0.82, 0.17, kneel ? -0.2 : 0, kneel ? 0.12 : 0.41, -0.1, 0x22262c), boxG(0.27, 0.6, 0.44, 0, kneel ? 0.75 : 1.12, 0, top), boxG(0.42, 0.13, 0.13, 0.2, kneel ? 0.98 : 1.32, 0.2, top), boxG(0.42, 0.13, 0.13, 0.2, kneel ? 0.98 : 1.32, -0.2, top), (() => { const h = new THREE.SphereGeometry(0.125, 10, 8); h.translate(0.03, kneel ? 1.2 : 1.57, 0); return GFX.paint(h, c => c.copy(lin(0xc9987a))); })(), boxG(0.3, 0.06, 0.3, 0.04, kneel ? 1.3 : 1.68, 0, hat), ...(top === 0xd9e021 ? [boxG(0.3, 0.16, 0.18, 0.44, kneel ? 1.14 : 1.52, 0, 0x101214), boxG(0.28, 0.13, 0.13, 0.66, kneel ? 1.14 : 1.52, 0, 0xe8e8e4)] : [])]);
    const put = (geo, list, name) => { const m = new THREE.InstancedMesh(geo, vc(), list.length), dm = new THREE.Object3D(); list.forEach(([s, off, turn], i) => { const p = P.trk.point(s, off, {}), sd = off < 0 ? 1 : -1; dm.position.set(p.x, 0, p.z); dm.rotation.y = Math.atan2(-(p.nz * sd - p.hz * turn), p.nx * sd - p.hx * turn); dm.updateMatrix(); m.setMatrixAt(i, dm.matrix); }); m.castShadow = true; m.frustumCulled = false; m.name = name; G.add(m); };
    const ph = []; for (let i = 0; i < 6; i++) ph.push([7 + i * 1.5 + rng() * 0.5, -1.5 - (i % 2) * 0.8, 1.6]); put(man(0xd9e021, 0x23262a, true), ph.filter((_, i) => i % 2 === 0), "photographers"); put(man(0xd9e021, 0x23262a, false), ph.filter((_, i) => i % 2), "photographers standing");
    put(man(0x1d2b4a, 0x1d2b4a, false), [[16, W + 1.8, 0.4], [17.2, W + 2.1, 0.2], [30, W + 2.0, 0.6]], "officials");
    const N = 10, fp = new Float32Array(N * 3); ph.concat(ph).slice(0, N).forEach(([s, off], i) => { const p = P.trk.point(s, off + (i > 5 ? 0.4 : 0), {}); fp[i * 3] = p.x; fp[i * 3 + 1] = i % 2 ? 1.6 : 1.2; fp[i * 3 + 2] = p.z; });
    const fg = new THREE.BufferGeometry(); fg.setAttribute("position", new THREE.BufferAttribute(fp, 3)); const fc = new Float32Array(N * 3); fg.setAttribute("color", new THREE.BufferAttribute(fc, 3)); const fm = new THREE.Points(fg, new THREE.PointsMaterial({ size: 1.1, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, map: glow() })); fm.frustumCulled = false; fm.visible = false; G.add(fm);
    return dt => { const L = typeof race !== "undefined" && race && race.order && race.order[0], d = L ? race.dist - L.progress : 1e9, on = race && race.state === "running" && d < 26 || (L && L.finished && race.horses.some(h => !h.finished)); if (!on && !fm.visible) return; fm.visible = !!on; for (let i = 0; i < N; i++) { const v = Math.random() < dt * 3 ? 1 : fc[i * 3] * Math.max(0, 1 - dt * 14); fc[i * 3] = fc[i * 3 + 1] = fc[i * 3 + 2] = v; } fg.attributes.color.needsUpdate = true; };
  }
  let GLOW = null; const glow = () => GLOW || (GLOW = (() => { const c = document.createElement("canvas"); c.width = c.height = 32; const g = c.getContext("2d"), r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, "#fff"); r.addColorStop(0.3, "rgba(255,255,255,.5)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })());

  // the course ambulance keeps pace with the field on the service track inside the rail, as it does at every meeting
  function follower(G, P, off) {
    const m = new THREE.Mesh(vanGeo(), vc()); m.castShadow = true; m.name = "course ambulance"; G.add(m); const lap = P.trk.lap, N = Math.ceil(lap / 10), pts = []; for (let i = 0; i < N; i++) { const p = P.trk.point(i * 10, P.trk.W / 2, {}); pts.push([p.x, p.z]); }
    let s = lap - 60, v = 0, hd = 1, R0 = null; const q = {};
    const put = () => { P.trk.point(((s % lap) + lap) % lap, off, q); m.position.set(q.x, 0.03, q.z); m.rotation.y = Math.atan2(-q.hz * hd, q.hx * hd); }; put();
    return dt => { const r = typeof race !== "undefined" ? race : null; if (!r || !r.horses || !r.player) return; const h = r.order && r.order[Math.min(r.order.length - 1, Math.floor(r.order.length / 2))] || r.player; if (!h || !h.pos) return;
      let b = 1e12, bi = 0; for (let i = 0; i < N; i++) { const dx = pts[i][0] - h.pos.x, dz = pts[i][1] - h.pos.z, d = dx * dx + dz * dz; if (d < b) { b = d; bi = i; } }
      const tx = P.trk.point(bi * 10, 0, q), al = tx.hx * h.pos.hx + tx.hz * h.pos.hz; if (Math.abs(al) > 0.2) hd = Math.sign(al); let tg = bi * 10 - hd * 16, d = ((tg - s) % lap + lap * 1.5) % lap - lap / 2;
      if (r !== R0) { R0 = r; s = tg; v = 0; } else { const want = r.state === "running" && !h.finished ? clampL(d * 0.8, -22, 22) : 0; v += (want - v) * Math.min(1, dt * 1.2); s += v * dt; } put(); };
  }

  const STYLES = {
    tablelands: { hill: 0x8b8a63, h: 74, fields: [[0xa89c62, 7, 1], [0x9aa26a, 7, 1], [0xb9a76c, 5], [0x8f9a60, 9, 1]], verge: 0xa99a72, traffic: 6 },
    provincial: { hill: 0x6d8560, h: 62, fields: [[0x86a05a, 7, 1], [0x9aa862, 7, 1], [0xb3a86a, 5], [0xc9b93c, 6], [0x7c6a4e, 4]], traffic: 12 },
    coastal: { hill: 0x5f7f62, h: 58, fields: [[0x8fa566, 7, 1], [0xbfb184, 8], [0x9cae70, 7, 1]], verge: 0xcdbf97, traffic: 10 },
    "western district": { hill: 0x5d7a4e, h: 70, fields: [[0x6f9150, 7, 1], [0x7f9c56, 7, 1], [0x5f8048, 9, 1], [0xcabb3a, 6], [0x7c6348, 4]], traffic: 8 },
    plains: { hill: 0xa88a62, h: 26, fields: [[0xc0a566, 7, 1], [0xb58f5e, 5], [0xcbb274, 6], [0xa3854f, 8, 1]], verge: 0xb98458, traffic: 4 },
    river: { hill: 0x6c8f68, h: 60, fields: [[0x86a65e, 7, 1], [0x98ad68, 7, 1], [0x74904e, 6], [0xb7ab70, 5]], traffic: 9 },
    generic: { hill: 0x71875f, h: 60, fields: [[0x8ba15e, 7, 1], [0xa3a867, 7, 1], [0xb6a76b, 5], [0x7b9455, 8, 1]], traffic: 12 },
  };
  // everything except the trees, which the venue plants together with its own
  function dress(G, trk, o) {
    const rng = GFX.rand(o.seed || 77), P = plan(trk, o.chutes), ticks = []; const st = STYLES[o.style] || STYLES.generic;
    if (o.standSide) P.standSide = o.standSide;
    if (o.ranges !== false) ranges(G, P, { hill: o.hill || st.hill, h: o.h || st.h, r: o.r }, rng);
    if (o.farmland) paddocks(G, P, { fields: st.fields, sp: o.sp || [["gum", 1]] }, rng);
    const t = road(G, P, { verge: st.verge, traffic: o.traffic || st.traffic }, rng); if (t) ticks.push(t);
    for (const c of o.parks || []) carPark(G, P, c[0], c[1], c[2], c[3], c[4], rng);
    // shrub banks along the outside of the course, in drifts
    const W = trk.W, lap = trk.lap; for (let s = 0; s < lap; s += 26 + rng() * 60) { if (o.open && o.open(s)) continue; const n = 2 + Math.floor(rng() * 5), off = W + 7 + rng() * 12; for (let i = 0; i < n; i++) { const p = trk.point(s + i * 3.1, off + (rng() - 0.5) * 3, {}); if (P.free(p.x, p.z, 0.5)) shrubClump(P, p.x, p.z, 1 + (rng() < 0.5 ? 1 : 0), rng); } }
    if (detail()) { ticks.push(finishStaff(G, P, rng)); if (o.service != null) ticks.push(follower(G, P, o.service)); }
    if (P.trees.length) { GFX.plantTrees(G, P.trees); P.trees = []; }
    plantShrubs(G, P); G.userData.landTick = dt => { for (const f of ticks) f(dt); }; return P;
  }
  return { plan, groves, copses, grove, dress, STYLES, carGeo, vanGeo };
})();
