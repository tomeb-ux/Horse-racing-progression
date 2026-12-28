'use strict';
/* =====================================================================
   FINAL FURLONG — GRAPHICS SETTINGS PANEL (graphics update 1 of 4)
   The preset lives with the other options (settings.quality); everything here is an optional change on top of it, kept in "ff_gfx" (FFR.S).
   Each control names what it changes; anything different from the preset is marked, and one button puts it all back.
   ===================================================================== */
const GFXSET = (() => {
  const pc = v => Math.round(v * 100) + "%", nm = (...a) => (v, i) => a[i];
  // key, name, value names, what it does
  const GROUPS = [
    ["Picture", [
      ["res", "Rendering resolution", v => v === 0.75 ? "¾ of standard" : v === 1 ? "Standard" : v + "× (sharper)", "The most pixels drawn for each point on the screen. The biggest single cost on a high-resolution display."],
      ["scale", "Resolution scaling", v => pc(v), "Draws the 3D picture smaller and enlarges it with sharpening. Menus and text stay sharp."],
      ["dyn", "Dynamic resolution", nm("Off", "On"), "Lowers the 3D resolution in small steps when frames run late and raises it again when there is room."],
      ["aa", "Anti-aliasing", nm("Off", "Fast (FXAA)", "Smooth (2×)", "Smoothest (4×)"), "Removes jagged edges on rails, legs and reins."],
      ["fps", "Maximum frame rate", nm("No limit", "30", "60", "120"), "A lower limit keeps a laptop cooler and quieter. The race itself always runs at the same speed."],
      ["showFps", "Show frame rate", nm("Off", "On"), "A small counter in the corner. F8 opens the full performance panel."]]],
    ["Surfaces", [
      ["mat", "Material quality", nm("Simplified", "Standard", "Detailed", "Maximum"), "Wear, grain, dirt and streaks on timber, iron, concrete, leather, cloth and the ground."],
      ["tex", "Texture quality", nm("Low", "Medium", "High", "Maximum"), "How sharp the ground stays into the distance, and whether its pattern is broken up so it never repeats."],
      ["refl", "Reflections", nm("Basic", "Sky and surroundings", "Enhanced", "Maximum"), "Basic: an even sheen. Sky and surroundings: glass, paint and water mirror the sky. Enhanced and Maximum: puddles also mirror horses and buildings."]]],
    ["Light and shadow", [
      ["shadow", "Shadow quality", nm("Off", "Basic", "Medium", "High", "Very high"), "Sharpness of shadows. Very high softens them with distance from what casts them."],
      ["shDist", "Shadow distance", nm("Near", "Normal", "Far"), "How far away shadows are still drawn."],
      ["ao", "Ambient occlusion", nm("Built in only", "Light", "Full", "High quality"), "Soft darkening in corners and where hooves, posts and tyres meet the ground."],
      ["vol", "Light shafts and dust", nm("Off", "Limited", "Enabled", "High quality"), "Dust in the stable air, daylight falling through the open doors, rays when you look towards the sun."]]],
    ["Sky, weather and plants", [
      ["atmos", "Atmosphere", nm("Basic", "Improved", "Advanced", "Maximum"), "How distance softens and tints the land, morning mist and the glow around the sun."],
      ["clouds", "Clouds", nm("Simple", "Layered", "Dynamic", "Advanced"), "Depth and shading of the clouds, and the shadows they send across the course."],
      ["parts", "Rain and spray", nm("Light", "Normal", "Heavy"), "How many drops, splashes and clods are drawn."],
      ["veg", "Vegetation movement", nm("Limited", "Standard", "Detailed", "Maximum"), "Leaf flutter and the waves that cross long grass."],
      ["wind", "Wind effects", nm("Gentle", "Normal", "Full"), "How strongly wind shows in trees, flags, manes and water."]]],
    ["Camera", [
      ["blur", "Motion blur", nm("Off", "Low", "Medium", "High"), "Blurs only the scenery rushing past. Horses, riders and the interface stay sharp. Off unless you choose it."],
      ["dof", "Depth of field", nm("Off", "On"), "Softens the background in ceremonies, introductions and close-ups. Never while you are riding."],
      ["bloom", "Bloom", nm("Off", "Subtle", "Stronger"), "A slight glow around very bright things."],
      ["grade", "Colour grading", nm("Neutral", "Natural"), "A gentle colour balance for each time of day and kind of weather."]]],
  ];
  let open = false;
  const css = `.gx{width:100%;border:1px solid var(--panel-line);border-radius:12px;padding:10px 14px;margin-top:6px;text-align:left;background:rgba(10,16,12,.55)}
    .gx>button{width:100%;background:none;border:0;color:var(--fg);font:700 14px var(--font-b);display:flex;justify-content:space-between;cursor:pointer;padding:6px 0}
    .gx h4{margin:14px 0 4px;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--accent)}
    .gx .gr{display:grid;grid-template-columns:1fr minmax(150px,auto);gap:2px 14px;padding:7px 0;border-top:1px solid rgba(255,255,255,.07);align-items:center}
    .gx .gr label{font-weight:600;font-size:14px}.gx .gr.ch label::after{content:" · changed";color:var(--accent);font-weight:500;font-size:12px}
    .gx .gr small{grid-column:1/-1;color:var(--fg-dim);font-size:12.5px;line-height:1.4}
    .gx select{background:rgba(18,26,21,.95);color:var(--fg);border:1px solid var(--panel-line);border-radius:8px;padding:6px 8px;font:600 13px var(--font-b);min-height:34px}
    #fpsMini{position:fixed;right:10px;bottom:8px;z-index:60;font:600 12px ui-monospace,Menlo,Consolas,monospace;color:#dfeee2;background:rgba(0,0,0,.5);padding:3px 7px;border-radius:6px;pointer-events:none}`;
  function build(el) {
    if (!document.getElementById("gxCss")) { const s = document.createElement("style"); s.id = "gxCss"; s.textContent = css; document.head.appendChild(s); }
    const S = FFR.S, over = S.over; el.innerHTML = ""; const box = document.createElement("div"); box.className = "gx"; el.appendChild(box);
    const head = document.createElement("button"); head.id = "gxToggle"; head.setAttribute("aria-expanded", String(open)); const n = Object.keys(over).length; head.innerHTML = `<span>Individual graphics controls${n ? ` · ${n} changed` : ""}</span><span>${open ? "▴" : "▾"}</span>`; head.onclick = () => { open = !open; build(el); }; box.appendChild(head); if (!open) return;
    for (const [title, rows] of GROUPS) {
      const h = document.createElement("h4"); h.textContent = title; box.appendChild(h);
      for (const [k, name, f, txt] of rows) {
        const vals = S.KEYS[k][0], row = document.createElement("div"); row.className = "gr" + (over[k] != null ? " ch" : ""); const l = document.createElement("label"), s = document.createElement("select"), d = document.createElement("small"); s.id = "gx_" + k; l.htmlFor = s.id; l.textContent = name; d.textContent = txt;
        vals.forEach((v, i) => { const o = document.createElement("option"); o.value = String(i); o.textContent = f(v, i); s.appendChild(o); }); s.value = String(vals.indexOf(S.get(k)));
        s.onchange = () => { set(k, vals[+s.value]); const y = box.parentElement.closest(".screen, .overlay") || document.scrollingElement, t = y ? y.scrollTop : 0; build(el); if (y) y.scrollTop = t; const again = document.getElementById("gx_" + k); if (again) again.focus({ preventScroll: true }); }; row.append(l, s, d); box.appendChild(row);
      }
    }
    const b = document.createElement("button"); b.className = "chip"; b.id = "gxReset"; b.style.cssText = "width:auto;margin:14px 0 4px;display:inline-block"; b.textContent = "Restore the preset's own settings"; b.onclick = () => { S.clear(true); GFX.applyQuality(); build(el); }; box.appendChild(b);
  }
  function set(k, v) { FFR.S.set(k, v); GFX.applyQuality(); }
  // the small counter: frames shown over the last half second
  let el = null, n = 0, t0 = 0; function tick(now) {
    if (!FFR.S.get("showFps")) { if (el) { el.remove(); el = null; } return; } if (!el) { el = document.createElement("div"); el.id = "fpsMini"; document.body.appendChild(el); t0 = now; n = 0; }
    n++; if (now - t0 >= 500) { const s = POST.size; el.textContent = Math.round(n * 1000 / (now - t0)) + " FPS" + (s && FFR.S.get("dyn") ? " · " + Math.round(POST.scale * 100) + "%" : ""); n = 0; t0 = now; }
  }
  // frame limit: true when this screen refresh should be skipped. The simulation is unaffected (it runs on elapsed time).
  let next = 0; function skip(now) { const cap = FFR.S.get("fps"); if (!cap) return false; const d = 1000 / cap; if (now < next - 1.5) return true; next = Math.max(next + d, now - d); return false; }
  return { build, set, tick, skip, GROUPS };
})();
