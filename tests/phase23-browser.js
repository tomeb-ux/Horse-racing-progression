// Phase 23 in the real game: the season goals card on the career hub, paid once, shown after a race.
//   PORT=8095 node server/index.js ; PORT=8095 node tests/phase23-browser.js
const { chromium } = require('playwright'); const fs = require('fs');
const PORT = +(process.env.PORT || 8095), BASE = process.env.BASE || `http://localhost:${PORT}/`;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log(' ✓ ' + m); } else { fail++; console.log(' ✗ ' + m); } };
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 640, height: 360 } });
  if (fs.existsSync(__dirname + '/../public/vendor/three.min.js')) await ctx.route(/cdnjs\.cloudflare\.com/, r => r.fulfill({ body: fs.readFileSync(__dirname + '/../public/vendor/three.min.js'), contentType: 'text/javascript' }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('ff_crowd', '"off"'); localStorage.setItem('ff_shadows', 'false'); localStorage.setItem('ff_sound', 'false'); localStorage.setItem('ff_parade', '"off"'); localStorage.setItem('ff_celebrate', 'false'); localStorage.setItem('ff_autoReplay', 'false'); window.__noPresent = true; });
  const errs = []; const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::/.test(m.text())) errs.push('console: ' + m.text()); });
  const ev = (f, a) => p.evaluate(f, a), frames = n => p.evaluate(n => new Promise(r => { let k = 0; const f = () => ++k >= n ? r() : requestAnimationFrame(f); requestAnimationFrame(f); }), n);
  const step = (dt, n) => ev(([dt, n]) => FARM._test.step(dt, n), [dt, n]), run = sec => step(0.05, Math.ceil(sec / 0.05));
  const key = async (k, n) => { await p.keyboard.press(k); await step(0.05, n || 3); };
  await p.goto(BASE); await p.waitForFunction(() => typeof FARM !== 'undefined' && typeof CAREER !== 'undefined' && FARM.showcase, null, { timeout: 90000 });
  await ev(() => {
    const looks = [{ type: 'bay', coat: '#7a4a28', face: 'star', socks: [0, 1, 0, 2] }, { type: 'chestnut', coat: '#93502a', face: 'blaze', socks: [2, 0, 3, 0] }, { type: 'grey', coat: '#aab0b4', face: 'blaze', socks: [0, 0, 0, 0] }], names = ['Bay Majesty', 'Copper Coast', 'Silver Mist'];
    const mk = i => ({ id: 'h' + i, name: names[i], attrs: { top: 72, acc: 68, end: 66, spr: 70, rec: 64, tem: 62, agi: 63, sta: 65 }, pot: { top: 88, acc: 84, end: 82, spr: 86, rec: 78, tem: 76, agi: 74, sta: 80 }, look: looks[i], silk: '#d62828', silk2: '#f4f1ea', silkPat: 'hoops', born: 1, history: [] });
    const C = { v: 3, seed: 7777, stable: 'Southern Cross Stable', horses: [mk(0), mk(1), mk(2)], active: 0, trophies: [], wins: 5, history: [], season: null, created: 1 }; SEASON.migrate(C);
    // a dry day (rain keeps every horse in): pick the first seed whose weather today is not rain
    for (let s = 7777; s < 7900; s++) { C.seed = s; const wx = ATMO.dayWeather(C.seed, C.day, CORE.parts(C.day).m); if (wx !== 'rain' && wx !== 'light_rain') break; }
    for (const [i, h] of C.horses.entries()) { const r = CORE.devRec(C, h); r.plan = 'balanced'; r.int = i === 0 ? 3 : 1; r.sessDay = (C.day || 0); r.sore = 0; }
    localStorage.setItem('ff_career', JSON.stringify(C)); CAREER.load(); SCENES.enter('farm', { instant: true }); });
  await frames(2); await ev(() => { window.__rr = renderer.render.bind(renderer); renderer.render = () => {}; window.__toasts = []; const t0 = window.toast; window.toast = function (m) { window.__toasts.push(String(m)); return t0.apply(this, arguments); }; }); await frames(2); await step(0.05, 3);
  let s;
  const hub = async () => { await ev(() => { CAREER.open(); }); await frames(4); return ev(() => document.getElementById('car_hub') ? document.getElementById('car_hub').innerText : document.body.innerText); };
  // season objectives follow the career's stage since the Career update; this checks the first stage, on the Journey screen
  const jr = async () => { await ev(() => { CAREER.open(); CAREER.openScreen('journey'); }); await frames(4); return ev(() => (document.getElementById('car_journey') || document.body).innerText); };
  await ev(() => { const C = CAREER.data; AMBITION.sync(C); C.amb.season = Object.assign({}, C.amb.season, { n: CORE.goalsOf(C).season, lvl: 1 }); CAREER.care.save(); });
  const t0 = await jr(); ok(/objectives/i.test(t0) && /\$0 earned/i.test(t0) && /win a race this season/i.test(t0), 'the Journey screen shows the season objectives (nothing earned yet)');
  const cash0 = await ev(() => CAREER.data.cash);
  await ev(() => { const C = CAREER.data, h = C.horses[0]; h.history = h.history || []; h.history.push({ raceId: 'x', name: 'X', place: 1, field: 8, dnf: false, dist: 1400, tier: 1, off: true, day: C.day, prize: 20000 }); const paid = CORE.claimGoals(C); window.__paid = paid.map(p => p.id); CAREER.care.save(); });
  ok(await ev(() => window.__paid.includes('win1') && window.__paid.includes('champ1')), 'a win in a championship round completes "win a race" and "race in a championship round"');
  ok((await ev(() => CAREER.data.cash)) === cash0 + 3000 + 2500, 'paid $3,000 + $2,500');
  const t1 = await jr(); ok(/\$5,500 earned/i.test(t1), 'the Journey screen shows $5,500 earned');
  ok(await ev(() => CORE.claimGoals(CAREER.data).length === 0), 'claiming again pays nothing');
  ok(errs.length === 0, 'no page errors: ' + errs.slice(0, 3).join(' | '));
  await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
