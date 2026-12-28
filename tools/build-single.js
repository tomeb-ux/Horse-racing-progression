// Builds a single self-contained HTML file (dist/final-furlong-single.html) for offline / static hosting.
// Single-player works fully. Online races need the Node server: in this build the Multiplayer screen explains that,
// unless the page is opened with ?server=wss://your-host/ws pointing at a running Final Furlong server.
const fs = require('fs'), path = require('path');
const pub = path.join(__dirname, '..', 'public');
let html = fs.readFileSync(path.join(pub, 'index.html'), 'utf8');
const inline = (file) => '<script>\n' + fs.readFileSync(path.join(pub, file), 'utf8').replace(/<\/script/gi, '<\\/script') + '\n</script>';
const swap = (from, to) => { if (!html.includes(from)) throw new Error('build-single: missing ' + from); html = html.replace(from, () => to); };
swap(`<script>window.THREE || document.write('<script src="vendor/three.min.js"><\\/script>');</script>`, '<script>window.FF_STANDALONE = true;</script>');
// three.js r128 itself, embedded so the file opens without an internet connection (the same version index.html loads from the CDN)
swap('<script crossorigin="anonymous" src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>', inline('vendor/three.min.js'));
swap('<script src="render-core.js"></script>', inline('render-core.js'));
swap('<script src="sim.js"></script>', inline('sim.js'));
swap('<script src="season.js"></script>', inline('season.js'));
swap('<script src="calls.js"></script>', inline('calls.js'));
swap('<script src="commentary.js"></script>', inline('commentary.js'));
swap('<script src="voice-core.js"></script>', inline('voice-core.js'));
swap('<script src="voice.js"></script>', inline('voice.js'));
// the ElevenLabs commentary recordings travel inside the file (base64 MP3, ~7 MB) so the recorded voice works offline
{ const dir = path.join(pub, 'assets', 'audio', 'commentary'), man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')), data = {};
  for (const c of man.clips) data[c.file] = fs.readFileSync(path.join(dir, c.file)).toString('base64');
  swap('<script src="eleven.js"></script>', '<script>window.__FF_COMM_LIB = ' + JSON.stringify({ manifest: man, data }) + ';</script>\n' + inline('eleven.js')); }
swap('<script src="atmosphere.js"></script>', inline('atmosphere.js'));
for (const f of ['render-sky', 'render-post', 'render-fx', 'gfx-settings']) swap('<script src="' + f + '.js"></script>', inline(f + '.js'));
swap('<script src="gfx.js"></script>', inline('gfx.js'));
swap('<script src="mp.js"></script>', inline('mp.js'));
swap('<script src="landscape.js"></script>', inline('landscape.js'));
swap('<script src="venues.js"></script>', inline('venues.js'));
swap('<script src="weatherfx.js"></script>', inline('weatherfx.js'));
// recorded sound effects (~0.5 MB of MP3, base64)
{ const dir = path.join(pub, 'assets', 'audio', 'sfx'), data = {}; for (const f of fs.readdirSync(dir)) if (/\.mp3$/.test(f)) data[f.replace('.mp3', '')] = fs.readFileSync(path.join(dir, f)).toString('base64');
  swap('<script src="sfx.js"></script>', '<script>window.__FF_SFX = ' + JSON.stringify(data) + ';</script>\n' + inline('sfx.js')); }
swap('<script src="raceday.js"></script>', inline('raceday.js'));
swap('<script src="presentation.js"></script>', inline('presentation.js'));
swap('<script src="stable3d.js"></script>', inline('stable3d.js'));
swap('<script src="scenes.js"></script>', inline('scenes.js'));
swap('<script src="farm-world.js"></script>', inline('farm-world.js'));
swap('<script src="farm-rig.js"></script>', inline('farm-rig.js'));
swap('<script src="farm-build.js"></script>', inline('farm-build.js'));
swap('<script src="farm-trees.js"></script>', inline('farm-trees.js'));
swap('<script src="farm-ground.js"></script>', inline('farm-ground.js'));
swap('<script src="farm-people.js"></script>', inline('farm-people.js'));
swap('<script src="farm-house.js"></script>', inline('farm-house.js'));
swap('<script src="farm-ui.js"></script>', inline('farm-ui.js'));
swap('<script src="farm-trip.js"></script>', inline('farm-trip.js'));
for (const f of ['farm-nav', 'farm-care', 'farm-drive', 'farm-train', 'farm-day', 'farm-life', 'farm-idle', 'farm-ambient', 'farm-tasks', 'farm-hands', 'farm-loop', 'farm-wash', 'farm-work', 'farm-actors']) swap('<script src="' + f + '.js"></script>', inline(f + '.js'));
for (const f of ['raceday-grounds', 'raceday-journey', 'major']) swap('<script src="' + f + '.js"></script>', inline(f + '.js'));
swap('<script src="farm.js"></script>', inline('farm.js'));
swap('<script src="career-core.js"></script>', inline('career-core.js'));
swap('<script src="ambition.js"></script>', inline('ambition.js'));
swap('<script src="career.js"></script>', inline('career.js'));
swap('<script src="perf.js"></script>', inline('perf.js'));
const out = path.join(__dirname, '..', 'dist', 'final-furlong-single.html');
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, html);
console.log('wrote', path.relative(process.cwd(), out), (html.length / 1024).toFixed(0) + ' KB');
