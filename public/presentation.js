'use strict';
/* =====================================================================
   FINAL FURLONG — RACE-DAY PRESENTATION (presentation.js)
   • Parade ring: an optional, skippable pre-race presentation at Royal Randwick (the Theatre of the Horse) and Flemington
     (the mounting yard). The real race horses — the same meshes, coats, markings and silks used in the race — walk the
     ring led by strappers, the camera introduces your horse and the main danger(s) with a name card, then the field
     heads to the barriers. Default: only for feature races (setting: Feature races / Every race at Randwick & Flemington
     / Off). Space, Enter, Esc or the Skip button skip it.
   • Winner presentation: after a feature race (and any race you win) the winner walks back past the stands, the jockey
     salutes the crowd, the crowd roars, and a card shows the event, the winner and the OFFICIAL recorded time and
     margin straight from the race result. The Everest and the Melbourne Cup get their own styling and a trophy on a
     presentation dais. Always skippable; the photo-finish replay and the results follow as before.
   • A walking gait (four-beat lateral sequence) for both scenes.
   Purely presentational: the race result, timings and saves are never touched.
   ===================================================================== */
const PRESENT = (() => {
  const S = { mode: null, t: 0, shots: [], si: -1, horses: [], done: null, ui: null, group: null, ring: null, strap: null, walkT: 0, race: null, card: null, trophy: null, hidden: [] };
  const v3 = () => new THREE.Vector3();
  const P0 = v3(), P1 = v3(), CAM = { pos: v3(), look: v3(), fov: 35 };

  /* ---------- walking gait ---------- */
  // lateral-sequence walk: LH, LF, RH, RF a quarter-stride apart; each hoof is down ~62% of the stride
  const WALK_FOOT = [0.25, 0.75, 0.0, 0.5];          // FL, FR, HL, HR (legs order in buildHorse)
  const _w = [0, 0, 0, 0];
  // one leg through the stride: t 0..1 from hoof-strike. Stance (62 %): the limb sweeps back under the body, the
  // fetlock sinks as it takes the weight, then the heel lifts and the hoof breaks over at the toe. Swing: the knee (front)
  // or hock (hind) folds, the hoof is carried forward and the limb reaches out straight just before it lands.
  const smooth = x => x * x * (3 - 2 * x);
  function walkLeg(t, hind, A, out, stance) {
    const st = stance || 0.62;
    if (t < st) {
      const u = t / st, load = Math.sin(Math.min(1, u / 0.85) * Math.PI), brk = u > 0.78 ? smooth((u - 0.78) / 0.22) : 0;
      out[0] = Math.asin(Math.sin(A) * (1 - 2 * u));
      out[1] = hind ? 0.05 + 0.05 * load : 0.02 * load;
      out[2] = hind ? 0.1 + 0.08 * load : -0.18 * brk;
      out[3] = 0.2 * load - 0.55 * brk;                       // fetlock sinks under load, then the heel lifts (break-over)
    } else {
      const u = (t - st) / (1 - st), fold = Math.sin(Math.min(1, u / 0.75) * Math.PI), reach = u > 0.6 ? smooth((u - 0.6) / 0.4) : 0;
      out[0] = -A + 2 * A * smooth(u) + 0.05 * reach;
      if (!hind) { out[1] = 0.16 * fold; out[2] = -1.15 * fold; out[3] = -0.95 * fold + 0.1 * reach; }
      else { out[1] = -0.34 * fold; out[2] = 0.85 * fold; out[3] = -0.9 * fold + 0.08 * reach; }
    }
    return out;
  }
  // Phase 20: the trot. A two-beat diagonal gait: front-left with hind-right, then front-right with hind-left, with a moment of suspension between (stance 46 %).
  // `ph` is the stride (one full cycle = both diagonals); a trot at 3.5 m/s has a stride of about 3.6 m. opts: jig (0..1, a keen horse jogging on the spot: shorter, higher, head up), rest, look.
  const TROT_FOOT = [0, 0.5, 0.5, 0];                                     // FL, FR, HL, HR
  function animateTrot(g, phase, dt, opts) {
    const u = g.userData, B = u.B, L = u.look; if (!B) return; opts = opts || {};
    if (u.fallVis && typeof restoreFromFall === "function") restoreFromFall(u);
    const ph = ((phase % 1) + 1) % 1, jig = opts.jig || 0, A = (l) => (l ? 0.36 : 0.40) * (1 - 0.3 * jig);
    u.legs.forEach((l, i) => { let t = ph - TROT_FOOT[i]; if (t < 0) t += 1; walkLeg(t, l.hind, A(l.hind), _w, 0.46); for (let k = 0; k < 4; k++) l.b[k].rotation.z = _w[k]; });
    const bob = Math.abs(Math.sin(ph * Math.PI * 2)), roll = Math.sin(ph * Math.PI * 2);
    B.body.position.set(0, 1.30 + 0.05 * bob + 0.02 * jig, 0);
    B.body.rotation.set(roll * 0.012, Math.sin(ph * Math.PI * 2) * 0.01, 0.015 * Math.cos(ph * Math.PI * 4));
    B.pelvis.rotation.set(-roll * 0.012, 0, 0.02 * Math.sin(ph * Math.PI * 4 + 1));
    const toss = jig ? Math.max(0, Math.sin((u.idleT = (u.idleT || 0) + dt) * 2.1 + jig * 7)) ** 8 * 0.2 * jig : 0;
    B.neck1.rotation.set(roll * 0.02, 0, 0.0 - L.carriage + 0.02 - 0.08 * bob + 0.06 * jig + toss);
    B.neck2.rotation.set(0, Math.sin(ph * Math.PI * 2) * 0.02, 0.02 * jig);
    B.head.rotation.set(0, (opts.look || 0) + Math.sin(ph * Math.PI * 2 + 0.5) * 0.04, -0.1 + 0.06 * bob - toss * 0.6);
    B.tail1.rotation.set(Math.sin(ph * Math.PI * 4) * 0.12, 0, -0.2 - 0.1 * jig); B.tail2.rotation.set(Math.sin(ph * Math.PI * 4 - 0.7) * 0.12, 0, 0.05); B.tail3.rotation.set(Math.sin(ph * Math.PI * 4 - 1.4) * 0.1, 0, 0.03); B.tail4.rotation.set(0, 0, 0);
    if (typeof earPose === "function") earPose(u, 0, 0, dt);
    u.bob = 0; if (u.blob) u.blob.scale.set(1, 1, 1);
    _jkX.curv = 0; _jkX.acc = 0; _jkX.fat = 0; _jkX.cel = opts.cel || 0;
    poseJockey(u, 0, 0, ph, 0, 0, 0, opts.rest != null ? opts.rest : 1, 0, dt); _jkX.cel = 0;
  }

  function animateWalk(g, phase, dt, opts) {
    const u = g.userData, B = u.B, L = u.look; if (!B) return;
    if (u.fallVis && typeof restoreFromFall === "function") restoreFromFall(u);
    const ph = ((phase % 1) + 1) % 1, keen = (opts && opts.keen) || 0;
    u.legs.forEach((l, i) => { let t = ph - WALK_FOOT[i]; if (t < 0) t += 1; if (opts && opts.still) t = 0.29 + 0.03 * (i % 2); walkLeg(t, l.hind, l.hind ? 0.34 : 0.38, _w); for (let k = 0; k < 4; k++) l.b[k].rotation.z = _w[k]; });
    // the walk's head nod: down as each front foot takes the weight (twice a stride), the neck swinging with it
    const fL = ((ph - WALK_FOOT[0]) % 1 + 1) % 1, fR = ((ph - WALK_FOOT[1]) % 1 + 1) % 1;
    const nodF = x => x < 0.62 ? Math.sin(x / 0.62 * Math.PI) : 0, nod = Math.max(nodF(fL), nodF(fR));
    const hL = ((ph - WALK_FOOT[2]) % 1 + 1) % 1, roll = Math.sin(hL * Math.PI * 2);       // the barrel swings away from the stepping hind leg
    B.body.position.set(0, 1.30 + 0.014 * Math.cos(ph * Math.PI * 4) - 0.006 * nod, 0);
    B.body.rotation.set(roll * 0.022, Math.sin(ph * Math.PI * 2) * 0.012, 0.006 * Math.cos(ph * Math.PI * 4));
    B.pelvis.rotation.set(-roll * 0.03, 0, 0.012 * Math.sin(ph * Math.PI * 4 + 1));
    const toss = keen ? Math.max(0, Math.sin((u.idleT = (u.idleT || 0) + dt) * 1.7 + keen * 9)) ** 8 * 0.18 * keen : 0;   // a keen horse tosses its head now and then
    B.neck1.rotation.set(roll * 0.03, 0, 0.03 - L.carriage - 0.07 * nod + 0.04 + toss);
    B.neck2.rotation.set(0, Math.sin(ph * Math.PI * 2) * 0.03, -0.025 * nod);
    B.head.rotation.set(0, ((opts && opts.look) || 0) + Math.sin(ph * Math.PI * 2 + 0.5) * 0.05, -0.06 + 0.05 * nod - toss * 0.6);
    const sw = Math.sin(ph * Math.PI * 2);
    B.tail1.rotation.set(sw * 0.14, 0, -0.08); B.tail2.rotation.set(Math.sin(ph * Math.PI * 2 - 0.7) * 0.12, 0, 0.03); B.tail3.rotation.set(Math.sin(ph * Math.PI * 2 - 1.4) * 0.1, 0, 0.02); B.tail4.rotation.set(Math.sin(ph * Math.PI * 2 - 2.1) * 0.08, 0, 0);
    if (typeof earPose === "function") earPose(u, 0, 0, dt);
    u.bob = 0; u.blob.scale.set(1, 1, 1);
    if (opts && opts.blow) { const bt = (u.blowT = (u.blowT || 0) + dt * (4.2 + 2 * opts.blow)), br = Math.sin(bt) * 0.5 + 0.5; B.body.position.y += 0.012 * opts.blow * br; B.neck1.rotation.z -= 0.035 * opts.blow * br; B.head.rotation.z += 0.03 * opts.blow * br; B.body.rotation.z += 0.012 * opts.blow * (1 - br); }       // Phase 20: blowing after the race
    _jkX.curv = 0; _jkX.acc = 0; _jkX.fat = 0; _jkX.cel = opts && opts.cel ? opts.cel : 0;
    poseJockey(u, 0, 0, ph, 0, 0, 0, opts && opts.rest != null ? opts.rest : 1, 0, dt);
    _jkX.cel = 0;
  }

  /* ---------- strappers: a stable hand at each horse's head, walking with it and holding the lead ---------- */
  let SG = null;
  function strapperParts() {
    if (SG) return SG;
    const leg = new THREE.CylinderGeometry(0.075, 0.06, 0.86, 8); leg.translate(0, -0.43, 0);
    const arm = new THREE.CylinderGeometry(0.05, 0.042, 0.62, 7); arm.translate(0, -0.31, 0);
    const torso = new THREE.CylinderGeometry(0.19, 0.16, 0.62, 10); torso.translate(0, 0.31, 0);
    const head = new THREE.SphereGeometry(0.115, 12, 9), cap = new THREE.SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), brim = new THREE.BoxGeometry(0.16, 0.02, 0.12); brim.translate(0, 0, 0.11);
    const shoe = new THREE.BoxGeometry(0.11, 0.07, 0.24); shoe.translate(0, -0.87, 0.04);
    const M = c => new THREE.MeshLambertMaterial({ color: new THREE.Color(c).convertSRGBToLinear() });
    SG = { leg, arm, torso, head, cap, brim, shoe, pants: M(0x2b2f36), skin: [M(0xe0b896), M(0xc68c62), M(0x8d5a3b)], shoeM: M(0x1b1b1b), rope: new THREE.LineBasicMaterial({ color: 0x5a3a22 }) };
    return SG;
  }
  function makeStrapper(colour, i) {
    const P = strapperParts(), G = new THREE.Group(), shirt = new THREE.MeshLambertMaterial({ color: new THREE.Color(colour || "#2c5aa0").convertSRGBToLinear() }), skin = P.skin[i % 3];
    const hip = new THREE.Group(); hip.position.y = 0.92; G.add(hip);
    const legL = new THREE.Mesh(P.leg, P.pants), legR = new THREE.Mesh(P.leg, P.pants); legL.position.x = -0.1; legR.position.x = 0.1;
    legL.add(new THREE.Mesh(P.shoe, P.shoeM)); legR.add(new THREE.Mesh(P.shoe, P.shoeM)); hip.add(legL, legR);
    const torso = new THREE.Mesh(P.torso, shirt); hip.add(torso);
    const head = new THREE.Mesh(P.head, skin); head.position.y = 0.76; hip.add(head);
    const cap = new THREE.Mesh(P.cap, shirt); cap.position.y = 0.79; hip.add(cap); const brim = new THREE.Mesh(P.brim, shirt); brim.position.y = 0.79; hip.add(brim);
    const armL = new THREE.Mesh(P.arm, shirt), armR = new THREE.Mesh(P.arm, shirt); armL.position.set(-0.22, 0.58, 0); armR.position.set(0.22, 0.58, 0);
    const handR = new THREE.Object3D(); handR.position.y = -0.62; armR.add(handR); const handL = new THREE.Object3D(); handL.position.y = -0.62; armL.add(handL); hip.add(armL, armR);
    [legL, legR, torso, head, armL, armR].forEach(m => { m.castShadow = true; });
    const ropeG = new THREE.BufferGeometry(); ropeG.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3));
    const rope = new THREE.Line(ropeG, P.rope); rope.frustumCulled = false;
    return { G, hip, legL, legR, armL, armR, handR, handL, torso, rope, ph: i * 0.29 };
  }
  const _h = new THREE.Vector3(), _n = new THREE.Vector3();
  function poseStrapper(s, x, y, z, yaw, walkPh, horse, leadRight) {
    s.G.position.set(x, y, z); s.G.rotation.set(0, yaw, 0);
    const a = Math.sin(walkPh * Math.PI * 2), bob = Math.abs(Math.cos(walkPh * Math.PI * 2));
    s.hip.position.y = 0.92 + 0.025 * bob; s.legL.rotation.x = 0.42 * a; s.legR.rotation.x = -0.42 * a;
    // the arm on the horse's side reaches forward to hold the lead under the bit; the other swings with the walk
    const lead = leadRight ? s.armR : s.armL, free = leadRight ? s.armL : s.armR;
    lead.rotation.set(-1.15 + 0.04 * a, 0, leadRight ? 0.2 : -0.2); free.rotation.set(-0.32 * a, 0, 0);
    s.torso.rotation.y = 0.06 * a;
    s.G.updateMatrixWorld(true);
    // the lead arm reaches for the rope just under the bit, wherever the horse carries its head
    if (horse.mesh.userData.nose) { horse.mesh.userData.nose.getWorldPosition(_n); _n.y -= 0.3; s.hip.worldToLocal(_n); _n.sub(lead.position).normalize(); if (_n.y > -0.12) { _n.y = -0.12; _n.normalize(); } lead.quaternion.setFromUnitVectors(_h.set(0, -1, 0), _n); lead.updateMatrixWorld(true); }
    // the lead: from the hand to the bit, sagging a little in the middle
    (leadRight ? s.handR : s.handL).getWorldPosition(_h); const nose = horse.mesh.userData.nose; if (!nose) return;
    nose.getWorldPosition(_n);
    const A = s.rope.geometry.attributes.position.array;
    A[0] = _h.x; A[1] = _h.y; A[2] = _h.z; A[6] = _n.x; A[7] = _n.y - 0.08; A[8] = _n.z;
    A[3] = (_h.x + _n.x) / 2; A[4] = (_h.y + _n.y) / 2 - 0.14; A[5] = (_h.z + _n.z) / 2;
    s.rope.geometry.attributes.position.needsUpdate = true;
  }

  /* ---------- the ring's lawn: owners and trainers in groups, a garden bed, the officials ---------- */
  function dressLawn(ring) {
    if (ring.userData.dressed) return; ring.userData.dressed = true;
    const rx = ring.userData.rx, ry = ring.userData.ry, y0 = ring.userData.y0, rr = GFX.rand(rx * 7 | 0), spots = [];
    // the connections: a cluster per runner's stable, standing about and watching the horses go round
    const nG = 9;
    for (let gI = 0; gI < nG; gI++) {
      const a = gI / nG * Math.PI * 2 + 0.3, gx = Math.cos(a) * (rx - 10.5) * 0.92, gz = Math.sin(a) * (ry - 10.5) * 0.92, n = 3 + Math.floor(rr() * 4);
      for (let k = 0; k < n; k++) { const ang = k / n * Math.PI * 2 + rr(), d = 0.7 + rr() * 0.5, x = gx + Math.cos(ang) * d, z = gz + Math.sin(ang) * d;
        spots.push({ x, y: y0 + 0.03, z, rot: Math.atan2(-x, -z) + (rr() - 0.5) * 2.2, keen: rr() * 0.6 }); }
    }
    const lawnG = new THREE.Group(); ring.add(lawnG);
    GFX.crowd(lawnG, spots, { seed: 71, always: true, fancy: 1 });
    // a garden bed in the middle with the club's flowers, and a raised number board at each end
    const bed = []; for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; bed.push({ x: Math.cos(a) * 3.2, z: Math.sin(a) * 1.8, s: 0.75, flower: [0xc8102e, 0xf6c445, 0xfff1e6, 0xf28bb0][i % 4] }); }
    for (let i = 0; i < 9; i++) bed.push({ x: (i - 4) * 0.6, z: 0, s: 0.6, flower: 0xf6c445 });
    const bg = new THREE.Group(); bg.position.y = y0 + 0.03; GFX.shrubs(bg, bed, 0x34552a, [0xc8102e, 0xf6c445, 0xfff1e6]); ring.add(bg);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 6, 48), new THREE.MeshLambertMaterial({ color: 0xf4f1ea })); edge.rotation.x = -Math.PI / 2; edge.scale.set(4.1, 2.6, 1); edge.position.y = y0 + 0.06; ring.add(edge);
    const post = new THREE.MeshLambertMaterial({ color: 0xf4f1ea }), board = new THREE.MeshLambertMaterial({ color: 0x1d3a2a });
    for (const sx of [-1, 1]) { const g = new THREE.Group(); g.position.set(sx * (rx - 9), y0, 0);
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.2, 0.1), post); p1.position.set(-0.9, 1.1, 0); const p2 = p1.clone(); p2.position.x = 0.9;
      const b = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.9, 0.08), board); b.position.y = 1.9; b.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2; p1.castShadow = p2.castShadow = b.castShadow = true;
      g.add(p1, p2, b); ring.add(g); }
  }

  /* ---------- UI ---------- */
  function ensureUI() {
    if (S.ui) return S.ui;
    const st = document.createElement("style");
    st.textContent = `#prUI{position:absolute;inset:0;pointer-events:none;z-index:30;font-family:Archivo,system-ui,sans-serif;color:#fff}
      #prUI .pr-top{position:absolute;top:18px;left:50%;transform:translateX(-50%);text-align:center;text-shadow:0 2px 12px rgba(0,0,0,.6)}
      #prUI .pr-top .k{font-size:12px;letter-spacing:.28em;font-weight:800;opacity:.85}
      #prUI .pr-top .t{font-size:30px;font-weight:900;letter-spacing:.02em;margin-top:2px}
      #prUI .pr-card{position:absolute;left:28px;bottom:34px;min-width:300px;max-width:min(460px,80vw);background:rgba(10,14,12,.78);border-left:5px solid var(--prc,#e8c35a);border-radius:10px;padding:14px 18px;backdrop-filter:blur(6px);transition:opacity .35s, transform .35s}
      #prUI .pr-card.off{opacity:0;transform:translateY(10px)}
      #prUI .pr-card .n{font-size:26px;font-weight:900;line-height:1.1}
      #prUI .pr-card .s{font-size:13px;opacity:.85;margin-top:6px;line-height:1.45}
      #prUI .pr-card .silk{display:inline-block;width:26px;height:18px;border-radius:3px;vertical-align:-3px;margin-right:8px;border:1px solid rgba(255,255,255,.35)}
      #prUI .pr-skip{position:absolute;right:22px;top:18px;pointer-events:auto;background:rgba(10,14,12,.7);color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:999px;padding:9px 16px;font-weight:800;letter-spacing:.08em;font-size:12px;cursor:pointer}
      #prUI .pr-win{position:absolute;left:50%;bottom:4%;transform:translateX(-50%);text-align:center;min-width:min(560px,90vw);background:linear-gradient(180deg,rgba(8,10,9,.55),rgba(8,10,9,.85));border-top:3px solid var(--prc,#e8c35a);border-radius:12px;padding:16px 24px;transition:opacity .4s}
      #prUI .pr-win .e{font-size:13px;letter-spacing:.3em;font-weight:800;color:var(--prc,#e8c35a)}
      #prUI .pr-win .w{font-size:40px;font-weight:900;margin:4px 0 2px}
      #prUI .pr-win .r{font-size:14px;color:var(--prc,#e8c35a);font-weight:700;margin:2px 0 4px}
      #prUI .pr-win .d{font-size:15px;opacity:.9}
      #prUI .pr-odds{position:absolute;right:22px;top:66px;width:236px;background:rgba(10,14,12,.74);border-top:3px solid var(--prc,#e8c35a);border-radius:8px;padding:8px 12px 10px;font-size:12.5px;line-height:1.55}
      #prUI .pr-odds b.h{display:block;font-size:11px;letter-spacing:.22em;opacity:.85;margin-bottom:3px}
      #prUI .pr-odds div.r{display:flex;justify-content:space-between;gap:8px;white-space:nowrap}
      #prUI .pr-odds div.r span:first-child{overflow:hidden;text-overflow:ellipsis}
      #prUI .pr-odds div.me{color:#ffd54a;font-weight:800}
      #prUI .pr-event{position:absolute;left:50%;top:60%;transform:translate(-50%,0);text-align:center;min-width:min(600px,88vw);padding:20px 34px 18px;border-radius:14px;background:linear-gradient(180deg,rgba(6,12,10,.62),rgba(6,12,10,.88));border-top:3px solid var(--prc,#e8c35a);box-shadow:0 18px 60px rgba(0,0,0,.45);transition:all .55s cubic-bezier(.3,.7,.2,1);animation:prIn .7s ease both}
      #prUI .pr-event.l5{background:linear-gradient(180deg,color-mix(in srgb,var(--prc2,#123) 72%,transparent),rgba(6,10,14,.9))}
      @keyframes prIn{from{opacity:0;transform:translate(-50%,16px)}}
      #prUI .pr-event .g{font-size:12px;letter-spacing:.3em;font-weight:800;color:var(--prc,#e8c35a)}
      #prUI .pr-event .n{font-size:clamp(28px,4.4vw,52px);font-weight:900;line-height:1.05;margin:6px 0 4px}
      #prUI .pr-event .v{font-size:16px;opacity:.9}#prUI .pr-event .w{font-size:13px;opacity:.75;margin-top:8px}#prUI .pr-event .w::first-letter{text-transform:uppercase}
      #prUI .pr-event .f{display:flex;justify-content:center;gap:28px;margin-top:14px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#b9c4bb}#prUI .pr-event .f b{display:block;font-size:18px;letter-spacing:0;text-transform:none;color:#fff}
      #prUI .pr-event.small{top:18px;padding:10px 24px;min-width:0}#prUI .pr-event.small .n{font-size:24px;margin:2px 0}#prUI .pr-event.small .f,#prUI .pr-event.small .w{display:none}
      @media (max-width:640px){#prUI .pr-event .f{gap:14px;flex-wrap:wrap}#prUI .pr-odds{display:none}#prUI .pr-top .t{font-size:20px}#prUI .pr-win .w{font-size:28px}#prUI .pr-card{left:12px;right:12px;bottom:16px}}`;
    document.head.appendChild(st);
    const d = document.createElement("div"); d.id = "prUI"; d.hidden = true;
    d.innerHTML = `<div class="pr-top"><div class="k" id="prKick"></div><div class="t" id="prTitle"></div></div><button class="pr-skip" id="prSkip">SKIP ▸</button><div class="pr-event" id="prEvent" hidden></div><div class="pr-card off" id="prCard"></div><div class="pr-odds" id="prOdds" hidden></div><div class="pr-win" id="prWin" hidden></div><button class="pr-skip" id="prLap" style="top:62px;background:#e8c35a;color:#17241c" hidden>VICTORY PARADE (V)</button>`;
    document.body.appendChild(d); S.ui = d;
    d.querySelector("#prSkip").onclick = () => finish(true); d.querySelector("#prLap").onclick = e => { e.currentTarget.blur(); lap(); };
    addEventListener("keydown", e => { if (!S.mode) return; if (e.code === "KeyV" && !S.ui.querySelector("#prLap").hidden) { e.preventDefault(); e.stopImmediatePropagation(); lap(); return; } if (e.code === "Space" || e.code === "Enter" || e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); finish(true); } }, true);
    return d;
  }
  const esc = t => String(t).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  function silk(def) { return `<span class="silk" style="background:linear-gradient(135deg, ${def.silk || "#888"} 0 50%, ${def.silk2 || "#fff"} 50% 100%)"></span>`; }
  function ratingOf(def) { const a = def.attrs || {}; const v = Object.values(a); return v.length ? Math.round(v.reduce((x, y) => x + y, 0) / v.length) : null; }
  const ATTR_NAMES = { top: "top speed", acc: "acceleration", end: "endurance", spr: "sprint", rec: "recovery", tem: "temperament", agi: "agility", sta: "stamina" };
  function strengths(def) { const a = def.attrs || {}; return Object.keys(a).sort((x, y) => a[y] - a[x]).slice(0, 2).map(k => ATTR_NAMES[k] || k).join(" · "); }
  function setCard(h, label) {
    const c = S.ui.querySelector("#prCard");
    if (!h) { c.classList.add("off"); return; }
    const d = h.def, r = ratingOf(d), form = d.formLine || "";
    c.innerHTML = `<div style="font-size:11px;letter-spacing:.22em;font-weight:800;opacity:.75">${esc(label || "")}</div><div class="n">${silk(d)}${esc(d.name)}</div>
      <div class="s">Barrier ${Math.round(h.laneF) + 1}${r ? " · Rating " + r : ""}${d.role ? " · " + esc(d.role) : ""}<br>Strengths: ${esc(strengths(d))}${form ? "<br>Form: " + esc(form) : ""}</div>`;
    c.classList.remove("off");
  }

  /* ---------- the introduction: over the course, the stands, the straight, then the horses at the barriers ----------
     Group races get a short one, Group 1 and the two championship races a longer one (with the mounting yard where the course has it).
     The race waits; Space, Enter, Esc or the button goes straight to the start. */
  function wantIntro(cfg) {
    if (!cfg || !cfg.career || (typeof MPC === "function" && MPC()) || setting() === "off" || window.__noPresent || typeof RACEDAY === "undefined") return false;
    return setting() === "always" || RACEDAY.level(cfg) >= 3;
  }
  const nice = s => String(s || "").replace(/_/g, " ");
  function open(r) { if (wantIntro(r.cfg)) return intro(r); if (wantParade(r.cfg)) return parade(r); return false; }
  function intro(r) {
    ensureUI(); S.mode = "intro"; S.t = 0; S.race = r; S.si = -1; S.hidden = [];
    const L = RACEDAY.level(r.cfg), m = r.cfg.career, b = RACEDAY.brand(m), ring = wantParade(r.cfg), rivals = r.horses.filter(h => h !== r.player).sort((a, c) => (ratingOf(c.def) || 0) - (ratingOf(a.def) || 0));
    S.shots = L <= 3 ? [{ k: "aerial", d: 3.6 }, { k: "stall", h: r.player, d: 2.8, label: "YOUR RUNNER" }]
      : ring ? [{ k: "aerial", d: L === 5 ? 4.6 : 3.8 }, { k: "stands", d: 3 }]
      : [{ k: "aerial", d: 4 }, { k: "stands", d: 2.8 }, { k: "straight", d: 2.8 }, { k: "stall", h: r.player, d: 2.8, label: "YOUR RUNNER" }, { k: "stall", h: rivals[0] || r.player, d: 2.4, label: "THE MAIN DANGER" }, { k: "gates", d: 2.2 }];
    S.ui.style.setProperty("--prc", b.col); S.ui.style.setProperty("--prc2", b.col2);
    S.ui.querySelector("#prKick").textContent = ""; S.ui.querySelector("#prTitle").textContent = "";
    const ev = S.ui.querySelector("#prEvent"), wx = [m.tod ? nice(m.tod) : "", m.wx ? nice(m.wx) : ""].filter(Boolean).join(", ");
    ev.innerHTML = `<div class="g">${esc(L === 5 ? "★ CHAMPIONSHIP RACE ★" : (m.grade || RACEDAY.NAMES[L]).toUpperCase())}</div><div class="n">${esc(m.name || r.dist + " m")}</div>
      <div class="v">${esc(m.venue || r.trk.name)}</div><div class="f"><span><b>${r.dist.toLocaleString("en-AU")} m</b>Distance</span>${m.prize || m.purse ? `<span><b>${esc(m.prize || m.purse)}</b>Prize money</span>` : ""}<span><b>${esc(r.going.label)}</b>Going</span><span><b>${r.horses.length}</b>Runners</span></div>${wx ? `<div class="w">${esc(wx)}</div>` : ""}`;
    ev.className = "pr-event l" + L; ev.hidden = false; S.ui.querySelector("#prWin").hidden = true; setCard(null);
    S.ui.hidden = false; show("parade");
    S.done = skip => { if (race !== r) return; if (!skip && ring && parade(r)) return; show("racing"); if (typeof COMM !== "undefined") COMM.begin(r, r.cfg); };
    return true;
  }
  // the stands answer when your horse is introduced
  function greet(sh) { S.hail = sh.h === S.race.player; if (S.hail && typeof SFX !== "undefined") { const L = RACEDAY.level(S.race.cfg); if (L >= 3) SFX.play("cheer", 0.05 + 0.035 * L, { dur: 2.6 }); } }
  function introFrame(dt) {
    S.t += dt; const r = S.race; let acc = 0, si = 0; for (; si < S.shots.length; si++) { acc += S.shots[si].d; if (S.t < acc) break; }
    if (si >= S.shots.length) { finish(); return; }
    const sh = S.shots[si], cut = si !== S.si, lt = S.t - (acc - sh.d), u = lt / sh.d, e = u * u * (3 - 2 * u), W = r.trk.W, D = r.dist, pt = (p, o, y, v) => { const q = r.route.point(p, o, {}); return v.set(q.x, y, q.z); };
    if (cut) { S.si = si; const ev = S.ui.querySelector("#prEvent"); ev.classList.toggle("small", si > 0); if (sh.h) setCard(sh.h, sh.label); else setCard(null); greet(sh); }
    if (typeof updateHorseMeshes === "function") updateHorseMeshes(dt);                          // the field waits in the stalls: weight shifts, ears, tails
    let fov = 42; const tp = _q, tl = _q2;
    if (sh.k === "aerial") { pt(D - 260 + 130 * e, -150 + 46 * e, 92 - 40 * e, tp); pt(D - 46 + 10 * e, W * 0.6, 4, tl); fov = 44; }
    else if (sh.k === "stands") { pt(D + 44 - 12 * e, 2.5, 2.4 + 0.5 * e, tp); pt(D - 14 - 22 * e, W + 30, 9, tl); fov = 50; }
    else if (sh.k === "straight") { pt(D + 34, W * 0.5, 10 - 5 * e, tp); pt(D - 240, W * 0.5, 0, tl); fov = 40; }
    else if (sh.k === "gates") { pt(36 - 7 * e, -7, 5.2, tp); pt(2, W * 0.42, 1.4, tl); fov = 40; }
    else { const h = sh.h, lane = laneOff(h.laneF); pt(5.6 - 0.7 * e, lane - 2.3 + 0.8 * e, 2.15, tp); pt(-0.7, lane, 1.75, tl); fov = 40; }
    if (cut) { CAM.pos.copy(tp); CAM.look.copy(tl); POST.cut(); }
    CAM.pos.lerp(tp, Math.min(1, dt * 5)); CAM.look.lerp(tl, Math.min(1, dt * 6)); CAM.fov = fov; applyCam(CAM.look);
  }

  /* ---------- parade ring ---------- */
  function setting() { return settings.parade || "majors"; }
  function flagship(cfg) { return cfg && (cfg.track === "randwick" || cfg.track === "flemington"); }
  function wantParade(cfg) {
    if (!flagship(cfg) || (typeof MPC === "function" && MPC()) || setting() === "off" || window.__noPresent) return false;
    if (typeof JOURNEY !== "undefined" && JOURNEY.sawYard()) { JOURNEY.clearYard(); return false; }      // you have just ridden round the yard yourself
    if (setting() === "always") return true;
    return !!(cfg.career && (cfg.career.major || cfg.career.crown));
  }
  // Phase 21: a bookmaker's board in the mounting yard. DISPLAY ONLY (no betting exists): prices come from the runners' ratings alone, with a bookmaker's margin.
  function oddsFor(field) {
    const rt = field.map(h => ratingOf(h.def) || 60), mean = rt.reduce((a, b) => a + b, 0) / rt.length, w = rt.map(x => Math.exp((x - mean) / 7)), tot = w.reduce((a, b) => a + b, 0);
    return field.map((h, i) => { const p = w[i] / tot, o = Math.max(1.3, 0.88 / p); return { h, o, txt: "$" + (o < 10 ? o.toFixed(2) : o < 30 ? Math.round(o) : Math.round(o / 5) * 5) }; }).sort((a, b) => a.o - b.o);
  }
  function showOdds(r) {
    const el = S.ui.querySelector("#prOdds"); if (!el) return; const rows = oddsFor(r.horses).slice(0, 12);
    el.innerHTML = '<b class="h">THE BETTING</b>' + rows.map(x => `<div class="r${x.h === r.player ? " me" : ""}"><span>${esc(x.h.def.name)}</span><span>${x.txt}</span></div>`).join("") + (r.horses.length > 12 ? '<div class="r" style="opacity:.6"><span>…and ' + (r.horses.length - 12) + " more</span><span></span></div>" : "");
    el.hidden = false;
  }
  function parade(r) {
    const ring = typeof VENUES !== "undefined" && VENUES.parade && VENUES.parade(); if (!ring) return false;
    ensureUI(); S.mode = "parade"; S.t = 0; S.race = r; S.ring = ring; S.walkT = 0;
    ring.updateMatrixWorld(true);
    const field = r.horses.slice();
    // the danger: the best-rated rivals
    const rivals = field.filter(h => h !== r.player).sort((a, b) => (ratingOf(b.def) || 0) - (ratingOf(a.def) || 0)).slice(0, 2);
    S.horses = field;
    // a strapper leading each horse (in the stable's colour), and the connections standing on the lawn
    S.group = new THREE.Group(); world.add(S.group);
    SG = null;                                                     // fresh shared parts (the group, and so these, is disposed after the parade)
    S.straps = field.map((h, i) => { const st = makeStrapper(h.def.silk, i); S.group.add(st.G, st.rope); return st; });
    dressLawn(ring);
    const meta = r.cfg.career || {}, venue = r.cfg.track === "flemington" ? "FLEMINGTON · MOUNTING YARD" : "ROYAL RANDWICK · THEATRE OF THE HORSE";
    S.ui.querySelector("#prKick").textContent = venue; S.ui.querySelector("#prTitle").textContent = (meta.name || (r.dist + " m race")).toUpperCase();
    S.ui.style.setProperty("--prc", meta.crown ? "#e8c35a" : "#9fd6ae"); S.ui.querySelector("#prWin").hidden = true; try { showOdds(r); } catch (e) {}
    S.shots = [{ k: "wide", d: 3.2 }, { k: "horse", h: r.player, d: 4.2, label: "YOUR RUNNER" }];
    rivals.forEach((h, i) => S.shots.push({ k: "horse", h, d: 3.0, label: i === 0 ? "THE MAIN DANGER" : "ONE TO WATCH" }));
    S.shots.push({ k: "wide2", d: 2.6 });
    S.si = -1; S.ui.hidden = false;
    show("parade");
    S.done = () => { if (race !== r) return; show("racing"); if (typeof COMM !== "undefined") COMM.begin(r, r.cfg); };   // the parade silenced the caller: start the race call afresh
    return true;
  }
  const _q = new THREE.Vector3(), _q2 = new THREE.Vector3(), _c0 = new THREE.Vector3();
  function ringPoint(u, out) { S.ring.userData.path(((u % 1) + 1) % 1, out); return out.applyMatrix4(S.ring.matrixWorld); }
  function paradeFrame(dt) {
    S.t += dt; S.walkT += dt;
    const n = S.horses.length, per = 2 * Math.PI * Math.sqrt(((S.ring.userData.rx - 2.25) ** 2 + (S.ring.userData.ry - 2.25) ** 2) / 2), spd = 1.6;
    const c0 = _c0.set(0, 0, 0).applyMatrix4(S.ring.matrixWorld);
    S.horses.forEach((h, i) => {
      const m = h.mesh; if (!m) return;
      const u = -(i / n + S.walkT * spd / per);                       // anticlockwise round the ring, evenly spaced
      ringPoint(u, P0); ringPoint(u - 0.002, P1);
      m.position.set(P0.x, P0.y, P0.z); const hx = P1.x - P0.x, hz = P1.z - P0.z; m.rotation.set(0, Math.atan2(hx, hz) - Math.PI / 2, 0);
      // cadence matched to the ground speed (a walking stride is about 1.75 m), so the hooves don't slide
      const keen = h.rp ? Math.max(0, h.rp.eager - 0.45) * 1.6 : 0;
      if (keen > 0.55) animateTrot(m, (S.walkT * spd / 1.5 + i * 0.37) % 1, dt, { rest: 1, jig: Math.min(1, (keen - 0.55) / 0.5 + 0.35) });          // Phase 20: a keen horse jig-jogs round the ring
      else animateWalk(m, (S.walkT * spd / 1.75 + i * 0.37) % 1, dt, { rest: 1, keen });
      // the strapper walks at the horse's head on the outside of the ring (the cameras look in from the lawn)
      const len = Math.hypot(hx, hz) || 1, fx = hx / len, fz = hz / len;
      let sx = -fz, sz = fx; if ((P0.x + sx - c0.x) ** 2 + (P0.z + sz - c0.z) ** 2 < (P0.x - c0.x) ** 2 + (P0.z - c0.z) ** 2) { sx = -sx; sz = -sz; }
      const st = S.straps[i];
      // (the strapper's right is (fz, −fx); the horse is on the opposite side to the offset)
      poseStrapper(st, P0.x + fx * 1.12 + sx * 0.98, P0.y, P0.z + fz * 1.12 + sz * 0.98, Math.atan2(fx, fz), S.walkT * spd / 1.3 + st.ph, h, (-sx * fz + -sz * -fx) < 0);
    });
    // shot list
    let acc = 0, si = 0; for (; si < S.shots.length; si++) { acc += S.shots[si].d; if (S.t < acc) break; }
    if (si >= S.shots.length) { finish(); return; }
    const sh = S.shots[si], cut = si !== S.si; if (cut) { S.si = si; setCard(sh.k === "horse" ? sh.h : null, sh.label); greet(sh); }
    const c = _q.set(0, 0, 0).applyMatrix4(S.ring.matrixWorld), y0 = S.ring.userData.y0;
    let tp, tl, fov;
    if (sh.k === "wide" || sh.k === "wide2") {
      const a = (sh.k === "wide" ? 0.6 : 2.4) + S.t * 0.05, R = S.ring.userData.rx + 22;
      tp = _q2.set(Math.cos(a) * R, 11 + y0, Math.sin(a) * R * 0.8).applyMatrix4(S.ring.matrixWorld); tl = c.clone().setY(y0 + 0.5); fov = 42;
    } else {
      const m = sh.h.mesh, yaw = m.rotation.y + Math.PI / 2, fx = Math.sin(yaw), fz = Math.cos(yaw), lt = S.t - (acc - sh.d);
      // always from the lawn side of the horse: the strapper and the outer rail are on the far side
      const inX = c.x - m.position.x, inZ = c.z - m.position.z, side = (-fz * inX + fx * inZ) > 0 ? 1 : -1;
      const ang = 0.9 + lt * 0.09; const dx = Math.cos(ang) * fx * 6.2 - Math.sin(ang) * fz * side * 6.2, dz = Math.cos(ang) * fz * 6.2 + Math.sin(ang) * fx * side * 6.2;
      tp = _q2.set(m.position.x + dx, m.position.y + 2.3, m.position.z + dz); tl = new THREE.Vector3(m.position.x + fx * 0.3, m.position.y + 1.55, m.position.z + fz * 0.3); fov = 30;
    }
    if (cut) { CAM.pos.copy(tp); CAM.look.copy(tl); CAM.fov = fov; POST.cut(); }
    CAM.pos.lerp(tp, Math.min(1, dt * 2.5)); CAM.look.lerp(tl, Math.min(1, dt * 4)); CAM.fov += (fov - CAM.fov) * Math.min(1, dt * 2);
    applyCam(c);
  }
  // ceremonies and introductions: the lens is focused on the subject (depth of field, only here and in the replay)
  function applyCam(focus) { { const d = CAM.pos.distanceTo(CAM.look); POST.cinema(d < 26 ? { focus: d, range: 1.4 + d * 0.12, k: 0.9 } : { focus: d, range: d * 0.6, k: 0.3 }); }
    camera.position.copy(CAM.pos); camera.lookAt(CAM.look); camera.fov = CAM.fov; camera.updateProjectionMatrix();
    sun.position.set(focus.x + 120, 220, focus.z + 80); sun.target.position.set(focus.x, 0, focus.z); sun.target.updateMatrixWorld();
  }

  /* ---------- winner presentation ---------- */
  function wantCelebration(r) {
    if (!r || (typeof MPC === "function" && MPC()) || window.__noPresent) return false;
    const w = r.finishOrder[0]; if (!w || !w.mesh) return false;
    const meta = r.cfg.career;
    return !!((meta && (meta.major || meta.crown)) || (w === r.player && flagship(r.cfg)) || (w === r.player && meta));
  }
  function trophyMesh(kind) {
    const g = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: new THREE.Color(kind === "silver" ? 0xe6eaee : 0xf0b93c).convertSRGBToLinear(), roughness: 0.24, metalness: 0.45, emissive: new THREE.Color(kind === "silver" ? 0x2a2d30 : 0x4a3208).convertSRGBToLinear() });
    const prof = [[0, 0], [0.16, 0], [0.16, 0.04], [0.06, 0.08], [0.04, 0.24], [0.05, 0.3], [0.17, 0.4], [0.2, 0.52], [0.19, 0.6], [0.21, 0.62], [0, 0.62]].map(([x, y]) => new THREE.Vector2(x, y));
    const cup = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), gold); cup.castShadow = true; g.add(cup);
    const nH = kind === "three" ? 3 : 2;
    for (let i = 0; i < nH; i++) { const hd = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.014, 8, 20, Math.PI * 1.1), gold); const a = i / nH * Math.PI * 2; hd.position.set(Math.cos(a) * 0.21, 0.49, Math.sin(a) * 0.21); hd.rotation.set(0, -a, Math.PI * 0.45); g.add(hd); }
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.4 })); base.position.y = -0.08; g.add(base);
    g.scale.setScalar(1.25); return g;
  }
  function celebrate(r, done) {
    ensureUI(); S.mode = "celebrate"; S.t = 0; S.race = r; S.done = done; S.walkT = 0;
    const w = r.finishOrder[0], meta = r.cfg.career || {}, crown = !!meta.crown, isPlayer = w === r.player;
    S.winner = w; S.hidden = [];
    r.horses.forEach(h => { if (h !== w && h.mesh && h.mesh.visible) { h.mesh.visible = false; S.hidden.push(h.mesh); } });
    const LV = typeof RACEDAY !== "undefined" ? RACEDAY.level(r.cfg) : 1, big = LV >= 4; S.LV = LV;
    S.p0 = r.dist - 34; S.walkEnd = crown || meta.major ? (big ? 7.5 : 6.6) : 6; S.encEnd = S.walkEnd + (big ? (crown ? 5.5 : 4.2) : 0); S.dur = S.encEnd + (crown || meta.major ? 3.4 : 0); S.enc = false; S.straps = []; S.petals = null; S.lap = 0; S.canLap = isPlayer && LV >= 3 && !(meta.exhibition); if (S.canLap) S.dur += 2.6;
    // the trophy on a dais by the outside rail at the post (feature races)
    S.group = new THREE.Group(); world.add(S.group);
    if (crown || meta.major) {
      const f = r.route.point(r.dist + (big ? 14 : 4), r.trk.W - (big ? 3.6 : -7), {}), dais = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.5, 0.5, 24), new THREE.MeshStandardMaterial({ color: new THREE.Color(big ? RACEDAY.brand(meta).col2 : 0x0f3b2a).convertSRGBToLinear(), roughness: 0.6 }));
      dais.position.set(f.x, 0.25, f.z); dais.receiveShadow = true; S.group.add(dais);
      const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.9, 16), new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.5 })); tbl.position.set(f.x, 0.95, f.z); S.group.add(tbl);
      S.trophy = trophyMesh(/melbourne cup/i.test(meta.name || "") ? "three" : /everest/i.test(meta.name || "") ? "silver" : "two"); S.trophy.position.set(f.x, 1.42, f.z); S.group.add(S.trophy);
      S.trophyAt = new THREE.Vector3(f.x, 1.8, f.z);
    } else if (meta.official) {                                       // Phase 21: an official race gets a smaller cup on a plain table by the post (the big two keep their dais)
      const f = r.route.point(r.dist + 4, r.trk.W + 6, {}), tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.9, 16), new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.5 })); tbl.position.set(f.x, 0.45, f.z); S.group.add(tbl);
      S.trophy = trophyMesh("two"); S.trophy.scale.setScalar(0.7); S.trophy.position.set(f.x, 0.95, f.z); S.group.add(S.trophy); S.trophyAt = new THREE.Vector3(f.x, 1.3, f.z);
    } else S.trophy = null;
    const title = meta.name ? meta.name.toUpperCase() : (r.dist + " m " + (DIST_LABEL[r.dist] || "")).toUpperCase();
    const second = r.finishOrder[1], gap = second && typeof finishGap === "function" ? finishGap(w, second) : null;
    if (big) { try { enclosure(r, w); } catch (e) { console.error(e); } }
    const winCol = /melbourne cup/i.test(meta.name || "") ? "#e8c35a" : /everest/i.test(meta.name || "") ? "#d9dde0" : "#9fd6ae";
    S.ui.style.setProperty("--prc", winCol);
    S.ui.querySelector("#prKick").textContent = r.cfg.track === "flemington" ? "FLEMINGTON" : r.cfg.track === "randwick" ? "ROYAL RANDWICK" : "";
    S.ui.querySelector("#prTitle").textContent = "";
    const pw = S.ui.querySelector("#prWin"); pw.hidden = false;
    pw.innerHTML = `<div class="e">${esc(title)} · WINNER</div><div class="w">${silk(w.def)}${esc(w.def.name)}</div>
      ${isPlayer ? recordLine(r, w) : ""}${isPlayer ? spoils() : ""}<div class="d">Official time ${fmtTime(w.finishTime)}${gap ? " · won by " + esc(gap.text) : ""}${meta.prize ? " · " + esc(meta.prize) : ""}${isPlayer ? " · <b style='white-space:nowrap'>YOUR HORSE</b>" : ""}</div>`;
    setCard(null);
    S.ui.hidden = false;
    if (typeof SFX !== "undefined") SFX.play("cheer", (isPlayer ? 0.4 : 0.25) + 0.08 * LV);
    show("celebrate");
    return true;
  }
  // what this win brought: read from the career's own result (already paid; nothing is given here)
  function spoils() {
    try { const o = CAREER.lastRun; if (!o || o.place !== 1) return ""; const L = []; if (o.trophy) L.push("Trophy for the cabinet"); for (const a of (o.story && o.story.got) || []) L.push(a.label); for (const g of o.goals || []) L.push(g.label); if (o.story && o.story.up) L.unshift("Your stable has reached " + o.story.up.name);
      return (o.prize ? `<div class="d" style="font-weight:800;font-size:19px">Prize money ${CAREER._test.money(o.prize)}</div>` : "") + (L.length ? `<div class="r">★ ${L.slice(0, 3).map(esc).join(" · ")}</div>` : ""); } catch (e) { return ""; }
  }
  // the victory parade: optional, at a trot along the rail in front of the stands
  const LAP = 15; function lap() { if (S.mode !== "celebrate" || S.lap) return; S.lap = S.t; S.dur = S.t + LAP; S.ui.querySelector("#prLap").hidden = true; S.ui.querySelector("#prWin").hidden = true; S.ui.querySelector("#prTitle").textContent = S.winner.def.name.toUpperCase(); if (typeof SFX !== "undefined") SFX.play("cheer", 0.3 + 0.08 * S.LV); }
  function lapFrame(dt) {
    const r = S.race, m = S.winner.mesh, u = S.t - S.lap, q = r.route.point(r.dist - 96 + u * 4.1 - NOSE_OFF, r.trk.W * 0.8, {}); m.position.set(q.x, 0, q.z); m.rotation.set(0, Math.atan2(q.hx, q.hz) - Math.PI / 2, 0); animateTrot(m, (u * 4.1 / 3.2) % 1, dt, { rest: 0.45, cel: Math.min(1, u) * (0.7 + 0.3 * Math.sin(u * 1.7)), look: Math.sin(u * 0.7) * 0.2 });
    const far = u < LAP * 0.55, a = far ? 0.75 - u * 0.05 : -0.5 - (u - LAP * 0.55) * 0.05, R = far ? 7.2 : 10.5; _q2.set(q.x - q.nx * Math.cos(a) * R + q.hx * Math.sin(a) * R, far ? 1.75 : 2.9, q.z - q.nz * Math.cos(a) * R + q.hz * Math.sin(a) * R);
    const cut = S.lapCut !== far; S.lapCut = far; const tl = _q.set(q.x, 1.5, q.z); if (cut) { CAM.pos.copy(_q2); CAM.look.copy(tl); CAM.fov = 40; } CAM.pos.lerp(_q2, Math.min(1, dt * 6)); CAM.look.lerp(tl, Math.min(1, dt * 8)); applyCam(m.position);
  }
  // the player's horse: its real record, with this race already in it (the career writes the result before the presentation)
  function recordLine(r, w) {
    try { const C = CAREER.data, hid = w.def._hid || w.def.hid, h = C && r.cfg.career && !r.cfg.career.exhibition ? (C.horses.find(x => x.id === hid) || C.horses.find(x => x.name === w.def.name)) : null; if (!h) return "";
      const maj = h.majors | 0; return `<div class="r">Career ${h.races} start${h.races === 1 ? "" : "s"} · ${h.wins} win${h.wins === 1 ? "" : "s"}${maj ? ` · ${maj} major${maj === 1 ? "" : "s"}` : ""} · ${CAREER._test.money(h.prize || 0)} earned</div>`; } catch (e) { return ""; }
  }
  // the winner's enclosure (Group 1 and above): the horse held by its strapper beside the dais, the connections, a carpet, and petals in the race's colours
  function enclosure(r, w) {
    const G = S.group, D = r.dist, W = r.trk.W, b = RACEDAY.brand(r.cfg.career), at = (p, o) => r.route.point(p, o, {}), c = at(D + 10.6, W - 6.4);
    const yaw = Math.atan2(c.hx, c.hz), rug = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.05, 15), new THREE.MeshStandardMaterial({ color: new THREE.Color(b.col2).convertSRGBToLinear(), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); rug.position.set(c.x, 0.075, c.z); rug.rotation.y = yaw; rug.receiveShadow = true; G.add(rug);
    SG = null; const mk = (col, p, o, face, i) => { const s = makeStrapper(col, i), q = at(p, o); s.G.position.set(q.x, 0.03, q.z); s.G.rotation.y = Math.atan2(q.hx, q.hz) + face; s.q = q; G.add(s.G); return s; };
    const st = mk(w.def.silk, D + 12.1, W - 7.2, 0, 0); G.add(st.rope); S.straps = [st];
    S.guests = [mk("#23304a", D + 16.2, W - 4.6, -2.0, 1), mk("#7a2f3f", D + 15.6, W - 2.6, -1.8, 2), mk("#d8d2c4", D + 16.9, W - 3.4, -2.2, 3)];
    S.encAt = c; S.encYaw = yaw; G.visible = true; [rug, ...S.straps.map(s => s.G), st.rope, ...S.guests.map(s => s.G)].forEach(o => { o.visible = false; }); S.encObjs = [rug, ...S.straps.map(s => s.G), st.rope, ...S.guests.map(s => s.G)];
    const n = 220, g = new THREE.PlaneGeometry(0.07, 0.05), m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, color: 0xffffff }), I = new THREE.InstancedMesh(g, m, n), col = new THREE.Color(), rr = GFX.rand(77), P = [];
    for (let i = 0; i < n; i++) { P.push({ x: c.x + (rr() - 0.5) * 13, y: rr() * 7.5, z: c.z + (rr() - 0.5) * 13, a: rr() * 6.28, s: 0.5 + rr() * 0.55, w: 1.5 + rr() * 3, k: 0.7 + rr() * 0.8 }); I.setColorAt(i, col.setHex(b.petals[i % b.petals.length]).convertSRGBToLinear()); }
    I.frustumCulled = false; I.visible = false; G.add(I); S.petals = { I, P, d: new THREE.Object3D() };
  }
  function enclosureFrame(dt) {
    const w = S.winner, m = w.mesh, c = S.encAt, t = S.t - S.walkEnd, cel = 0.75 + 0.25 * Math.sin(S.t * 2.2);
    m.position.set(c.x - c.hx * 0.4 - c.nx * 0.9, 0.05, c.z - c.hz * 0.4 - c.nz * 0.9); m.rotation.set(0, S.encYaw - Math.PI / 2, 0);
    animateWalk(m, 0.1 + 0.02 * Math.sin(S.t * 1.3), dt, { rest: 1, cel, look: Math.sin(S.t * 0.8) * 0.18, blow: 0.3, still: 1 });
    const st = S.straps[0]; poseStrapper(st, st.q.x, 0.05, st.q.z, S.encYaw + 0.25, 0, w, false);
    S.guests.forEach((g, i) => { const k = Math.sin(S.t * (9 + i) + i * 2), up = Math.max(0, Math.sin(S.t * 0.9 + i * 1.7)); g.hip.position.y = 0.92 + 0.02 * Math.abs(Math.sin(S.t * 3 + i)); g.armL.rotation.set(-1.0 - 0.2 * up, 0, 0.27 + 0.07 * k); g.armR.rotation.set(-1.0 - 0.2 * up, 0, -0.27 - 0.07 * k); g.torso.rotation.y = 0.08 * k; });
    const q = c, a = 0.35 - t * 0.075, R = 9.2; _q2.set(c.x - q.nx * Math.cos(a) * R + q.hx * (Math.sin(a) * R + 3), 2.25, c.z - q.nz * Math.cos(a) * R + q.hz * (Math.sin(a) * R + 3));
    return { tp: _q2, tl: new THREE.Vector3(c.x + q.hx * 1.9 + q.nx * 0.9, 0.95, c.z + q.hz * 1.9 + q.nz * 0.9), fov: 38 };
  }
  function petalsFrame(dt) {
    const p = S.petals; if (!p) return; p.I.visible = true; const d = p.d;
    p.P.forEach((o, i) => { o.y -= o.k * dt; o.a += o.w * dt; if (o.y < 0.06) { if (S.t < S.dur - 1.5) o.y += 7.2; else o.y = 0.06; } d.position.set(o.x + Math.sin(o.a) * 0.25, o.y, o.z + Math.cos(o.a * 0.8) * 0.25); d.rotation.set(o.a, o.a * 0.7, o.a * 1.3); d.scale.setScalar(o.s); d.updateMatrix(); p.I.setMatrixAt(i, d.matrix); }); p.I.instanceMatrix.needsUpdate = true;
  }
  function celebrateFrame(dt) {
    S.t += dt; S.walkT += dt;
    if (S.t >= S.dur) { finish(); return; }
    if (S.lap) { if (S.petals) petalsFrame(dt); lapFrame(dt); return; }
    if (S.canLap && S.t > S.dur - 6) S.ui.querySelector("#prLap").hidden = false;
    const r = S.race, w = S.winner, m = w.mesh, prog = S.p0 + S.walkT * 1.7;
    const lane = r.trk.W * 0.55, q = r.route.point(prog - NOSE_OFF, lane, {});
    m.position.set(q.x, 0, q.z); m.rotation.set(0, Math.atan2(q.hx, q.hz) - Math.PI / 2, 0);
    const cel = Math.min(1, S.t / 1.2);
    animateWalk(m, (S.walkT * 0.95) % 1, dt, { rest: 0.55, cel, look: Math.sin(S.t * 0.6) * 0.15, blow: Math.max(0.15, 1 - S.t / 14) });
    const yaw = m.rotation.y + Math.PI / 2, fx = Math.sin(yaw), fz = Math.cos(yaw);
    let tp, tl, fov = 34;
    const lastShot = !!(S.trophy && S.t > S.dur - (S.canLap ? 6 : 3.4)), enc = !!S.encAt && S.petals && S.t >= S.walkEnd && S.t < S.encEnd;
    if (S.petals && S.t >= S.walkEnd) { if (!S.encObjs[0].visible) S.encObjs.forEach(o => { o.visible = true; }); petalsFrame(dt); }
    if (enc || (lastShot && S.petals)) { const e = enclosureFrame(dt); tp = e.tp; tl = e.tl; fov = e.fov; }
    if (enc) { /* framed above */ }
    else if (lastShot) {
      const a = S.trophyAt; { const sd = -1, al = 1.4; tp = _q2.set(a.x + q.nx * 4.2 * sd + q.hx * al, 2.1, a.z + q.nz * 4.2 * sd + q.hz * al); } tl = a.clone(); tl.y -= 0.35; fov = 30;
    } else {
      // from the infield side, slowly swinging round: the horse side-on with the grandstand and the crowd behind it
      const a = -0.75 + S.t * 0.13, R = 8.5, dx = -q.nx * Math.cos(a) + q.hx * Math.sin(a), dz = -q.nz * Math.cos(a) + q.hz * Math.sin(a);
      tp = _q2.set(m.position.x + dx * R, 2.0, m.position.z + dz * R);
      tl = new THREE.Vector3(m.position.x, 1.2, m.position.z);
    }
    const shot = lastShot ? 2 : enc ? 1 : 0, cut = shot !== S.lastShot; S.lastShot = shot;
    if (cut || S.t < 0.05) { POST.cut(); CAM.pos.copy(tp); CAM.look.copy(tl); CAM.fov = fov; }
    CAM.pos.lerp(tp, Math.min(1, dt * 3)); CAM.look.lerp(tl, Math.min(1, dt * 5)); CAM.fov += (fov - CAM.fov) * Math.min(1, dt * 2);
    if (S.trophy) S.trophy.rotation.y += dt * 0.5;
    applyCam(m.position);
  }

  function finish(skip) {
    if (!S.mode) return;
    const mode = S.mode, done = S.done; S.mode = null;
    if (S.group) { world.remove(S.group); disposeGroup(S.group); S.group = null; }
    S.hidden.forEach(m => m.visible = true); S.hidden = []; S.petals = null; S.encAt = null; S.encObjs = null; S.straps = []; S.lastShot = 0; S.lap = 0; S.lapCut = null; S.hail = false; S.canLap = false;
    if (S.ui) { S.ui.hidden = true; S.ui.querySelector("#prWin").hidden = true; S.ui.querySelector("#prEvent").hidden = true; S.ui.querySelector("#prLap").hidden = true; const od = S.ui.querySelector("#prOdds"); if (od) od.hidden = true; setCard(null); }
    if (typeof BC !== "undefined") BC.shot = null;
    if (mode === "parade" && S.race === race) { race.horses.forEach(h => h.mesh && (h.mesh.userData.cel = 0)); }
    if (done) done(skip === true);
  }
  function frame(dt) {
    if (S.mode === "intro") introFrame(dt); else if (S.mode === "parade") paradeFrame(dt); else if (S.mode === "celebrate") celebrateFrame(dt);
  }
  return { wantParade, parade, wantIntro, open, wantCelebration, celebrate, frame, finish, animateWalk, animateTrot, get mode() { return S.mode; }, get greet() { return !!S.hail; }, get lap() { return !!S.lap; }, startLap: () => lap(), trophyMesh };
})();
