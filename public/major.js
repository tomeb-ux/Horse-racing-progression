'use strict';
/* =====================================================================
   FINAL FURLONG — THE BIG RACE, BEFORE AND AFTER (major.js)
   • the build-up: from a fortnight out, the farm hears about a Group race, a Group 1 or a championship race one of its horses is entered in or aimed at
     (14, 7, 3 and 1 days to go, and the morning itself), with the state of the horse and what is still missing;
   • the field: the horses you would really meet (the same persistent rivals the race uses), and the conditions forecast for the day;
   • the homecoming: after a big win a banner hangs on the stable front for three days, and the staff are out to clap the horse home.
   Reads the career; the only thing it writes is which notice has been shown (C.amb.buzz). No reward is given here.
   ===================================================================== */
const MAJOR = (() => {
  const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]), the = n => /^the /i.test(n) ? n : "the " + n;
  const rate = d => { const v = Object.values(d.attrs || {}); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0; }, days = n => n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
  const lvl = m => typeof RACEDAY !== "undefined" ? RACEDAY.levelOf(m) : 1, metaBy = id => SEASON.BY_ID ? SEASON.BY_ID[id] : null;
  const ev = (C, eid) => ((C.cal && C.cal.events) || []).find(e => e.id === eid) || null;
  const fieldMemo = { k: "", v: [] };
  // the runners for one meeting, as the race itself will pick them
  function field(C, e) {
    if (!e) return []; const k = [e.id, C.day, C.optN | 0, C.season && C.season.cur].join("|"); if (fieldMemo.k === k) return fieldMemo.v; let v = [];
    try { v = e.kind === "round" ? SEASON.runners(C, e.round) : SEASON.optionalField(C, e.ref); } catch (err) { console.error(err); } fieldMemo.k = k; return fieldMemo.v = v || [];
  }
  const dangers = (C, e, n) => field(C, e).map(d => ({ name: d.name, rating: rate(d), def: d })).sort((a, b) => b.rating - a.rating).slice(0, n || 3);
  // the big race that matters most now: the booked one, else the nearest target
  function next(C) {
    const b = C.booking; if (b) { const e = ev(C, b.eid), m = e && (e.kind === "round" ? SEASON.roundDef(C.season, e.round) : metaBy(e.ref)); if (m && lvl(m) >= 3) return { e, m, hid: b.hid, days: Math.max(0, e.day - C.day), booked: true, level: lvl(m) }; }
    let best = null; for (const h of C.horses || []) { if (h.retired || !h.target) continue; const mt = AMBITION.meeting(C, h.target), m = metaBy(h.target); if (!mt || !m || lvl(m) < 3) continue; const d = mt.day - C.day; if (!best || d < best.days) best = { e: ev(C, mt.eid), m, hid: h.id, days: d, booked: false, level: lvl(m) }; }
    return best;
  }
  // what the target page and the farm panel show about the day itself
  function preview(C, eid) {
    const e = ev(C, eid); if (!e) return null; const f = field(C, e), f0 = e.forecast || {};
    return { n: f.length + 1, top: dangers(C, e, 4), cond: [CORE.TOD_LABEL[e.tod], CORE.WX_LABEL[f0.weather], f0.going ? f0.going + " going" : ""].filter(Boolean).join(" · ") };
  }
  function previewHtml(C, h, eid) {
    const p = preview(C, eid); if (!p || !p.top.length) return ""; const me = AMBITION.rate(h);
    return `<div class="sd-sec"><div class="car-sub">The likely field · ${p.n} runners</div>${p.top.map(x => `<div class="car-res"><span><b>${esc(x.name)}</b></span><span>Rating ${x.rating}${x.rating > me ? ` · ${x.rating - me} above ${esc(h.name)}` : x.rating < me ? ` · ${me - x.rating} below` : " · level"}</span></div>`).join("")}${p.cond ? `<div style="font-size:12.5px;color:var(--fg-dim);margin-top:5px">Forecast: ${esc(p.cond)}</div>` : ""}</div>`;
  }

  // ---------------------------------------------------------------- the farm
  let F = null, S = null, card = null, hideT = 0, chk = 0, seen = "", home = null;
  function show(kick, title, body, gold) {
    if (!F) return; if (!card) { card = document.createElement("div"); card.id = "farmBig"; card.style.cssText = "position:absolute;left:calc((100vw - 330px) / 2);top:clamp(108px,calc(108px + (1500px - 100vw)),150px);transform:translateX(-50%);width:max-content;max-width:min(520px,calc(100vw - 370px));pointer-events:none;text-align:center;padding:14px 22px 15px;border-radius:12px;background:rgba(14,24,20,.9);color:#f3f1ea;box-shadow:0 14px 40px rgba(0,0,0,.35);transition:opacity .5s;font:500 13.5px/1.45 var(--font-b,system-ui)"; F.hud.appendChild(card); }
    card.style.borderTop = `3px solid ${gold ? "#e8c35a" : "#9fd6ae"}`; card.innerHTML = `<div style="font-size:11px;letter-spacing:.2em;font-weight:800;color:${gold ? "#e8c35a" : "#9fd6ae"}">${esc(kick)}</div><div style="font:900 23px/1.15 var(--font-d,system-ui);margin:4px 0 5px">${esc(title)}</div><div style="color:#cfd8c9">${esc(body)}</div>`; card.hidden = false; card.style.opacity = "1"; hideT = 9;
  }
  const MARKS = [14, 7, 3, 1, 0];
  // the notice for today, if one is due (each is shown once: the race and the mark are remembered with the career)
  function notice(C) {
    const n = next(C); if (!n || !n.e || n.days > 14) return null; const mark = MARKS.filter(m => m >= n.days).pop(), key = n.e.id + ":" + C.season.n + ":" + n.hid + ":" + mark; if (C.amb && C.amb.buzz === key) return null;
    const h = C.horses.find(x => x.id === n.hid); if (!h) return null; const rd = AMBITION.road(C, h, n.m.id), top = dangers(C, n.e, 2).map(x => x.name), todo = rd && rd.steps.find(s => !s.ok && !s.soft && s.label !== "Entered"), fit = Math.round(h.fitness || 0);
    const kick = n.days === 0 ? "RACE DAY" : `${n.days} DAY${n.days === 1 ? "" : "S"} TO GO`, purse = CORE.purseLabel(n.m); let t;
    if (n.booked) t = n.days === 0 ? `${n.m.venue} is filling up. ${h.name} is entered, fitness ${fit}. ${top[0] ? top[0] + " is the one to beat." : ""}` : `${h.name} is entered at ${n.m.venue}${purse && purse !== "—" ? " for " + purse : ""}. ${top.length ? `Also expected: ${top.join(" and ")}. ` : ""}${fit >= 85 ? "Fit and on course." : n.days <= 3 ? "Fitness " + fit + ": keep the work light and feed well." : "Fitness " + fit + ": there is time to bring that up."}`;
    else if (!todo && n.e.kind !== "round" && CORE.nextOpenRoundDay(C) != null && n.e.day >= CORE.nextOpenRoundDay(C)) t = `${h.name} qualifies. Entries open once your next championship round has been run or skipped.`;
    else t = todo ? `${h.name} still needs: ${todo.label.toLowerCase()}. ${(rd.advice && rd.advice[0]) || ""}` : `${h.name} qualifies. Enter the race on the calendar.`;
    return { key, kick, title: (n.level >= 5 ? "★ " : "") + n.m.name, body: t, gold: n.level >= 4 };
  }
  // the last big win, if it is recent
  function lastWin(C) {
    let b = null; for (const h of C.horses || []) for (const e of (h.history || []).slice(-6)) { const m = metaBy(e.raceId); if (e.place === 1 && m && lvl(m) >= 3 && C.day - e.day >= 0 && C.day - e.day <= 3 && (!b || e.day > b.day)) b = { day: e.day, name: h.name, hid: h.id, race: e.name, prize: e.prize, level: lvl(m), silk: h.silk, silk2: h.silk2 }; } return b;
  }
  function banner(w) {
    const c = document.createElement("canvas"); c.width = 1024; c.height = 192; const g = c.getContext("2d"); g.fillStyle = "#f6f1e2"; g.fillRect(0, 0, 1024, 192); g.fillStyle = w.silk || "#1d3a2a"; g.fillRect(0, 0, 1024, 16); g.fillRect(0, 176, 1024, 16); g.fillRect(0, 0, 40, 192); g.fillRect(984, 0, 40, 192);
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#17352a"; g.font = "800 66px Archivo, Inter, Arial, sans-serif"; g.fillText("WELL DONE " + w.name.toUpperCase(), 512, 74, 900); g.font = "600 38px Archivo, Inter, Arial, sans-serif"; g.fillText("Winner of " + the(w.race), 512, 138, 900);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.86), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, side: THREE.DoubleSide })); return m;
  }
  const HANDS = [["#2f4a38", 2, "#6b4a2a", "#d9a582", 0], ["#7a2f3f", 1, "#2b1d12", "#a9714b", 1], ["#2c5aa0", 3, "#b98a4a", "#e6b896", 0]];
  function dressHome(w, here) {
    undress(); const sc = F.scene, B = banner(w), at = MAJOR.at; B.position.set(at[0], at[1], at[2]); sc.add(B); home = { key: w.hid + w.day, B, sc, folk: [], t: 0 };
    if (!here) return; const L = FARMWORLD.L, x0 = L.float.x, z0 = L.float.z;
    HANDS.forEach((q, i) => { const f = FARMPEOPLE.make({ look: { head: i % 2, hair: q[1], hairCol: q[2], skin: q[3], build: q[4] }, outfit: "stable", colours: { shirt: q[0], trousers: "#2a3245", boots: "#33251a" } }); const p = MAJOR.folkAt ? MAJOR.folkAt(i, x0, z0) : [F.P.x + Math.sin(F.P.face + (i - 1) * 0.42) * 5, F.P.z - Math.cos(F.P.face + (i - 1) * 0.42) * 5]; f.root.position.set(p[0], F.heightAt(p[0], p[1]), p[1]); f.root.rotation.y = Math.atan2(F.P.x - p[0], F.P.z - p[1]); sc.add(f.root); home.folk.push(f); });
  }
  function undress() { if (!home) return; home.sc.remove(home.B); home.B.material.map.dispose(); home.B.material.dispose(); home.B.geometry.dispose(); for (const f of home.folk) { home.sc.remove(f.root); FARMPEOPLE.dispose(f); } home = null; }
  // clapping: the forearms up in front of the chest, the hands meeting about three times a second
  function clap(f, i, dt, t) {
    FARMPEOPLE.pose(f, dt, 0, 0); const P = f.parts, k = 0.5 + 0.5 * Math.sin(t * (17 + i * 1.7) + i * 2), up = 0.5 + 0.5 * Math.sin(t * 1.1 + i * 1.9);
    P.armR.sh.rotation.set(-0.62 - 0.12 * up, -0.35 - 0.16 * (1 - k), 0.05); P.armL.sh.rotation.set(-0.62 - 0.12 * up, 0.35 + 0.16 * (1 - k), -0.05); P.armR.el.rotation.set(-1.35, 0, 0.42 - 0.3 * k); P.armL.el.rotation.set(-1.35, 0, -0.42 + 0.3 * k); P.headG.rotation.x -= 0.03 * up;
  }
  function enter(ctx) { F = ctx; seen = ""; chk = 0.6; try { const w = lastWin(CAREER.data); if (w) { const fresh = CAREER.data.day - w.day <= 1 && greeted !== w.hid + ":" + w.day; dressHome(w, fresh); if (fresh) { greeted = w.hid + ":" + w.day; S = w; } } else undress(); } catch (e) { console.error(e); } }
  let greeted = "";
  function leave() { undress(); if (card) { card.remove(); card = null; } F = null; S = null; }
  function frame(dt) {
    if (!F) return; if (home) { home.t += dt; if (home.folk.length) { const near = home.t < 40; home.folk.forEach((f, i) => { if (home.t < 14) clap(f, i, dt, home.t); else FARMPEOPLE.pose(f, dt, 0, 0); }); if (!near) { for (const f of home.folk) { home.sc.remove(f.root); FARMPEOPLE.dispose(f); } home.folk = []; } } }
    const hid = F.uiHidden(); if (card && !card.hidden) { if (hid) card.style.visibility = "hidden"; else { card.style.visibility = ""; hideT -= dt; if (hideT < 0.6) card.style.opacity = "0"; if (hideT <= 0) card.hidden = true; } }
    chk -= dt; if (chk > 0 || hid) return; chk = 0.8; const C = CAREER.data; if (!C || !C.amb) return;
    if (S) { const w = S; S = null; show("WELCOME HOME", `${w.name}, winner of ${the(w.race)}`, `The whole stable has turned out.${w.prize ? " Prize money: $" + Math.round(w.prize).toLocaleString("en-AU") + "." : ""} The trophy is in the cabinet in the farmhouse.`, true); try { SFX.play("cheer", 0.1); } catch (e) {} return; }
    if (card && !card.hidden) return; const k = C.day + "|" + (C.booking ? C.booking.eid : "") + "|" + (C.horses || []).map(h => h.target || "").join(); if (k === seen) return; seen = k;
    if (home && C.day - (+home.key.replace(/^.*?(\d+)$/, "$1")) > 3) undress();
    try { const n = notice(C); if (n) { C.amb.buzz = n.key; CAREER.care.save(); show(n.kick, n.title, n.body, n.gold); } } catch (e) { console.error(e); }
  }
  return { field, dangers, next, preview, previewHtml, notice, lastWin, enter, leave, frame, at: [0, 2.5, -18.7], folkAt: null, get home() { return home; } };
})();
