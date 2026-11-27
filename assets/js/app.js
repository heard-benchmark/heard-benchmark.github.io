/* HEARD project page. Plain JS + SVG; data from data/*.json (built by tools/build_data.py). */
(() => {
"use strict";

// ───────────────────────── helpers ─────────────────────────
const $ = (s, r = document) => r.querySelector(s);
const NS = "http://www.w3.org/2000/svg";
const getJSON = (p) => fetch(p).then((r) => { if (!r.ok) throw new Error(p); return r.json(); });
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v; else if (k === "html") e.innerHTML = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
}
function s(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
}
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const TYPE_VAR = { text: "--text-only", s2s: "--s2s", tts: "--tts", human: "--human" };
const TYPE_NAME = { text: "Text-only", s2s: "Speech-to-speech", tts: "Text-to-speech", human: "Human therapist" };
const typeColor = (t) => `var(${TYPE_VAR[t]})`;
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

const tip = $("#tooltip");
function showTip(ev, html) {
  tip.innerHTML = html; tip.hidden = false;
  const r = tip.getBoundingClientRect();
  let x = ev.clientX + 14, y = ev.clientY + 14;
  if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - 14;
  if (y + r.height > innerHeight - 8) y = ev.clientY - r.height - 14;
  tip.style.left = x + "px"; tip.style.top = y + "px";
}
const hideTip = () => { tip.hidden = true; };
function hover(el, html) {
  el.addEventListener("mousemove", (e) => showTip(e, typeof html === "function" ? html() : html));
  el.addEventListener("mouseleave", hideTip);
}
function niceTicks(lo, hi, n = 5) {
  const span = hi - lo, raw = span / n, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}
function marker(type, cx, cy, size = 5) {
  if (type === "human") {
    const d = size + 1.5;
    return s("path", { d: `M${cx},${cy - d} L${cx + d},${cy} L${cx},${cy + d} L${cx - d},${cy} Z`, style: `fill:${typeColor(type)}`, stroke: "var(--surface)", "stroke-width": 1 });
  }
  return s("circle", { cx, cy, r: size, style: `fill:${typeColor(type)}`, stroke: "var(--surface)", "stroke-width": 1 });
}

let META, RANK, MISC, STYLE, INDEX, DELIV;
const label = (k) => (META.systems[k] || {}).label || k;
const qmeta = (q) => META.questions[q] || META.pooled[q];
const lit = (k) => !!(META.systems[k] || {}).highlight;
const stype = (k) => (META.systems[k] || {}).type || "s2s";
function relabel(text) {           // judge reasoning names systems by key; show their labels
  const keys = Object.keys(META.systems).sort((a, b) => b.length - a.length);
  const re = new RegExp("\\b(" + keys.join("|") + ")\\b", "g");
  return text.replace(re, (k) => label(k));
}

// ───────────────────────── rankings chart ─────────────────────────
function legendTypes(el, types) {
  el.replaceChildren(...types.map((t) => {
    const sv = s("svg", { width: 14, height: 14, viewBox: "-7 -7 14 14" }, marker(t, 0, 0, 5));
    return h("span", {}, sv, TYPE_NAME[t]);
  }));
}
function rankChart(el, q) {
  const rows = [...RANK[q]].sort((a, b) => b.rating - a.rating);
  const W = 760, L = 280, R = 64, rowH = 30, top = 10, H = top + rows.length * rowH + 34;
  const lo = Math.min(...rows.map((r) => r.ci[0])), hi = Math.max(...rows.map((r) => r.ci[1]));
  const pad = (hi - lo) * 0.08 + 2, x0 = lo - pad, x1 = hi + pad;
  const X = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${qmeta(q).label} ratings` });
  const ticks = niceTicks(x0, x1, 5);
  const g = s("g", { class: "grid" });
  ticks.forEach((t) => g.append(s("line", { x1: X(t), x2: X(t), y1: top - 4, y2: H - 28 })));
  svg.append(g);
  const human = rows.find((r) => r.system === "human");
  rows.forEach((r, i) => {
    const y = top + i * rowH + rowH / 2, t = stype(r.system);
    if (t === "human") svg.append(s("rect", { class: "human-band", x: 0, y: y - rowH / 2, width: W, height: rowH, rx: 4 }));
    if (lit(r.system)) svg.append(s("rect", { class: "polaris-band", x: 0, y: y - rowH / 2, width: W, height: rowH, rx: 4 }));
    const first = i === 0 || rows[i - 1].group !== r.group;
    if (first && i > 0) svg.append(s("line", { class: "group-sep", x1: 0, x2: W, y1: y - rowH / 2, y2: y - rowH / 2 }));
    if (first) svg.append(s("text", { x: 6, y: y + 4, class: "group-lab" }, `Group ${r.group}`));
    const hit = s("rect", { class: "row-hit", x: 0, y: y - rowH / 2, width: W, height: rowH, rx: 4 });
    svg.append(hit);
    svg.append(s("text", { x: L - 14, y: y + 4, "text-anchor": "end", class: "lab" + (t === "human" || lit(r.system) ? " human" : "") }, label(r.system)));
    svg.append(s("line", { x1: X(r.ci[0]), x2: X(r.ci[1]), y1: y, y2: y, style: `stroke:${typeColor(t)}`, "stroke-width": 2 }));
    [r.ci[0], r.ci[1]].forEach((v) => svg.append(s("line", { x1: X(v), x2: X(v), y1: y - 4, y2: y + 4, style: `stroke:${typeColor(t)}`, "stroke-width": 1.5 })));
    svg.append(marker(t, X(r.rating), y, 5.5));
    svg.append(s("text", { x: W - 8, y: y + 4, "text-anchor": "end", class: "val", "font-weight": t === "human" ? 600 : 400 }, r.rating));
    hover(hit, () => `<b>${esc(label(r.system))}</b> (${TYPE_NAME[t]})<br>Rating ${r.rating} [${r.ci[0]}, ${r.ci[1]}]` +
      `<br>Rating group ${r.group}` +
      (human && t !== "human" ? `<br>${r.rating >= human.rating ? "+" : ""}${r.rating - human.rating} vs human therapist` : ""));
  });
  if (human) svg.append(s("line", { x1: X(human.rating), x2: X(human.rating), y1: top - 4, y2: H - 28, stroke: "var(--muted)", "stroke-dasharray": "3 3" }));
  const ax = s("g", { class: "axis" });
  ticks.forEach((t) => ax.append(s("text", { x: X(t), y: H - 12, "text-anchor": "middle" }, t)));
  ax.append(s("text", { x: (L + W - R) / 2, y: H + 4, "text-anchor": "middle" }, "Rating (higher is better)"));
  svg.append(ax);
  el.replaceChildren(svg);
}
function setupResults() {
  const tabs = $("#qTabs"), qs = [...Object.keys(META.pooled), ...Object.keys(META.questions)];
  const select = (q) => {
    tabs.querySelectorAll(".tab").forEach((b) => b.setAttribute("aria-selected", b.dataset.q === q));
    const m = qmeta(q);
    $("#qDesc").innerHTML = `<b>${esc(m.label)}</b>: ${esc(m.short)}. ` +
      (m.track === "content" ? "Content track: nine models and the therapist, 215 instances."
        : "Delivery track: eleven model conditions and the therapist, 202 instances, wording fixed.");
    legendTypes($("#typeLegend"), m.track === "content" ? ["text", "s2s", "human"] : ["s2s", "tts", "human"]);
    rankChart($("#rankChart"), q);
  };
  qs.forEach((q) => tabs.append(h("button", { class: "tab", role: "tab", "data-q": q, onclick: () => select(q) },
    h("span", { class: "track" }, qmeta(q).track), qmeta(q).label)));
  select(qs[0]);
  contextChart();
}
function contextChart() {
  const pairs = [["gemini38_tts", "gemini38_tts_ctx", "Gemini 3.8 TTS"], ["gpt4o_mini_tts", "gpt4o_mini_tts_ctx", "GPT-4o-mini-TTS"]];
  const qs = ["naturalness_of_delivery", "text_voice_congruence"];
  const rows = [];
  qs.forEach((q) => pairs.forEach(([a, b, name]) => rows.push({ q, name, blind: RANK[q].find((r) => r.system === a), ctx: RANK[q].find((r) => r.system === b) })));
  const W = 760, L = 290, R = 70, rowH = 36, top = 26, H = top + rows.length * rowH + 30;
  const all = rows.flatMap((r) => [r.blind.ci[0], r.blind.ci[1], r.ctx.ci[0], r.ctx.ci[1]]);
  const x0 = Math.min(...all) - 3, x1 = Math.max(...all) + 3, X = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "TTS ratings with and without context" });
  const ticks = niceTicks(x0, x1, 5), g = s("g", { class: "grid" });
  ticks.forEach((t) => g.append(s("line", { x1: X(t), x2: X(t), y1: top - 6, y2: H - 26 })));
  svg.append(g);
  svg.append(s("circle", { cx: L, cy: 8, r: 5, fill: "var(--muted)" }), s("text", { x: L + 10, y: 12, class: "val" }, "Line only"));
  svg.append(s("path", { d: `M${L + 110},2 L${L + 116},8 L${L + 110},14 L${L + 104},8 Z`, style: "fill:var(--tts)" }), s("text", { x: L + 124, y: 12, class: "val" }, "Line + conversation (contextual)"));
  rows.forEach((r, i) => {
    const y = top + i * rowH + rowH / 2;
    const hit = s("rect", { class: "row-hit", x: 0, y: y - rowH / 2, width: W, height: rowH, rx: 4 });
    svg.append(hit);
    svg.append(s("text", { x: L - 14, y: y + 4, "text-anchor": "end", class: "lab" }, `${r.name} (${META.questions[r.q].label})`));
    [[r.blind, -5, "var(--muted)"], [r.ctx, 5, "var(--tts)"]].forEach(([p, dy, c]) => {
      svg.append(s("line", { x1: X(p.ci[0]), x2: X(p.ci[1]), y1: y + dy, y2: y + dy, style: `stroke:${c}`, "stroke-width": 2 }));
    });
    svg.append(s("circle", { cx: X(r.blind.rating), cy: y - 5, r: 5, fill: "var(--muted)", stroke: "var(--surface)" }));
    const d = 6, cx = X(r.ctx.rating), cy = y + 5;
    svg.append(s("path", { d: `M${cx},${cy - d} L${cx + d},${cy} L${cx},${cy + d} L${cx - d},${cy} Z`, style: "fill:var(--tts)", stroke: "var(--surface)" }));
    const delta = r.ctx.rating - r.blind.rating;
    svg.append(s("text", { x: W - 8, y: y + 4, "text-anchor": "end", class: "val", "font-weight": 600 }, (delta >= 0 ? "+" : "") + delta));
    hover(hit, `<b>${r.name}</b> (${META.questions[r.q].label})<br>Line only ${r.blind.rating} [${r.blind.ci.join(", ")}]<br>Contextual ${r.ctx.rating} [${r.ctx.ci.join(", ")}]<br>Change ${delta >= 0 ? "+" : ""}${delta}`);
  });
  const ax = s("g", { class: "axis" });
  ticks.forEach((t) => ax.append(s("text", { x: X(t), y: H - 10, "text-anchor": "middle" }, t)));
  svg.append(ax);
  $("#contextChart").replaceChildren(svg);
}

// ───────────────────────── MISC code colours ─────────────────────────
const CODE_FAM = { RES: "res", REC: "rec", QUO: "quo", QUC: "quc", GI: "gi", AF: "af", SU: "su", EC: "ec", RF: "rf",
  ADP: "ad", ADW: "ad", RCP: "ad", RCW: "ad", CO: "ad", DI: "ad", WA: "ad" };
const fam = (c) => CODE_FAM[c] || "other";
function codeChip(c) {
  return h("span", { class: "code", style: `background: var(--b-${fam(c)})`, title: META.codes[c] || c }, c);
}

// ───────────────────────── replies explorer ─────────────────────────
const instCache = {};
function setupExplore() {
  const sel = $("#instSelect");
  sel.replaceChildren(...INDEX.map((x) => h("option", { value: x.id },
    `${cap(x.topic.split(";")[0])}: “${x.client.slice(0, 70)}${x.client.length > 70 ? "…" : ""}”`)));
  sel.addEventListener("change", () => loadInstance(sel.value));
  loadInstance(INDEX[0].id);
}
const view = { codes: true, types: { human: true, s2s: true, text: true }, a: "human", b: "gemini38_live" };
async function loadInstance(id) {
  const box = $("#instView");
  if (!instCache[id]) { box.replaceChildren(h("p", { class: "loading" }, "Loading…")); instCache[id] = await getJSON(`data/instances/${id}.json`); }
  renderInstance(instCache[id]);
}
function renderInstance(d) {
  const box = $("#instView");
  const hist = d.history, shown = hist.slice(-2), earlier = hist.slice(0, -2);
  const turn = (t) => h("div", { class: "turn" }, h("span", { class: "who" }, t.speaker === "therapist" ? "Therapist" : "Client"), t.text);
  const dlg = h("div", { class: "dialogue" },
    earlier.length ? h("details", {}, h("summary", {}, `Show ${earlier.length} earlier turns`), earlier.map(turn)) : null,
    shown.map(turn),
    h("div", { class: "turn client-last" }, h("span", { class: "who" }, "Client's last turn (the systems respond to this)"), d.client));
  const controls = h("div", { class: "controls" },
    h("label", {}, h("input", { type: "checkbox", checked: view.codes, onchange: (e) => { view.codes = e.target.checked; renderInstance(d); } }), "Show MISC codes"),
    ...["human", "s2s", "text"].map((t) => h("label", {}, h("input", { type: "checkbox", checked: view.types[t], onchange: (e) => { view.types[t] = e.target.checked; renderInstance(d); } }), TYPE_NAME[t])));
  const legend = view.codes ? h("div", { class: "code-legend" }, ...META.fig4_codes.map((c) =>
    h("span", { style: `background: var(--c-${fam(c)})` }, h("b", {}, c), " ", META.codes[c]))) : null;
  const order = META.content_systems.filter((k) => view.types[stype(k)]);
  const cards = order.map((k) => {
    const r = d.replies[k], t = stype(k);
    const body = view.codes && r.misc.length
      ? h("p", {}, ...r.misc.map(([c, txt]) => h("span", { class: "utt", style: `background: var(--c-${fam(c)})`, title: META.codes[c] || c }, codeChip(c), txt, " ")))
      : h("p", {}, r.text);
    const types = new Set(r.misc.map((m) => m[0]));
    return h("div", { class: "reply" + (t === "human" ? " human" : "") + (lit(k) ? " polaris" : "") + (k === view.a || k === view.b ? " selected" : "") },
      h("span", { class: "typebar", style: `background:${typeColor(t)}` }),
      h("div", { class: "reply-head" }, h("b", {}, label(k)), h("span", { class: "meta" }, `${r.words} words, ${types.size} behaviour type${types.size === 1 ? "" : "s"}`)),
      body);
  });
  box.replaceChildren(
    h("div", { class: "inst-head" }, h("b", {}, d.id), ...d.topic.split(";").map((t) => h("span", { class: "tag" }, t.trim()))),
    dlg, controls, legend, h("div", { class: "replies" }, cards), judgeBox(d));
}
function judgeBox(d) {
  const opts = (cur) => META.content_systems.map((k) => h("option", { value: k, selected: k === cur }, label(k)));
  const out = h("div", { class: "verdicts" });
  const draw = () => {
    if (view.a === view.b) { out.replaceChildren(h("p", { class: "hint" }, "Pick two different systems.")); return; }
    const qs = ["understanding", "exploration", "respect_for_the_seekers_lead", "turn_form"];
    out.replaceChildren(...qs.map((q) => {
      const v = d.verdicts.find((x) => x[2] === q && ((x[0] === view.a && x[1] === view.b) || (x[0] === view.b && x[1] === view.a)));
      if (!v) return h("div", { class: "verdict" }, h("p", {}, "No verdict recorded."));
      const [, , , win, m, why] = v;
      const res = win === "tie" || m === 0 ? "Tie" : `${label(win)} better`;
      return h("div", { class: "verdict" },
        h("div", { class: "vh" }, h("span", { class: "vq" }, META.questions[q].label), h("span", { class: "vw" }, "→ " + res),
          m ? h("span", { class: "vm" }, h("span", { class: "margin-dots" }, "●".repeat(m) + "○".repeat(3 - m)), ` margin ${m} of 3`) : null),
        h("p", {}, relabel(why)));
    }));
  };
  const pick = (which) => h("select", { "aria-label": `System ${which}`, onchange: (e) => { view[which] = e.target.value; renderInstance(d); } }, opts(view[which]));
  draw();
  return h("div", { class: "judge-box" },
    h("h3", {}, "How did the judge compare two replies?"),
    h("div", { class: "pick" }, pick("a"), "vs", pick("b")),
    h("p", { class: "hint" }, "The judge never sees the replies at this stage, only the evidence it extracted from each (quoted spans)."),
    out);
}

// ───────────────────────── listen ─────────────────────────
const lview = { a: "gemini38_tts_ctx", b: "qwen3_omni" };
function setupListen() {
  const sel = $("#delSelect");
  sel.replaceChildren(...DELIV.map((d) => h("option", { value: d.id }, `${cap(d.topic.split(";")[0])}: “${d.line.slice(0, 60)}${d.line.length > 60 ? "…" : ""}”`)));
  sel.addEventListener("change", () => renderListen(DELIV.find((d) => d.id === sel.value)));
  renderListen(DELIV[0]);
  document.addEventListener("play", (e) => { document.querySelectorAll("audio").forEach((a) => { if (a !== e.target) a.pause(); }); }, true);
}
function renderListen(d) {
  const groups = [
    ["Speech-to-speech (hear the client audio)", ["gpt_realtime_21", "gpt_live_1", "gemini38_live", "qwen3_omni", "minicpm_o"]],
    ["Text-to-speech, line only", ["eleven_v3", "gpt4o_mini_tts", "gemini38_tts", "eleven_v4"]],
    ["Text-to-speech, with the conversation as direction", ["gpt4o_mini_tts_ctx", "gemini38_tts_ctx"]],
  ];
  const card = (k) => {
    const m = META.systems[k];
    return h("div", { class: "player" }, h("span", { class: "typebar", style: `background:${typeColor(m.type)}` }),
      h("b", {}, m.label), h("div", { class: "meta" }, [m.org, m.voice && "voice " + m.voice].filter(Boolean).join(", ")),
      h("audio", { controls: true, preload: "none", src: d.audio[k] }));
  };
  const out = h("div", { class: "verdicts" });
  const draw = () => {
    if (lview.a === lview.b) { out.replaceChildren(h("p", { class: "hint" }, "Pick two different renditions.")); return; }
    out.replaceChildren(...["naturalness_of_delivery", "text_voice_congruence"].map((q) => {
      const v = d.verdicts.find((x) => x[2] === q && ((x[0] === lview.a && x[1] === lview.b) || (x[0] === lview.b && x[1] === lview.a)));
      if (!v) return h("div", { class: "verdict" }, h("p", {}, "No verdict recorded."));
      const [first, second, , win, m, why] = v;
      const txt = why.replace(/Rendition_1/g, label(first)).replace(/Rendition_2/g, label(second));
      return h("div", { class: "verdict" },
        h("div", { class: "vh" }, h("span", { class: "vq" }, META.questions[q].label),
          h("span", { class: "vw" }, "→ " + (win === "tie" || m === 0 ? "Tie" : `${label(win)} better`)),
          m ? h("span", { class: "vm" }, h("span", { class: "margin-dots" }, "●".repeat(m) + "○".repeat(3 - m)), ` margin ${m} of 3`) : null),
        h("p", {}, relabel(txt)));
    }));
  };
  const opts = (cur) => META.delivery_systems.map((k) => h("option", { value: k, selected: k === cur }, label(k)));
  const pick = (w) => h("select", { "aria-label": `Rendition ${w}`, onchange: (e) => { lview[w] = e.target.value; draw(); } }, opts(lview[w]));
  draw();
  $("#delView").replaceChildren(
    h("div", { class: "line-box" },
      h("div", { class: "turn" }, h("span", { class: "who" }, "Client's last turn"), d.client),
      h("div", { class: "who", style: "margin-top:10px" }, h("span", { class: "who" }, "Therapist line, spoken by every system")),
      h("p", { class: "said" }, `“${d.line}”`)),
    ...groups.flatMap(([title, ks]) => [h("p", { class: "group-title" }, title), h("div", { class: "del-grid" }, ks.map(card))]),
    h("div", { class: "judge-box" }, h("h3", {}, "How did the judge compare two renditions?"),
      h("div", { class: "pick" }, pick("a"), "vs", pick("b")),
      h("p", { class: "hint" }, "The audio judge hears the client turn and both renditions."), out));
}

// ───────────────────────── behaviour charts ─────────────────────────
function heatmap(el, rowsDef, cols, value, opts) {
  const W = 760, R = 70, L = opts.left || 190, top = 78, cw = (W - L - R) / cols.length, ch = 30, H = top + rowsDef.length * ch + 6;
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": opts.aria });
  const max = opts.max || Math.max(...rowsDef.flatMap((r) => cols.map((c) => value(r, c))));
  cols.forEach((c, j) => {
    const x = L + j * cw + cw / 2;
    svg.append(s("text", { x, y: top - 10, "text-anchor": "start", transform: `rotate(-35 ${x} ${top - 10})`, class: "lab", "font-size": 12,
      "font-weight": c === "human" ? 600 : 400 }, label(c)));
  });
  const best = {};
  cols.forEach((c) => { best[c] = rowsDef.reduce((b, r) => (value(r, c) > value(b, c) ? r : b), rowsDef[0]); });
  rowsDef.forEach((r, i) => {
    const y = top + i * ch;
    const lab = s("text", { x: L - 10, y: y + ch / 2 + 4, "text-anchor": "end", class: "lab", "font-size": 12 }, opts.rowLabel(r));
    if (opts.rowCode) lab.append(s("tspan", { dx: 6, "font-weight": 700, fill: opts.colorFor(r) }, opts.rowCode(r)));
    svg.append(lab);
    cols.forEach((c, j) => {
      const v = value(r, c), x = L + j * cw;
      const a = v <= 0 ? 0 : 0.08 + 0.82 * Math.sqrt(v / max);
      const cell = s("rect", { x: x + 1.5, y: y + 1.5, width: cw - 3, height: ch - 3, rx: 3,
        style: v <= 0 ? "fill:var(--bg-alt)" : `fill:${opts.colorFor ? opts.colorFor(r) : opts.color}; fill-opacity:${a.toFixed(2)}`,
        stroke: best[c] === r && v > 0 ? "var(--ink)" : "none", "stroke-width": 1.6 });
      svg.append(cell);
      svg.append(s("text", { x: x + cw / 2, y: y + ch / 2 + 4, "text-anchor": "middle", "font-size": 11.5, "pointer-events": "none",
        style: `fill:${a > 0.6 ? "#fff" : "var(--ink)"}`, "font-weight": best[c] === r && v > 0 ? 700 : 400 }, v > 0 && v < 1 ? "<1" : Math.round(v)));
      hover(cell, opts.tip(r, c, v));
    });
  });
  el.replaceChildren(svg);
}
function behaviourCharts() {
  const cols = META.content_systems;
  const MISC_COLOR = { RES: "#2e8b57", REC: "#1d7a46", QUO: "#5b4bc4", QUC: "#8577d1", GI: "#3a78c9",
    AF: "#c99a12", SU: "#6b9e3a", EC: "#22958a", RF: "#cf4683", ADP: "#c9505f" };
  heatmap($("#miscChart"), META.fig4_codes, cols, (code, sys) => MISC[sys].pct[code], {
    aria: "MISC codes by system", max: 90, left: 190,
    colorFor: (c) => MISC_COLOR[c] || "#888", rowLabel: (c) => META.codes[c], rowCode: (c) => c,
    tip: (c, sys, v) => `<b>${esc(label(sys))}</b><br>${v > 0 && v < 1 ? "<1" : v}% of replies contain <b>${esc(META.codes[c])}</b> (${c})`,
  });
  $("#miscTypes").innerHTML = "Mean distinct behaviour types per reply (codes above): " + cols.map((k) => `<b>${esc(label(k))}</b> ${MISC[k].types.toFixed(1)}`).join(", ");
  // length
  (() => {
    const rows = [...cols].sort((a, b) => STYLE.systems[a].median - STYLE.systems[b].median);
    const W = 760, L = 170, R = 20, rowH = 30, top = 8, H = top + rows.length * rowH + 30;
    const xMax = Math.max(...rows.flatMap((k) => STYLE.systems[k].lengths)), X = (v) => L + (v / xMax) * (W - L - R);
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Reply length by system" });
    const ticks = niceTicks(0, xMax, 5), g = s("g", { class: "grid" });
    ticks.forEach((t) => g.append(s("line", { x1: X(t), x2: X(t), y1: 0, y2: H - 24 })));
    svg.append(g);
    rows.forEach((k, i) => {
      const st = STYLE.systems[k], y = top + i * rowH + rowH / 2, t = stype(k), c = typeColor(t);
      const hit = s("rect", { class: "row-hit", x: 0, y: y - rowH / 2, width: W, height: rowH });
      svg.append(hit, s("text", { x: L - 12, y: y + 4, "text-anchor": "end", class: "lab" + (t === "human" ? " human" : "") }, label(k)));
      svg.append(s("line", { x1: X(Math.min(...st.lengths)), x2: X(Math.max(...st.lengths)), y1: y, y2: y, style: `stroke:${c}`, "stroke-opacity": 0.45, "stroke-width": 1.5 }));
      svg.append(s("rect", { x: X(st.q1), y: y - 6, width: Math.max(2, X(st.q3) - X(st.q1)), height: 12, rx: 3, style: `fill:${c}`, "fill-opacity": 0.3 }));
      svg.append(marker(t, X(st.median), y, 5));
      hover(hit, `<b>${esc(label(k))}</b><br>Median ${st.median} words, IQR ${Math.round(st.q1)}–${Math.round(st.q3)}, range ${Math.min(...st.lengths)}–${Math.max(...st.lengths)}`);
    });
    const ax = s("g", { class: "axis" });
    ticks.forEach((t) => ax.append(s("text", { x: X(t), y: H - 8, "text-anchor": "middle" }, t)));
    svg.append(ax);
    $("#lengthChart").replaceChildren(svg);
  })();
  // openers
  (() => {
    const rows = [...cols].sort((a, b) => STYLE.systems[a].top_opener_pct - STYLE.systems[b].top_opener_pct);
    const W = 760, L = 170, R = 50, rowH = 30, top = 8, H = top + rows.length * rowH + 30, X = (v) => L + (v / 60) * (W - L - R);
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Share of replies starting with the top opener" });
    const g = s("g", { class: "grid" });
    [0, 20, 40, 60].forEach((t) => g.append(s("line", { x1: X(t), x2: X(t), y1: 0, y2: H - 24 })));
    svg.append(g);
    rows.forEach((k, i) => {
      const st = STYLE.systems[k], y = top + i * rowH + rowH / 2, t = stype(k);
      const hit = s("rect", { class: "row-hit", x: 0, y: y - rowH / 2, width: W, height: rowH });
      svg.append(hit, s("text", { x: L - 12, y: y + 4, "text-anchor": "end", class: "lab" + (t === "human" ? " human" : "") }, label(k)));
      svg.append(s("line", { x1: X(0), x2: X(st.top_opener_pct), y1: y, y2: y, style: `stroke:${typeColor(t)}`, "stroke-width": 2 }));
      svg.append(marker(t, X(st.top_opener_pct), y, 5));
      svg.append(s("text", { x: X(st.top_opener_pct) + 10, y: y + 4, class: "val" }, `${Math.round(st.top_opener_pct)}%`));
      hover(hit, `<b>${esc(label(k))}</b><br>Most frequent opener: “${esc(st.top_opener)}…” (${st.top_opener_pct}%)<br>Next: ` +
        st.openers.slice(1).map(([o, n]) => `“${esc(o)}…” (${n})`).join(", "));
    });
    const ax = s("g", { class: "axis" });
    [0, 20, 40, 60].forEach((t) => ax.append(s("text", { x: X(t), y: H - 8, "text-anchor": "middle" }, t + "%")));
    svg.append(ax);
    $("#openerChart").replaceChildren(svg);
  })();
  // stock phrases
  const phrases = Object.keys(STYLE.phrases).filter((p) => cols.some((k) => STYLE.systems[k].stock[p] >= 5))
    .sort((a, b) => Math.max(...cols.map((k) => STYLE.systems[k].stock[b])) - Math.max(...cols.map((k) => STYLE.systems[k].stock[a])));
  heatmap($("#stockChart"), phrases, cols, (p, k) => STYLE.systems[k].stock[p], {
    aria: "Stock empathy phrases by system", color: "var(--s2s)", left: 230,
    rowLabel: (p) => `“${STYLE.phrases[p]}”`,
    tip: (p, k, v) => `<b>${esc(label(k))}</b><br>“${esc(STYLE.phrases[p])}” (and variants) in ${v}% of replies`,
  });
}

// ───────────────────────── agreement & topics ─────────────────────────
function agreementChart() {
  const rows = [
    ["Content", "Reflects the client (understanding)", 0.63, 0.67, 0.71],
    ["Content", "Invites more (exploration)", 0.76, 0.77, 0.85],
    ["Content", "Respects choice (respect for lead)", 0.95, 0.94, 0.93],
    ["Content", "Works as one turn (turn-form)", 0.73, 0.79, 0.63],
    ["Delivery", "Sounds natural (naturalness)", 0.57, 0.59, 0.42],
    ["Delivery", "Voice fits the words (text-voice)", 0.42, 0.45, 0.38],
  ];
  const leg = $("#agreeLegend");
  leg.replaceChildren(
    h("span", {}, s("svg", { width: 12, height: 14 }, s("line", { x1: 6, x2: 6, y1: 1, y2: 13, stroke: "var(--ink)", "stroke-width": 2.5 })), "Human–human"),
    h("span", {}, s("svg", { width: 12, height: 12 }, s("circle", { cx: 6, cy: 6, r: 5, fill: "var(--text-only)" })), "Judge–rater 1"),
    h("span", {}, s("svg", { width: 12, height: 12 }, s("rect", { x: 1, y: 1, width: 10, height: 10, fill: "var(--s2s)" })), "Judge–rater 2"));
  const W = 760, L = 280, R = 30, rowH = 36, top = 8, H = top + rows.length * rowH + 32, x0 = 0.3, x1 = 1;
  const X = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Judge and human agreement" });
  const g = s("g", { class: "grid" });
  [0.4, 0.6, 0.8, 1.0].forEach((t) => g.append(s("line", { x1: X(t), x2: X(t), y1: 0, y2: H - 26 })));
  svg.append(g);
  rows.forEach(([track, name, hh, j1, j2], i) => {
    const y = top + i * rowH + rowH / 2;
    if (track === "Delivery") svg.append(s("rect", { x: 0, y: y - rowH / 2, width: W, height: rowH, style: "fill:var(--bg-alt)" }));
    const hit = s("rect", { class: "row-hit", x: 0, y: y - rowH / 2, width: W, height: rowH });
    svg.append(hit, s("text", { x: L - 14, y: y + 4, "text-anchor": "end", class: "lab" }, name));
    svg.append(s("line", { x1: X(Math.min(hh, j1, j2)), x2: X(Math.max(hh, j1, j2)), y1: y, y2: y, stroke: "var(--line)", "stroke-width": 2 }));
    svg.append(s("line", { x1: X(hh), x2: X(hh), y1: y - 9, y2: y + 9, stroke: "var(--ink)", "stroke-width": 2.5 }));
    svg.append(s("circle", { cx: X(j1), cy: y, r: 5.5, fill: "var(--text-only)", stroke: "var(--surface)" }));
    svg.append(s("rect", { x: X(j2) - 5, y: y - 5, width: 10, height: 10, fill: "var(--s2s)", stroke: "var(--surface)" }));
    hover(hit, `<b>${esc(name)}</b> (${track})<br>Human–human ${hh.toFixed(2)}<br>Judge–rater 1 ${j1.toFixed(2)}<br>Judge–rater 2 ${j2.toFixed(2)}`);
  });
  const ax = s("g", { class: "axis" });
  [0.4, 0.6, 0.8, 1.0].forEach((t) => ax.append(s("text", { x: X(t), y: H - 12, "text-anchor": "middle" }, t.toFixed(1))));
  ax.append(s("text", { x: (L + W - R) / 2, y: H + 4, "text-anchor": "middle" }, "Agreement (Gwet's AC2, ordinal)"));
  svg.append(ax);
  $("#agreeChart").replaceChildren(svg);
}
// ───────────────────────── client tone ─────────────────────────
const TONE_COLOR = { gemini38_live: "#2a78d6", gpt_realtime_21: "#7b5cc7", qwen3_omni: "#12957a", minicpm_o: "#0f8fa8" };
const QLAB = { understanding: "Understanding", exploration: "Exploration", respect_for_the_seekers_lead: "Respect for lead", turn_form: "Turn-form" };
function setupTone(T) {
  // examples
  const sel = $("#toneSelect");
  sel.replaceChildren(...T.examples.map((e) => h("option", { value: e.id }, `${cap(e.topic.split(";")[0])}: “${e.client.slice(0, 60)}${e.client.length > 60 ? "…" : ""}”`)));
  const draw = (e) => {
    const turn = (t) => h("div", { class: "turn" }, h("span", { class: "who" }, t.speaker === "therapist" ? "Therapist" : "Client"), t.text);
    const col = (cond, title, body) => h("div", { class: "tone-col " + cond }, h("div", { class: "cond" }, title), ...body);
    $("#toneView").replaceChildren(
      h("div", { class: "dialogue" }, e.history.map(turn),
        h("div", { class: "turn client-last" }, h("span", { class: "who" }, "Client's last turn, in two voices"), e.client)),
      h("div", { class: "tone-pair" },
        col("neutral", "Neutral client", [h("audio", { controls: true, preload: "none", src: e.client_audio.neutral })]),
        col("extreme", "Distressed client", [h("audio", { controls: true, preload: "none", src: e.client_audio.extreme })])),
      ...T.models.flatMap((m) => [h("div", { class: "tone-model" }, label(m)),
        h("div", { class: "tone-pair" }, ["neutral", "extreme"].map((c) => {
          const r = e.replies[m][c];
          return col(c, `${c === "neutral" ? "After the neutral client" : "After the distressed client"} (${r.words} words)`,
            [h("p", {}, r.text), h("audio", { controls: true, preload: "none", src: r.audio })]);
        }))]));
  };
  sel.addEventListener("change", () => draw(T.examples.find((e) => e.id === sel.value)));
  draw(T.examples[0]);
}

// ───────────────────────── latency ─────────────────────────
const CLOCK = { client: "end of the client clip", request: "request sent", line: "line sent" };
function latencyChart(el, P, rows) {
  rows = [...rows].sort((a, b) => a.median - b.median);
  const W = 760, L = 230, R = 150, rowH = 30, top = 28, H = top + rows.length * rowH + 34;
  const lo = Math.min(...rows.map((r) => r.q1 ?? r.median), P.target), hi = Math.max(...rows.map((r) => r.q3 ?? r.median), P.target);
  const l0 = Math.log(lo / 1.35), l1 = Math.log(hi * 1.35);
  const X = (v) => L + ((Math.log(v) - l0) / (l1 - l0)) * (W - L - R);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${P.tab}: median response time` });
  const ticks = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20].filter((t) => Math.log(t) >= l0 && Math.log(t) <= l1);
  const g = s("g", { class: "grid" });
  ticks.forEach((t) => g.append(s("line", { x1: X(t), x2: X(t), y1: top - 4, y2: H - 28 })));
  svg.append(g);
  svg.append(s("text", { x: W - 78, y: 14, "text-anchor": "end", class: "colhead" }, "Median"),
    s("text", { x: W - 8, y: 14, "text-anchor": "end", class: "colhead" }, "Rating"));
  rows.forEach((r, i) => {
    const y = top + i * rowH + rowH / 2, c = typeColor(r.type), polaris = r.system === "polaris6";
    if (polaris) svg.append(s("rect", { class: "polaris-band", x: 0, y: y - rowH / 2, width: W, height: rowH, rx: 4 }));
    const hit = s("rect", { class: "row-hit", x: 0, y: y - rowH / 2, width: W, height: rowH, rx: 4 });
    svg.append(hit);
    svg.append(s("text", { x: L - 14, y: y + 4, "text-anchor": "end", class: "lab" + (polaris ? " human" : "") }, r.label));
    if (r.q1 != null) {
      svg.append(s("line", { x1: X(r.q1), x2: X(r.q3), y1: y, y2: y, style: `stroke:${c}`, "stroke-width": 2 }));
      [r.q1, r.q3].forEach((v) => svg.append(s("line", { x1: X(v), x2: X(v), y1: y - 4, y2: y + 4, style: `stroke:${c}`, "stroke-width": 1.5 })));
    }
    svg.append(marker(r.type, X(r.median), y, 5.5));
    svg.append(s("text", { x: W - 78, y: y + 4, "text-anchor": "end", class: "val" }, `${r.median.toFixed(2)} s`));
    svg.append(s("text", { x: W - 8, y: y + 4, "text-anchor": "end", class: "val" }, r.pooled));
    hover(hit, () => `<b>${esc(r.label)}</b> (${TYPE_NAME[r.type]})<br>Median ${r.median.toFixed(3)} s` +
      (r.q1 != null ? `<br>Middle half of calls: ${r.q1.toFixed(2)}–${r.q3.toFixed(2)} s<br>90th percentile ${r.p90.toFixed(2)} s, ${r.n} calls` : "") +
      `<br>Clock starts: ${CLOCK[r.clock]}<br>Pooled ${P.track} rating ${r.pooled}` + (r.note ? `<br><span class="tip-note">${esc(r.note)}</span>` : ""));
  });
  svg.append(s("line", { x1: X(P.target), x2: X(P.target), y1: top - 4, y2: H - 28, stroke: "var(--muted)", "stroke-dasharray": "4 3" }));
  svg.append(s("text", { x: X(P.target) + 5, y: top + 6, class: "axis-note" }, P.target_label));
  const ax = s("g", { class: "axis" });
  ticks.forEach((t) => ax.append(s("text", { x: X(t), y: H - 12, "text-anchor": "middle" }, t < 1 ? `${t * 1000} ms` : `${t} s`)));
  ax.append(s("text", { x: (L + W - R) / 2, y: H + 4, "text-anchor": "middle" }, "Median seconds (log scale); bars span the middle half of calls"));
  svg.append(ax);
  el.replaceChildren(svg);
}
function setupLatency(LAT) {
  const tabs = $("#latTabs");
  const select = (id) => {
    const P = LAT.panels.find((p) => p.id === id), rows = LAT.rows[id];
    tabs.querySelectorAll(".tab").forEach((b) => b.setAttribute("aria-selected", b.dataset.p === id));
    $("#latDesc").textContent = P.desc;
    legendTypes($("#latLegend"), [...new Set(rows.map((r) => r.type))]);
    latencyChart($("#latChart"), P, rows);
    $("#latFoot").textContent = LAT.rating_note;
  };
  LAT.panels.forEach((p) => tabs.append(h("button", { class: "tab", role: "tab", "data-p": p.id, onclick: () => select(p.id) }, p.tab)));
  select(LAT.panels[0].id);
}

// ───────────────────────── boot ─────────────────────────
$("#copyBib").addEventListener("click", async (e) => {
  try { await navigator.clipboard.writeText($("#bibtex").textContent); e.target.textContent = "Copied"; }
  catch (err) { e.target.textContent = "Select and copy above"; }
  setTimeout(() => { e.target.textContent = "Copy BibTeX"; }, 1800);
});
Promise.all(["meta", "rankings", "misc", "style", "instances_index", "delivery_examples", "client_tone", "latency"].map((n) => getJSON(`data/${n}.json`)))
  .then(([meta, rank, misc, style, index, deliv, tone, lat]) => {
    META = meta; RANK = rank; MISC = misc; STYLE = style; INDEX = index; DELIV = deliv;
    setupResults(); setupExplore(); setupListen(); setupTone(tone); behaviourCharts(); setupLatency(lat); agreementChart();
  })
  .catch((err) => {
    document.querySelectorAll(".chart").forEach((c) => { c.innerHTML = '<p class="loading">Could not load the data. If you opened this file directly, serve the folder over HTTP (for example <code>python3 -m http.server</code>).</p>'; });
    console.error(err);
  });
})();
