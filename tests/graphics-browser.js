// Graphics update 1: presets, individual controls, saved preferences, light at every hour, repeated farm <-> race changes. node tests/graphics-browser.js (server on PORT, default 8099)
const { chromium } = require('playwright'), fs = require('fs'); const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8099}/`;
let pass = 0, fail = 0; const ok = (c, t) => { c ? pass++ : fail++; console.log((c ? ' ✓ ' : ' ✗ ') + t); };
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), c = await b.newContext({ viewport: { width: 640, height: 360 } });
  await c.route(/cdnjs\.cloudflare\.com/, r => r.fulfill({ body: fs.readFileSync(__dirname + '/../public/vendor/three.min.js'), contentType: 'text/javascript' })); await c.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await c.addInitScript(() => { if (!localStorage.getItem('ff_sound')) { localStorage.setItem('ff_sound', 'false'); localStorage.setItem('ff_comm', '"off"'); } window.__noPresent = true; });
  const p = await c.newPage(); p.setDefaultTimeout(120000); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  const open = async () => { await p.goto(BASE, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof FARM !== 'undefined' && FARM.showcase && typeof GFXSET !== 'undefined'); await p.waitForTimeout(500); };
  await open();

  console.log('\n— the settings panel');
  const a = await p.evaluate(() => { show('settings'); buildSettings(); const box = document.querySelector('#optGfx'); const t = box.querySelector('#gxToggle'); if (!document.querySelector('#gx_shadow')) t.click(); return { n: box.querySelectorAll('select').length, want: GFXSET.GROUPS.reduce((s, g) => s + g[1].length, 0), help: [...box.querySelectorAll('.gr small')].every(x => x.textContent.length > 20), labels: [...box.querySelectorAll('label')].every(l => document.getElementById(l.htmlFor)), all: Object.keys(FFR.S.KEYS).every(k => document.getElementById('gx_' + k)) }; });
  ok(a.n === a.want && a.n >= 20 && a.help && a.labels && a.all, `${a.n} individual controls, each with a label and an explanation; none of the renderer's settings is hidden`);
  const set = await p.evaluate(() => { const el = document.getElementById('gx_shadow'); el.value = '0'; el.onchange(); return { v: FFR.S.get('shadow'), stored: localStorage.getItem('ff_gfx'), on: sun.castShadow, mark: !!document.getElementById('gx_shadow').closest('.gr.ch') }; });
  ok(set.v === 0 && /shadow/.test(set.stored) && set.mark, `a change takes effect at once, is marked and is saved (${set.stored})`);
  await open(); const re = await p.evaluate(() => FFR.S.get('shadow')); ok(re === 0, 'and it is still there after a reload');
  const rs = await p.evaluate(() => { show('settings'); buildSettings(); if (!document.querySelector('#gxReset')) document.querySelector('#gxToggle').click(); document.querySelector('#gxReset').click(); return [FFR.S.get('shadow'), localStorage.getItem('ff_gfx')]; }); ok(rs[0] === 2 && (rs[1] || '{}') === '{}', 'Restore puts the preset back (' + rs + ')');
  const bad = await p.evaluate(() => { localStorage.setItem('ff_gfx', '{"shadow":77,"nonsense":1,"aa":'); return 1; }); await open(); ok(bad && await p.evaluate(() => FFR.S.get('shadow')) === 2, 'a damaged settings entry is ignored');

  console.log('\n— every preset draws without an error');
  const lum = () => p.evaluate(() => { FARM.frame(0.03); FARM.frame(0.03); const g = renderer.getContext(), w = g.drawingBufferWidth, h = g.drawingBufferHeight, a = new Uint8Array(w * h * 4); g.bindFramebuffer(g.FRAMEBUFFER, null); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, a); let s = 0, k = 0, x = 0; for (let i = 0; i < a.length; i += 44) { const v = (a[i] + a[i + 1] + a[i + 2]) / 3; s += v; if (v < 3) k++; if (v > 252) x++; } const n = a.length / 44; return { mean: s / n, black: k / n, white: x / n }; });
  for (const q of ['low', 'medium', 'high', 'ultra']) { await p.evaluate(q => { show('menu'); settings.quality = q; FFR.S.clear(true); GFX.applyQuality(); }, q); const l = await lum(); ok(l.mean > 60 && l.mean < 190 && l.black < 0.03 && l.white < 0.05 && !errs.length, `${q}: mean brightness ${l.mean.toFixed(0)} of 255, ${(l.black * 100).toFixed(1)}% black, ${(l.white * 100).toFixed(1)}% burnt out`); }
  await p.evaluate(() => { settings.quality = 'medium'; GFX.applyQuality(); });

  console.log('\n— the light suits the hour and the weather');
  const L = await p.evaluate(() => { const s = new THREE.Scene(), o = {}; const sunL = new THREE.DirectionalLight(), h = new THREE.HemisphereLight(); s.add(sunL, h); s.fog = new THREE.Fog(0, 1, 100); for (const [t, w] of [['mid_morning', 'overcast'], ['mid_morning', 'clear'], ['golden_hour', 'clear'], ['midday', 'clear'], ['early_morning', 'clear']]) { LIGHT.apply(s, ATMO.params(t, w), { sun: sunL, hemi: h }); const f = s.userData.ffLight; o[t + ' ' + w] = { warm: f.sunC[0] / f.sunC[2], sun: f.sunI, y: f.dir[1], x: f.dir[0] }; } LIGHT.forget(s); return o; });
  ok(L['mid_morning overcast'].warm < 1.35 && L['golden_hour clear'].warm > 1.6, `an overcast morning is not orange (red to blue ${L['mid_morning overcast'].warm.toFixed(2)}); golden hour is (${L['golden_hour clear'].warm.toFixed(2)})`);
  ok(L['midday clear'].y > L['mid_morning clear'].y && L['mid_morning clear'].y > L['golden_hour clear'].y && L['mid_morning clear'].x * L['golden_hour clear'].x < 0, 'the sun is highest at midday and crosses from one side of the course to the other');

  console.log('\n— farm and race, back and forth');
  const mem = []; for (let i = 0; i < 5; i++) { mem.push(await p.evaluate(async () => { race && quitToMenu && quitToMenu(); SCENES.enter('menu'); FARM.frame(0.03); startRace(Object.assign(quickCfg(), { distance: 1200, field: 8, track: 'generic', allBots: true, seed: 7 })); await new Promise(r => setTimeout(r, 200)); renderer.render(scene, camera); const m = renderer.info; return [m.memory.geometries, m.memory.textures, m.programs.length]; })); }
  ok(mem[4][0] <= mem[2][0] + 12 && mem[4][1] <= mem[2][1] + 4 && mem[4][2] <= mem[2][2] + 4, `graphics memory settles: geometries / textures / programs ${mem.map(m => m.join('/')).join(' → ')}`);
  ok(errs.length === 0, 'no page or shader errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log(' ✗ stopped: ' + e.message.slice(0, 400)); process.exit(1); });
