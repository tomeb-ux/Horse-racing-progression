'use strict';
/* =====================================================================
   FINAL FURLONG — CAREER JOURNEY (pure logic, no DOM)
   Built on the existing career data: nothing here is a second ladder. It reads the championships, race grades, qualification rules and results that
   already exist, and adds:
   • the five levels of the journey (local → elite) and what earns the next one;
   • lifetime ambitions, each recorded once and for ever (C.amb.done), with a reputation and money reward through the ledger;
   • a target race for each horse (h.target) and the road to it, from the race's REAL entry rules (season.js checkReq);
   • each horse's lasting record (h.rec): best times, courses, goings, milestones, close finishes, rating over time;
   • reputation titles and what they bring.
   Loads after career-core.js (global AMBITION); also a Node module for the tests.
   ===================================================================== */
const AMBITION = (() => {
  const SX = typeof SEASON !== "undefined" ? SEASON : require("./season.js"), K = typeof CORE !== "undefined" ? CORE : require("./career-core.js");
  const isObj = o => !!o && typeof o === "object" && !Array.isArray(o), fin = v => typeof v === "number" && isFinite(v);
  const AK = ["top", "acc", "end", "sta", "agi", "tem", "rec", "spr"], rate = h => Math.round(AK.reduce((s, k) => s + h.attrs[k], 0) / 8);
  const metaOf = id => SX.BY_ID[id] || null;
  const METRO = /randwick|flemington|rosehill|caulfield|moonee|sandown|eagle farm|doomben|canterbury|warwick farm|ascot|morphettville/i;
  // 0 maiden · 1 benchmark / country cup · 2 Listed · 3 Group 3 · 4 Group 2 · 5 Group 1
  const gradeOf = m => { const g = (m && m.grade) || ""; if (m && m.crown) return 5; return /Group 1/.test(g) ? 5 : /Group 2/.test(g) ? 4 : /Group 3/.test(g) ? 3 : /Listed/.test(g) ? 2 : /Maiden/.test(g) ? 0 : 1; };
  const GRADE = ["Maiden", "Benchmark", "Listed", "Group 3", "Group 2", "Group 1"];
  const the = n => /^The /.test(n) ? n : "the " + n;
  const dist = d => d.toLocaleString("en-AU") + " m";

  // ---------------------------------------------------------------- facts from the recorded runs (each horse keeps its last 40; what they proved is stored for good)
  const facts = e => { const m = metaOf(e.raceId) || {}; return { place: e.dnf ? 0 : e.place | 0, dist: e.dist || m.dist || 0, tier: e.tier || m.tier || 1, g: gradeOf(m), venue: m.venue || "", raceId: e.raceId, major: !!m.major, name: e.name || m.name || "", day: fin(e.day) ? e.day : 0, prize: +e.prize || 0, off: !!e.off, age: e.age | 0 }; };
  function runsOf(C) { const out = []; for (const h of C.horses || []) for (const e of h.history || []) out.push(Object.assign(facts(e), { hid: h.id, h })); return out.sort((a, b) => a.day - b.day); }
  function ensure(C) {
    const A = isObj(C.amb) ? C.amb : (C.amb = { v: 1 }); if (!isObj(A.done)) A.done = {}; if (!Array.isArray(A.news)) A.news = []; if (!isObj(A.best)) A.best = {}; if (!fin(A.lvl)) A.lvl = 1; return A;
  }
  const kept = h => { if (!isObj(h.rec)) h.rec = {}; const r = h.rec; for (const k of ["pb", "ven", "goi"]) if (!isObj(r[k])) r[k] = {}; for (const k of ["ms", "rat", "close"]) if (!Array.isArray(r[k])) r[k] = []; if (!fin(r.top)) r.top = -1; return r; };

  // ---------------------------------------------------------------- the journey
  const LEVELS = [null,
    { n: 1, name: "Local racing", about: "Country meetings, maidens and low benchmark races.", next: "Win two races, or win a race in the city.", reach: () => true },
    { n: 2, name: "Regional racing", about: "Stronger country fields and better prize money.", next: "Win a city race, or earn promotion to the Metropolitan Championship.", reach: (C, R) => R.filter(r => r.place === 1).length >= 2 || (C.wins | 0) >= 2 },
    { n: 3, name: "Metropolitan racing", about: "City courses, bigger crowds and stronger stables.", next: "Finish in the first three of a Listed or Group race.", reach: (C, R) => (C.season && C.season.div >= 1) || R.some(r => r.place === 1 && METRO.test(r.venue)) },
    { n: 4, name: "Feature racing", about: "Listed and Group races, and the qualifiers for the great ones.", next: "Finish in the first three of a Group 1.", reach: (C, R) => (C.season && C.season.div >= 2) || R.some(r => r.place >= 1 && r.place <= 3 && r.g >= 2) },
    { n: 5, name: "Elite racing", about: "Group 1 races against the best horses in the country.", next: "Defend your titles, chase the races you have not won, and build champions of a different kind.", reach: (C, R) => R.some(r => r.place >= 1 && r.place <= 3 && r.g === 5) || (C.trophies || []).some(t => gradeOf(metaOf(t.raceId)) === 5) },
  ];
  function levelNow(C, R) { let l = 1; for (let n = 5; n > 1; n--) if (LEVELS[n].reach(C, R)) { l = n; break; } return Math.max(l, isObj(C.amb) ? C.amb.lvl | 0 : 1); }
  const REP = [[0, "Newcomer"], [10, "Known locally"], [30, "Respected country stable"], [80, "Metropolitan trainer"], [180, "Feature-race trainer"], [350, "Leading stable"], [700, "One of the great stables"]];
  function reputation(C) { const v = C.rep | 0; let i = 0; while (i + 1 < REP.length && v >= REP[i + 1][0]) i++; const nx = REP[i + 1] || null;
    return { v, i, title: REP[i][1], next: nx && nx[1], at: nx && nx[0], pct: nx ? Math.round(100 * (v - REP[i][0]) / (nx[0] - REP[i][0])) : 100, perks: perks(i) }; }
  const PERKS = [[3, "The race club pays your entry fee in Listed and Group races"], [4, "Staff will work for you for 10% less"], [5, "The race club pays every entry fee"]];
  const perks = i => PERKS.map(p => ({ on: i >= p[0], at: REP[p[0]][1], text: p[1] }));

  // ---------------------------------------------------------------- lifetime ambitions. `t(x)` → true once the facts say so; x = { C, R: every recorded run, W: wins, T: trophies }
  const wonId = (x, id) => x.W.some(r => r.raceId === id) || x.T.some(t => t.raceId === id);
  const developed = h => { const a = h.acquired || {}; return a.how === "created" || a.how === "migrated" || (h.trained | 0) > 0; };
  const AMBS = [
    ["first", 1, "Win your first race", x => x.W.length > 0 || (x.C.wins | 0) > 0, 3, 1000],
    ["dev", 1, "Win with a horse you trained yourself", x => x.W.some(r => developed(r.h) && x.C.farm && x.C.farm.dev && x.C.farm.dev[r.hid] && x.C.farm.dev[r.hid].handsN > 0), 3, 1500],
    ["five", 1, "Win five races", x => x.W.length >= 5 || (x.C.wins | 0) >= 5, 4, 2500],
    ["metro", 2, "Win a race on a city course", x => x.W.some(r => METRO.test(r.venue)), 6, 4000],
    ["prom", 2, "Earn promotion to the Metropolitan Championship", x => (x.C.season && x.C.season.div >= 1), 8, 5000],
    ["stay", 2, "Win over 2,000 m or further", x => x.W.some(r => r.dist >= 2000), 5, 3000],
    ["randwick", 3, "Win at Royal Randwick", x => x.W.some(r => /randwick/i.test(r.venue)), 8, 6000],
    ["flem", 3, "Win at Flemington", x => x.W.some(r => /flemington/i.test(r.venue)), 8, 6000],
    ["listed", 3, "Win a Listed race", x => x.W.some(r => r.g >= 2), 10, 8000],
    ["bestt", 3, "Break a course best that you have raced against", x => (x.C.amb && x.C.amb.broke | 0) > 0, 6, 4000],
    ["group", 4, "Win a Group race", x => x.W.some(r => r.g >= 3), 15, 12000],
    ["qual", 4, "Qualify a horse for a Group 1", x => x.C.horses.some(h => G1.some(m => SX.eligibility(h, m).ok)), 10, 5000],
    ["sprinter", 4, "Develop a champion sprinter: a Group win at 1,400 m or shorter", x => x.W.some(r => r.g >= 3 && r.dist <= 1400), 15, 10000],
    ["stayer", 4, "Develop a champion stayer: a Group win at 2,000 m or further", x => x.W.some(r => r.g >= 3 && r.dist >= 2000), 15, 10000],
    ["champ", 4, "Win a season championship", x => x.T.some(t => t.kind === "champ"), 25, 20000],
    ["g1", 5, "Win your first Group 1", x => x.W.some(r => r.g === 5) || x.T.some(t => gradeOf(metaOf(t.raceId)) === 5), 40, 25000],
    ["everest", 5, "Win The Everest", x => wonId(x, "everest"), 60, 50000],
    ["cup", 5, "Win the Melbourne Cup", x => wonId(x, "cup"), 60, 50000],
    ["cox", 5, "Win the Cox Plate", x => wonId(x, "cox"), 50, 40000],
    ["two", 5, "Own two different Group 1 winners", x => new Set(x.T.filter(t => gradeOf(metaOf(t.raceId)) === 5).map(t => t.horse)).size >= 2, 50, 30000],
    ["double", 5, "Win consecutive Group races with the same horse", x => x.C.horses.some(h => { const g = (h.history || []).map(facts).filter(r => r.g >= 3); return g.some((r, i) => i && r.place === 1 && g[i - 1].place === 1); }), 40, 25000],
    ["defend", 5, "Win the same Group 1 twice", x => { const n = {}; return x.T.some(t => gradeOf(metaOf(t.raceId)) === 5 && (n[t.raceId] = (n[t.raceId] || 0) + 1) >= 2); }, 60, 40000],
    ["top", 5, "Win the Group 1 Feature Series", x => x.T.some(t => t.kind === "champ" && t.div === 2), 80, 60000],
    ["six", 5, "Win six different Group 1 races", x => new Set(x.T.filter(t => gradeOf(metaOf(t.raceId)) === 5).map(t => t.raceId)).size >= 6, 100, 100000],
  ].map(a => ({ id: a[0], lvl: a[1], label: a[2], t: a[3], rep: a[4], cash: a[5] }));
  // the two crown races have their own ids in the programme: found by name, so the list can never point at a race that does not exist
  const ALLR = SX.DIVS.flatMap(d => d.rounds), G1 = ALLR.filter(m => gradeOf(m) === 5), idBy = re => { const m = ALLR.find(r => re.test(r.name)); return m && m.id; };
  { const map = { everest: idBy(/Everest$/), cup: idBy(/^Melbourne Cup/), cox: idBy(/Cox Plate/) }; for (const a of AMBS) if (a.id in map) { const id = map[a.id]; a.race = id; a.t = x => !!id && wonId(x, id); } }
  const ctxOf = C => { const R = runsOf(C); return { C, R, W: R.filter(r => r.place === 1), T: C.trophies || [] }; };
  function ambitions(C) {
    const d = (C.amb && C.amb.done) || {}, lv = levelNow(C, runsOf(C)); return AMBS.map(a => ({ id: a.id, lvl: a.lvl, label: a.label, rep: a.rep, cash: a.cash, done: !!d[a.id], rec: d[a.id] || null, race: a.race || null, near: a.lvl <= lv }));
  }
  const nextAmbition = C => ambitions(C).find(a => !a.done) || null;
  function news(C, text, hid, big) { const A = ensure(C); A.news.push({ day: C.day | 0, text, hid: hid || null, big: !!big }); if (A.news.length > 30) A.news.shift(); }
  // check every open ambition. quiet = true for an older save: what it had already achieved is recorded, with no money paid
  function claim(C, o) {
    o = o || {}; const A = ensure(C), x = ctxOf(C), got = [];
    for (const a of AMBS) { if (A.done[a.id]) continue; let ok = false; try { ok = !!a.t(x); } catch (e) {} if (!ok) continue;
      A.done[a.id] = { day: C.day | 0, horse: o.horse || "", race: o.race || "", season: C.season ? C.season.n : 1, old: !!o.quiet };
      if (!o.quiet) { C.rep = Math.min(100000, (C.rep | 0) + a.rep); const r = K.apply(C, "amb:" + a.id, a.cash, "bonus", "Ambition · " + a.label); got.push({ id: a.id, label: a.label, rep: a.rep, cash: r.ok ? a.cash : 0 }); news(C, "Ambition achieved: " + a.label, o.hid, a.lvl >= 4); }
    }
    const l = levelNow(C, x.R); let up = null; if (l > A.lvl) { A.lvl = l; if (!o.quiet) { up = LEVELS[l]; news(C, "Your stable has reached " + up.name.toLowerCase(), null, true); } }
    return { got, up };
  }
  // the season's objectives are set for the level the stable is at when the season begins, and stay the same all season
  function sync(C) {
    if (!C) return; const first = !isObj(C.amb), A = ensure(C); if (first) { claim(C, { quiet: true }); for (const h of C.horses || []) backfill(h, C); } else claimLevel(C);
    const n = K.seasonOfDay(C.day); if (!isObj(A.season) || A.season.n !== n) A.season = { n, lvl: A.lvl };
    invites(C); for (const h of C.horses || []) { kept(h); if (h.target && !metaOf(h.target)) h.target = null; }
  }
  // Invitations: the great races of the higher championships are open to any horse that meets their conditions, whatever championship its stable is in. Each is run a few days before the
  // season's simulated running would be decided, so there is one result only (season.js keeps the invited result). kind "optional" + inv: the calendar, booking and entry treat it like any open race
  function invites(C) {
    const s = C.season, cal = C.cal; if (!s || !cal || !Array.isArray(cal.events) || cal.inv === s.n + "/" + s.div) return; cal.events = cal.events.filter(e => !e.inv); const L = SX.DIVS[s.div].rounds.length;
    for (let d = s.div + 1; d < SX.DIVS.length; d++) { const R = SX.DIVS[d].rounds, o = s.others && s.others[d]; if (!o) continue;
      R.forEach((m, i) => { if (!m.major || (o.rounds[i] && o.rounds[i].res)) return; let c = 1; while (c < L && Math.round(c / L * R.length) < i + 1) c++; const at = K.roundEvent(C, c - 1), pv = c > 1 ? K.roundEvent(C, c - 2) : null; if (!at) return; const lo = (pv ? pv.day : K.seasonStartDay(s.n) + 6) + 1; const day = Math.max(lo, at.day - 7 - (i % 2) * 7); if (day >= at.day || day < C.day) return;
        const id = "i" + s.n + "-" + m.id; cal.events.push(Object.assign({ id, kind: "optional", inv: true, ref: m.id, season: s.n, round: -1, day, venue: m.venue }, K.conditions(C.seed, id, day, m, "good"))); }); }
    cal.events.sort((a, b) => a.day - b.day || (a.id < b.id ? -1 : 1)); cal.inv = s.n + "/" + s.div;
  }
  // an invited race has been run: its result stands for that championship too
  function inviteRun(C, id, res) { const s = C.season; for (const d in (s && s.others) || {}) { const i = SX.DIVS[d].rounds.findIndex(r => r.id === id); if (i >= 0 && s.others[d].rounds[i] && !s.others[d].rounds[i].res) { s.others[d].rounds[i].res = res; return true; } } return false; }
  const inviteGone = (C, e) => { if (!e.inv) return false; const s = C.season; for (const d in (s && s.others) || {}) { const i = SX.DIVS[d].rounds.findIndex(r => r.id === e.ref); if (i >= 0) return !!s.others[d].rounds[i].res; } return true; };
  function claimLevel(C) { const A = C.amb, l = levelNow(C, runsOf(C)); if (l > A.lvl) A.lvl = l; }

  // ---------------------------------------------------------------- a horse's lasting record
  function addRun(h, f, going, t) {
    const r = kept(h), v = r.ven[f.venue || "?"] || (r.ven[f.venue || "?"] = [0, 0, 0]), g = going ? r.goi[going] || (r.goi[going] = [0, 0, 0]) : null;
    for (const a of [v, g]) if (a) { a[0]++; if (f.place === 1) a[1]++; if (f.place >= 1 && f.place <= 3) a[2]++; }
    if (f.place >= 1 && f.g > r.top) r.top = f.g; return r;
  }
  function backfill(h, C) { const r = kept(h); if (r.filled) return; r.filled = 1; for (const e of h.history || []) addRun(h, facts(e), null); r.rat.push([C.day | 0, rate(h)]); }
  // what: one finished race. o = { place, dnf, t (seconds), going, win (winning time), margin (seconds to the next horse, for a winner or a second), other }
  // returns { ms: [milestone texts], amb, up } and stores everything. Called once per committed result (career.js onResult)
  function onRace(C, h, meta, o) {
    const A = ensure(C), r = kept(h), g = gradeOf(meta), city = METRO.test(meta.venue || ""), place = o.dnf ? 0 : o.place | 0, ms = [], who = h.name, prevTop = r.top, had = isObj(r.did) ? r.did : (r.did = {});
    const say = (id, text) => { if (had[id]) return; had[id] = 1; ms.push(text); };
    addRun(h, { place, g, venue: meta.venue }, o.going, o.t);
    if (place === 1) {
      if (h.wins === 1) say("w1", who + " has won for the first time.");
      if (city) say("city", who + " has won a first metropolitan race.");
      if (g >= 2 && prevTop < 6) say("g" + g, `${who} is now a ${GRADE[g]} winner.`);
      if (meta.crown) ms.push(`${who} has won ${the(meta.name)}.`);
      const v = (h.history || []).filter(e => facts(e).venue === meta.venue).slice(-3); if (v.length === 3 && v.every(e => !e.dnf && e.place === 1)) ms.push("Three wins in a row at " + meta.venue + ".");
      const s = (h.history || []).slice(-6); let n = 0; for (let i = s.length - 1; i >= 0 && !s[i].dnf && s[i].place === 1; i--) n++; if (n === 3 || n === 5) say("run" + n + "-" + (h.races | 0), who + " has won " + n + " in a row.");
    }
    if (fin(o.t) && !o.dnf && o.t > 0) {
      const k = String(meta.dist), b = r.pb[k]; if (!b || o.t < b.t) { if (b) ms.push(`A personal best over ${dist(meta.dist)}.`); r.pb[k] = { t: Math.round(o.t * 100) / 100, venue: meta.venue, day: C.day | 0, going: o.going || "" }; }
      const ck = meta.venue + "|" + meta.dist, c = A.best[ck], wt = fin(o.win) ? o.win : o.t; if (c && place === 1 && o.t < c.t) { A.broke = (A.broke | 0) + 1; ms.push(`The fastest ${dist(meta.dist)} seen at ${meta.venue} in your career.`); }
      if (!c || wt < c.t) A.best[ck] = { t: Math.round(wt * 100) / 100, horse: place === 1 ? h.name : o.winner || "", day: C.day | 0 };
      const keys = Object.keys(A.best); if (keys.length > 90) delete A.best[keys[0]];
    }
    if ((place === 1 || place === 2) && fin(o.margin) && o.margin >= 0 && o.margin < 0.08) { r.close.push({ day: C.day | 0, race: meta.name, won: place === 1, m: Math.round(o.margin * 1000) / 1000, other: o.other || "" }); if (r.close.length > 8) r.close.shift(); }
    // qualified for something bigger than before
    const best = ALLR.filter(m => gradeOf(m) >= 3 && SX.eligibility(h, m).ok).reduce((a, m) => Math.max(a, gradeOf(m)), 0); if (best >= 3 && !(h.history || []).some(e => facts(e).g >= best)) say("q" + best, `${who} has qualified for ${best === 5 ? "a first Group 1" : "a first " + GRADE[best] + " race"}.`);
    if (h.target) { const m = metaOf(h.target); if (m && m.id !== meta.id && SX.eligibility(h, m).ok) say("t-" + m.id, `${who} meets every condition for ${the(m.name)}.`); if (m && m.id === meta.id && place === 1) { r.hit = (r.hit | 0) + 1; ms.push("Target achieved: " + m.name + "."); h.target = null; } }
    const lr = r.rat[r.rat.length - 1]; if (!lr || lr[1] !== rate(h)) { r.rat.push([C.day | 0, rate(h)]); if (r.rat.length > 24) r.rat.splice(1, 1); }
    for (const t of ms) { r.ms.push([C.day | 0, t]); news(C, t, h.id, g === 5 && place === 1); } while (r.ms.length > 24) r.ms.shift();
    const cl = claim(C, { horse: h.name, race: meta.name, hid: h.id }); return { ms, got: cl.got, up: cl.up };
  }
  const best3 = (o, k) => Object.keys(o || {}).filter(x => o[x][0] > 0).map(x => ({ name: x, runs: o[x][0], wins: o[x][1], places: o[x][2] })).sort((a, b) => b.wins - a.wins || b.places / b.runs - a.places / a.runs || b.runs - a.runs)[0] || null;
  function story(C, h) {
    const r = kept(h), F = (h.history || []).map(e => Object.assign(facts(e), { e })), run = F.filter(f => f.place > 0).sort((a, b) => b.g - a.g || a.place - b.place).slice(0, 4), h2 = [];
    for (const k in C.h2h || {}) if (k.startsWith(h.id + "|")) { const x = C.h2h[k], rv = C.rivals && C.rivals[k.split("|")[1]]; if (rv && x.n >= 2) h2.push({ name: rv.name, n: x.n, ahead: x.ahead, behind: x.behind }); }
    return { best: run, pb: Object.keys(r.pb).map(d => Object.assign({ dist: +d }, r.pb[d])).sort((a, b) => a.dist - b.dist), course: best3(r.ven), going: best3(r.goi), top: r.top >= 0 ? GRADE[r.top] : "—", ms: r.ms.slice().reverse(), close: r.close.slice().reverse(), rat: r.rat.slice(), foes: h2.sort((a, b) => b.n - a.n).slice(0, 4), form: F.slice(-10) };
  }

  // ---------------------------------------------------------------- the road to a target race
  const TARGETS = ALLR.filter(m => m.major || gradeOf(m) >= 2).concat((SX.OPTIONAL || []).filter(m => gradeOf(m) >= 2));
  const SUITW = { Excellent: 3, Good: 2, Fair: 1, Poor: 0 };
  // the next time a race can be run: { day, eid } or null when this season's has gone
  function meeting(C, id) {
    const e = (C.cal && C.cal.events || []).find(x => x.ref === id && x.day >= C.day && !inviteGone(C, x) && (x.kind !== "round" || !C.season || !C.season.rounds[x.round] || C.season.rounds[x.round].st === "open")); return e ? { day: e.day, eid: e.id, kind: e.kind } : null;
  }
  // which upcoming races would satisfy a missing condition (the horse must be allowed to run in them)
  function helps(C, h, rq) {
    if (rq.k !== "result" && rq.k !== "form") return []; const seen = new Set(), out = [];
    for (const e of (C.cal && C.cal.events) || []) { if (e.day < C.day || seen.has(e.ref) || inviteGone(C, e)) continue; const m = metaOf(e.ref); if (!m || (m.tier | 0) < (rq.minTier || 0) || (rq.distMin && m.dist < rq.distMin) || (rq.distMax && m.dist > rq.distMax) || !SX.eligibility(h, m).ok) continue; if (e.kind === "round" && C.season.rounds[e.round] && C.season.rounds[e.round].st !== "open") continue; seen.add(e.ref); out.push({ id: m.id, eid: e.id, name: m.name, venue: m.venue, dist: m.dist, day: e.day, days: e.day - C.day }); if (out.length >= 3) break; }
    return out;
  }
  function road(C, h, id) {
    const m = metaOf(id || h.target); if (!m || !h.attrs) return null; const mt = meeting(C, m.id), days = mt ? mt.day - C.day : null, el = SX.eligibility(h, m), suit = SX.suitability(h.attrs, m.dist), dv = K.devRec(C, h), steps = [], adv = [];
    el.reqs.forEach((r, i) => steps.push({ ok: r.ok, label: r.label, detail: r.detail, k: m.req[i].k }));
    const longest = Math.max(0, ...(h.history || []).map(e => facts(e)).filter(f => f.place > 0 && f.place <= 5).map(f => f.dist)), needD = m.dist >= 2000 ? m.dist * 0.75 : m.dist * 0.8;
    steps.push({ ok: longest >= needD, soft: true, label: "Distance experience", detail: longest ? `Best run in the first five so far: ${dist(longest)}` : "No finish in the first five yet" });
    steps.push({ ok: (h.fitness | 0) >= 85, soft: true, label: "Race fitness", detail: Math.round(h.fitness || 0) + " / 85 for race day" });
    const booked = !!(C.booking && C.booking.hid === h.id && C.booking.ref === m.id); steps.push({ ok: booked, label: "Entered", detail: booked ? "In the field" : el.ok ? "Book it from the race calendar" : "Opens when the conditions are met" });
    const miss = {}; m.req.forEach((rq, i) => { if (!el.reqs[i].ok) miss[rq.k] = rq; });
    const help = Object.values(miss).flatMap(rq => helps(C, h, rq)).filter((x, i, a) => a.findIndex(y => y.id === x.id) === i).slice(0, 3);
    if (!mt) adv.push(`This season's running has gone. Aim for next season: the programme is set when it begins.`);
    else if (dv.sore > 0) adv.push(`Rest: ${h.name} is sore for ${dv.sore} more day${dv.sore === 1 ? "" : "s"}.`);
    else if ((h.fitness | 0) < 60) adv.push("Recover first. Rest days bring fitness back.");
    else if (days <= 3 && booked) adv.push("Keep the work light now, and arrive fresh.");
    if (miss.rating) { const pr = Math.round(AK.reduce((s, k) => s + h.pot[k], 0) / 8); adv.push(pr >= miss.rating.min ? `Raise the rating by ${miss.rating.min - rate(h)} with training, racing and training points.` : `This horse's potential is ${pr}, below the ${miss.rating.min} this race asks for. Another race may suit better.`); }
    if (miss.sprint) adv.push("Train speed, acceleration and sprint."); if (miss.stamina) adv.push("Train endurance and recovery.");
    if (help.length) adv.push(`Run in the ${help[0].name} (${dist(help[0].dist)}, in ${help[0].days} days).`); else if (miss.result || miss.form) adv.push("Finish in the places in a Listed race or better: " + (miss.result || miss.form).hint + ".");
    if (suit.label === "Poor") adv.push(`${dist(m.dist)} does not suit this horse.`); else if (!adv.length && !booked && mt) adv.push(days > 21 ? (m.dist >= 2000 ? "Endurance work and one staying race would be ideal preparation." : "Speed work and one sharp race would be ideal preparation.") : "Everything is in order. Book the race.");
    const hard = steps.filter(s => !s.soft && s.label !== "Entered"); return { id: m.id, name: m.name, venue: m.venue, dist: m.dist, grade: m.grade, prize: K.purseLabel(m), day: mt && mt.day, eid: mt && mt.eid, days, steps, ok: el.ok, booked, suit: suit.label, advice: adv.slice(0, 3), helps: help, pct: Math.round(100 * steps.filter(s => s.ok).length / steps.length), left: hard.filter(s => !s.ok).length };
  }
  // suggestions for a horse: races that suit its trip and that its potential could reach, the nearest realistic ones first
  function suggest(C, h) {
    const now = rate(h), pr = Math.round(AK.reduce((s, k) => s + h.pot[k], 0) / 8);
    return TARGETS.map(m => { const q = (m.req.find(r => r.k === "rating") || {}).min || 0, s = SX.suitability(h.attrs, m.dist), sp = SX.suitability(h.pot, m.dist), mt = meeting(C, m.id); return { id: m.id, name: m.name, venue: m.venue, dist: m.dist, grade: m.grade, g: gradeOf(m), prize: K.purseLabel(m), crown: !!m.crown, need: q, gap: q - now, suit: s.label, days: mt ? mt.day - C.day : null, reach: q <= pr, score: SUITW[s.label] * 2 + SUITW[sp.label] + gradeOf(m) - Math.max(0, q - now) * 0.7 - (q > pr ? 20 : 0) - (mt ? 0 : 3) }; }).sort((a, b) => b.score - a.score);
  }
  // one plain line for the farm's daily panel: the target race and its next step, or the nearest ambition
  function farmLine(C) {
    const b = C.booking, L = (C.horses || []).filter(h => !h.retired && h.target); L.sort((x, y) => (b && b.hid === y.id ? 1 : 0) - (b && b.hid === x.id ? 1 : 0));
    for (const h of L) { const r = road(C, h); if (!r) continue; const todo = r.steps.find(s => !s.ok); return `${h.name}: ${r.name}${r.days != null ? ` in ${r.days} day${r.days === 1 ? "" : "s"}` : ""}. ${todo ? "Next: " + todo.label.toLowerCase() + (r.advice[0] ? ". " + r.advice[0] : ".") : "Everything is in order."}`; }
    const a = nextAmbition(C); return a ? a.label : "";
  }
  function setTarget(C, hid, id) { const h = (C.horses || []).find(x => x.id === hid); if (!h || (id && !metaOf(id))) return { ok: false }; h.target = id || null; return { ok: true }; }

  // ---------------------------------------------------------------- which of the stable's horses suits a race best (real attributes, going and fitness; a guide, never a promise)
  function goingFit(h, going) { const r = isObj(h.rec) && isObj(h.rec.goi) ? h.rec.goi[going] : null, a = h.attrs, wet = going === "soft" || going === "heavy", v = wet ? (a.end * 0.6 + a.agi * 0.4) : (a.top * 0.7 + a.acc * 0.3), d = v - rate(h); let s = d > 3 ? 3 : d > -2 ? 2 : d > -6 ? 1 : 0; if (r && r[0] >= 2) { if (r[1] / r[0] >= 0.34) s = Math.min(3, s + 1); else if (r[2] === 0) s = Math.max(0, s - 1); } return ["Poor", "Fair", "Good", "Excellent"][s]; }
  function compare(C, meta, going) {
    const L = (C.horses || []).filter(h => !h.retired).map(h => { const el = SX.eligibility(h, meta), s = SX.suitability(h.attrs, meta.dist).label, g = goingFit(h, going || "good"), fit = Math.round(h.fitness || 0); return { hid: h.id, name: h.name, rating: rate(h), suit: s, going: g, fit, ok: el.ok, why: el.reqs.filter(r => !r.ok).map(r => r.label + ": " + r.detail), score: SX.racePower(K.raceAttrs(C, h).attrs, meta.dist) + SUITW[g] * 0.35 }; }).sort((a, b) => b.ok - a.ok || b.score - a.score);
    if (L[0] && L[0].ok) L[0].best = true; return L;
  }
  return { LEVELS, REP, AMBS, TARGETS, GRADE, G1, METRO, gradeOf, facts, runsOf, levelNow, reputation, ambitions, nextAmbition, sync, invites, inviteRun, inviteGone, claim, onRace, story, road, farmLine, suggest, setTarget, meeting, compare, goingFit, kept, ensure, rate, news };
})();
if (typeof module !== "undefined" && module.exports) module.exports = AMBITION;
