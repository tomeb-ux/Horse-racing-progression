'use strict';
/* Recorded sound effects (crowd, barriers, hose, horse), played through the game's own audio context and master volume.
   In the single-file build the clips travel inside the page (window.__FF_SFX, base64 MP3); on the server they are fetched from assets/audio/sfx/.
   If a clip can't be loaded or decoded the game simply runs without it. */
const SFX = (() => {
  const NAMES = ["murmur", "roar", "cheer", "gates", "hose", "coat", "drip", "snort", "breath"], buf = {}, asked = {}, loops = {};
  let broken = false;
  const ctx = () => { try { return audio.ctx; } catch (e) { return null; } };
  const b64 = s => { const t = atob(s), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a.buffer; };
  function load(n) {
    const c = ctx(); if (!c || asked[n] || broken) return; asked[n] = true;
    const got = ab => new Promise((res, rej) => { const p = c.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(rej); }).then(b => { buf[n] = b; });
    try {
      if (window.__FF_SFX && window.__FF_SFX[n]) { got(b64(window.__FF_SFX[n])).then(() => { window.__FF_SFX[n] = null; }).catch(() => {}); return; }
      if (location.protocol === "file:") return;
      fetch("assets/audio/sfx/" + n + ".mp3").then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(got).catch(() => {});
    } catch (e) { broken = true; }
  }
  // a gapless loop: the last 0.5 s is cross-faded over the first 0.5 s, so an MP3's padding never clicks
  function loopBuf(n) {
    const c = ctx(), b = buf[n]; if (!b) return null; if (buf[n + "~"]) return buf[n + "~"];
    const sr = b.sampleRate, pad = Math.floor(sr * 0.03), N = b.length - 2 * pad, f = Math.floor(sr * 0.5), out = c.createBuffer(b.numberOfChannels, N - f, sr);
    for (let ch = 0; ch < b.numberOfChannels; ch++) { const s = b.getChannelData(ch), d = out.getChannelData(ch); for (let i = 0; i < N - f; i++) { if (i < f) { const k = i / f; d[i] = s[pad + i] * Math.sqrt(k) + s[pad + N - f + i] * Math.sqrt(1 - k); } else d[i] = s[pad + i]; } }
    buf[n + "~"] = out; return out;
  }
  // set the level of a loop (0 = off). Starts it when it is first heard and stops it when it has been silent for a while.
  function level(n, v, opt) {
    const c = ctx(); if (!c) return; let L = loops[n]; v = Math.max(0, v || 0);
    if (!L) { if (v < 0.002) return; load(n); const b = loopBuf(n); if (!b) return;
      const src = c.createBufferSource(); src.buffer = b; src.loop = true; const g = c.createGain(); g.gain.value = 0; src.connect(g).connect(audio.out); src.start(0, Math.random() * b.duration * 0.8); L = loops[n] = { src, g, quiet: 0, v: 0 }; }
    const now = c.currentTime; L.g.gain.setTargetAtTime(v, now, (opt && opt.tau) || 0.12); if (opt && opt.rate) L.src.playbackRate.setTargetAtTime(opt.rate, now, 0.1); L.v = v;
    if (v < 0.002) { if (!L.quiet) L.quiet = now; else if (now - L.quiet > 2.5) { try { L.src.stop(); L.src.disconnect(); L.g.disconnect(); } catch (e) {} delete loops[n]; } } else L.quiet = 0;
  }
  function play(n, v, opt) {
    const c = ctx(); if (!c) return false; load(n); const b = buf[n]; if (!b) return false; opt = opt || {};
    const src = c.createBufferSource(); src.buffer = b; src.playbackRate.value = opt.rate || 1; const g = c.createGain(); const g0 = v == null ? 1 : v; if (!opt.dur) g.gain.value = g0; src.connect(g).connect(audio.out); if (opt.dur) { const t0 = c.currentTime + (opt.delay || 0); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(g0, t0 + 0.02); g.gain.setValueAtTime(g0, t0 + opt.dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t0 + opt.dur); src.start(t0, opt.at || 0, opt.dur * (opt.rate || 1)); } else src.start(c.currentTime + (opt.delay || 0)); return true;
  }
  function stopAll() { for (const n in loops) { const L = loops[n]; try { L.src.stop(); L.src.disconnect(); L.g.disconnect(); } catch (e) {} delete loops[n]; } }
  return { NAMES, level, play, stopAll, prime(list) { (list || NAMES).forEach(load); }, has: n => !!buf[n], get active() { return Object.keys(loops); } };
})();
