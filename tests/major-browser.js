// The big race, before and after: notices (once each), the real field in the preview, crowd reactions, the winner's card and optional parade, the homecoming; nothing is paid twice.
// PORT=8095 node server/index.js ; PORT=8095 node tests/major-browser.js
const { chromium } = require('playwright'); const fs = require('fs');
const PORT = +(process.env.PORT || 8095), BASE = process.env.BASE || `http://localhost:${PORT}/`;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log(' ✓ ' + m); } else { fail++; console.log(' ✗ ' + m); } };
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), ctx = await b.newContext({ viewport: { width: 960, height: 540 } });
  if (fs.existsSync(__dirname + '/../public/vendor/three.min.js')) await ctx.route(/cdnjs\.cloudflare\.com/, r => r.fulfill({ body: fs.readFileSync(__dirname + '/../public/vendor/three.min.js'), contentType: 'text/javascript' }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); await ctx.addInitScript(() => { localStorage.setItem('ff_crowd', '"off"'); localStorage.setItem('ff_sound', 'false'); });
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await p.goto(BASE); await p.waitForFunction(() => typeof MAJOR !== 'undefined' && typeof CAREER !== 'undefined');
  const r = await p.evaluate(async () => {
    const o = {}, mk = i => ({ id: 'h' + i, name: ['Bay Majesty', 'Copper Coast'][i], attrs: { top: 84, acc: 84, end: 84, spr: 84, rec: 84, tem: 84, agi: 84, sta: 84 }, pot: { top: 92, acc: 92, end: 92, spr: 92, rec: 92, tem: 92, agi: 92, sta: 92 }, look: { type: 'bay', coat: '#7a4a28', face: 'star', socks: [0, 1, 0, 2] }, silk: '#d62828', silk2: '#f4f1ea', silkPat: 'hoops', born: 1, history: [] });
    const C0 = { v: 3, seed: 7777, stable: 'Southern Cross Stable', horses: [mk(0), mk(1)], active: 0, trophies: [], wins: 5, history: [], season: null, created: 1, cash: 900000 }; SEASON.migrate(C0); localStorage.setItem('ff_career', JSON.stringify(C0)); CAREER.load();
    renderer.render = (s, c) => { s.updateMatrixWorld(); c.updateMatrixWorld(); }; const C = CAREER.data; C.cash = 900000; AMBITION.sync(C);
    const big = C.cal.events.map(e => [e, e.kind === 'round' ? SEASON.roundDef(C.season, e.round) : SEASON.BY_ID[e.ref]]).filter(x => x[1] && x[0].kind !== 'round' && RACEDAY.levelOf(x[1]) >= 3)[0]; o.big = big[1].name; C.horses[0].target = big[1].id;
    o.marks = []; for (const d of [20, 14, 10, 7, 5, 3, 1, 0]) { const day = big[0].day - d; if (day < C.day) continue; C.day = day; const n = MAJOR.notice(C); if (n) { C.amb.buzz = n.key; o.marks.push(d + ':' + n.kick); } if (MAJOR.notice(C)) o.twice = true; }
    // the preview is the field the race itself would pick
    const f = SEASON.optionalField(C, big[0].ref).map(d => d.name).sort().join(), pv = MAJOR.preview(C, big[0].id); o.same = MAJOR.field(C, big[0]).map(d => d.name).sort().join() === f; o.top = pv.top.map(x => x.name + ' ' + x.rating); o.sorted = pv.top.every((x, i) => !i || x.rating <= pv.top[i - 1].rating);
    // a real career race, made a Group 1 for the presentation only
    C.day = 0; let got = null; for (const e of C.cal.events) { for (const h of C.horses) { const q = CAREER.book(e.id, h.id); if (q.ok) { got = q; break; } } if (got) break; } o.started = CAREER.startBooked().ok; while (PRESENT.mode) PRESENT.finish(true); Object.assign(race.cfg.career, { grade: 'Group 1', major: true });
    const R = race; R.state = 'count'; o.hush = RACEDAY.react().pulse; R.openGates(); let k = 0, first = 0, near = 0; while (R.state !== 'done' && k++ < 6e4) { riderInput.effort = R.player.effort = 0.85; R.step(SIM_DT); if (k % 3 === 0) { const x = RACEDAY.react(); if (k < 12) first = Math.max(first, x.pulse); near = Math.max(near, x.near); } } o.gate = first; o.near = near; o.runs = C.horses.map(h => h.races | 0).reduce((a, c) => a + c, 0);
    const snap = JSON.stringify([C.cash, C.wins, C.trophies.length, C.horses.map(h => [h.races, h.wins, h.history.length])]); if (PRESENT.mode) PRESENT.finish(true);
    if (R.finishOrder[0] !== R.player) { R.finishOrder.splice(R.finishOrder.indexOf(R.player), 1); R.finishOrder.unshift(R.player); }
    const go = s => { for (let i = 0; i < s * 20; i++) PRESENT.frame(0.05); }; window.__noPresent = false; let ends = 0; PRESENT.celebrate(R, () => ends++); go(1); o.early = !document.querySelector('#prLap').hidden; go(12); o.lapOffered = !document.querySelector('#prLap').hidden; PRESENT.startLap(); go(2); o.lapOn = PRESENT.lap; PRESENT.startLap(); go(16); o.ends = ends; o.mode = PRESENT.mode;
    PRESENT.celebrate(R, () => ends++); go(13); PRESENT.startLap(); go(1); PRESENT.finish(true); PRESENT.finish(true); o.skipEnds = ends; o.lapOff = !PRESENT.lap && document.querySelector('#prLap').hidden; PRESENT.celebrate(R, () => ends++); go(40); o.timeout = ends;
    o.paidOnce = snap === JSON.stringify([C.cash, C.wins, C.trophies.length, C.horses.map(h => [h.races, h.wins, h.history.length])]);
    // coming home
    C.horses[0].history.push({ raceId: big[1].id, name: big[1].name, place: 1, field: 12, dnf: false, dist: 2000, tier: 3, off: true, season: 1, day: C.day, prize: 150000 }); CAREER.care.save(); const cash = C.cash; race = null; FARM.arrive('hardstand'); SCENES.enter('farm', { instant: true }); FARM._test.step(0.05, 40);
    o.folk = MAJOR.home && MAJOR.home.folk.length; o.card = (document.querySelector('#farmBig') || {}).innerText || ''; o.cash = C.cash === cash; SCENES.enter('career', { instant: true }); o.gone = !MAJOR.home && !document.querySelector('#farmBig'); SCENES.enter('farm', { instant: true }); FARM._test.step(0.05, 10); o.again = MAJOR.home && MAJOR.home.folk.length; CAREER.data.day += 5; CAREER.care.save(); SCENES.enter('career', { instant: true }); SCENES.enter('farm', { instant: true }); FARM._test.step(0.05, 5); o.later = !MAJOR.home; return o;
  });
  ok(r.marks.map(x => x.split(':')[0]).join() === '14,7,3,1,0' || r.marks.length >= 4, `${r.big}: notices at ${r.marks.join(' · ')}`); ok(!r.twice, 'each notice is shown once');
  ok(r.same && r.sorted, 'the preview shows the field the race would really pick, best first: ' + r.top.join(', '));
  ok(r.started && r.gate >= 0.7 && r.hush === 0, `the stands are quiet at the barriers and answer the gates (${r.gate.toFixed(2)})`); ok(r.near > 0.95, 'they follow the field past the post');
  ok(!r.early && r.lapOffered && r.lapOn, 'the victory parade is offered at the trophy and runs when asked for'); ok(r.ends === 1 && !r.mode, 'the presentation ends once after a parade'); ok(r.skipEnds === 2 && r.lapOff, 'a parade can be skipped'); ok(r.timeout === 3, 'without a parade it ends by itself');
  ok(r.paidOnce && r.runs === 1, 'watching it all pays nothing extra: one start on the record');
  ok(r.folk === 3 && /WELCOME HOME/i.test(r.card), 'the staff turn out: ' + r.card.replace(/\n+/g, ' | ').slice(0, 160)); ok(r.cash, 'the homecoming pays nothing'); ok(r.gone, 'leaving the farm clears it'); ok(r.again === 0, 'the welcome is given once; the banner stays'); ok(r.later, 'the banner is down after three days');
  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | ')); await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
