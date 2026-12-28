// Phase 27: what to do on the farm. A banner across the top of the screen says what the next task is (and how many of today's jobs are done), the guide line points to where it is,
// and a RACE BOARD stands beside the stables: E there books a race (the calendar) or, with a race booked, starts the trip to the races.
// The tasks themselves are derived from the career (CORE.farmTasks: feed, groom, spend training points, tack up, wash after work, book a race, rest); nothing here changes the career.
const FARMTASKS = (() => {
  let F = null, el = null, board = null, list = null, lastKey = "", acc = 0, spot = null, boardKey = "";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const has = () => { try { return !!(CAREER && CAREER.data && CAREER.data.horses && CAREER.data.horses.length); } catch (e) { return false; } };

  // ---------------------------------------------------------------- the list
  function compute() {
    if (!has()) return null;
    const ctx = { points: hid => { try { return CAREER.training.points(hid); } catch (e) { return 0; } }, canSpend: hid => { try { const v = CAREER.training.view(hid); return !!(v && v.rows.some(r => r.can)); } catch (e) { return false; } },
      worked: hid => { try { const l = FARMWORK.lastFor(hid); return !!l; } catch (e) { return false; } } };
    let r; try { r = CORE.farmTasks(CAREER.data, ctx); } catch (e) { console.error(e); return null; }
    // an optional job that is only on while the hay truck is here
    try { if (FARMAMBIENT.truck && FARMAMBIENT.truck.state === "parked") r.pending.splice(Math.min(r.pending.length, 1), 0, { id: "hay", kind: "hay", label: "Give the driver a hand unloading the hay truck (optional)", done: false, optional: true }); } catch (e) {}
    return arrange(r);
  }
  // the day is about ONE horse: the booked one, else the active one. Its jobs come first, then the race to book; the other horses' feeding and grooming is routine care,
  // done by hand or handed to the stable hands in one go. The work itself (and its reward) is the same either way.
  function focusId() { const C = CAREER.data, b = C.booking; if (b && C.horses.some(h => h.id === b.hid)) return b.hid; const h = C.horses[C.active | 0] || C.horses[0]; return h ? h.id : null; }
  function arrange(r) {
    const f = focusId(), rank = t => t.optional ? 9 : t.kind === "race" ? 0 : t.kind === "rest" ? 8 : t.hid === f ? 1 : t.kind === "book" ? 5 : t.kind === "prepare" ? 1 : t.kind === "feed" || t.kind === "groom" || t.kind === "wash" ? 6 : 4;
    r.focus = f; for (const t of r.tasks) t.routine = !!t.hid && t.hid !== f && (t.kind === "feed" || t.kind === "groom" || t.kind === "wash");
    r.pending = r.pending.map((t, i) => [t, rank(t), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]); r.next = r.pending[0] || null; r.routine = r.pending.filter(t => t.routine); return r;
  }
  const stallFront = hid => { const g = F.horses.find(h => h.userData.hid === hid); if (!g || g.userData.stallI == null) return null; const s = F.world.stalls[g.userData.stallI]; return { x: s.x + 0.72, z: -21.5, i: g.userData.stallI, s }; };
  // where a task is (for the guide line)
  function whereOf(t) {
    if (!t) return null;
    try {
      if (t.kind === "feed" || t.kind === "groom" || t.kind === "prepare") return stallFront(t.hid);
      if (t.kind === "train") { const f = stallFront(t.hid); return f ? { x: f.s.x - 1.5, z: -21.3 } : null; }
      const led = t.hid && FARMCARE.ledHid() === t.hid;                                        // a job away from the box starts at the box: the horse has to be led out first
      if (t.kind === "wash") return led || !picked ? { x: -11.2, z: -19.2 } : stallFront(t.hid);
      if (t.kind === "drill") return led || !picked ? { x: -6.6, z: 20.2 } : stallFront(t.hid);
      if (t.kind === "book" || t.kind === "race") return spot ? { x: spot.x, z: spot.z + 1.8 } : null;
      if (t.kind === "rest") { const v = FARMWORLD.L.house; return { x: v.x1 + 1.6, z: (v.z0 + v.z1) / 2 }; }
      if (t.kind === "hay" && FARMAMBIENT.truck) { const g = FARMAMBIENT.truck.g.position; return { x: g.x + 4, z: g.z }; }
    } catch (e) {}
    return null;
  }

  // ---------------------------------------------------------------- the daily panel (O folds it away, H hands the routine care to the stable hands, N ends the day)
  let open = true, armT = 0, raceKey = "", raceInfo = null, picked = null, others = false;
  // the task you are on: the one you chose from the list while it is still to do, otherwise the suggested next one
  const current = () => { if (!list) return null; const t = picked && list.pending.find(x => x.id === picked); if (picked && !t) picked = null; return t || list.next; };
  function pick(id) { if (!list) return false; const t = list.pending.find(x => x.id === id); if (!t) return false; picked = picked === id ? null : id; lastKey = ""; try { audio.tapGood(0.2, 0); } catch (e) {} render(); return true; }
  // what has to happen first, and where the job is done: said in words next to the chosen task
  function how(t) {
    if (!t) return ""; const s = t.hid && stallFront(t.hid), box = s ? "box " + (s.i + 1) : "its box", led = (() => { try { return FARMCARE.ledHid() === t.hid; } catch (e) { return false; } })(), n = t.name || "the horse";
    if (t.kind === "feed") return `At ${box}: press E, then Feed.`; if (t.kind === "groom") return `At ${box}: press E, then Groom.`; if (t.kind === "prepare") return `At ${box}: press E, then Tack up.`;
    if (t.kind === "train") return `The training board beside ${box}: press E.`; if (t.kind === "book") return "The race board by the stables: press E."; if (t.kind === "race") return "Tack up, lead out, load the float and drive; or leave from the race board.";
    if (t.kind === "wash") return led ? "Walk to the wash bay and press E." : `First lead ${n} out of ${box}, then walk to the wash bay.`;
    if (t.kind === "drill") return led ? "Walk to the oval gate and press E." : `First tack up and lead ${n} out of ${box}, then go to the oval.`;
    if (t.kind === "rest") return "At the farmhouse door, or press N here."; if (t.kind === "hay") return "At the truck: press E."; return "";
  }
  const CSS = `#farmTask{position:absolute;right:max(14px,env(safe-area-inset-right,0px));top:max(14px,env(safe-area-inset-top,0px));width:min(312px,calc(100vw - 28px));max-height:calc(100vh - 150px);overflow:hidden;background:rgba(9,14,11,.84);border:1px solid #33443a;border-top:3px solid #e8c35a;border-radius:12px;padding:10px 14px 11px;color:#f2efe6;font-family:var(--font-b,system-ui);font-size:12.5px;line-height:1.4;box-sizing:border-box}
    #farmTask .h{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font:800 10.5px var(--font-d,system-ui);letter-spacing:.13em;color:#e8c35a;white-space:nowrap}#farmTask .h small{font:600 10.5px var(--font-b,system-ui);letter-spacing:.02em;color:#9fac9f}
    #farmTask .now{font:800 16px/1.25 var(--font-d,system-ui);margin:3px 0 1px}#farmTask .dim{color:#a9b4a9;font-size:11.5px}
    #farmTask .s{border-top:1px solid rgba(255,255,255,.09);margin-top:8px;padding-top:7px}
    #farmTask .st{display:flex;gap:10px;margin-top:3px}#farmTask .st span{flex:1;color:#a9b4a9;font-size:10.5px}#farmTask .st b{float:right;color:#f2efe6}#farmTask .bar{height:4px;border-radius:3px;background:rgba(255,255,255,.13);margin-top:2px;overflow:hidden}#farmTask .bar i{display:block;height:100%;border-radius:3px}
    #farmTask .t{display:flex;gap:7px;margin:1px 0}#farmTask .t i{font-style:normal;width:12px;color:#e8c35a}#farmTask .t.d{color:#83917f}#farmTask .t.d i{color:#6fc58a}#farmTask .t.o{color:#a9b4a9}
    #farmTask button{pointer-events:auto;cursor:pointer;display:flex;justify-content:space-between;align-items:center;width:100%;margin-top:6px;padding:7px 11px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#f2efe6;font:700 12px var(--font-b,system-ui);text-align:left}#farmTask button.go{border-color:#e8c35a;background:linear-gradient(90deg,#e8c35a,#d9a93a);color:#1a1405;font-weight:800}#farmTask kbd{opacity:.75;font:700 11px var(--font-b,system-ui)}
    #farmTask button.t{margin:1px -6px;width:calc(100% + 12px);padding:3px 6px;border:1px solid transparent;background:none;font-weight:500;font-size:12.5px;justify-content:flex-start;border-radius:7px}#farmTask button.t:hover{background:rgba(255,255,255,.07)}#farmTask button.t.on{background:rgba(232,195,90,.15);border-color:rgba(232,195,90,.6);font-weight:700}#farmTask button.t kbd{margin-left:auto;opacity:.45;font-size:10px}
    #farmTask{display:flex;flex-direction:column;max-height:calc(100vh - 96px)!important}#farmTask[hidden]{display:none}#farmTask .bd{overflow-y:auto;pointer-events:auto;min-height:0;scrollbar-width:thin;scrollbar-color:#4a5a4f transparent;margin-right:-6px;padding-right:6px}#farmTask .ft{flex:none;border-top:1px solid rgba(255,255,255,.12);margin-top:8px}
    #farmTask .how{color:#d9cfa8;font-size:11.5px;margin:2px 0 0}#farmTask .q{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}#farmTask .q button{margin-top:7px;padding:6px 2px;justify-content:center;font-size:11px;text-align:center}
    #farmTask .pz{color:#e8c35a;font-weight:700}@media (max-width:720px){#farmTask{top:auto;bottom:84px}}@media (max-height:640px){#farmTask{overflow:auto;pointer-events:auto;max-height:calc(100vh - 110px)}#farmTask .opt{display:none}}`;
  function ensureBanner() {
    if (el) return; if (!document.getElementById("farmTaskCss")) { const s = document.createElement("style"); s.id = "farmTaskCss"; s.textContent = CSS; document.head.appendChild(s); }
    el = document.createElement("div"); el.id = "farmTask"; el.hidden = true; try { open = localStorage.getItem("ff_dayPanel") !== "0"; } catch (e) {} F.hud.appendChild(el);
    el.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; b.blur(); if (b.dataset.t) pick(b.dataset.t); else act(b.dataset.a); });
  }
  // the next race: the booked one, else the next one on the calendar (all from the career)
  function nextRace() {
    const C = CAREER.data, k = C.day + "|" + (C.booking ? C.booking.eid : ""); if (k === raceKey) return raceInfo; raceKey = k; raceInfo = null;
    try { const cd = CAREER.calendarData(0), bk = C.booking, e = bk ? cd.list.find(x => x.eid === bk.eid) || null : cd.list.find(x => x.open && x.kind === "round") || cd.list.find(x => x.open) || null;
      if (e) raceInfo = { name: e.name, venue: e.venue, dist: e.dist, prize: e.prize, date: e.dateShort, days: Math.max(0, e.day - C.day), booked: !!bk, going: e.going, level: typeof RACEDAY !== "undefined" ? RACEDAY.levelOf(e.meta) : 1 }; if (raceInfo && raceInfo.level >= 3) { const p = MAJOR.preview(C, e.eid); if (p) { raceInfo.top = p.top.slice(0, 2).map(x => x.name); raceInfo.cond = p.cond; } }
      else if (bk) raceInfo = { name: bk.name, venue: bk.venue, dist: 0, prize: "", date: CORE.fmtDate(bk.day, { short: true }), days: Math.max(0, bk.day - C.day), booked: true, level: 1 }; } catch (e) { console.error(e); }
    return raceInfo;
  }
  // one line of advice before a race, from the horse's real state and the days that are left
  function prepTip(h, st, R) {
    if (!R || !R.booked || !h) return ""; const d = R.days, fit = h.fitness, sore = (() => { try { return CORE.devRec(CAREER.data, h).sore > 0; } catch (e) { return false; } })();
    if (sore) return "Sore from hard work: rest until race day."; if (d === 0) return fit >= 80 ? "Fit and ready. Good luck." : "A little short of fitness. Ride for the finish, not the lead.";
    if (fit < 65) return d >= 3 ? "Rest and feed well; no drills until fitness is above 70." : "Short of fitness. Feed, groom and rest."; if (d <= 2) return "Keep it light now: feed, groom, a wash. No hard work.";
    if (R.dist >= 2000) return "An endurance or settling drill suits this distance."; if (R.dist <= 1200) return "Gate practice or a sprint drill suits this distance."; return "One good drill, then ease off two days out.";
  }
  const bar = (n, v, c) => `<span>${n}<b>${Math.round(v)}</b><div class="bar"><i style="width:${Math.max(3, Math.min(100, v))}%;background:${c || (v >= 75 ? "#5fc97e" : v >= 55 ? "#e8c35a" : "#e07a4a")}"></i></div></span>`;
  function render() {
    if (!el || !list) return; const n = current(), C = CAREER.data, h = C.horses.find(x => x.id === list.focus), st = h ? (() => { try { return CAREER.care.status(h.id); } catch (e) { return null; } })() : null, R = nextRace();
    const hw = how(n), dl = R && R.booked ? R.days : 0, key = JSON.stringify([open, picked, others, hw, armT > 0, C.day, n && n.id, n && n.label, list.done, list.total, list.pending.map(t => t.id), h && [h.id, h.fitness | 0, h.composure | 0], st && st.readiness | 0, R]); if (key === lastKey) return; lastKey = key;
    const mine = list.tasks.filter(t => !t.optional && !t.routine && t.kind !== "rest"), rout = list.tasks.filter(t => t.routine), rDone = rout.filter(t => t.done).length, after = list.pending.filter(t => t !== n && !t.optional), raceDay = !!(R && R.booked && R.days === 0), req = list.pending.filter(t => !t.optional && t.kind !== "rest");
    rows = []; const row = t => { if (t.done) return `<div class="t d"><i>✓</i><span>${esc(t.label)}</span></div>`; rows.push(t.id); return `<button class="t${n && t.id === n.id ? " on" : ""}${t.optional ? " o" : ""}" data-t="${esc(t.id)}"><i>${t.optional ? "+" : n && t.id === n.id ? "▸" : "○"}</i><span>${esc(t.label)}</span>${rows.length < 10 ? `<kbd>${rows.length}</kbd>` : ""}</button>`; };
    let s = `<div class="h"><span>${n && n.kind !== "rest" ? `${picked ? "YOUR TASK" : "NEXT TASK"} · ${list.done} OF ${list.total} DONE TODAY` : "TODAY'S WORK IS DONE"}</span><small>${open ? "O hide" : "O show"}</small></div><div class="now">${esc(n ? (n.kind === "rest" ? "End the day when you like" : n.label) : "Nothing left to do today")}</div>${hw && n.kind !== "rest" ? `<div class="how">${esc(hw)}</div>` : ""}`;
    if (!open) { if (after.length) s += `<div class="dim">Then: ${after.slice(0, 2).map(t => esc(t.label)).join(" · ")}</div>`; el.innerHTML = s; return; }
    s += `<div class="bd">`; if (h) s += `<div class="s"><div style="display:flex;justify-content:space-between"><b>${esc(h.name)}</b><span class="dim">${h.fitness >= 85 ? "Fit" : h.fitness >= 70 ? "Fresh" : h.fitness >= 50 ? "Tired" : "Needs a spell"}</span></div><div class="st">${bar("Fitness", h.fitness || 0)}${bar("Composure", h.composure || 0)}${st && st.readiness != null ? bar("Readiness", st.readiness) : ""}</div></div>`;
    if (mine.length) s += `<div class="s">${mine.slice(0, 8).map(row).join("")}</div>`;
    if (rout.length) s += `<div class="s"><button class="t${rDone === rout.length ? " d" : ""}" data-a="others"><i>${rDone === rout.length ? "✓" : others ? "▾" : "▹"}</i><span>Other horses: feeding, grooming, washing · ${rDone} of ${rout.length}</span></button>${others ? rout.filter(t => !t.done).map(row).join("") : ""}${list.routine.length ? `<button data-a="hand"><span>Leave it to the stable hands</span><kbd>H</kbd></button>` : ""}</div>`;
    const opts = list.pending.filter(t => t.optional && (t.hid === list.focus || t.kind === "hay")); if (opts.length) s += `<div class="opt" style="margin-top:4px">${opts.map(row).join("")}</div>`;
    const left = list.pending.filter(t => t.kind === "feed" || t.kind === "groom" || t.kind === "wash" || t.kind === "prepare"); if (left.length > list.routine.length) s += `<button data-a="rest"><span>Have the staff do the rest of the care</span><kbd>J</kbd></button>`;
    { const A = ambitionLine(); if (A) s += `<div class="s"><div class="h" style="color:#9fd6ae"><span>WHAT YOU ARE WORKING TOWARDS</span></div><div style="margin-top:2px">${esc(A)}</div></div>`; }
    if (R) s += `<div class="s"><div class="h" style="${R.level >= 5 ? "" : "color:#9fd6ae"}"><span>${R.booked ? "YOUR NEXT RACE" : "COMING UP"}</span><small>${R.days === 0 ? "today" : R.days === 1 ? "tomorrow" : "in " + R.days + " days"}</small></div><div style="font-weight:800;margin-top:2px">${R.level >= 5 ? "★ " : ""}${esc(R.name)}</div><div class="dim">${esc([R.venue, R.dist ? R.dist.toLocaleString("en-AU") + " m" : "", R.date].filter(Boolean).join(" · "))}</div>${R.prize ? `<div class="pz">${esc(R.prize)}</div>` : ""}${R.level >= 3 && R.top && R.top.length ? `<div class="dim" style="margin-top:2px">To beat: ${esc(R.top.join(", "))}${R.cond ? "<br>" + esc(R.cond) : ""}</div>` : ""}${prepTip(h, st, R) ? `<div class="dim" style="color:#cfd8c9;margin-top:2px">${esc(prepTip(h, st, R))}</div>` : ""}${R.level >= 3 && R.booked ? `<button data-a="road" style="margin-top:5px"><span>The build-up: field, form and preparation</span></button>` : ""}</div>`;
    s += `</div><div class="ft"><div class="q"><button data-a="train">Train</button><button data-a="stable">Stable</button><button data-a="cal">Calendar</button><button data-a="map">Map</button></div>`;
    if (R && R.booked && dl > 0) s += `<button data-a="torace" title="Every day in between is played out: care, training plans and bills all happen as usual"><span>${dl === 1 ? "Go to race day" : `Move on ${dl} days to race day`}</span><kbd>Y</kbd></button>`;
    if (!raceDay) s += `<button data-a="end" class="${req.length ? "" : "go"}" style="margin-top:9px"><span>${armT > 0 ? "Press again to end the day" : "END DAY"}${armT > 0 ? "" : req.length ? ` <span style="font-weight:500;color:#a9b4a9">· ${req.length} left</span>` : ""}</span><kbd>N</kbd></button>`;
    const old = el.querySelector(".bd"), y = old ? old.scrollTop : 0; el.innerHTML = s + "</div>"; const nb = el.querySelector(".bd"); if (nb) nb.scrollTop = y;
  }
  // the one ambition or target that is closest: read from the career's own ambitions
  function ambitionLine() {
    try { const C = CAREER.data, T = typeof AMBITION !== "undefined" && AMBITION.farmLine ? AMBITION.farmLine(C) : ""; return T || ""; } catch (e) { return ""; }
  }
  const nextRef = () => { const n = MAJOR.next(CAREER.data); return n ? n.m.id : null; };
  let rows = [];
  function act(a) {
    if (a === "hand") return handOver(); if (a === "end") return endDay(); if (a === "rest") return doRest(); if (a === "torace") return toRaceDay(); if (a === "others") { others = !others; lastKey = ""; render(); return true; }
    if (!F || F.blocked()) return false; const hid = (current() && current().hid) || (list && list.focus);
    if (a === "train" && hid) { F.openPanel("train", { hid }); return true; } if (a === "cal") { F.openPanel("calendar"); return true; } if (a === "map") { F.openPanel("map"); return true; } if (a === "stable") { F.openPanel("stable"); return true; }
    if (a === "road") { const C = CAREER.data, b = C.booking, i = b ? C.horses.findIndex(h => h.id === b.hid) : -1; if (i >= 0) { C.active = i; if (!C.horses[i].target) C.horses[i].target = nextRef(); } CAREER.openScreen("target"); return true; } return false;
  }
  // one care job through the career's own rules (each counts once a day, whoever does it)
  function careFor(t) { const c = CAREER.care; const o = t.kind === "feed" ? c.feed(t.hid, 0) : t.kind === "groom" ? c.groom(t.hid) : t.kind === "wash" ? c.wash(t.hid) : t.kind === "prepare" ? c.prepare(t.hid) : null; if (o && o.ok && t.kind === "prepare") { const g = F.horses.find(h => h.userData.hid === t.hid); if (g) FARMCARE.setTack(g, true); } return !!(o && o.ok); }
  function careAll() { let n = 0; const r = compute(); if (r) for (const t of r.pending) { try { if (careFor(t)) n++; } catch (e) { console.error(e); } } return n; }
  function doRest() { if (!list || !F || F.blocked()) return false; const n = careAll(); if (n) { try { toast(`The staff have finished the rest of the day's care (${n} job${n === 1 ? "" : "s"})`, "good", 2.8); } catch (e) {} try { FARMDAY.changed(); } catch (e) {} } acc = 99; lastKey = ""; return true; }
  // on to race day: every day in between really happens (care by the staff, the training plans, bills, recovery), one after the other, and it stops early if something needs you
  function toRaceDay() {
    if (!F || F.blocked()) return false; const b = CAREER.data.booking; if (!b) { F.openPanel("calendar"); return true; } const d0 = CAREER.data.day; if (b.day <= d0) { try { toast("Your race is today", "info", 2.4); } catch (e) {} return true; }
    if (FARMCARE.led) FARMCARE.release(); const h = CAREER.data.horses.find(x => x.id === b.hid), f0 = h ? h.fitness : 0, m0 = CAREER.data.cash; let stop = "", n = 0;
    while (CAREER.data.day < b.day && n < 60) { careAll(); const r = CAREER.care.rest(); if (!r.ok) { stop = r.reason === "round-today" ? "a championship round is on today: enter it or skip it on the calendar" : "something needs your attention"; break; } n++; if (!CAREER.data.booking) { stop = "the booking has changed"; break; } }
    picked = null; raceKey = lastKey = ""; const days = CAREER.data.day - d0, f1 = h ? h.fitness : 0, dm = CAREER.data.cash - m0;
    F.dayJump(`${days} day${days === 1 ? "" : "s"} later: ${CAREER.care.today}. ${h ? `${h.name}'s fitness ${Math.round(f0)} → ${Math.round(f1)}. ` : ""}${dm ? `Bills and income ${dm < 0 ? "−" : "+"}$${Math.abs(Math.round(dm)).toLocaleString("en-AU")}. ` : ""}${stop ? "Stopped: " + stop + "." : "Race day."}`); acc = 99; return true;
  }
  function handOver() {
    if (!list) return false; const r = list.routine || []; if (!r.length) return false; let n = 0;
    for (const t of r) { try { const o = t.kind === "feed" ? CAREER.care.feed(t.hid, 0) : t.kind === "groom" ? CAREER.care.groom(t.hid) : CAREER.care.wash(t.hid); if (o && o.ok) n++; } catch (e) { console.error(e); } }
    if (n) { try { toast("The stable hands are looking after the other horses", "good", 2.6); } catch (e) {} } acc = 99; lastKey = ""; return true;
  }
  function endDay() {
    if (!list || !F || F.blocked()) return false; const req = list.pending.filter(t => !t.optional && t.kind !== "rest");
    if (req.length && !(armT > 0)) { armT = 4; lastKey = ""; render(); return true; }
    armT = 0; lastKey = ""; raceKey = ""; F.endDay(); acc = 0; return true;
  }
  function key(k) {
    if (!el || el.hidden) return false;
    if (k === "o") { open = !open; try { localStorage.setItem("ff_dayPanel", open ? "1" : "0"); } catch (e) {} lastKey = ""; render(); return true; }
    if (k === "h") return handOver(); if (k === "n") return endDay(); if (k === "j") return doRest(); if (k === "y") return CAREER.data.booking && CAREER.data.booking.day > CAREER.data.day ? toRaceDay() : false; if (k === "t") return act("train"); if (k === "b") return act("cal");
    if (open && /^[1-9]$/.test(k) && rows[+k - 1]) return pick(rows[+k - 1]); return false;
  }

  // ---------------------------------------------------------------- the race board by the stables
  function findSpot() {
    const c = [[19.2, -20.2], [20.6, -20.2], [17.8, -19.6], [-18.6, -20.2], [-19.8, -20.2], [-17.4, -19.6]];
    for (const p of c) { try { if (!FARMNAV.blockedAt(p[0], p[1]) && !FARMNAV.blockedAt(p[0], p[1] + 1.6) && !FARMNAV.blockedAt(p[0] - 1.2, p[1]) && !FARMNAV.blockedAt(p[0] + 1.2, p[1])) return { x: p[0], z: p[1] }; } catch (e) {} } return { x: c[0][0], z: c[0][1] };
  }
  function buildBoard() {
    disposeBoard(); try { FARMNAV.prepare && FARMNAV.prepare(F.world); } catch (e) {} spot = findSpot(); const g = new THREE.Group(), geos = [], mats = [];
    const y = F.heightAt(spot.x, spot.z);
    // posts and frame: one merged geometry with vertex colours (1 draw)
    const pos = [], nor = [], col = [], idx = []; let base = 0; const box = (x0, y0, z0, x1, y1, z1, hex) => { const b = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); b.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); const c = new THREE.Color(hex).convertSRGBToLinear(), p = b.attributes.position, n = b.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(c.r, c.g, c.b); } for (let i = 0; i < b.index.count; i++) idx.push(b.index.array[i] + base); base += p.count; b.dispose(); };
    box(-1.55, 0, -0.06, -1.42, 2.7, 0.06, 0x5a4330); box(1.42, 0, -0.06, 1.55, 2.7, 0.06, 0x5a4330); box(-1.6, 1.0, -0.1, 1.6, 1.08, 0.04, 0x6b5238); box(-1.6, 2.5, -0.1, 1.6, 2.62, 0.04, 0x6b5238); box(-1.6, 1.0, -0.1, -1.5, 2.62, 0.04, 0x6b5238); box(1.5, 1.0, -0.1, 1.6, 2.62, 0.04, 0x6b5238); box(-1.7, 2.62, -0.14, 1.7, 2.8, 0.1, 0x3b4a3f);
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geos.push(geo);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); mats.push(mat); const frame = new THREE.Mesh(geo, mat); frame.castShadow = true; g.add(frame);
    // the face: a canvas redrawn from the career
    const cv = document.createElement("canvas"); cv.width = 768; cv.height = 360; const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4; const fm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }); mats.push(fm);
    const pg = new THREE.PlaneGeometry(3.0, 1.46); geos.push(pg); const face = new THREE.Mesh(pg, fm); face.position.set(0, 1.78, 0.045); g.add(face);
    g.position.set(spot.x, y, spot.z); g.rotation.y = 0; g.name = "raceBoard"; F.scene.add(g); board = { g, geos, mats, tex, cv, ctx2: cv.getContext("2d") }; boardKey = ""; drawBoard();
  }
  function drawBoard() {
    if (!board) return; let info = null; try { info = CAREER.boardInfo(); } catch (e) {} const bk = (() => { try { return CAREER.booking(); } catch (e) { return null; } })();
    const key = JSON.stringify([bk && bk.eid, bk && bk.day, info && info.next && info.next.name, info && info.today]); if (key === boardKey) return; boardKey = key;
    const g = board.ctx2, W = 768, H = 360; g.fillStyle = "#c9a56a"; g.fillRect(0, 0, W, H); g.fillStyle = "rgba(90,60,30,.18)"; for (let i = 0; i < 90; i++) g.fillRect((i * 97) % W, (i * 53) % H, 14, 3);
    g.fillStyle = "#1f3a2a"; g.fillRect(0, 0, W, 64); g.fillStyle = "#e8c35a"; g.font = "900 38px Archivo, Inter, Arial, sans-serif"; g.textAlign = "center"; g.fillText("RACE BOARD", W / 2, 46);
    g.fillStyle = "#2b2116"; if (bk) {
      g.font = "800 26px Archivo, Inter, Arial, sans-serif"; g.fillText("BOOKED", W / 2, 110); g.font = "900 34px Archivo, Inter, Arial, sans-serif"; g.fillText(String(bk.name || "").slice(0, 26), W / 2, 156);
      g.font = "700 24px Archivo, Inter, Arial, sans-serif"; let h = ""; try { h = CAREER.data.horses.find(x => x.id === bk.hid).name; } catch (e) {} g.fillText(`${h} · ${bk.venue || ""}`.slice(0, 40), W / 2, 196); try { g.fillText(CORE.fmtDate(bk.day, { short: true }), W / 2, 230); } catch (e) {}
      g.fillStyle = "#7a1a1a"; g.font = "800 24px Archivo, Inter, Arial, sans-serif"; g.fillText("Press E to leave for the races", W / 2, 300);
    } else {
      const n = info && info.next; g.font = "800 24px Archivo, Inter, Arial, sans-serif"; g.fillText("NEXT RACE", W / 2, 106);
      if (n) { g.font = "900 34px Archivo, Inter, Arial, sans-serif"; g.fillText(String(n.name || "").slice(0, 26), W / 2, 154); g.font = "700 24px Archivo, Inter, Arial, sans-serif"; g.fillText(`${n.venue} · ${n.dist}`.slice(0, 40), W / 2, 194); g.fillText(`${n.date}${n.prize ? " · " + n.prize : ""}`.slice(0, 44), W / 2, 228); }
      g.fillStyle = "#1f3a2a"; g.font = "800 24px Archivo, Inter, Arial, sans-serif"; g.fillText("Press E to choose and book a race", W / 2, 300);
    }
    board.tex.needsUpdate = true;
  }
  function disposeBoard() { if (!board) return; try { F.scene.remove(board.g); board.geos.forEach(g => g.dispose()); board.mats.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); } catch (e) {} board = null; }

  // ---------------------------------------------------------------- the interface the farm uses
  function init(ctx) { F = ctx; }
  function enter() { ensureBanner(); try { buildBoard(); } catch (e) { console.error(e); } lastKey = ""; boardKey = ""; acc = 99; }
  function leave() { disposeBoard(); if (el) el.hidden = true; list = null; picked = null; }
  function dispose() { leave(); if (el) { el.remove(); el = null; } F = null; }
  // shown only while you are free to walk about: never over a menu, a drill, the wash, a drive or a panel (checked every frame, so nothing overlaps for a moment)
  function vis() { if (!F || !el) return false; const show = has() && F.place() === "out" && !F.uiHidden(); if (el.hidden === show) { el.hidden = !show; if (show) acc = 99; } return show; }
  function frame(dt) {
    if (!F || !el) return; if (armT > 0) { armT -= dt; if (armT <= 0) { armT = 0; lastKey = ""; } } acc += dt; if (acc < 0.4) return; acc = 0;
    if (!vis()) return;
    list = compute(); render(); drawBoard();
  }
  function points() {
    if (!F || !board || F.place() !== "out") return [];
    let bk = null; try { bk = CAREER.booking(); } catch (e) {}
    return [{ id: "raceboard", x: spot.x, z: spot.z + 1.5, r: 2.6, text: bk ? `E — Race board: leave for the races (${bk.name})` : "E — Race board: choose and book a race" }];
  }
  function interact(p) {
    if (!p || p.id !== "raceboard") return false; let bk = null; try { bk = CAREER.booking(); } catch (e) {}
    if (bk) { try { return FARMDAY.quickLeave() || true; } catch (e) { return true; } }
    F.openPanel("calendar"); return true;
  }
  const target = () => { if (!list) return null; const w = whereOf(current()); return w ? { x: w.x, z: w.z } : null; };
  return { init, enter, leave, dispose, frame, vis, key, endDay, handOver, nextRace, points, interact, target, current, pick, how, doRest, toRaceDay, act, compute, whereOf, get picked() { return picked; }, get list() { return list; }, get board() { return board; }, get spot() { return spot; }, get el() { return el; } };
})();
if (typeof module !== "undefined" && module.exports) module.exports = FARMTASKS;
