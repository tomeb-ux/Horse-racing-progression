'use strict';
/* Race day: how big the occasion is, how the crowd sounds, and what decided your race.
   • level(cfg)   1 an ordinary meeting · 2 a listed / provincial feature · 3 Group 2–3 · 4 Group 1 · 5 The Everest and the Melbourne Cup.
                  Read from the race's real grade; used for the crowd's size and voice, the introduction and the winner's presentation.
   • sound(dt)    the recorded crowd (murmur, roar, cheer), following the race: distance from home, how close the finish is, the stands going by.
   • review(r)    what cost you ground and what to try next time, worked out from the ride that was just recorded.
   Presentation only: nothing here touches the race, its times or a career. */
const RACEDAY = (() => {
  const NAMES = ["", "Race meeting", "Feature race", "Group race", "Group 1", "Championship race"];
  function levelOf(m) {
    if (!m) return 0; const g = String(m.grade || "");
    if (m.crown) return 5;
    if (/group 1/i.test(g) || (m.major && (!g || (m.tier || 0) >= 3))) return 4;
    if (m.major || /group [23]/i.test(g)) return 3;
    if (/listed|feature|final/i.test(g) || (m.tier || 0) >= 2) return 2;
    return 1;
  }
  const level = cfg => cfg && cfg.career ? levelOf(cfg.career) : cfg && (cfg.track === "randwick" || cfg.track === "flemington") ? 2 : 1;
  // the share of the seats and lawn that is filled
  const CROWD = { flag: [0.5, 0.44, 0.54, 0.7, 0.88, 1], country: [0.35, 0.32, 0.46, 0.62, 0.8, 0.85], generic: [1, 0.55, 0.72, 0.86, 1, 1] };
  function crowdShare(cfg, kind) { return CROWD[kind][cfg && cfg.career ? levelOf(cfg.career) : 0]; }
  const brand = m => { const n = String((m && m.name) || ""); return /melbourne cup/i.test(n) ? { col: "#f0c659", col2: "#1d2a55", petals: [0xf6c445, 0xffe08a, 0xffffff] } : /everest/i.test(n) ? { col: "#dfe9f2", col2: "#123a5c", petals: [0xdfe9f2, 0x8fc4ea, 0xffffff] } : { col: levelOf(m) >= 4 ? "#e8c35a" : "#9fd6ae", col2: "#0f3b2a", petals: [0xe8c35a, 0x9fd6ae, 0xffffff] }; };

  /* ---------- the crowd's voice ---------- */
  const MUR = [0.12, 0.13, 0.18, 0.24, 0.31, 0.38], ROAR = [0.2, 0.17, 0.25, 0.34, 0.46, 0.6], C = { t: 0, race: null, cheered: false, fin: 0, near: 0, exc: 0 };
  const ss = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  // what the stands react to while the race is on: the gates opening, the field going by, the lead changing hands in the straight, you taking it up. pulse 0…1 fades in about two seconds
  const X = { race: null, t: 0, pulse: 0, near: 0, lead: null, go: false, shout: 0 }, react = () => {
    const R = race; if (!R) return X; if (R !== X.race) Object.assign(X, { race: R, t: R.t || 0, pulse: 0, near: 0, lead: null, go: false, shout: 0 });
    const now = R.t || 0, d = Math.max(0, Math.min(0.2, now - X.t)); X.t = now; X.pulse *= Math.exp(-d / 1.5); if (R.state !== "running") return X;
    const L = R.order && R.order[0]; if (!L) return X; const hit = v => { if (v > X.pulse) X.pulse = v; if (v >= 0.6) X.shout = v; };
    if (!X.go) { X.go = true; hit(0.8); X.lead = L; } const lap = (R.trk && R.trk.lap) || 1e9, lr = R.dist - L.progress, tp = ((lr % lap) + lap) % lap, q = Math.min(tp, lap - tp); X.near = Math.max(0, 1 - q / 260);
    if (L !== X.lead) { if (lr < 620) hit(L === R.player ? 1 : lr < 320 ? 0.8 : 0.55); X.lead = L; } return X;
  };
  function sound(dt) {
    C.t -= dt; if (C.t > 0) return; const step = 0.09 - C.t; C.t = 0.09;
    if (typeof SFX === "undefined") return; let on = false; try { on = audio.on; } catch (e) {} if (!on) return;
    let m = 0, r = 0; const st = ui.state, mode = typeof PRESENT !== "undefined" ? PRESENT.mode : null;
    if (race !== C.race) { C.race = race; C.cheered = false; C.fin = 0; C.exc = 0; }
    if (race && !document.hidden && (st === "racing" || st === "replay" || st === "parade" || st === "celebrate" || st === "results")) {
      const L = level(race.cfg), M = MUR[L], R = ROAR[L], p = race.player, trk = race.trk, lap = trk.lap || 1e9;
      if (mode === "celebrate") { m = M * 0.9; r = R * (PRESENT.lap ? 0.8 : 0.35); }
      else if (mode) { m = M * 0.85; r = PRESENT.greet ? R * 0.3 : 0; }
      else if (st === "replay") { m = M * 0.5; const t = typeof RP !== "undefined" && RP.on ? Math.abs(RP.t - p.finishTime) : 9; r = R * 0.45 * ss(1 - t / 3); }
      else if (st === "results") m = M * 0.3;
      else if (race.state !== "running" && race.state !== "done") m = race.state === "count" ? M * 0.5 : M;                 // a hush as the starter calls them in
      else {
        const lead = race.order[0] || p, two = race.order[1], rem = race.dist - p.progress, lr = race.dist - lead.progress;
        const toPost = ((rem % lap) + lap) % lap, d = Math.min(toPost, lap - toPost), near = ss(1 - d / 330); C.near = near;     // how close the stands are, on any lap
        const close = two && lr > 0 ? ss(1 - (lead.progress - two.progress) / 5) : 0, mine = lead === p || (p.rank <= 3 && rem < 250) ? 1 : 0;
        const want = race.finishOrder.length ? 1 : ss(1 - lr / 620) * (0.62 + 0.24 * close + 0.14 * mine); C.exc += (want - C.exc) * Math.min(1, step * 2.2);
        if (race.finishOrder.length) { C.fin += step; if (!C.cheered) { C.cheered = true; SFX.play("cheer", (race.finishOrder[0] === p ? 1 : 0.72) * (0.3 + 0.12 * L)); } }
        const fade = race.finishOrder.length ? Math.exp(-C.fin / 5) : 1;
        m = M * (0.18 + 0.82 * near) + (race.finishOrder.length ? M * 0.4 : 0);
        if (X.shout && !race.finishOrder.length) { if (L >= 2) SFX.play("cheer", X.shout * (0.05 + 0.035 * L), { dur: 2.4 }); X.shout = 0; } r = R * 0.35 * X.pulse;
        r += R * (C.exc * fade * (0.35 + 0.65 * Math.max(near, rem < 330 ? 1 : 0)) + (rem > 700 ? near * 0.4 : 0));                // the first time past the post in a staying race gets a cheer of its own
      }
      const duck = audio.duck == null ? 1 : audio.duck; m *= duck; r *= 0.35 + 0.65 * duck;
    }
    SFX.level("murmur", m, { tau: 0.5 }); SFX.level("roar", r, { tau: 0.35 });
  }

  /* ---------- the review ---------- */
  const len = m => { const l = m / HORSE_LEN; return l < 0.75 ? "about half a length" : l < 1.4 ? "about a length" : "about " + Math.round(l) + " lengths"; };
  function review(r) {
    const p = r.player, st = p.stat, tl = r.tel, k = tl.t.length, pi = r.horses.indexOf(p), w = r.finishOrder[0], place = r.finishOrder.indexOf(p) + 1, out = { cost: [], good: [], next: "" };
    if (!w || !place || pi < 0 || k < 4) return out;
    const beatenM = place === 1 ? 0 : (p.finishTime - w.finishTime) * (st.finishV || 16), kick = p.kickMetres ? p.kickMetres() : 400, cost = [];
    // the start: how far behind the middle of the field six seconds in
    const at = t => { let i = 0; while (i < k - 1 && tl.t[i] < t) i++; return i; }, i6 = at((tl.t[0] || 0) + 6), pr = r.horses.map((h, i) => tl.prog[i][i6]).sort((a, b) => a - b), mid = pr[pr.length >> 1] || 0, back = mid - tl.prog[pi][i6];
    if ((p.startCat === "SLOW" || p.startCat === "MISSED") && back > 1) cost.push({ m: back, t: `The start: ${len(back)} behind the middle of the field after six seconds`, n: "Hold the marker in the green as the last horses load, and push with the first strides." });
    if (p.groundLost > 3) cost.push({ m: p.groundLost, t: `Wide on the bends: ${Math.round(p.groundLost)} m further than the rail (${len(p.groundLost)})`, n: "Slot in one or two off the rail before the bend, and make your run once the track straightens." });
    if (st.blockedT > 3) cost.push({ m: st.blockedT * 0.9, t: `Behind a wall of horses for ${Math.round(st.blockedT)} s`, n: "Look for daylight about 600 m out, before the field quickens and the gaps close." });
    const S4 = st.s400 != null ? st.s400 : null, last = st.t400 != null ? p.finishTime - st.t400 : null, best = Math.min(...r.finishOrder.map(h => h.stat.t400 != null ? h.finishTime - h.stat.t400 : 99));
    const slow = last != null && best < 90 ? (last - best) * 15 : 0;
    if (S4 != null && S4 < 24 && slow > 4) cost.push({ m: slow, t: `Little left for the straight: ${Math.round(S4)}% energy at the 400 m, and the last 400 m was ${(last - best).toFixed(1)} s slower than the race's best`, n: "Follow the pace marker on the effort bar through the middle of the race; it saves enough for the finish." });
    else if (p.S > 22 && place > 1) cost.push({ m: (p.S - 12) * 0.32, t: `${Math.round(p.S)}% energy unspent at the post`, n: `This horse can carry a finishing run from about ${Math.round(kick / 50) * 50} m out. Ask a little earlier.` });
    const taps = st.goodTaps + st.okTaps + st.badTaps;
    if (taps < 4 || st.maxStreak <= 2) cost.push({ m: 3.2, t: taps < 4 ? "The final drive: hardly any pushes on the beat" : `The final drive: ${st.badTaps} of ${taps} pushes off the beat`, n: "In the drive, push as the marker crosses the green, once per stride. Rhythm beats speed." });
    if (st.keenT > 12) cost.push({ m: Math.min(6, st.keenT * 0.16), t: `Pulling against you for ${Math.round(st.keenT)} s`, n: "Settle early (E) and tuck in behind another horse; a keen horse relaxes with cover." });
    const inc = p.incidents.filter(x => /stumble|heavy|heels/.test(x.type)).length; if (inc) cost.push({ m: 2 + 2 * inc, t: inc === 1 ? "A stumble or bump that broke the stride" : inc + " bumps or stumbles that broke the stride", n: "Leave a length to the horse in front, and steer smoothly through the bends." });
    if (st.lungeQ != null && st.lungeQ < 0.45 && place > 1 && beatenM < 2.5) cost.push({ m: 0.7, t: "The lunge came at the wrong moment", n: "Save the lunge for the last few metres. Too early and the head is coming back up at the line." });
    cost.sort((a, b) => b.m - a.m); out.cost = cost.slice(0, 3); if (cost.length) out.next = cost[0].n;
    if (place > 1 && cost.length && beatenM < 12 && cost[0].m > beatenM) out.close = `You were beaten ${finishGap(w, p).text}: the first of these was worth more than that.`;
    if (p.startCat === "PERFECT" || p.startCat === "GOOD") out.good.push("clean start"); if (p.groundLost < 3 && r.dist >= 1200) out.good.push("saved ground"); if (st.settledT > 12) out.good.push("settled well"); if (st.maxStreak >= 5) out.good.push("strong rhythm in the drive"); if (S4 != null && S4 >= 30 && p.S < 16) out.good.push("energy well judged"); if (!inc) out.good.push("no trouble");
    if (!out.next) out.next = place === 1 ? "Keep this plan for this horse and distance." : "A clean ride. A fitter horse, or a race one grade lower, is the next step.";
    return out;
  }
  function reviewHtml(r) {
    let v; try { v = review(r); } catch (e) { console.error(e); return ""; } if (!v.cost.length && !v.good.length) return "";
    const won = r.finishOrder[0] === r.player;
    return `<div class="rv">${v.cost.length ? `<div class="rv-h">${won ? "Where there was more to find" : "What cost you"}</div><ol>${v.cost.map(c => `<li>${c.t}</li>`).join("")}</ol>` : ""}${v.close ? `<div class="rv-c">${v.close}</div>` : ""}${v.good.length ? `<div class="rv-g">✓ ${v.good.join(" · ")}</div>` : ""}<div class="rv-n"><b>Next time</b> ${v.next}</div></div>`;
  }
  return { react, levelOf, level, NAMES, crowdShare, brand, sound, review, reviewHtml, state: C };
})();
