'use strict';
/* =====================================================================
   FINAL FURLONG — THE WASH BAY
   A horse is walked into the bay and tied to the ring, the hose is taken from its reel, and the horse is washed region by region.
   • One rig for the one bay: reel, hose (a small rope simulation with weight and a floor), hand nozzle, water, wet concrete.
   • The nozzle is held by a real two-bone arm solve, laid over the ordinary standing / walking pose, so the arm, the back and the knees follow the water.
   • The water leaves the tip of the nozzle, falls under gravity, and ends on the horse's own animated surface (a skinned vertex, not a made-up point).
     It works the coat only while it actually reaches it: `contact` is what the wash loop (farm-loop.js) counts.
   • A wet coat belongs to that horse alone (horseCoat), stays damp and dries over a few minutes.
   The same session is used by the player and by the stable hands (farm-work.js). All buffers are made once and reused.
   ===================================================================== */
const FARMWASH = (() => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const BAY = { x0: -14.6, x1: -10.05, z0: -26.8, z1: -22.2 }, STAND = { x: -11.72, z: -24.1, ry: Math.PI }, REEL = V(-14.36, 1.34, -22.92), RING = V(-14.1, 1.03, -23.35), HOOK = V(-14.34, 0.98, -23.12), AT_REEL = { x: -13.72, z: -22.72 }, G = -9.8;
  const NH = 26, NP = 460, STR = 6, SEG = 13;
  let F = null, R = null, W = null, wetH = new Map(), clock = 0, seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, rr = (a, b) => a + (b - a) * rnd();
  const floorY = (x, z) => x > BAY.x0 && x < BAY.x1 && z < BAY.z1 ? (x > -13.5 && x < -10.5 && z > -25.8 && z < -23 ? 0.16 : 0.1) : Math.max(F.heightAt(x, z), z < -18.7 && z > -22.4 ? 0.13 : 0);

  // ---------------------------------------------------------------- the rig: made once per visit to the farm, reused for every wash
  function tube(n, sides, mat) {
    const pos = new Float32Array(n * sides * 3), nor = new Float32Array(n * sides * 3), idx = [];
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + (j + 1) % sides, c = a + sides, d = b + sides; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = true; m.visible = false; m.userData.t = { n, sides }; return m;
  }
  const _t = V(), _u = V(), _s = V(), _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _f = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), ZX = V(0, 0, 1);
  function setTube(m, P, r) {                                                              // P: flat [x,y,z…] of n points
    const { n, sides } = m.userData.t, pos = m.geometry.attributes.position.array, nor = m.geometry.attributes.normal.array; _u.set(0.3, 1, 0.2).normalize();
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3; _t.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]); if (_t.lengthSq() < 1e-10) _t.set(0, 0, 1); _t.normalize();
      _u.addScaledVector(_t, -_u.dot(_t)); if (_u.lengthSq() < 1e-6) _u.set(_t.y, -_t.x, 0.01); _u.normalize(); _s.crossVectors(_t, _u);
      for (let j = 0; j < sides; j++) { const an = j / sides * 6.2832, c = Math.cos(an), s = Math.sin(an), k = (i * sides + j) * 3, nx = _u.x * c + _s.x * s, ny = _u.y * c + _s.y * s, nz = _u.z * c + _s.z * s; nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz; pos[k] = P[i * 3] + nx * r; pos[k + 1] = P[i * 3 + 1] + ny * r; pos[k + 2] = P[i * 3 + 2] + nz * r; }
    }
    m.geometry.attributes.position.needsUpdate = m.geometry.attributes.normal.needsUpdate = true;
  }
  function build() {
    if (R || !F) return; const grp = new THREE.Group(); grp.name = "washRig"; const geos = [], mats = [], M = o => { const m = new THREE.MeshStandardMaterial(o); m.color.convertSRGBToLinear(); mats.push(m); return m; };
    const steel = M({ color: 0x8d9296, roughness: 0.42, metalness: 0.65 }), dark = M({ color: 0x23272a, roughness: 0.6, metalness: 0.2 }), green = M({ color: 0x1f5a37, roughness: 0.55 }), hoseM = M({ color: 0x2f7a4a, roughness: 0.42 }), brass = M({ color: 0xb08a3e, roughness: 0.35, metalness: 0.7 }), ropeM = M({ color: 0xa8743c, roughness: 0.9 });
    const add = (g, m, x, y, z, rx, ry, rz, par) => { geos.push(g); const o = new THREE.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); o.castShadow = true; (par || grp).add(o); return o; };
    // the reel on the west wall: bracket, drum with the hose wound on it, side plates, crank
    const drum = new THREE.Group(); drum.position.copy(REEL); grp.add(drum);
    add(new THREE.BoxGeometry(0.05, 0.5, 0.12), dark, BAY.x0 + 0.03, REEL.y, REEL.z); add(new THREE.BoxGeometry(0.24, 0.05, 0.05), dark, BAY.x0 + 0.14, REEL.y, REEL.z);
    for (const sx of [-0.085, 0.085]) { add(new THREE.CylinderGeometry(0.225, 0.225, 0.012, 24), green, sx, 0, 0, 0, 0, Math.PI / 2, drum); add(new THREE.TorusGeometry(0.225, 0.01, 6, 26), steel, sx, 0, 0, 0, Math.PI / 2, 0, drum); }
    for (let i = 0; i < 6; i++) add(new THREE.TorusGeometry(0.155 + (i % 2) * 0.022, 0.0145, 6, 24), hoseM, -0.066 + i * 0.0265, 0, 0, 0, Math.PI / 2, 0, drum);
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 10), steel, 0, 0, 0, 0, 0, Math.PI / 2, drum); add(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 8), dark, 0.14, 0.12, 0, 0, 0, Math.PI / 2, drum); add(new THREE.BoxGeometry(0.012, 0.14, 0.022), steel, 0.1, 0.06, 0, 0, 0, 0, drum);
    add(new THREE.BoxGeometry(0.1, 0.03, 0.03), steel, BAY.x0 + 0.05, REEL.y - 0.3, REEL.z); add(new THREE.TorusGeometry(0.045, 0.009, 7, 18), steel, RING.x, RING.y, RING.z, 0, 0.5, 0);                          // tap pipe, tie ring
    add(new THREE.CylinderGeometry(0.013, 0.013, 0.85, 8), steel, BAY.x0 + 0.06, REEL.y - 0.75, REEL.z); add(new THREE.BoxGeometry(0.14, 0.025, 0.05), dark, HOOK.x - 0.13, HOOK.y - 0.05, HOOK.z);
    // the pistol nozzle: +z is the way the water goes, the origin is the palm
    const nz = new THREE.Group(); grp.add(nz);
    add(new THREE.CylinderGeometry(0.016, 0.019, 0.12, 10), dark, 0, -0.012, -0.012, 0.22, 0, 0, nz); add(new THREE.CylinderGeometry(0.017, 0.019, 0.13, 12), green, 0, 0.055, 0.045, Math.PI / 2, 0, 0, nz); add(new THREE.CylinderGeometry(0.024, 0.018, 0.045, 14), brass, 0, 0.055, 0.128, Math.PI / 2, 0, 0, nz);
    add(new THREE.BoxGeometry(0.008, 0.075, 0.012), steel, 0, 0.0, 0.026, -0.16, 0, 0, nz); add(new THREE.CylinderGeometry(0.013, 0.013, 0.03, 10), brass, 0, -0.082, -0.027, 0.22, 0, 0, nz);
    const hose = tube(NH * 2 - 1, 8, hoseM), rope = tube(12, 6, ropeM); grp.add(hose, rope);
    // the stream: strands of water that spread as they go
    const sN = STR * SEG * 2, sg = new THREE.BufferGeometry(), sU = new Float32Array(sN * 3), si = []; for (let k = 0; k < STR; k++) for (let i = 0; i < SEG; i++) for (let j = 0; j < 2; j++) { const q = ((k * SEG + i) * 2 + j) * 3; sU[q] = i / (SEG - 1); sU[q + 1] = j * 2 - 1; sU[q + 2] = k; if (i < SEG - 1 && !j) { const a = (k * SEG + i) * 2; si.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    sg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(sN * 3), 3)); sg.setAttribute("aU", new THREE.BufferAttribute(sU, 3)); sg.setIndex(si); geos.push(sg);
    const uL = { value: new THREE.Color(0.8, 0.88, 0.94) }, uT = { value: 0 };
    const sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT, uL, uHead: { value: 0 }, uTail: { value: 0 } },
      vertexShader: "attribute vec3 aU; varying vec3 vU; void main(){ vU=aU; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: `varying vec3 vU; uniform float uT,uHead,uTail; uniform vec3 uL;
        float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ float u=vU.x, s=vU.y; if(u>uHead||u<uTail) discard;
          float st=n(vec2(u*9.0-uT*34.0+vU.z*7.3, s*2.2+vU.z*3.1)), fi=n(vec2(u*38.0-uT*95.0+vU.z*11.0, s*5.0+vU.z));
          float edge=1.0-smoothstep(0.35,1.0,abs(s)); float br=smoothstep(0.25,1.0,u);                        // a solid jet at the nozzle, breaking into threads and drops further out
          float a=edge*mix(0.78, smoothstep(0.42,0.75,st*0.6+fi*0.5)*0.62, br); a*=smoothstep(uHead,uHead-0.06,u)*smoothstep(uTail-0.001,uTail+0.05,u); if(a<0.01) discard;
          vec3 c=uL*(0.72+0.5*fi*fi+0.25*(1.0-abs(s))*(1.0-br)); gl_FragColor=vec4(c,a);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }` }); mats.push(sm); const stream = new THREE.Mesh(sg, sm); stream.frustumCulled = false; stream.visible = false; stream.renderOrder = 6; grp.add(stream);
    // droplets, mist and drips: one pool, drawn once, each drop stretched along the way it moves
    const pg = new THREE.BufferGeometry(); for (const [n, k] of [["position", 3], ["aV", 3], ["aP", 3]]) { const at = new THREE.BufferAttribute(new Float32Array(NP * k), k); at.setUsage(THREE.DynamicDrawUsage); pg.setAttribute(n, at); } geos.push(pg);
    const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uL, uRes: { value: new THREE.Vector2(1, 1) } },
      vertexShader: `attribute vec3 aV, aP; uniform vec2 uRes; varying vec2 vD; varying vec3 vP; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0), a=projectionMatrix*mv, b=projectionMatrix*modelViewMatrix*vec4(position+aV*0.013,1.0);
        vec2 d=(b.xy/b.w-a.xy/a.w)*uRes*0.5; float px=max(aP.x*projectionMatrix[1][1]*uRes.y*0.5/max(0.1,-mv.z),1.1), l=min(length(d),46.0)*(1.0-aP.z), S=clamp(px+l,1.0,90.0); vD=l>0.01?normalize(d):vec2(1.0,0.0); vP=vec3(px/S,l/S,aP.z); vD*=1.0; gl_PointSize=S; gl_Position=a; vA=aP.y; }`.replace("varying vec3 vP;", "varying vec3 vP; varying float vA;"),
      fragmentShader: `uniform vec3 uL; varying vec2 vD; varying vec3 vP; varying float vA; void main(){ vec2 q=vec2(gl_PointCoord.x-0.5,0.5-gl_PointCoord.y); float t=clamp(dot(q,vD),-vP.y*0.5,vP.y*0.5), d=length(q-vD*t); float a=vP.z>0.5?exp(-d*d*14.0)-0.03:smoothstep(vP.x*0.5,vP.x*0.18,d); a*=vA; if(a<0.01) discard;
        gl_FragColor=vec4(uL*(vP.z>0.5?0.95:0.85+0.35*smoothstep(vP.x*0.3,0.0,d)),a);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }` }); mats.push(pm); const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; pts.visible = false; pts.renderOrder = 7; grp.add(pts);
    // the wet floor: a glossy film that spreads from where the water falls and runs to the drain
    const uW = { value: 0 }, uC = { value: new THREE.Vector2(-11.7, -23.8) }, uFlow = { value: 0 };
    const fm = new THREE.MeshStandardMaterial({ color: 0x1b2023, roughness: 0.1, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    fm.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uW, uC, uFlow, uT, uL }); sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
          varying vec3 vWp; uniform float uW,uFlow,uT; uniform vec2 uC; uniform vec3 uL; float wA;
          float wh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float wn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+vec2(1,1)),f.x),f.y); }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          vec2 wp=vWp.xz; float wnz=wn(wp*2.3)*0.65+wn(wp*7.0)*0.35; float rad=length((wp-uC)*vec2(0.62,1.0)); float dr=smoothstep(0.55,0.0,abs(wp.x+11.9))*step(uC.y,wp.y+0.2);
          float cov=uW*2.5-rad+(wnz-0.5)*2.1+dr*0.6*uW; wA=smoothstep(0.0,0.35,cov); float deep=smoothstep(0.7,1.5,cov+(0.5-wnz)*0.7); diffuseColor.a=wA*(0.34+0.26*deep)*smoothstep(0.0,0.06,uW);`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
          { float fl=wn(vec2(wp.x*13.0,wp.y*5.0-uT*2.6))+0.6*wn(wp*24.0+vec2(uT*1.7,-uT*3.0)); normal=normalize(normal+vec3(dFdx(fl),0.0,dFdy(fl))*(0.05+0.5*uFlow)); }`)
        .replace("#include <tonemapping_fragment>", `float fr=pow(1.0-clamp(dot(normalize(vViewPosition),normal),0.0,1.0),3.0); gl_FragColor.rgb+=uL*vec3(1.0,0.97,0.92)*fr*0.2*(0.35+0.65*smoothstep(0.35,1.4,cov)); gl_FragColor.a=min(1.0,gl_FragColor.a+fr*0.16*wA);
          #include <tonemapping_fragment>`); };
    mats.push(fm); const wet = new THREE.Group(), pl = (x0, z0, x1, z1, y) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2); geos.push(g); const m = new THREE.Mesh(g, fm); m.receiveShadow = true; m.renderOrder = 2; wet.add(m); };
    pl(-13.5, -25.8, -10.5, -23.0, 0.1625); pl(-14.55, -23.0, -10.1, -22.12, 0.1025); pl(-14.55, -25.8, -13.5, -23.0, 0.1025); pl(-10.5, -25.8, -10.1, -23.0, 0.1025); wet.visible = false; grp.add(wet);
    F.scene.add(grp);
    R = { grp, geos, mats, drum, nz, hose, rope, stream, sm, pts, pm, wet, uW, uC, uFlow, uL, uT, hp: new Float32Array(NH * 3), ho: new Float32Array(NH * 3), hs: new Float32Array((NH * 2 - 1) * 3), rp: new Float32Array(36), len: 0.3, out: false, p: { n: 0, x: new Float32Array(NP), y: new Float32Array(NP), z: new Float32Array(NP), vx: new Float32Array(NP), vy: new Float32Array(NP), vz: new Float32Array(NP), t: new Float32Array(NP), L: new Float32Array(NP), s: new Float32Array(NP), k: new Uint8Array(NP) }, wetT: 0, live: 0 };
    stow();
  }
  function stow() { R.nz.position.copy(HOOK); R.nz.rotation.set(0.9, Math.PI / 2, 0); R.hose.visible = false; R.out = false; }
  function unbuild() { if (!R) return; if (R.grp.parent) R.grp.parent.remove(R.grp); R.geos.forEach(g => g.dispose()); R.hose.geometry.dispose(); R.rope.geometry.dispose(); R.mats.forEach(m => m.dispose()); R = null; }

  // ---------------------------------------------------------------- where the water goes: sweeps over each region of the near side, as real vertices of this horse
  const pathCache = new WeakMap();
  function region(x, y) { if (y < 0.94) return 4; if (x + 0.45 * (y - 1.45) > 0.75) return 0; if (x > 0.36) return 1; if (x < -0.45) return 3; return 2; }
  function paths(mesh) {
    let P = pathCache.get(mesh.geometry); if (P) return P; const g = mesh.geometry, p = g.attributes.position, n = g.attributes.normal, hr = g.attributes.hair, B = [[], [], [], [], []], under = [];
    for (let i = 0; i < p.count; i++) { if (hr && hr.getX(i) > 0.3) continue; const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (n.getY(i) < -0.55 && y > 0.7 && y < 1.15 && x < 0.6 && x > -0.8) under.push(i); if (z > -0.02 || n.getZ(i) > -0.25 || (x > 1.32)) continue; const r = region(x, y); if (r === 4 && y > 0.88) continue; B[r].push([x, y, i]); }
    const pick = (A, x, y) => { let b = A[0], bd = 1e9; for (const q of A) { const d = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (d < bd) { bd = d; b = q; } } return b[2]; };
    P = B.map((A, r) => {
      if (!A.length) return [0, 0]; const out = [];
      if (r === 4) { const mid = -0.1, legs = [A.filter(q => q[0] > mid), A.filter(q => q[0] <= mid)]; for (const L of legs) { if (!L.length) continue; for (const y of [0.85, 0.66, 0.48, 0.3, 0.14, 0.3, 0.55]) { const row = L.filter(q => Math.abs(q[1] - y) < 0.05), cx = row.length ? row.reduce((s, q) => s + q[0], 0) / row.length : L[0][0]; out.push(pick(L, cx, y)); } } return out; }
      let y0 = 9, y1 = -9; for (const q of A) { y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } const rows = 3;
      for (let k = 0; k < rows; k++) { const y = y1 - (y1 - y0) * (0.12 + 0.72 * k / (rows - 1)), row = A.filter(q => Math.abs(q[1] - y) < 0.05); if (!row.length) continue; let a = 9, b = -9; for (const q of row) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); } const w = b - a, xs = [a + w * 0.12, a + w * 0.5, a + w * 0.88]; if (k % 2) xs.reverse(); for (const x of xs) out.push(pick(A, x, y)); }
      return out;
    });
    P.under = under.length ? under : P[2]; pathCache.set(g, P); return P;
  }
  const skinned = (mesh, i, v) => { mesh.boneTransform(i, v); return v.applyMatrix4(mesh.matrixWorld); };
  function sweepPoint(mesh, P, u, v) { const n = P.length, f = (u % 1) * n, i = Math.floor(f), k = ease(f - i); skinned(mesh, P[i % n], v); skinned(mesh, P[(i + 1) % n], _e); return v.lerp(_e, k); }

  // ---------------------------------------------------------------- a session
  function start(o) {
    if (W || !F) return false; build(); if (!R) return false;
    const g = o.g, who = o.who; W = { g, hid: o.hid, who, fig: o.fig, player: !!o.player, ph: "in", t: 0, T: 0, gait: 0, sp: 0, step: 0, spray: false, aim: 0, reach: 0, held: 0, crouch: 0, bend: 0, sel: 0, u: 0, wet: [0, 0, 0, 0, 0], contact: false, head: 0, tail: 1, on: false, hurry: false, ropeMode: "hand", rel: 0, relax: 0, shake: 0, nerv: 0, flinch: 0, yaw: 0, yawT: 0, base: null, tgt: V(-12, 1.4, -23.8), tip: V(), dir: V(0, 0, -1), hit: V(), arm: 0, lift: -1, liftT: 4, snort: 3, moved: 0, cp: null, sb: 0 };
    FARMPEOPLE.act(o.fig, null); if (o.player) FARMCARE.ropeVisible(false);
    const was = wetH.get(g); if (was) W.wet = was.w; else wetH.set(g, { w: W.wet, hold: true }); wetH.get(g).hold = true; g.userData.sideS = g.userData.sideS || 1;
    try { SFX.prime(["hose", "coat", "drip", "snort"]); } catch (e) {} return true;
  }
  function go(who, x, z, v, dt, face) {                                                    // walk the person to a place; true when there
    const dx = x - who.x, dz = z - who.z, d = Math.hypot(dx, dz); let want = face, done = d < 0.04;
    if (!done) { const sp = Math.min(v, d * 4 + 0.15), s = Math.min(d, sp * dt); who.x += dx / d * s; who.z += dz / d * s; W.sp += (sp - W.sp) * Math.min(1, dt * 9); if (d > 0.35) want = Math.atan2(dx, -dz); } else W.sp += (0 - W.sp) * Math.min(1, dt * 10);
    if (want != null) who.face += wrap(want - who.face) * Math.min(1, dt * 6.5); return done;
  }
  function horseTo(x, z, ry, dt, moving) { const g = W.g, d = Math.hypot(x - g.position.x, z - g.position.z); g.position.x = x; g.position.z = z; if (ry != null) g.rotation.y = ry; g.position.y += (floorY(x, z) - g.position.y) * Math.min(1, dt * 7); if (moving) { W.gait += Math.max(d, 0.55 * dt) / 1.7; PRESENT.animateWalk(g, W.gait % 1, dt, { rest: 1, look: 0 }); } else idle(dt); }
  function idle(dt) {                                                                      // tied up and washed: lower head, soft ears, a shifted hip, a hoof lifted and put down, a flinch when the water first lands
    const g = W.g, u = g.userData, B = u.B; animateHorse(g, 0, 0, 0, 0, 0, 0, dt, null); if (!B) return; const t = clock, rx = W.relax, fl = W.flinch, sk = W.shake;
    B.neck1.rotation.z += -0.06 - 0.26 * rx + 0.2 * fl; B.neck2.rotation.z -= 0.08 * rx; B.head.rotation.z += -0.1 * rx + 0.08 * fl + 0.02 * Math.sin(t * 2.3) * rx; B.head.rotation.y = B.head.rotation.y * (0.5 - 0.25 * rx) - 0.22 * W.aim * (W.sel < 2 ? -0.35 : 1) * Math.max(0, Math.sin(t * 0.31));
    if (B.earL) { B.earL.rotation.x += 0.3 * rx; B.earR.rotation.x -= 0.3 * rx; B.earR.rotation.z += 0.25 * W.aim; }
    B.tail1.rotation.x *= 1 + 0.8 * W.aim * (W.sel === 3 ? 1 : 0.4);
    const sw = Math.sin(t * 0.42) * 0.02 + 0.012 * fl; B.body.position.z = sw; B.body.rotation.x = sw * 0.9; u.legs.forEach(l => { l.b[0].rotation.x = sw / 1.2 - B.body.rotation.x; });
    W.liftT -= dt; if (W.liftT <= 0 && W.lift < 0) { W.lift = 0; W.liftLeg = W.sel === 4 ? (W.u < 0.5 ? 0 : 2) : (rnd() * 4) | 0; W.liftT = rr(5, 10); } if (W.lift >= 0) { W.lift += dt / 1.25; const k = Math.sin(Math.PI * clamp(W.lift, 0, 1)), l = u.legs[W.liftLeg]; if (l) { l.b[0].rotation.z += (l.hind ? 0.24 : 0.34) * k; l.b[1].rotation.z += (l.hind ? -0.62 : -0.85) * k; if (l.b[2]) l.b[2].rotation.z += (l.hind ? 0.4 : 0.2) * k; } if (W.lift >= 1) W.lift = -1; }
    if (sk > 0) { const e = Math.sin(Math.PI * sk), w = t * 42; B.body.rotation.x += 0.075 * e * Math.sin(w); B.body.position.z += 0.012 * e * Math.sin(w); B.neck1.rotation.x += 0.2 * e * Math.sin(w - 0.7); B.neck2.rotation.x = 0.16 * e * Math.sin(w - 1.2); B.head.rotation.x += 0.24 * e * Math.sin(w - 1.8); B.tail1.rotation.x += 0.35 * e * Math.sin(w + 0.9); B.neck1.rotation.z += 0.1 * e; if (B.earL) { B.earL.rotation.x += 0.7 * e * Math.sin(w - 2.2); B.earR.rotation.x += 0.7 * e * Math.sin(w - 2.2); }
      u.legs.forEach(l => { l.b[0].rotation.x -= 0.075 * e * Math.sin(w); }); } else if (B.neck1.rotation.x) { B.neck1.rotation.x = 0; B.neck2.rotation.x = 0; B.head.rotation.x = 0; }
  }
  // one step of the walk in / wash / walk out. Returns the phase ("wash" = ready for the water, "gone" = finished and outside)
  function step(dt) {
    if (!W) return "gone"; const g = W.g, who = W.who; if (W.hurry && W.ph !== "wash") dt *= 1.9; W.t += dt; W.T += dt; clock += dt; if (W.ph === "gone") { close(); return "gone"; } const nx = p => { W.ph = p; W.t = 0; W.step = 0; };
    if (W.ph === "in") {                                                                   // led in: up to the opening, straight in, then round to stand across the bay
      if (W.step === 0) {
        const tz = g.position.z > -21.2 ? -21.5 : -23.1, dx = -10.95 - g.position.x, dz = tz - g.position.z, d = Math.hypot(dx, dz), want = Math.atan2(-dz, dx), e = wrap(want - g.rotation.y), v = 1.35 * Math.max(0.16, Math.cos(clamp(e, -1.45, 1.45))), k = Math.min(1, dt * 0.9);
        g.rotation.y += clamp(e, -1.9 * dt, 1.9 * dt); const inside = g.position.z < -21.3; let x = g.position.x + Math.cos(g.rotation.y) * v * dt, z = g.position.z - Math.sin(g.rotation.y) * v * dt; if (inside) x += (-10.95 - x) * k * 2; horseTo(x, z, null, dt, true);
        if (z < -22.95 || W.t > 14) { W.step = 1; W.t = 0; W.from = [g.position.x, g.position.z, g.rotation.y]; } go(who, z > -21 ? -12.6 : AT_REEL.x, z > -21 ? -21.7 : AT_REEL.z, 1.5, dt, 0); void d;
      } else { const u = clamp(W.t / 2.5, 0, 1), k = ease(u), f = W.from, q = 1 - k, cx = -11.05, cz = -24.0; horseTo(q * q * f[0] + 2 * q * k * cx + k * k * STAND.x, q * q * f[1] + 2 * q * k * cz + k * k * STAND.z, f[2] + wrap(STAND.ry - f[2]) * k, dt, u < 0.97); const there = go(who, AT_REEL.x, AT_REEL.z, 1.5, dt, -0.55); if (u >= 1 && there) nx(W.leave ? "out" : "tie"); }
    } else if (W.ph === "tie") { horseTo(STAND.x, STAND.z, STAND.ry, dt, false); go(who, AT_REEL.x, AT_REEL.z, 1, dt, -0.6); W.held = ease(Math.min(W.t / 0.35, (1.05 - W.t) / 0.3)); W.grab = RING; if (W.t > 0.6) W.ropeMode = "ring"; if (W.t > 1.05) nx("take"); }
    else if (W.ph === "take") { horseTo(STAND.x, STAND.z, STAND.ry, dt, false); go(who, AT_REEL.x, AT_REEL.z, 1, dt, -0.95); if (!R.out) { W.held = ease(W.t / 0.4); W.grab = HOOK; if (W.t > 0.45) { takeHose(); valve(true); } } else { W.arm = Math.min(1, W.arm + dt * 4); W.held = Math.max(0, W.held - dt * 4); if (W.t > 0.8) nx("wash"); } }
    else if (W.ph === "wash") { horseTo(STAND.x, STAND.z, STAND.ry, dt, false); W.held = 0; W.arm = Math.min(1, W.arm + dt * 4); const tx = clamp(W.rx + 0.8, -12.55, -10.55), d = Math.hypot(tx - who.x, -22.56 - who.z); W.near = d; go(who, tx, -22.56, 1.15, dt, null); const want = Math.atan2(W.tgt.x - who.x, -(W.tgt.z - who.z)); who.face += wrap(want - who.face) * Math.min(1, dt * 5); }
    else if (W.ph === "off") {                                                             // water off, the horse shakes, the hose goes back on its reel, the rope is untied
      W.spray = false; horseTo(STAND.x, STAND.z, STAND.ry, dt, false); const s0 = W.doShake ? 0.35 : 9, s1 = W.doShake ? 1.75 : 0.3; if (W.step < 2) W.shake = W.doShake ? clamp((W.t - s0) / 1.35, 0, 1) : 0; if (W.shake >= 1) W.shake = 0;
      if (W.step === 0) { W.sp *= 0.8; if (W.t > s1) { W.step = 1; } }
      else if (W.step === 1) { W.shake = 0; if (go(who, AT_REEL.x, AT_REEL.z, 1.5, dt, -0.95)) { W.step = 2; W.t = 0; } }
      else if (W.step === 2) { go(who, AT_REEL.x, AT_REEL.z, 1, dt, -0.8); W.held = ease(W.t / 0.35); W.grab = HOOK; if (W.t > 0.4 && R.out) { stow(); W.arm = 0; valve(false); } if (W.t > 0.55) { W.step = 3; W.t = 0; } }
      else { go(who, AT_REEL.x, AT_REEL.z, 1, dt, -0.6); W.grab = RING; W.held = ease(Math.min(1, (0.85 - W.t) / 0.3)); if (W.t > 0.5) W.ropeMode = "hand"; if (W.t > 0.85) nx("out"); }
    } else if (W.ph === "out") {
      W.held = 0; const P = [[-13.1, -21.9], [-12.2, -20.9], [-11.9, -19.75]]; W.pi = W.pi || 0; if (W.pi < 3) { if (go(who, P[W.pi][0], P[W.pi][1], 1.45, dt, Math.PI) || (W.pi < 2 && Math.hypot(P[W.pi][0] - who.x, P[W.pi][1] - who.z) < 0.25)) W.pi++; } else go(who, P[2][0], P[2][1], 1, dt, Math.PI);
      if (W.step === 0) { if (W.t > 0.7) { W.step = 1; W.t = 0; } horseTo(STAND.x, STAND.z, STAND.ry, dt, false); }
      else if (W.step === 1) { const u = clamp(W.t / 2.5, 0, 1), k = ease(u), q = 1 - k; horseTo(q * q * STAND.x + 2 * q * k * -12.75 + k * k * -12.8, q * q * STAND.z + 2 * q * k * -24.0 + k * k * -22.7, Math.PI + Math.PI / 2 * k, dt, true); if (u >= 1) { W.step = 2; W.t = 0; } }
      else { const z = Math.min(-20.05, g.position.z + 1.35 * dt); horseTo(g.position.x + (-12.9 - g.position.x) * Math.min(1, dt), z, -Math.PI / 2, dt, z < -20.06); if (z >= -20.06 && W.pi >= 3) { const w = W; close(); void w; return "gone"; } }
    }
    W.relax += ((W.ph === "wash" || W.ph === "off" ? clamp(W.done || 0, 0, 1) * 0.9 + 0.1 : 0) - W.relax) * Math.min(1, dt * 0.8); W.flinch = Math.max(0, W.flinch - dt * 1.3);
    place(dt); return W.ph;
  }
  function place(dt) {
    const who = W.who, fy = floorY(who.x, who.z);
    if (W.player) { who.y = W.py = W.py == null ? who.y : W.py + (fy - W.py) * Math.min(1, dt * 10); who.speed = W.sp; W.fig.root.visible = true; }
    else { W.py = W.py == null ? fy : W.py + (fy - W.py) * Math.min(1, dt * 10); who.sp = W.sp; const rt = W.fig.root; rt.visible = true; rt.position.set(who.x, W.py, who.z); rt.rotation.y = Math.PI - who.face; FARMPEOPLE.pose(W.fig, dt, W.sp, 0); }
  }
  function close() { if (!W) return; const w = W; pre(); W = null; if (w.S) FARMHANDS.mapOff(w.g); const h = wetH.get(w.g); if (h) h.hold = false; R.rope.visible = false; if (R.out) stow(); R.stream.visible = false; const B = w.g.userData.B; if (B) { B.neck1.rotation.x = B.neck2.rotation.x = B.head.rotation.x = 0; B.body.position.z = 0; } w.g.userData.legs.forEach(l => { l.b[0].rotation.x = 0; }); if (w.fig) FARMPEOPLE.act(w.fig, null); for (const n of ["hose", "coat"]) try { SFX.level(n, 0); } catch (e) {} }
  // stop at once (leaving the farm, skipping the morning): everything back to its place
  function abort() { if (W) close(); if (R) { R.p.n = 0; R.pts.visible = false; R.rope.visible = false; } try { SFX.level("drip", 0); } catch (e) {} }
  // finish: { shake } after a completed wash, { quick } when it is left or handed over. A horse still outside is simply given back; one on its way in is stood up first, then led out
  function finish(o) {
    if (!W || W.ph === "off" || W.ph === "out") return; W.spray = false; W.hurry = !!(o && o.quick);
    if (W.ph === "wash") { W.doShake = !!(o && o.shake); W.ph = "off"; W.t = 0; W.step = 0; } else if (W.ph === "in") { if (W.step === 0 && W.g.position.z > -21.6) W.ph = "gone"; else W.leave = true; } else { W.ph = "off"; W.t = 0; W.step = R.out ? 1 : W.ropeMode === "ring" ? 3 : 3; }
  }
  const valve = on => { try { audio.valve(on); } catch (e) {} };

  // ---------------------------------------------------------------- the arms: two-bone solve over the figure's own pose
  function pre() { if (!W || !W.base) return; for (const [b, q] of W.base) b.quaternion.copy(q); W.base = null; }    // hand the untouched pose back before the figure poses itself again
  function ik(arm, T, px, py, pz, w) {
    const sh = arm.sh, el = arm.el, a = el.position.length(), b = arm.hand.position.length(); _m.copy(sh.parent.matrixWorld).invert(); _a.copy(T).applyMatrix4(_m).sub(sh.position); const d = clamp(_a.length(), 0.1, (a + b) * 0.992); _a.normalize();
    const cE = clamp((d * d - a * a - b * b) / (2 * a * b), -1, 1), E = Math.acos(cE); _b.set(0, -a - b * cE, b * Math.sin(E)).normalize(); _q.setFromUnitVectors(_b, _a);
    _c.set(0, -a, 0).applyQuaternion(_q); _c.addScaledVector(_a, -_c.dot(_a)); _d.set(px, py, pz).transformDirection(_m); _d.addScaledVector(_a, -_d.dot(_a)); if (_c.lengthSq() > 1e-6 && _d.lengthSq() > 1e-6) { _c.normalize(); _d.normalize(); const an = Math.atan2(_b.crossVectors(_c, _d).dot(_a), _c.dot(_d)); _q2.setFromAxisAngle(_a, an); _q.premultiply(_q2); }
    sh.quaternion.slerp(_q, w); _q.setFromAxisAngle(_b.set(1, 0, 0), -E); el.quaternion.slerp(_q, w); sh.updateMatrixWorld(true);
  }
  function takeHose() { R.out = true; R.len = 0.7; R.hose.visible = true; const h = R.hp, a = HOOK; for (let i = 0; i < NH; i++) { const u = i / (NH - 1); h[i * 3] = mix(REEL.x, a.x, u); h[i * 3 + 1] = mix(REEL.y - 0.16, a.y, u) - Math.sin(u * Math.PI) * 0.15; h[i * 3 + 2] = mix(REEL.z, a.z, u); } R.ho.set(h); }
  function hoseStep(dt, lh, grip) {
    const h = R.hp, o = R.ho, who = W.who, want = clamp(Math.hypot(who.x - REEL.x, who.z - REEL.z) * 1.08 + 1.75, 1.2, 7.5); R.len += (want - R.len) * Math.min(1, dt * 3.5); R.drum.rotation.x = -R.len * 5.5;
    const sg = R.len / (NH - 1), dd = Math.min(dt, 0.033), g2 = G * dd * dd * 1.0;
    for (let i = 1; i < NH - 1; i++) { const k = i * 3, fr = h[k + 1] < floorY(h[k], h[k + 2]) + 0.03 ? 0.72 : 0.965; for (let c = 0; c < 3; c++) { const v = (h[k + c] - o[k + c]) * fr; o[k + c] = h[k + c]; h[k + c] += v + (c === 1 ? g2 : 0); } }
    const L = NH - 1, li = L - Math.max(2, Math.round(0.62 / sg)), pin = (i, v) => { h[i * 3] = v.x; h[i * 3 + 1] = v.y; h[i * 3 + 2] = v.z; }; _f.set(REEL.x + 0.02, REEL.y - 0.17, REEL.z + 0.02);
    for (let it = 0; it < 16; it++) {
      pin(0, _f); pin(L, grip); h[(L - 1) * 3] = grip.x; h[(L - 1) * 3 + 1] = grip.y - sg * 0.96; h[(L - 1) * 3 + 2] = grip.z; if (lh) pin(li, lh);
      for (let i = 0; i < L; i++) { const a = i * 3, b = a + 3; let x = h[b] - h[a], y = h[b + 1] - h[a + 1], z = h[b + 2] - h[a + 2]; const d = Math.sqrt(x * x + y * y + z * z) || 1e-6, e = (d - sg) / d * 0.5; x *= e; y *= e; z *= e; h[a] += x; h[a + 1] += y; h[a + 2] += z; h[b] -= x; h[b + 1] -= y; h[b + 2] -= z; }
      if (it % 4 === 3) for (let i = 1; i < L - 1; i++) { const a = (i - 1) * 3, b = i * 3, c = b + 3; for (let q = 0; q < 3; q++) h[b + q] += ((h[a + q] + h[c + q]) * 0.5 - h[b + q]) * 0.3; }      // the hose resists kinking
      for (let i = 1; i < L; i++) { const k = i * 3, y = floorY(h[k], h[k + 2]) + 0.0165; if (h[k + 1] < y) h[k + 1] = y; if (h[k] < BAY.x0 + 0.04) h[k] = BAY.x0 + 0.04; }
    }
    pin(0, _f); pin(L, grip); const s = R.hs; for (let i = 0; i < NH; i++) { const k = i * 3, q = i * 6; s[q] = h[k]; s[q + 1] = h[k + 1]; s[q + 2] = h[k + 2]; if (i < L) { const a = Math.max(0, i - 1) * 3, d = Math.min(L, i + 2) * 3; for (let c = 0; c < 3; c++) s[q + 3 + c] = (9 * (h[k + c] + h[k + 3 + c]) - h[a + c] - h[d + c]) / 16; } }
    setTube(R.hose, s, 0.0145);
  }
  function ropeStep(hand) {
    const bit = W.g.userData.bit; if (!bit) { R.rope.visible = false; return; } bit.getWorldPosition(_a); const b = W.ropeMode === "ring" ? RING : hand, d = _a.distanceTo(b), sag = Math.max(0.05, 0.5 - d * 0.22), P = R.rp; for (let i = 0; i < 12; i++) { const u = i / 11; P[i * 3] = mix(b.x, _a.x, u); P[i * 3 + 1] = mix(b.y, _a.y, u) - Math.sin(u * Math.PI) * sag; P[i * 3 + 2] = mix(b.z, _a.z, u); } R.rope.visible = d < 4; setTube(R.rope, P, 0.0095);
  }

  // ---------------------------------------------------------------- droplets
  function drop(x, y, z, vx, vy, vz, life, size, kind) { const p = R.p; if (p.n >= NP) return; const i = p.n++; p.x[i] = x; p.y[i] = y; p.z[i] = z; p.vx[i] = vx; p.vy[i] = vy; p.vz[i] = vz; p.t[i] = 0; p.L[i] = life; p.s[i] = size; p.k[i] = kind; }
  function dropsStep(dt) {
    const p = R.p, g = R.pts.geometry, A = g.attributes.position.array, Vv = g.attributes.aV.array, Q = g.attributes.aP.array; dt = Math.min(dt, 0.05);
    for (let i = 0; i < p.n; i++) {
      p.t[i] += dt; const k = p.k[i], mist = k === 1, dr = mist ? 2.6 : 0.35; p.vy[i] += (mist ? -0.5 : G) * dt; const f = Math.exp(-dr * dt); p.vx[i] *= f; p.vz[i] *= f; if (mist) p.vy[i] *= f; p.x[i] += p.vx[i] * dt; p.y[i] += p.vy[i] * dt; p.z[i] += p.vz[i] * dt; let dead = p.t[i] >= p.L[i];
      if (!mist && !dead) { const fy = floorY(p.x[i], p.z[i]); if (p.y[i] < fy + 0.004) { dead = true; if (k === 0 && p.s[i] > 0.006 && rnd() < 0.55 && p.n < NP - 60) for (let q = 0; q < 2; q++) { const an = rnd() * 6.283; drop(p.x[i], fy + 0.012, p.z[i], Math.cos(an) * rr(0.25, 0.7), rr(0.5, 1.15), Math.sin(an) * rr(0.25, 0.7), 0.3, rr(0.003, 0.0055), 2); } } }
      if (dead) { const l = --p.n; for (const a of [p.x, p.y, p.z, p.vx, p.vy, p.vz, p.t, p.L, p.s, p.k]) a[i] = a[l]; i--; }
    }
    for (let i = 0; i < p.n; i++) { const a = i * 3, u = p.t[i] / p.L[i], m = p.k[i] === 1; A[a] = p.x[i]; A[a + 1] = p.y[i]; A[a + 2] = p.z[i]; Vv[a] = p.vx[i]; Vv[a + 1] = p.vy[i]; Vv[a + 2] = p.vz[i]; Q[a] = m ? p.s[i] * (1 + 1.6 * u) : p.s[i]; Q[a + 1] = m ? 0.2 * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.1)) : 0.82 * (1 - u * u * 0.6); Q[a + 2] = m ? 1 : 0; }
    g.setDrawRange(0, p.n); R.pts.visible = p.n > 0; if (p.n) { g.attributes.position.needsUpdate = g.attributes.aV.needsUpdate = g.attributes.aP.needsUpdate = true; renderer.getDrawingBufferSize(R.pm.uniforms.uRes.value); }
  }
  let acc = 0, dripA = 0;
  function water(dt) {                                                                     // the stream from the tip to the coat, what it throws up, and what runs off
    const S = R.stream, w = W; if (w) {
      const flow = w.spray && w.ph === "wash" && w.aim > 0.82; if (flow && !w.on) { w.on = true; w.head = 0; w.tail = 0; } if (!flow && w.on) { w.on = false; }
      const dist = Math.max(0.3, w.tip.distanceTo(w.hit)), v0 = 8.2, tf = dist / v0; if (w.on) w.head = Math.min(1.02, w.head + dt / tf); else if (w.tail < 1) { w.head = Math.min(1.02, w.head + dt / tf); w.tail = Math.min(1, w.tail + dt / tf); }
      const reach = w.on && w.head >= 1; if (reach && !w.contact && w.moved > 0 && (!w.ray || w.pick.hit)) w.flinch = Math.max(w.flinch, w.first ? 0.25 : 0.9), w.first = true; w.contact = reach && w.near < 0.55; w.moved = 1;
      S.visible = w.on || w.tail < 1; R.uFlow.value += ((w.contact ? 1 : 0) - R.uFlow.value) * Math.min(1, dt * 1.5);
      if (S.visible) {
        const cam = F.cam.position, A = S.geometry.attributes.position.array; _a.subVectors(w.hit, w.tip).multiplyScalar(1 / tf); _a.y -= 0.5 * G * tf; _b.set(-_a.z, 0, _a.x).normalize(); _c.crossVectors(_a, _b).normalize();
        for (let k = 0; k < STR; k++) { const an = k * 2.4 + 0.4, rad = k ? 0.052 + 0.012 * Math.sin(clock * 7 + k * 2.1) : 0, ox = Math.cos(an) * rad, oy = Math.sin(an) * rad, wd = k ? 0.022 : 0.036;
          for (let i = 0; i < SEG; i++) { const u = i / (SEG - 1), t = u * tf, sp = Math.pow(u, 1.15); _d.set(w.tip.x + _a.x * t + (_b.x * ox + _c.x * oy) * sp, w.tip.y + _a.y * t + 0.5 * G * t * t + (_b.y * ox + _c.y * oy) * sp, w.tip.z + _a.z * t + (_b.z * ox + _c.z * oy) * sp); _e.set(_a.x, _a.y + G * t, _a.z); _f.subVectors(cam, _d); _s.crossVectors(_e, _f).normalize(); const hw = 0.0055 + (wd - 0.0055) * u, q = ((k * SEG + i) * 2) * 3; A[q] = _d.x - _s.x * hw; A[q + 1] = _d.y - _s.y * hw; A[q + 2] = _d.z - _s.z * hw; A[q + 3] = _d.x + _s.x * hw; A[q + 4] = _d.y + _s.y * hw; A[q + 5] = _d.z + _s.z * hw; } }
        S.geometry.attributes.position.needsUpdate = true; R.sm.uniforms.uHead.value = w.head; R.sm.uniforms.uTail.value = w.on ? -0.2 : w.tail;
        if (w.on) { acc += dt * 60; while (acc > 1) { acc -= 1; const u = rr(0.15, 0.95) * Math.min(1, w.head), t = u * tf, j = 0.09 * u; drop(w.tip.x + _a.x * t + rr(-j, j), w.tip.y + _a.y * t + 0.5 * G * t * t + rr(-j, j), w.tip.z + _a.z * t + rr(-j, j), _a.x * 0.75, (_a.y + G * t) * 0.75, _a.z * 0.75, (1 - u) * tf * 1.3 + 0.03, rr(0.005, 0.009), 3); } }
        if (reach) {                                                                       // splash: thrown back off the coat, with a little mist, the heavier water falling down the leg to the floor
          w.sb += dt * 190; const nx = w.nx, ny = w.ny, nz = w.nz; while (w.sb > 1) { w.sb -= 1; const c = rnd(), s = rr(0.5, 2.3); if (c < 0.1) drop(w.hit.x + nx * 0.03, w.hit.y + ny * 0.03, w.hit.z + nz * 0.03, nx * 0.7 + rr(-0.5, 0.5), rr(-0.1, 0.7), nz * 0.7 + rr(-0.4, 0.4), rr(0.35, 0.7), rr(0.05, 0.11), 1); else drop(w.hit.x + nx * 0.015 + rr(-0.05, 0.05), w.hit.y + ny * 0.015 + rr(-0.05, 0.05), w.hit.z + nz * 0.015, nx * s * 0.7 + rr(-1, 1) * s * 0.6, ny * s * 0.5 + rr(-0.35, 0.95) * s * 0.75, nz * s * 0.7 + rr(-1, 1) * s * 0.35, 1.2, rr(0.004, 0.0105), 0); }
        }
      }
      if (w.shake > 0) { const mesh = w.g.userData.mesh, P = paths(mesh), e = Math.sin(Math.PI * w.shake), n = e * dt * 420, wm = (w.wet[0] + w.wet[1] + w.wet[2] + w.wet[3]) / 4; w.sk = (w.sk || 0) + n * wm; while (w.sk > 1) { w.sk -= 1; const r = (rnd() * 4) | 0, L = P[r]; skinned(mesh, L[(rnd() * L.length) | 0], _a); const s = rr(0.8, 3.0), sd = rnd() < 0.72 ? 1 : -1; drop(_a.x, _a.y, sd > 0 ? _a.z : 2 * w.g.position.z - _a.z, rr(-0.8, 0.8) * s, rr(0.1, 1.0) * s, sd * rr(0.4, 1) * s, 1.3, rr(0.004, 0.0095), rnd() < 0.07 ? 1 : 0); } }
    } else R.uFlow.value *= 1 - Math.min(1, dt * 1.5);
    // drips run off any wet horse that is near
    for (const [g, h] of wetH) { const wt = (h.w[1] + h.w[2] + h.w[3] + h.w[4]) / 4; if (wt < 0.3 || !g.parent || !h.near) continue; dripA += dt * (h.fresh ? 26 : 9) * wt; const m = g.userData.mesh, U = paths(m).under; while (dripA > 1) { dripA -= 1; skinned(m, U[(rnd() * U.length) | 0], _a); drop(_a.x, _a.y - 0.01, _a.z, 0, rr(-0.4, 0), 0, 0.9, rr(0.0045, 0.0085), 0); } }
    if (R.p.n || R.pts.visible) dropsStep(dt);
  }

  // ---------------------------------------------------------------- after the figure and the horse have been posed: hands, hose, water
  function late(dt) {
    if (!R) return; const cam = F.cam.position, far = Math.hypot(cam.x + 12, cam.z + 23); R.grp.visible = far < 60; clock += W ? 0 : dt; R.uT.value = clock % 1000;
    const li = clamp((F.sunLight ? F.sunLight.intensity : 1.5) / 2.2, 0.1, 1); R.uL.value.setRGB(0.24 + 0.52 * li, 0.29 + 0.53 * li, 0.36 + 0.5 * li);
    if (W) {
      const w = W, P = w.fig.parts, rt = w.fig.root, who = w.who, mesh = w.g.userData.mesh; if (w.player) { rt.position.set(who.x, who.y, who.z); rt.rotation.y = Math.PI - who.face; }
      w.g.updateMatrixWorld(true); const PT = paths(mesh)[w.sel]; if (w.player && w.ph === "wash" && !w.S) { w.S = FARMHANDS.surface(w.g, region, 5); w.pick = { p: V(), hit: false, bx: 0, by: 0, r: 0 }; FARMHANDS.mapStart(w.S, "wet"); w.wet.forEach((v, i) => { if (v > 0.05) w.S.fill(i, v * 0.86); }); }
      if (w.S) w.S.follow(); const free = w.S && w.ray && w.ph === "wash";
      if (free) {                                                                          // aimed by hand: at the coat where the pointer is, or past the horse at the wall or the floor
        w.S.pick(w.ray.o, w.ray.d, w.pick); if (w.pick.hit) _a.copy(w.pick.p); else { const o = w.ray.o, d = w.ray.d, tw = d.z < -0.05 ? (BAY.z0 + 0.12 - o.z) / d.z : 99, tf = d.y < -0.02 ? (0.12 - o.y) / d.y : 99, t = Math.min(tw, tf, 12); _a.copy(o).addScaledVector(d, t); _a.x = clamp(_a.x, BAY.x0 + 0.1, BAY.x1 - 0.1); _a.y = clamp(_a.y, 0.12, 3); }
        w.tgt.lerp(_a, Math.min(1, dt * 12));
      } else { if (w.ph === "wash") { if (w.spray) w.u += dt / 5.2; } sweepPoint(mesh, PT, w.u, _a); _a.y += 0.006 * Math.sin(clock * 11); w.tgt.lerp(_a, Math.min(1, dt * 9)); } if (w.rx == null || w.selWas !== w.ph + w.sel) { w.selWas = w.ph + w.sel; let s = 0; const n = PT.length; for (let i = 0; i < n; i++) { skinned(mesh, PT[i], _b); s += _b.x; } w.rx = s / n; } if (w.sel === 4 || free) w.rx = w.tgt.x;
      const tired = 1 - w.arm, aimW = w.spray && w.ph === "wash" && w.near < 0.9 ? 1 : 0; w.aim += (aimW - w.aim) * Math.min(1, dt * (aimW ? 7 : 5)); if (w.aim < 0.002) w.aim = 0; void tired;
      // the untouched pose is kept, and handed back before the next pose
      const used = [P.torsoG, P.chest, P.neckG, P.headG, P.armR.sh, P.armR.el, P.armR.hand, P.armR.fing, P.armL.sh, P.armL.el, P.armL.hand, P.armL.fing, P.legL.hip, P.legL.knee, P.legL.ankle, P.legR.hip, P.legR.knee, P.legR.ankle]; w.base = used.map(b => [b, b.quaternion.clone()]);
      const low = clamp((1.25 - w.tgt.y) / 1.0, 0, 1) * w.aim, hi = clamp((w.tgt.y - 1.55) / 0.5, 0, 1) * w.aim; w.crouch += (low * 0.52 - w.crouch) * Math.min(1, dt * 4); w.bend += (0.08 * w.arm + 0.42 * low - 0.06 * hi - w.bend) * Math.min(1, dt * 4);
      const th = w.crouch, dq = (b, x) => { _q.setFromAxisAngle(_b.set(1, 0, 0), x); b.quaternion.multiply(_q); }; if (th > 0.002) { for (const l of [P.legL, P.legR]) { dq(l.hip, -th); dq(l.knee, 2 * th); dq(l.ankle, -th); } P.pelvis.position.y -= 0.86 * (1 - Math.cos(th)); }
      dq(P.torsoG, w.bend); _q.setFromAxisAngle(_b.set(0, 1, 0), 0.14 * w.aim * Math.sin(clock * 1.3)); P.torsoG.quaternion.multiply(_q); dq(P.neckG, -w.bend * 0.35 + 0.14 * low); dq(P.headG, 0.1 * w.arm + 0.12 * low - 0.1 * hi);
      rt.updateMatrixWorld(true); const fx = Math.sin(who.face), fz = -Math.cos(who.face), rx = Math.cos(who.face), rz = Math.sin(who.face), by = rt.position.y;
      P.armR.sh.getWorldPosition(_c); w.dir.subVectors(w.tgt, _c); w.dir.y -= 0.02; w.dir.normalize();
      const hT = w.hT || (w.hT = V()), rlx = w.rl || (w.rl = V()), hL = w.hL || (w.hL = V());
      rlx.set(who.x + fx * 0.27 + rx * 0.2, by + 0.93 - 0.1 * th + 0.008 * Math.sin(clock * 1.7), who.z + fz * 0.27 + rz * 0.2); hT.copy(_c).addScaledVector(w.dir, 0.43); hT.y -= 0.045; hT.lerp(rlx, 1 - ease(w.aim));
      if (w.held > 0.01) hT.lerp(w.grab, w.arm > 0 ? w.held : 1); const wR = Math.max(w.arm, w.held); if (wR > 0.01) ik(P.armR, hT, rx * 0.55, -1, rz * 0.55, ease(wR));
      if (w.arm > 0.01) { hL.set(who.x + fx * (0.2 + 0.1 * w.aim) - rx * 0.17, by + 0.98 - 0.55 * low * 0.4 + 0.05 * hi, who.z + fz * (0.2 + 0.1 * w.aim) - rz * 0.17); ik(P.armL, hL, -rx * 0.7, -1, -rz * 0.7, ease(w.arm)); }
      const curl = (f, z) => { _q.setFromAxisAngle(_b.set(0, 0, 1), z); f.quaternion.slerp(_q, Math.max(w.arm, w.held)); }; if (wR > 0.01) curl(P.armR.fing, -1.25); if (w.arm > 0.01) curl(P.armL.fing, 1.2);
      P.armR.hand.updateMatrixWorld(true); P.armL.hand.updateMatrixWorld(true); const palmR = (w.pr || (w.pr = V())).set(0, -0.065, 0).applyMatrix4(P.armR.hand.matrixWorld), palmL = (w.pl || (w.pl = V())).set(0, -0.06, 0).applyMatrix4(P.armL.hand.matrixWorld);
      if (R.out) {
        R.nz.position.copy(palmR); _d.set(fx * 0.8, -0.75, fz * 0.8).normalize(); _e.copy(w.tgt).sub(palmR); _e.y -= 0.055; const dst = _e.length(); _e.normalize(); _e.y += 0.5 * 9.8 * dst / (8.2 * 8.2); _e.normalize(); _d.lerp(_e, ease(w.aim)).normalize(); _m.lookAt(_d, _b.set(0, 0, 0), _f.set(0, 1, 0)); R.nz.quaternion.setFromRotationMatrix(_m); R.nz.updateMatrixWorld(true);
        w.tip.set(0, 0.055, 0.152).applyMatrix4(R.nz.matrixWorld); w.hit.copy(w.tgt); w.nx = who.x - w.tgt.x; w.nz = who.z - w.tgt.z; w.ny = 0; { const l = Math.hypot(w.nx, w.nz) || 1; w.nx = w.nx / l * 0.55; w.nz = w.nz / l * 0.55 + 0.45; }
        hoseStep(dt, w.arm > 0.5 && w.held < 0.5 ? palmL : null, _a.set(0, -0.095, -0.03).applyMatrix4(R.nz.matrixWorld));
      }
      ropeStep(palmR);
      // the coat gets wet where the water lands
      if (w.contact && w.S && free) { if (w.pick.hit) { w.S.cover(w.pick.bx, w.pick.by, 0.19, 3.1, dt); const P = w.S.prog; for (let i = 0; i < 5; i++) w.wet[i] = Math.max(w.wet[i], P[i]); } wetH.get(w.g).fresh = true; R.wetT = Math.min(1, R.wetT + dt / 7); R.uC.value.x += (w.tgt.x - R.uC.value.x) * Math.min(1, dt * 0.6); }
      else if (w.contact) { w.wet[w.sel] = Math.min(1, w.wet[w.sel] + dt / 2.0); for (let i = 0; i < 4; i++) if (Math.abs(i - w.sel) === 1 && w.sel < 4) w.wet[i] = Math.max(w.wet[i], Math.min(0.22, w.wet[w.sel] * 0.22)); if (w.sel < 4 && w.sel > 0) w.wet[4] = Math.max(w.wet[4], Math.min(0.4, w.wet[4] + dt * 0.05)); wetH.get(w.g).fresh = true; R.wetT = Math.min(1, R.wetT + dt / 7); R.uC.value.x += (w.tgt.x - R.uC.value.x) * Math.min(1, dt * 0.6); }
    }
    R.wetT = Math.max(0, R.wetT - dt / 150); R.uW.value = R.wetT; R.wet.visible = R.wetT > 0.004;
    if (far < 45) water(dt); else { R.p.n = 0; R.pts.visible = false; R.stream.visible = false; if (W) { W.contact = W.spray && W.ph === "wash"; } }
    sound(dt, far);
  }
  function sound(dt, far) {
    if (typeof SFX === "undefined") return; const vol = W && W.player ? 1 : clamp(1 - (far - 3) / 24, 0, 1) ** 2; const fl = W && (W.on ? 1 : 0), ct = W && W.contact ? 1 : 0; let dm = 0; for (const [, h] of wetH) if (h.near && h.fresh) dm = Math.max(dm, h.w[2]);
    try { SFX.level("hose", fl ? 0.2 * vol : 0, { tau: 0.07 }); SFX.level("coat", ct ? 0.34 * vol : 0, { tau: 0.1 }); SFX.level("drip", dm > 0.15 && (W || R.wetT > 0.05) && far < 25 ? 0.16 * dm * vol * (fl ? 0.5 : 1) : 0, { tau: 0.4 }); if (W && W.ph !== "in" && vol > 0.1) { W.snort -= dt; if (W.snort <= 0) { W.snort = rr(9, 17); SFX.play("snort", 0.3 * vol, { rate: rr(0.88, 1.06) }); } } } catch (e) {}
  }
  // every frame: wet horses dry in their own time (a few minutes) and give their private coat material back when they are dry
  function frame(dt) {
    if (!F) return; for (const [g, h] of wetH) {
      if (!g.parent) { wetH.delete(g); continue; } const d = Math.hypot(g.position.x - F.cam.position.x, g.position.z - F.cam.position.z); h.near = d < 24; const w = h.w;
      if (!h.hold) { let m = 0; for (let i = 0; i < 5; i++) { w[i] = Math.max(0, w[i] - dt / (i === 4 ? 200 : 240)); m = Math.max(m, w[i]); } if (m < 0.75) h.fresh = false; if (m <= 0) { horseCoat(g, true); wetH.delete(g); continue; } }
      if (Math.max(w[0], w[1], w[2], w[3], w[4]) > 0) { const U = horseCoat(g); if (U) { U.uWetA.value.set(w[0], w[1], w[2], w[3]); U.uWetL.value = w[4]; U.uBrPh.value = (U.uBrPh.value + dt * 1.6) % 6.2832; U.uBreath.value = 0.45; } }
    }
  }
  function cam(dt) {                                                                       // the three-quarter camera: a slow ease from region to region, with a little turn of your own (Z / C)
    if (!W || !W.player) return; const w = W; w.yaw += (w.yawT - w.yaw) * Math.min(1, dt * 4); let p, l, f;
    if (w.ph === "in" || w.ph === "out") { p = [-15.7, 2.05, -19.5]; l = [-11.9, 1.05, -22.3]; f = 62; }
    else { const k = w.ph === "wash" ? 1 : 0, tx = w.ray ? -11.9 : w.ph === "wash" ? w.rx || -11.9 : -12.3, low = w.sel === 4 && k && !w.ray; l = [mix(-12.0, tx, 0.42), k ? 0.8 : 0.98, -23.75]; p = [mix(-14.25, tx - 2.4, 0.35), low ? 1.5 : 1.92, -20.05]; f = 44; const dx = p[0] - l[0], dz = p[2] - l[2], c = Math.cos(w.yaw), s = Math.sin(w.yaw); p[0] = clamp(l[0] + dx * c + dz * s, -15.4, -9.2); p[2] = Math.max(-21.4, l[2] - dx * s + dz * c); }
    F.cineCam.set(p, l, f, 2.6);
  }
  function init(ctx) { F = ctx; } function enter() { build(); } function leave() { abort(); for (const [g] of wetH) { try { horseCoat(g, true); } catch (e) {} } wetH.clear(); if (R) { R.wetT = 0; R.wet.visible = false; } } function dispose() { leave(); unbuild(); F = null; }
  return { init, enter, leave, dispose, start, step, finish, abort, pre, late, frame, cam, BAY, STAND,
    get busy() { return !!W; }, get player() { return !!W && W.player; }, get phase() { return W ? W.ph : ""; }, get contact() { return !!W && W.contact; }, get state() { return W; }, get rig() { return R; }, get wetHorses() { return wetH; }, aimAt(r) { if (W) W.ray = r; }, coverage() { return W && W.S ? W.S.prog : null; }, fill(i, v) { if (W && W.S) { W.S.fill(i, v); W.wet[i] = Math.max(W.wet[i], v); } },
    spray(v) { if (W) W.spray = !!v; }, region(i) { if (W && W.sel !== i) { W.sel = i; W.u = 0; } }, progress(v) { if (W) W.done = v; }, hurry(v) { if (W) W.hurry = !!v; }, turn(d) { if (W) W.yawT = clamp(W.yawT + d, -0.5, 0.75); } };
})();
if (typeof module !== "undefined" && module.exports) module.exports = FARMWASH;
