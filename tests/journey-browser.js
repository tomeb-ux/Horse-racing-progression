// The race-day journey in the real game: quick, standard and full race days, skipping, and that each ends in exactly one race with the booking used once and nothing paid twice.
// PORT=8095 node server/index.js ; PORT=8095 node tests/journey-browser.js
const { chromium } = require('playwright'); const fs = require('fs');
const PORT = +(process.env.PORT || 8095), BASE = process.env.BASE || `http://localhost:${PORT}/`;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log(' ✓ ' + m); } else { fail++; console.log(' ✗ ' + m); } };
async function run(b, mode, o) {
  o = o || {}; const ctx = await b.newContext({ viewport: { width: 960, height: 540 } });
  if (fs.existsSync(__dirname + '/../public/vendor/three.min.js')) await ctx.route(/cdnjs\.cloudflare\.com/, r => r.fulfill({ body: fs.readFileSync(__dirname + '/../public/vendor/three.min.js'), contentType: 'text/javascript' }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); await ctx.addInitScript(() => { localStorage.setItem('ff_crowd', '"off"'); localStorage.setItem('ff_sound', 'false'); });
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await p.goto(BASE); await p.waitForFunction(() => typeof FARM !== 'undefined' && typeof CAREER !== 'undefined' && typeof JOURNEY !== 'undefined', null, { timeout: 90000 });
  const r = await p.evaluate(async ({ mode, o }) => {
    const mk = i => ({ id: 'h' + i, name: ['Bay Majesty', 'Copper Coast'][i], attrs: { top: 70, acc: 68, end: 66, spr: 70, rec: 64, tem: 62, agi: 63, sta: 65 }, pot: { top: 88, acc: 84, end: 82, spr: 86, rec: 78, tem: 76, agi: 74, sta: 80 }, look: { type: 'bay', coat: '#7a4a28', face: 'star', socks: [0, 1, 0, 2] }, silk: '#d62828', silk2: '#f4f1ea', silkPat: 'hoops', born: 1, history: [] });
    const C0 = { v: 3, seed: 7777, stable: 'Southern Cross Stable', horses: [mk(0), mk(1)], active: 0, trophies: [], wins: 5, history: [], season: null, created: 1, cash: 200000 }; SEASON.migrate(C0);
    localStorage.setItem('ff_career', JSON.stringify(C0)); CAREER.load(); SCENES.enter('farm', { instant: true });
    renderer.render = (s, c) => { s.updateMatrixWorld(); c.updateMatrixWorld(); };
    const C = CAREER.data; C.cash = 200000; settings.journey = mode; let bk = null;
    for (const e of C.cal.events) { for (const h of C.horses) { const q = CAREER.book(e.id, h.id); if (q.ok) { bk = q.booking; break; } } if (bk) break; }
    const out = { mode, name: bk.name, stages: [] }, held = JSON.stringify(C.booking), cash0 = C.cash;
    FARMDAY.quickLeave(); out.choices = [...document.querySelectorAll('[data-jy]')].map(x => x.dataset.jy).join(); document.querySelector('#fuLeave').click();
    let n = 0; while (!JOURNEY.on && ui.state === 'farm' && n++ < 1400) FARM._test.step(0.05, 1);
    out.on = JOURNEY.on; out.before = !out.on || (C.cash === cash0 && JSON.stringify(C.booking) === held); n = 0;
    while (JOURNEY.on && n < 9000) {
      const j = JOURNEY.state, key = j.st + (j.sub || ''); if (out.stages[out.stages.length - 1] !== key) out.stages.push(key);
      if (o.mash) { if (n % 5 === 0) { JOURNEY.skip(); JOURNEY.skip(); } if (n === 60) { JOURNEY.leave(); JOURNEY.leave(); } }
      else if (mode === 'full') {
        j.press = n % 20 === 0; j.keys.e = j.st === 'unload' && j.sub === 3;
        if (j.st === 'stalls' && !j.busy) { const k = JOURNEY.TASKS.findIndex(t => !j.taskDone[t[0]]), b2 = k >= 0 && document.querySelector('#jyList [data-k="' + k + '"]'); if (k >= 0) j.press = false; if (b2) b2.click(); }
        if (j.st === 'yard' && j.up) j.press = j.laps > 20;
        if (j.st === 'warm') { j.hands = 1; j.warm.gait = j.warm.i >= 4 ? 1 : Math.min(4, j.warm.i + 1); }
      }
      if (!isFinite(j.hs.userData.B.neck1.rotation.z) || !isFinite(j.me.x)) out.nan = true;
      JOURNEY.frame(0.05); n++;
    }
    out.secs = n / 20; await new Promise(q => setTimeout(q, 200));
    out.race = ui.state !== 'farm' && !!race && !!race.cfg.career; out.eager = race && race.player.rp.eager; out.booking = !!C.booking; out.fee = cash0 - C.cash; out.day = C.day;
    const el = document.querySelector('#journeyUI'); out.hud = !el || el.hidden; out.saved = !JSON.parse(localStorage.getItem('ff_career')).booking; return out;
  }, { mode, o });
  r.errs = errs; await ctx.close(); return r;
}
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const [q, s] = await Promise.all([run(b, 'quick'), run(b, 'standard')]), [f, m] = await Promise.all([run(b, 'full'), run(b, 'standard', { mash: true })]);
  ok(q.choices === 'quick,standard,full', 'leaving the farm offers quick, standard and full'); ok(!q.on && q.race, 'quick goes straight to the race, as before');
  ok(s.on && ['arrive', 'yard', 'warm', 'gates'].every(k => s.stages.some(x => x.startsWith(k))) && !s.stages.includes('stalls'), `standard: ${s.stages.join(' > ')} (${s.secs}s)`);
  ok(s.secs < 90, 'standard takes under a minute and a half without touching anything');
  ok(f.on && f.stages.includes('stalls') && f.stages.includes('unload4'), `full, played by hand: ${f.stages.join(' > ')} (${f.secs}s)`);
  ok(m.on && m.race && m.secs < 6, `hammering skip ends in the race after ${m.secs}s`);
  for (const r of [q, s, f, m]) {
    ok(r.before, r.mode + ': nothing is spent and the booking stands until the race starts');
    ok(r.race && !r.booking && r.saved && r.fee === q.fee && r.day === q.day, `${r.mode}: one race, booking used once, the same cost ($${r.fee}) and day as the quick way`);
    ok(!r.nan && r.hud && !r.errs.length, r.mode + ': no broken poses, no leftover screen, no errors ' + r.errs.slice(0, 2).join(' | '));
  }
  ok(s.eager === q.eager && m.eager === q.eager, 'an automatic or skipped warm-up changes nothing');
  ok(q.eager - f.eager > 0 && q.eager - f.eager <= 0.0501, `a full warm-up settles the horse a touch (${q.eager.toFixed(3)} to ${f.eager.toFixed(3)})`);
  await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
