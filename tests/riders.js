// Quick Race balance with scripted riders of different skill (multi-process).
//   node tests/riders.js [seconds=45] [diffs=easy,medium,hard] [riders=...]
// The riders use only what a player can see (comfort band, stamina bar, distance, gaps): "expert" budgets its stamina, settles,
// picks clear running and taps well; "good" does the same with human error; "learner" rides around the comfort band with poor taps;
// "flat" and "late" are deliberately bad rides. Every rider gets the same seeds, horses, trips and grounds.
const { execFile } = require('child_process'), path = require('path');
const DISTS = [1000, 1200, 1600, 2000, 2400, 3200], GOINGS = ["good", "firm", "good", "soft", "good", "heavy"], N_LANES = 12;
function rng32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const SK = {
  expert:  { err: 0.01, kick: 0,   tap: [0.86, 0.13], start: [0.8, 0.12], lat: 0.25, lunge: 0.05, settle: true },
  good:    { err: 0.035, kick: 60, tap: [0.72, 0.24], start: [0.68, 0.16], lat: 0.45, lunge: 0.14, settle: true },
  learner: { err: 0.07, kick: 170, tap: [0.45, 0.35], start: [0.5, 0.2],  lat: 0.9,  lunge: 0.4,  settle: false },
  flat:    { flat: true, err: 0, kick: 0, tap: [0.72, 0.24], start: [0.68, 0.16], lat: 0.45, lunge: 0.14, settle: false },
  late:    { late: true, err: 0.02, kick: 0, tap: [0.72, 0.24], start: [0.68, 0.16], lat: 0.45, lunge: 0.14, settle: true },
};
function ride(sim, o) {
  const K = SK[o.rider], R = rng32(o.seed ^ 0x3c6ef35f), tri = () => R() + R() - 1;
  const r = new sim.Race({ distance: o.dist, field: o.field || 10, diff: o.diff, playerHorse: o.horse, playerDef: o.def, oppDefs: o.opps, seed: o.seed, going: o.going, track: o.track, incidents: "off" });
  r.state = "count"; r.openGates(); const p = r.player; r.st.launched = true; r.applyStart(p, sim.clamp(K.start[0] + K.start[1] * tri(), 0, 1), 0.2 + 0.1 * R());
  const err = K.err * tri() * 1.5, kickAt = sim.clamp((330 + (p.endN - p.sprintPow) * 260) * Math.sqrt(o.dist / 1600) + K.kick * tri(), 150, 700);
  let think = 0, tapU = -1, tgt = 0.8, wob = 0, lungeAt = 0.27 + K.lunge * tri(), wide = null, drive = false;
  const zone = p => p.comfort();
  const cost = (e, m) => { const v = Math.max(8, p.vmaxEff() * (0.42 + 0.58 * Math.pow(e, 0.55))); return p.drainRate(e) * m / v; };
  const afford = (m, S) => { let e = 0.96; while (e > 0.45 && cost(e, m) > S) e -= 0.02; return e; };
  while (!p.finished && r.clock < 500) {
    const rem = r.dist - p.progress;
    if (r.clock >= think) {
      think = r.clock + K.lat; wob = wob * 0.6 + K.err * tri();
      if (K.flat) { tgt = 1; drive = true; }
      else if (K.late) { tgt = rem < 140 ? 1 : zone(p) - 0.1; drive = rem < 140; }
      else if (rem <= kickAt) { tgt = 1; drive = rem < Math.min(kickAt, 260) && p.SR > 4; }
      else if (o.rider === "learner") { tgt = zone(p) + 0.02 + err + wob; drive = false; }
      else { tgt = Math.min(0.94, afford(rem - kickAt, p.S - cost(0.98, kickAt) * 1.05 - 3)) + err + wob; drive = false;
        if (r.clock < 5) tgt = Math.max(tgt, 0.85); }
      p.settle = K.settle && rem > kickAt + 60 && r.clock > 5 && tgt <= zone(p) + 0.05;
      // steering, exactly the player's own continuous control
      const cur = p.laneF, room = l => r.roomAheadPred(p, l, 40), here = room(cur);
      const need = rem < kickAt * 1.4 ? 14 : 5;
      if (wide == null && (p.blocked || here < need)) { let bs = here + 3, b = null;
        for (const d of [-1, 1, -2, 2, 3]) { const L = cur + d; if (L < 0 || L > N_LANES - 1 || !r.corridorClear(p, L)) continue; const s = room(L) - Math.abs(d) * 3 - (d > 0 ? 1.5 : 0); if (s > bs) { bs = s; b = L; } }
        if (b != null) wide = b; }
      else if (wide == null && cur > 0.3 && rem > kickAt * 1.2 && r.corridorClear(p, Math.max(0, cur - 1), 3.5, 3.5) && room(cur - 1) > 8) wide = Math.max(0, cur - 1);
    }
    p.effort += Math.max(-0.6 / 120, Math.min(0.5 / 120, sim.clamp(tgt, 0.3, 1) - p.effort)); p.drive = drive && p.started; p.steerAssist = true;
    if (wide != null) { const d = wide - p.laneF; if (Math.abs(d) < 0.12 || p.sideBlocked) { wide = null; p.steerIn = 0; } else p.steerIn = Math.sign(d); } else p.steerIn = 0;
    if (rem <= sim.RHYTHM_AT) { const beat = Math.floor(p.rhythmT / 0.8); if (beat !== tapU && p.rhythmPin && p.rhythmT % 0.8 >= 0.4) { tapU = beat; if (R() < 0.985) p.tap(sim.clamp(K.tap[0] + K.tap[1] * tri(), 0, 1), r.clock); } }
    if (p.lungeT == null && p.ttl() <= lungeAt) p.lunge(r);
    r.simStep(sim.SIM_DT);
  }
  return { place: r.finishOrder.indexOf(p) + 1, S: p.S, F: p.F, blocked: p.stat.blockedT, wide: p.groundLost, t: p.finishTime, r };
}
module.exports = { ride, SK, DISTS, GOINGS };
if (require.main !== module) return;
const arg = process.argv;
if (arg[2] === "worker") {
  const sim = require(process.env.SIM || path.join(__dirname, "..", "public", "sim.js")), k = +arg[3], K = +arg[4], end = Date.now() + +arg[5] * 1000, diffs = arg[6].split(","), riders = arg[7].split(",");
  const out = []; let i = k;
  while (Date.now() < end) { const d = i % 12, dist = DISTS[(i * 5 + (i / 12 | 0)) % 6];
    for (const diff of diffs) for (const rider of riders) { const x = ride(sim, { rider, diff, horse: d, dist, going: GOINGS[(i / 3 | 0) % 6], seed: 5000 + i * 7919 }); out.push([rider, diff, dist, d, x.place, x.S, x.F, x.blocked, x.wide]); } i += K; }
  process.stdout.write(JSON.stringify(out)); return;
}
const secs = arg[2] || 45, diffs = arg[3] || "easy,medium,hard", riders = arg[4] || "expert,good,learner,flat,late", W = +(process.env.W || 4);
Promise.all([...Array(W).keys()].map(k => new Promise((ok, no) => execFile(process.execPath, [__filename, "worker", k, W, secs, diffs, riders], { maxBuffer: 1e9 }, (e, o) => e ? no(e) : ok(JSON.parse(o)))))).then(a => {
  const rows = a.flat(), avg = (r, i) => r.reduce((s, x) => s + x[i], 0) / r.length;
  const line = (n, r) => r.length && console.log(n.padEnd(22), `n ${String(r.length).padStart(3)}  win ${String(Math.round(100 * r.filter(x => x[4] === 1).length / r.length)).padStart(3)}%  top3 ${String(Math.round(100 * r.filter(x => x[4] <= 3).length / r.length)).padStart(3)}%  place ${avg(r, 4).toFixed(1)}  S ${avg(r, 5).toFixed(0)}  F ${avg(r, 6).toFixed(0)}  blocked ${avg(r, 7).toFixed(1)}s  wide ${avg(r, 8).toFixed(0)}m`);
  for (const d of diffs.split(",")) for (const q of riders.split(",")) line(d + " " + q, rows.filter(x => x[0] === q && x[1] === d));
  if (process.env.BY) { const q = riders.split(",")[0]; for (const D of DISTS) line(q + " " + D + "m", rows.filter(x => x[0] === q && x[2] === D)); for (let h = 0; h < 12; h++) line(q + " " + h, rows.filter(x => x[0] === q && x[3] === h)); }
});
