// Phase 19: the hands-on care loop. The wash and the groom become something you do (rinse / brush the horse region by region) instead of a timer.
// It is OPTIONAL at every step: Enter hands it to a stable hand (same reward, done at once), Esc leaves it for later (no reward, nothing lost).
// The rewards are exactly CORE.wash / CORE.groom (once per horse per day, unchanged), so doing it by hand, handing it over or letting the groom do it is worth the same.
// After a wash or groom a short post-work summary (CORE.postWork, read-only) says what is done and what is still on offer.
const FARMLOOP = (() => {
  let F = null, A = null, pend = null, hud = null, sum = null, sumT = 0, held = false;
  const REG = { wash: ["Neck", "Shoulder", "Barrel", "Hindquarters", "Legs"], groom: ["Neck", "Shoulder", "Back", "Barrel", "Hindquarters", "Legs"] };
  const RATE = 1 / 1.1, WASH_RATE = 1 / 2.4;                                                 // a region of the wash takes 2.4 s of water on the coat
  const WS = () => (typeof FARMWASH !== "undefined" && FARMWASH.player ? FARMWASH : null);
                                                                       // seconds of holding per region ≈ 1.1
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const CSS = "position:absolute;left:50%;transform:translateX(-50%);bottom:18px;width:min(620px,94vw);box-sizing:border-box;background:rgba(10,18,14,.88);border:1px solid #2a3a30;border-radius:14px;padding:12px 14px;color:#f2efe6;font:600 13px system-ui,sans-serif;pointer-events:auto;z-index:6";

  function init(ctx) { F = ctx; }
  function ensureHud() {
    if (hud) return; hud = document.createElement("div"); hud.hidden = true; hud.style.cssText = CSS; F.hud.appendChild(hud);
    sum = document.createElement("div"); sum.hidden = true; sum.style.cssText = CSS.replace("bottom:18px", "top:70px"); F.hud.appendChild(sum);
  }
  function begin(o) {
    if (A || !F) return false; ensureHud(); const names = REG[o.kind]; if (!names) return false;
    A = { kind: o.kind, g: o.g, hid: o.hid, name: o.name || "the horse", onEnd: o.onEnd, sel: 0, prog: names.map(() => 0), t: 0, auto: false, phase: "", free: false, hint: "" }; held = false;
    if (sum) sum.hidden = true; render(); hud.hidden = false; return true;
  }
  function render() {
    if (!A || !hud) return; if (A.kind === "wash") return renderWash(); const wash = false, names = REG[A.kind], hint = missed(), done = A.prog.filter(p => p >= 1).length;
    hud.innerHTML = `<div style="display:flex;justify-content:space-between;gap:12px;align-items:baseline"><b style="font-size:15px">${wash ? "Rinse" : "Brush"} ${esc(A.name)}</b><span data-n style="color:#c8d2c8;font-weight:600">${done === names.length ? "Coat gleaming" : Math.round(A.prog.reduce((s, p) => s + p, 0) / names.length * 100) + "% brushed"}</span></div>
      <div style="display:flex;gap:6px;margin:8px 0;flex-wrap:wrap">${names.map((n, i) => `<button data-r="${i}" style="pointer-events:auto;cursor:pointer;flex:1;min-width:84px;padding:6px 6px;border-radius:9px;border:1px solid ${i === A.sel ? "#e8c35a" : "rgba(255,255,255,.2)"};background:${i === A.sel ? "rgba(232,195,90,.16)" : "rgba(255,255,255,.05)"};color:#f2efe6;font:600 12px system-ui"><div>${n}</div><div style="height:5px;border-radius:3px;background:rgba(255,255,255,.15);margin-top:5px"><div data-b="${i}" style="height:100%;width:${Math.round(A.prog[i] * 100)}%;border-radius:3px;background:${wash ? "#7cc6e8" : "#e8c35a"}"></div></div></button>`).join("")}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button data-a="hold" style="pointer-events:auto;cursor:pointer;padding:8px 14px;border-radius:9px;border:1px solid #e8c35a;background:rgba(232,195,90,.2);color:#f2efe6;font:700 13px system-ui">Hold ${wash ? "to rinse" : "to brush"} (Space)</button>
      <button data-a="hand" style="pointer-events:auto;cursor:pointer;padding:8px 12px;border-radius:9px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.06);color:#f2efe6;font:600 12.5px system-ui">Enter: hand it to the stable hand</button>
      <button data-a="skip" style="pointer-events:auto;cursor:pointer;padding:8px 12px;border-radius:9px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.06);color:#f2efe6;font:600 12.5px system-ui">Esc: leave it for now</button></div>
      <div style="margin-top:6px;font-size:11.5px;color:#a9b4a9;font-weight:500"><b style="color:#d9cfa8" data-h>${esc(hint)}</b>${hint ? " · " : ""}Hold the mouse on the coat and brush where you like, or choose a part (A / D, 1–6) and hold Space. R brushes everything. Right-drag or Z / C looks round.</div>`;
    hud.querySelectorAll("[data-r]").forEach(b => { b.onclick = () => { A.sel = +b.dataset.r; A.free = false; render(); }; });
    const h = hud.querySelector("[data-a=hold]"); if (h) { h.onpointerdown = () => { held = true; A.free = false; }; h.onpointerup = h.onpointerleave = () => { held = false; }; }
    const hd = hud.querySelector("[data-a=hand]"); if (hd) hd.onclick = () => end("hand"); const sk = hud.querySelector("[data-a=skip]"); if (sk) sk.onclick = () => end("cancel");
  }
  const PH = { in: "Leading the horse into the wash bay…", tie: "Tying up…", take: "Taking the hose…" };
  function renderWash() {
    const names = REG.wash, ph = A.phase, ready = ph === "wash", total = A.prog.reduce((s, p) => s + p, 0) / names.length, B = (a, t, hot) => `<button data-a="${a}" style="pointer-events:auto;cursor:pointer;padding:8px 13px;border-radius:9px;border:1px solid ${hot ? "#d9b45a" : "rgba(255,255,255,.18)"};background:${hot ? "rgba(217,180,90,.2)" : "rgba(255,255,255,.05)"};color:#f2efe6;font:${hot ? 700 : 600} 12.5px system-ui">${t}</button>`;
    hud.innerHTML = `<div style="display:flex;justify-content:space-between;gap:12px;align-items:baseline"><b style="font-size:15px">Wash ${esc(A.name)}</b><span data-n style="color:#c8d2c8;font-weight:600">${ready ? Math.round(total * 100) + "% clean" : PH[ph] || PH.in}</span></div>
      <div style="display:flex;gap:6px;margin:9px 0">${names.map((n, i) => { const d = A.prog[i] >= 1, s = i === A.sel && ready; return `<button data-r="${i}" style="pointer-events:auto;cursor:pointer;flex:1;min-width:0;padding:7px 4px 6px;border-radius:9px;border:1px solid ${s ? "#d9b45a" : d ? "rgba(124,216,143,.45)" : "rgba(255,255,255,.14)"};background:${s ? "rgba(217,180,90,.15)" : "rgba(255,255,255,.04)"};color:${d ? "#a9e0b4" : "#f2efe6"};font:600 12px system-ui"><div>${n}${d ? " ✓" : ""}</div><div style="height:4px;border-radius:3px;background:rgba(255,255,255,.13);margin-top:5px;overflow:hidden"><div data-b="${i}" style="height:100%;width:${Math.round(A.prog[i] * 100)}%;border-radius:3px;background:${d ? "#7bd88f" : "#7cc6e8"}"></div></div></button>`; }).join("")}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${ready ? B("hold", "Hold Space — water", 1) + B("auto", (A.auto ? "✓ " : "") + "R — wash all", A.auto) : B("hold", "Hold Space — hurry", 0)}${B("hand", "Enter — stable hand")}${B("skip", "Esc — later")}<span style="margin-left:auto;font-size:11px;color:#a9b4a9;font-weight:500;line-height:1.35"><b data-h style="color:#d9cfa8">${esc(missed())}</b><br>Hold the mouse on the horse to aim<br>A / D part · Z / C or right-drag look</span></div>`;
    hud.querySelectorAll("[data-r]").forEach(b => { b.onclick = () => { A.sel = +b.dataset.r; render(); }; });
    const h = hud.querySelector("[data-a=hold]"); h.onpointerdown = () => { held = true; A.free = false; }; h.onpointerup = h.onpointerleave = () => { held = false; };
    const au = hud.querySelector("[data-a=auto]"); if (au) au.onclick = () => { A.auto = !A.auto; render(); }; hud.querySelector("[data-a=hand]").onclick = () => end("hand"); hud.querySelector("[data-a=skip]").onclick = () => end("cancel");
  }
  function washFrame(dt) {                                                                       // the water counts only while it is really on the coat (FARMWASH.contact)
    const w = WS(); if (!w) return; if (w.phase !== A.phase) { A.phase = w.phase; held = held && w.phase !== "wash" ? held : false; render(); } if (A.phase !== "wash") { w.hurry(held); return; } w.hurry(false);
    if (A.prog[A.sel] >= 1 && A.auto) { const n = A.prog.findIndex(p => p < 1); if (n >= 0) { A.sel = n; render(); } }
    if (A.free) {                                                                                // the hose follows the mouse: only what the water has really been over counts
      w.aimAt(ptr ? FARMHANDS.ray(ptr.x, ptr.y) : null); w.spray(held); const P = w.coverage(); let ch = false; if (P) for (let q = 0; q < A.prog.length; q++) { const v = Math.max(A.prog[q], Math.min(1, P[q])); if (v >= 1 && A.prog[q] < 1) { ch = true; w.fill(q, 1); try { audio.tapGood(0.4, 0); } catch (e) {} } A.prog[q] = v; }
      const s = w.state && w.state.pick && w.state.pick.hit ? w.state.pick.r : A.sel; if (s !== A.sel) { A.sel = s; ch = true; } w.progress(A.prog.reduce((a, p) => a + p, 0) / A.prog.length); bars(ch); if (A.prog.every(p => p >= 1)) end("done"); return;
    } w.aimAt(null);
    const i = A.sel; w.region(i); w.spray((held || A.auto) && A.prog[i] < 1); w.progress(A.prog.reduce((s, p) => s + p, 0) / A.prog.length);
    if (w.contact && A.prog[i] < 1) {
      A.prog[i] = Math.min(1, A.prog[i] + WASH_RATE * dt); w.fill(i, A.prog[i]); const bar = hud.querySelector(`[data-b="${i}"]`); if (bar) bar.style.width = Math.round(A.prog[i] * 100) + "%"; const nn = hud.querySelector("[data-n]"); if (nn) nn.textContent = Math.round(A.prog.reduce((s, p) => s + p, 0) / A.prog.length * 100) + "% clean";
      if (A.prog[i] >= 1) { const next = A.prog.findIndex(p => p < 1); try { audio.tapGood(0.4, 0); } catch (e) {} if (next >= 0) { A.sel = next; render(); } else end("done"); }
    }
  }
  function onKey(e) {
    if (!A) return; const k = e.key.toLowerCase(), n = REG[A.kind].length; let used = true;
    if (k === "z" || k === "c") { turn(k === "z" ? -0.16 : 0.16); e.preventDefault(); return; }
    if (k === "r" && !e.repeat) { if (A.phase === "wash" || A.kind === "groom") { A.auto = !A.auto; A.free = false; render(); } e.preventDefault(); return; }
    if (k === " " || k === "e") { held = true; A.free = false; }
    else if (k === "a" || k === "arrowleft") { A.sel = (A.sel + n - 1) % n; A.free = false; render(); }
    else if (k === "d" || k === "arrowright") { A.sel = (A.sel + 1) % n; A.free = false; render(); }
    else if (k >= "1" && k <= String(n)) { A.sel = +k - 1; A.free = false; render(); }
    else if (k === "enter") end("hand");
    else if (k === "escape" || k === "backspace") end("cancel");
    else used = false;
    if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
  }
  function onKeyUp(e) { if (!A) return; const k = e.key.toLowerCase(); if (k === " " || k === "e") { held = false; e.stopImmediatePropagation(); } }
  function onBlur() { held = false; }
  // the mouse: press on the horse to work there, drag with the right button to look round
  let ptr = null, drag = null;
  function pointer(kind, e) {
    if (!A) return; if (kind === "down") { if (e.button === 2) { drag = e.clientX; return; } if (A.kind === "wash" && A.phase !== "wash") { held = true; return; } ptr = { x: e.clientX, y: e.clientY }; if (!A.free) { A.free = true; A.auto = false; render(); } held = true; }
    else if (kind === "move") { if (drag != null) { turn((e.clientX - drag) * -0.004); drag = e.clientX; } if (A.free && ptr) { ptr.x = e.clientX; ptr.y = e.clientY; } }
    else { if (e && e.button === 2) { drag = null; return; } held = false; drag = null; }
  }
  const turn = d => { if (A.kind === "wash") { const w = WS(); if (w) w.turn(d); } else FARMHANDS.turn(d); };
  // a quiet hint once most of the coat is done: which parts still have some way to go
  function missed() { if (!A) return ""; const n = REG[A.kind], t = A.prog.reduce((s, p) => s + p, 0) / n.length; if (t < 0.55) return ""; const L = n.filter((_, i) => A.prog[i] < 1).map(s => s.toLowerCase()); return L.length ? (A.kind === "wash" ? "Still dry: " : "Still dusty: ") + L.join(", ") : ""; }
  function bars(full) { if (full) { render(); return; } A.prog.forEach((p, i) => { const b = hud.querySelector(`[data-b="${i}"]`); if (b) b.style.width = Math.round(p * 100) + "%"; }); const nn = hud.querySelector("[data-n]"), t = Math.round(A.prog.reduce((s, p) => s + p, 0) / A.prog.length * 100); if (nn) nn.textContent = t + (A.kind === "wash" ? "% clean" : "% brushed"); const h = hud.querySelector("[data-h]"); if (h) h.textContent = missed(); }
  function end(res) {
    if (!A) return; const a = A; A = null; held = false; ptr = null; drag = null;
    if (hud) hud.hidden = true;
    if (res !== "cancel") { try { a.onEnd && a.onEnd(res); } catch (e) { console.error(e); } pend = { hid: a.hid, t: 0.5 }; }      // the summary is shown after the reward has been applied
    else { try { a.onEnd && a.onEnd("cancel"); } catch (e) { console.error(e); } }
  }
  function showSummary(hid) {
    try { ensureHud(); const s = CORE.postWork(CAREER.data, hid); if (!s) return; sum.innerHTML = `<div style="font-weight:800;font-size:14px;margin-bottom:4px">Post-work: ${esc(s.name)}</div>` + s.lines.map(l => `<div style="font-weight:500;color:#dfe6dc">${esc(l)}</div>`).join("") + `<div style="margin-top:4px;font-size:11.5px;color:#a9b4a9;font-weight:500">Next: turn it out at a paddock gate, or put it back in its box.</div>`; sum.hidden = false; sumT = 12; }
    catch (e) { console.error(e); }
  }
  function frame(dt) {
    if (pend) { pend.t -= dt; if (pend.t <= 0) { const h = pend.hid; pend = null; showSummary(h); } }
    if (sum && !sum.hidden) { sumT -= dt; if (sumT <= 0) sum.hidden = true; }
    if (!A) return; A.t += dt; if (A.kind === "wash") return washFrame(dt); const H = FARMHANDS.on ? FARMHANDS : null, S = H && H.state && H.state.S; if (H && !H.ready) { H.hold(false); return; }
    if (A.free && S) {
      H.aim(ptr ? H.ray(ptr.x, ptr.y) : null); H.hold(held); let ch = false; for (let q = 0; q < A.prog.length; q++) { const v = Math.max(A.prog[q], S.prog[q]); if (v >= 1 && A.prog[q] < 1) { ch = true; S.fill(q, 1); try { audio.tapGood(0.35, 0); } catch (e) {} } A.prog[q] = v; }
      if (H.state.pk.hit && H.state.pk.r !== A.sel) { A.sel = H.state.pk.r; ch = true; } bars(ch); if (A.prog.every(p => p >= 1)) end("done"); return;
    }
    const go = held || A.auto; if (H) { if (A.prog[A.sel] >= 1 && go) { const q = A.prog.findIndex(p => p < 1); if (q >= 0) { A.sel = q; render(); } } if (H.state.sel !== A.sel || H.state.aim) H.select(A.sel); H.hold(go && A.prog[A.sel] < 1); } const i = A.sel;
    if (go && A.prog[i] < 1 && (!H || H.state.contact || A.t < 0.2)) {
      A.prog[i] = Math.min(1, A.prog[i] + RATE * dt); const bar = hud.querySelector(`[data-b="${i}"]`); if (bar) bar.style.width = Math.round(A.prog[i] * 100) + "%";
      if (A.prog[i] >= 1) { const next = A.prog.findIndex(p => p < 1); if (next >= 0) A.sel = next; render(); if (next < 0) { end("done"); return; } }
    }
  }
  function dispose() { if (A) end("cancel"); if (hud) { hud.remove(); hud = null; } if (sum) { sum.remove(); sum = null; } F = null; }
  return { init, begin, frame, end, showSummary, dispose, pointer, key: onKey, keyup: onKeyUp, blur: onBlur, get active() { return !!A; }, get held() { return held; }, get state() { return A; }, hold(v) { held = !!v; }, select(i) { if (A) { A.sel = i; render(); } } };
})();
if (typeof module !== "undefined" && module.exports) module.exports = FARMLOOP;
