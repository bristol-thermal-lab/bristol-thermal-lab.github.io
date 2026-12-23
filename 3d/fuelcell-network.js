// HT-PEM fuel cell: equivalent thermal network, along-channel results, thermal impedance and grid study.
// Mounts into <div id="fuelcell-network"></div>. Bundled by Vite into assets/3d/fuelcell-network.js.
import {
  solve, polarisation, ocv, fosterNetwork, condenseFoster, zth, sourceVector, layerResistances, gci,
  DEFAULTS, CALIBRATION, E_TH,
  impedance, drt, eisTimes, spreadingGdl, rChannel, stepResponse, o2Gdl2D, vlb, ribChannel, acidLoss, foamAt, pressureDrop, ageing, ACID_FIELD,
} from "./fuelcell-model.js";

const GRID = { ny: 40, nx: 8 }; // chosen by the grid study below
const LAYER_NAMES = { plateA: "Plate", gdlA: "GDL", clA: "CL", mem: "Membrane", clC: "CL", gdlC: "GDL", plateC: "Plate" };
const LAYERS = Object.keys(LAYER_NAMES);

// ------------------------------------------------------------------ theme
function theme() {
  const cs = getComputedStyle(document.documentElement);
  const v = (n, d) => (cs.getPropertyValue(n) || d).trim() || d;
  return {
    text: v("--text", "#3e4146"), gray: v("--gray", "#8a847c"), line: v("--light-gray", "#d2cbc1"),
    primary: v("--primary", "#6d8593"), font: v("--code", "monospace"),
    hot: "#c0755f", warm: "#d9a275", cool: "#7f9fb0", green: "#8fae8b", violet: "#8b7a9c",
  };
}
// cool-to-hot colour for temperatures
function tColor(t01) {
  const stops = [[0, [127, 159, 176]], [0.5, [217, 199, 143]], [0.8, [217, 162, 117]], [1, [181, 104, 90]]];
  t01 = Math.min(1, Math.max(0, t01));
  for (let k = 1; k < stops.length; k++) {
    if (t01 <= stops[k][0]) {
      const [a, ca] = stops[k - 1], [b, cb] = stops[k];
      const u = (t01 - a) / (b - a);
      return `rgb(${ca.map((c, j) => Math.round(c + (cb[j] - c) * u)).join(",")})`;
    }
  }
  return "rgb(181,104,90)";
}

// ------------------------------------------------------------------ small canvas chart helper
function niceTicks(min, max, n = 5) {
  const span = max - min, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n) || step0;
  const out = [];
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}
function fmtTick(v) {
  if (v === 0) return "0";
  const a = Math.abs(v);
  if (a >= 1000 || a < 0.01) return v.toExponential(0).replace("e+", "e");
  return String(+v.toPrecision(3));
}
function drawChart(cv, cfg) {
  const T = theme();
  const pr = Math.min(window.devicePixelRatio || 1, 2);
  const W = cv.clientWidth, H = cv.clientHeight;
  if (!W || !H) return;
  cv.width = W * pr; cv.height = H * pr;
  const ctx = cv.getContext("2d");
  ctx.setTransform(pr, 0, 0, pr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.font = `11px ${T.font}`;
  // lay out the legend first so it can wrap on narrow screens
  const legRows = [];
  if (cfg.legend) {
    let row = [], x = 0;
    const avail = W - 60 - (cfg.y2 ? 52 : 14) - 8;
    for (const it of cfg.legend) {
      const w = 28 + ctx.measureText(it[0]).width;
      if (row.length && x + w > avail) { legRows.push(row); row = []; x = 0; }
      row.push(it); x += w;
    }
    if (row.length) legRows.push(row);
  }
  const m = { l: 52, r: cfg.y2 ? 52 : 14, t: 14 + Math.max(0, legRows.length - 1) * 15, b: 40 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  if (cfg.equal) cfg = { ...cfg, y: { ...cfg.y, max: cfg.y.min + ((cfg.x.max - cfg.x.min) * ph) / pw } }; // equal scales (Nyquist)
  const ax = (a) => {
    const lg = !!a.log;
    const lo = lg ? Math.log10(a.min) : a.min, hi = lg ? Math.log10(a.max) : a.max;
    return { ...a, f: (v) => ((lg ? Math.log10(v) : v) - lo) / (hi - lo) };
  };
  const X = ax(cfg.x), Y = ax(cfg.y), Y2 = cfg.y2 ? ax(cfg.y2) : null;
  const px = (v) => m.l + X.f(v) * pw, py = (v, a = Y) => m.t + (1 - a.f(v)) * ph;
  ctx.font = `11px ${T.font}`;
  ctx.lineWidth = 1;
  // bands (e.g. layers)
  for (const b of cfg.bands || []) {
    ctx.fillStyle = b.color;
    ctx.fillRect(px(b.x0), m.t, px(b.x1) - px(b.x0), ph);
    if (b.label) {
      ctx.fillStyle = T.gray; ctx.textAlign = "center";
      ctx.fillText(b.label, (px(b.x0) + px(b.x1)) / 2, m.t + ph + 14);
    }
  }
  // grid + ticks
  ctx.strokeStyle = T.line; ctx.fillStyle = T.gray;
  const xt = cfg.x.ticks || (X.log ? logTicks(cfg.x.min, cfg.x.max) : niceTicks(cfg.x.min, cfg.x.max, 6));
  if (!cfg.bands || cfg.x.ticks) {
    ctx.textAlign = "center";
    for (const v of xt) {
      const x = px(v);
      ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(x, m.t); ctx.lineTo(x, m.t + ph); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillText(cfg.x.fmt ? cfg.x.fmt(v) : fmtTick(v), x, m.t + ph + 14);
    }
  }
  const yt = Y.log ? logTicks(cfg.y.min, cfg.y.max) : niceTicks(cfg.y.min, cfg.y.max, 5);
  ctx.textAlign = "right";
  for (const v of yt) {
    const y = py(v);
    ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(m.l, y); ctx.lineTo(m.l + pw, y); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillText(cfg.y.fmt ? cfg.y.fmt(v) : fmtTick(v), m.l - 6, y + 4);
  }
  if (Y2) {
    ctx.textAlign = "left";
    for (const v of niceTicks(cfg.y2.min, cfg.y2.max, 5)) ctx.fillText(fmtTick(v), m.l + pw + 6, py(v, Y2) + 4);
  }
  ctx.strokeStyle = T.gray; ctx.strokeRect(m.l, m.t, pw, ph);
  // axis labels
  ctx.fillStyle = T.text; ctx.textAlign = "center";
  ctx.fillText((W < 480 && cfg.x.short) || cfg.x.label || "", m.l + pw / 2, H - 6);
  ctx.save(); ctx.translate(12, m.t + ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(cfg.y.label || "", 0, 0); ctx.restore();
  if (Y2) { ctx.save(); ctx.translate(W - 8, m.t + ph / 2); ctx.rotate(Math.PI / 2); ctx.fillText(cfg.y2.label || "", 0, 0); ctx.restore(); }
  // clip plot area
  ctx.save(); ctx.beginPath(); ctx.rect(m.l, m.t, pw, ph); ctx.clip();
  for (const v of cfg.vlines || []) {
    ctx.strokeStyle = v.color; ctx.setLineDash(v.dash || [4, 3]); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(px(v.x), m.t); ctx.lineTo(px(v.x), m.t + ph); ctx.stroke(); ctx.setLineDash([]);
    if (v.label) { ctx.save(); ctx.fillStyle = v.color; ctx.translate(px(v.x) - 3, m.t + ph - 4); ctx.rotate(-Math.PI / 2); ctx.textAlign = "left"; ctx.fillText(v.label, 0, 0); ctx.restore(); }
  }
  for (const h of cfg.hlines || []) {
    ctx.strokeStyle = h.color; ctx.lineWidth = 1; ctx.setLineDash(h.dash || []);
    ctx.beginPath(); ctx.moveTo(m.l, py(h.y)); ctx.lineTo(m.l + pw, py(h.y)); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const s of cfg.areas || []) { // filled band between two curves on the same x points
    ctx.fillStyle = s.color; ctx.globalAlpha = s.alpha ?? 0.75;
    ctx.beginPath();
    s.top.forEach(([x, y], k) => (k ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))));
    for (let k = s.bot.length - 1; k >= 0; k--) ctx.lineTo(px(s.bot[k][0]), py(s.bot[k][1]));
    ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
  }
  for (const s of cfg.series) {
    const a = s.y2 ? Y2 : Y;
    ctx.strokeStyle = s.color; ctx.lineWidth = s.width || 1.8; ctx.setLineDash(s.dash || []);
    ctx.beginPath();
    s.pts.forEach(([x, y], k) => (k ? ctx.lineTo(px(x), py(y, a)) : ctx.moveTo(px(x), py(y, a))));
    ctx.stroke(); ctx.setLineDash([]);
    if (s.dots) {
      ctx.fillStyle = s.color;
      for (const [x, y] of s.pts) { ctx.beginPath(); ctx.arc(px(x), py(y, a), 3, 0, 7); ctx.fill(); }
    }
    for (const [x, y, lab] of s.tags || []) {
      ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(px(x), py(y, a), 3, 0, 7); ctx.fill();
      ctx.fillStyle = T.text; ctx.textAlign = "left"; ctx.fillText(lab, px(x) + 5, py(y, a) - 5);
    }
  }
  for (const mk of cfg.markers || []) {
    const a = mk.y2 ? Y2 : Y;
    ctx.fillStyle = mk.color; ctx.strokeStyle = mk.color;
    ctx.beginPath();
    if (mk.shape === "square") ctx.rect(px(mk.x) - 4, py(mk.y, a) - 4, 8, 8); else ctx.arc(px(mk.x), py(mk.y, a), 4.5, 0, 7);
    mk.hollow ? ctx.stroke() : ctx.fill();
    if (mk.label) { ctx.fillStyle = T.text; ctx.textAlign = mk.align || "left"; ctx.fillText(mk.label, px(mk.x) + (mk.align === "right" ? -8 : 8), py(mk.y, a) - 6); }
  }
  ctx.restore();
  // legend
  legRows.forEach((row, r) => {
    ctx.textAlign = "left"; let x = m.l + 8; const y = (r === legRows.length - 1 ? m.t + 12 : 12 + r * 15);
    for (const [label, color, dash, box] of row) {
      if (box) { ctx.fillStyle = color; ctx.globalAlpha = 0.75; ctx.fillRect(x + 2, y - 9, 12, 10); ctx.globalAlpha = 1; }
      else { ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + 16, y - 4); ctx.stroke(); ctx.setLineDash([]); }
      ctx.fillStyle = T.text; ctx.fillText(label, x + 20, y);
      x += 28 + ctx.measureText(label).width;
    }
  });
}
function logTicks(min, max) {
  const out = [];
  for (let e = Math.floor(Math.log10(min)); e <= Math.ceil(Math.log10(max)); e++) { const v = Math.pow(10, e); if (v >= min * 0.999 && v <= max * 1.001) out.push(v); }
  return out;
}

// voltage loss breakdown items, stacked from the cell voltage upwards
const VLB = [
  { key: "other", label: "Electronic and contact resistance", short: "contacts", group: "ohmic", color: "#b9b1a6" },
  { key: "mem", label: "Membrane proton resistance", short: "membrane", group: "ohmic", color: "#8b7a9c" },
  { key: "prot", label: "Proton transport in the cathode CL", short: "CL protons", group: "ohmic (ionic)", color: "#b7a7c9" },
  { key: "hor", label: "Hydrogen oxidation (anode)", short: "HOR", group: "kinetic", color: "#8fae8b" },
  { key: "film", label: "O₂ through the acid film (R_NP)", short: "acid film", group: "O₂ transport", color: "#c0755f" },
  { key: "gas", label: "O₂ through channel, GDL and under the ribs (R_P)", short: "gas path", group: "O₂ transport", color: "#d9a275" },
  { key: "chan", label: "O₂ used up along the channel (kinetic)", short: "O₂ depletion", group: "down the channel", color: "#e3c38f" },
  { key: "xover", label: "H₂ crossover burnt at the cathode", short: "crossover", group: "kinetic", color: "#9db7a0" },
  { key: "kin", label: "ORR kinetics at inlet O₂", short: "ORR kinetics", group: "kinetic", color: "#7f9fb0" },
  { key: "thermoO2", label: "Nernst: O₂ used up along the channel", short: "Nernst O₂", group: "down the channel", color: "#c9d6dd" },
  { key: "thermoW", label: "Nernst: product water", short: "Nernst H₂O", group: "down the channel", color: "#dfe6ea" },
];

// ------------------------------------------------------------------ mount
function mount(root) {
  root.innerHTML = "";
  const params = { ...DEFAULTS };
  const state = { i: 0.4 };
  const controls = [
    { key: "i", label: "Current density", min: 0.05, max: 1.0, step: 0.01, unit: "A cm⁻²", fmt: (v) => v.toFixed(2), target: state },
    { key: "Tin", label: "Coolant inlet", min: 140, max: 180, step: 1, unit: "°C", fmt: (v) => v.toFixed(0) },
    { key: "lamAir", label: "Air stoichiometry", min: 1.5, max: 4, step: 0.1, unit: "", fmt: (v) => v.toFixed(1) },
    { key: "hCool", label: "Coolant h", min: Math.log10(500), max: Math.log10(20000), step: 0.01, unit: "W m⁻² K⁻¹", log: true, fmt: (v) => Math.round(v).toLocaleString("en-GB") },
    { key: "kGdl", label: "GDL k", min: 0.2, max: 1.7, step: 0.05, unit: "W m⁻¹ K⁻¹", fmt: (v) => v.toFixed(2) },
    { key: "RcTh", label: "Plate/GDL contact", min: 0.2e-4, max: 6e-4, step: 0.1e-4, unit: "K cm² W⁻¹", fmt: (v) => (v * 1e4).toFixed(1) },
    { key: "gdlAniso", label: "GDL in-plane / through-plane k", min: 1, max: 15, step: 0.5, unit: "×", fmt: (v) => v.toFixed(1) },
    { key: "SrevA", label: "Anode share of reaction entropy", min: 0, max: 70, step: 1, unit: "J mol⁻¹ K⁻¹", fmt: (v) => v.toFixed(0) },
  ];

  const sliders = {}; // key -> [{inp, show, c}]
  function addSlider(c, parent) {
    const lab = el("label", "fn-ctl");
    const tgt = c.target || params;
    const val = c.log ? Math.log10(tgt[c.key]) : tgt[c.key];
    lab.innerHTML = `<span>${c.label}</span><input type="range" min="${c.min}" max="${c.max}" step="${c.step}" value="${val}"><b></b>`;
    const inp = lab.querySelector("input"), out = lab.querySelector("b");
    inp.setAttribute("aria-label", c.label);
    const show = () => { out.textContent = c.fmt(tgt[c.key]) + (c.unit ? " " + c.unit : ""); };
    inp.addEventListener("input", () => {
      const v = parseFloat(inp.value);
      tgt[c.key] = c.log ? Math.pow(10, v) : v;
      for (const o of sliders[c.key]) { if (o.inp !== inp) o.inp.value = inp.value; o.show(); }
      schedule(c.key !== "i");
    });
    show();
    (sliders[c.key] ||= []).push({ inp, show, c });
    parent.appendChild(lab);
  }
  const ui = el("div", "fn-ui");
  for (const c of controls) addSlider(c, ui);
  const reset = el("button", "fn-btn", "Reset");
  reset.type = "button";
  reset.addEventListener("click", () => {
    Object.assign(params, DEFAULTS); state.i = 0.4;
    for (const k in sliders) for (const { inp, show, c } of sliders[k]) { const t = c.target || params; inp.value = c.log ? Math.log10(t[k]) : t[k]; show(); }
    schedule(true);
  });
  ui.appendChild(reset);
  root.appendChild(ui);

  const readout = el("div", "fn-readout");
  root.appendChild(readout);

  // network diagram
  const netCard = card("Equivalent thermal network at the hottest point of the cell", "fn-wide");
  const svgWrap = el("div", "fn-svg");
  netCard.body.appendChild(svgWrap);
  const netTable = el("div", "fn-table");
  netCard.body.appendChild(netTable);
  root.appendChild(netCard.el);

  const grid = el("div", "fn-grid");
  root.appendChild(grid);
  const cProfile = chartCard(grid, "Temperature through the cell");
  const cChannel = chartCard(grid, "Along the channel (inlet → outlet)");
  const cPol = chartCard(grid, "Polarisation curve");
  const cZth = chartCard(grid, "Thermal impedance of the cathode catalyst layer");
  const cVlb = chartCard(grid, "Voltage loss breakdown against current");
  const vlbCard = card("Voltage loss breakdown at the operating point"), vlbBox = el("div", "fn-table");
  vlbCard.body.appendChild(vlbBox); grid.appendChild(vlbCard.el);
  const fosterBox = el("div", "fn-table");
  cZth.card.body.appendChild(fosterBox);

  const gridCard = card("Grid independence", "fn-wide");
  const gGrid = el("div", "fn-grid");
  gridCard.body.appendChild(gGrid);
  const cGy = chartCard(gGrid, "Segments along the channel (8 volumes per layer)", true);
  const cGx = chartCard(gGrid, "Finite volumes per layer through the cell (40 segments)", true);
  const gTable = el("div", "fn-table");
  gridCard.body.appendChild(gTable);
  root.appendChild(gridCard.el);

  // electrochemical impedance block (separate host further down the page)
  // the lower blocks compute only while they are near the screen, so that a slider move stays quick
  const near = new Map();
  const whenNear = (host, run) => {
    if (!host) return;
    near.set(host, false);
    new IntersectionObserver((es) => { near.set(host, es[es.length - 1].isIntersecting); if (near.get(host)) run(); }, { rootMargin: "400px" }).observe(host);
  };
  const eisHost = document.getElementById("fuelcell-eis");
  let eis = null;
  const E = {};
  if (eisHost) {
    eisHost.innerHTML = "";
    const eui = el("div", "fn-ui");
    for (const c of [controls[0], controls[2],
      { key: "Ccool", label: "Coolant flow (heat-capacity rate)", min: 0, max: Math.log10(40), step: 0.01, unit: "W K⁻¹", log: true, fmt: (v) => v.toFixed(1) },
      { key: "CdlC", label: "Double-layer capacitance", min: 0.002, max: 0.05, step: 0.0005, unit: "mF cm⁻²", fmt: (v) => (v * 1e3).toFixed(1) },
      { key: "sigCl", label: "CL proton conductivity", min: Math.log10(0.005), max: Math.log10(0.5), step: 0.01, unit: "S cm⁻¹", log: true, fmt: (v) => v.toFixed(3) },
    ]) addSlider(c, eui);
    eisHost.appendChild(eui);
    E.readout = el("div", "fn-readout"); eisHost.appendChild(E.readout);
    const g = el("div", "fn-grid"); eisHost.appendChild(g);
    E.nyq = chartCard(g, "Nyquist plot (model prediction)");
    E.dz = chartCard(g, "Thermal-coupling contribution ΔZ = Z − Z(isothermal)");
    E.drt = chartCard(g, "Distribution of relaxation times");
    E.hf = chartCard(g, "High-frequency end: cathode CL as a transmission line");
    E.tableCard = card("Processes and time constants"); g.appendChild(E.tableCard.el);
    E.table = el("div", "fn-table"); E.tableCard.body.appendChild(E.table);
  }
  const FREQ = Array.from({ length: 81 }, (_, k) => Math.pow(10, -3 + k / 10)); // 1 mHz to 100 kHz, 10 per decade

  // fault fingerprints block
  const faultHost = document.getElementById("fuelcell-faults");
  const FAULTS = [
    { key: "acid", name: "Phosphoric acid loss", group: "material", p: (P, s) => ({ sigRef: P.sigRef * (1 - 0.6 * s) }), what: (s) => `membrane conductivity −${(60 * s).toFixed(0)} %`, review: "HF resistance up, spectrum shifts right" },
    { key: "ecsa", name: "Catalyst (ECSA) loss", group: "material", p: (P, s) => ({ i0ref: P.i0ref * (1 - 0.8 * s) }), what: (s) => `active Pt area −${(80 * s).toFixed(0)} %`, review: "HF unchanged, mid-frequency R_ct up" },
    { key: "corr", name: "Carbon corrosion", group: "material", p: (P, s) => ({ i0ref: P.i0ref * (1 - 0.5 * s), Rfilm: P.Rfilm * (1 + 1.5 * s), Rel: P.Rel * (1 + 0.5 * s), CdlC: P.CdlC * (1 - 0.5 * s) }), what: (s) => `Pt area −${(50 * s).toFixed(0)} %, O₂ film resistance +${(150 * s).toFixed(0)} %, contact +${(50 * s).toFixed(0)} %, C_dl −${(50 * s).toFixed(0)} %`, review: "HF, mid- and low-frequency resistance all up" },
    { key: "starv", name: "Air starvation", group: "operating", p: (P, s) => ({ lamAir: P.lamAir * (1 - 0.45 * s) }), what: (s, P) => `air stoichiometry ${(P.lamAir * (1 - 0.45 * s)).toFixed(2)}`, review: "low-frequency arc grows or deforms" },
    { key: "co", name: "CO poisoning (anode)", group: "operating", p: (P, s) => ({ thetaCO: 0.7 * s }), what: (s) => `CO on ${(70 * s).toFixed(0)} % of the anode Pt`, review: "charge-transfer resistance up, above ~100 Hz only" },
    { key: "cool", name: "Coolant flow loss", group: "thermal", p: (P, s) => ({ Ccool: P.Ccool * (1 - 0.8 * s) }), what: (s) => `coolant flow −${(80 * s).toFixed(0)} %`, review: "not covered" },
    { key: "contact", name: "Plate/GDL thermal contact loss", group: "thermal", p: (P, s) => ({ RcTh: P.RcTh * (1 + 4 * s) }), what: (s) => `contact resistance ×${(1 + 4 * s).toFixed(1)}`, review: "not covered" },
  ];
  const fstate = { k: 0, s: 0.5 };
  const Fz = {};
  if (faultHost) {
    faultHost.innerHTML = "";
    const fui = el("div", "fn-ui");
    const grp = el("div", "fn-seg");
    FAULTS.forEach((f, k) => {
      const b = el("button", "fn-chip", f.name); b.type = "button";
      b.setAttribute("aria-pressed", k === fstate.k);
      b.addEventListener("click", () => { fstate.k = k; grp.querySelectorAll("button").forEach((x, j) => x.setAttribute("aria-pressed", j === k)); scheduleFault(); });
      grp.appendChild(b);
    });
    fui.appendChild(grp);
    const lab = el("label", "fn-ctl");
    lab.innerHTML = `<span>Severity</span><input type="range" min="0" max="1" step="0.05" value="${fstate.s}" aria-label="Fault severity"><b></b>`;
    Fz.sev = lab.querySelector("input"); Fz.sevOut = lab.querySelector("b");
    Fz.sev.addEventListener("input", () => { fstate.s = parseFloat(Fz.sev.value); scheduleFault(); });
    fui.appendChild(lab);
    addSlider(controls[0], fui);
    faultHost.appendChild(fui);
    Fz.readout = el("div", "fn-readout"); faultHost.appendChild(Fz.readout);
    const g = el("div", "fn-grid"); faultHost.appendChild(g);
    Fz.nyq = chartCard(g, "Nyquist plot: healthy vs faulted");
    Fz.bars = chartCard(g, "Where the resistance changes (DC contributions)");
    Fz.drt = chartCard(g, "DRT: healthy vs faulted");
    Fz.polc = chartCard(g, "Polarisation curve: healthy vs faulted");
    Fz.dv = chartCard(g, "Voltage loss ΔV = V(healthy) − V(faulted) against current");
    Fz.dvNote = el("p", "fn-note"); Fz.dv.card.body.appendChild(Fz.dvNote);
    const mc = card("Fingerprint matrix (all faults at half severity, current operating point)", "fn-wide");
    Fz.matrix = el("div", "fn-table"); mc.body.appendChild(Fz.matrix);
    faultHost.appendChild(mc.el);
  }
  let fault = null, matrix = null, fTimer = 0, mTimer = 0;
  function spectra(p) {
    const r = solve(p, state.i, { ...GRID, iters: 10 });
    r.P.CdlA = r.P.CdlC;
    const full = impedance(r, FREQ), iso = impedance(r, FREQ, { thermal: false }), el0 = impedance(r, FREQ, { thermal: false, channel: false });
    const hfr = full[full.length - 1].re;
    const pk = el0.reduce((a, b) => (b.im < a.im ? b : a)).f;
    return { r, full, iso, el0, hfr, Rel: el0[0].re - hfr, Rch: iso[0].re - el0[0].re, Rth: full[0].re - iso[0].re, fpk: pk };
  }
  function scheduleFault() {
    if (!faultHost || !near.get(faultHost)) return;
    Fz.sevOut.textContent = (100 * fstate.s).toFixed(0) + " %";
    clearTimeout(fTimer);
    fTimer = setTimeout(() => {
      const f = FAULTS[fstate.k];
      const base = spectra(params);
      const fp = { ...params, ...f.p(params, fstate.s) };
      const flt = spectra(fp);
      const list = PLIST;
      fault = { f, base, flt, dBase: drt(base.iso, { lambda: 0.01, tauMax: 1e3, sign: 1 }), dFlt: drt(flt.iso, { lambda: 0.01, tauMax: 1e3, sign: 1 }),
        pb: polarisation(params, list).filter((q) => q.V > 0.05), pf: polarisation(fp, list).filter((q) => q.V > 0.05) };
      renderFault();
    }, 60);
    clearTimeout(mTimer);
    mTimer = setTimeout(runMatrix, 400);
  }
  let mKey = "", fKey = "";
  function runMatrix() {
    const key = JSON.stringify(params) + state.i;
    if (key === mKey && matrix) return;
    mKey = key;
    Fz.matrix.innerHTML = `<p class="fn-note">Computing the fingerprint matrix…</p>`;
    const rows = [], jobs = [() => rows.push({ base: spectra(params), pol: polarisation(params, PLIST) })];
    for (const f of FAULTS) jobs.push(() => { const fp = { ...params, ...f.p(params, 0.5) }; rows.push({ f, s: spectra(fp), shape: dvShape(rows[0].pol, polarisation(fp, PLIST)) }); });
    const step = () => { const j = jobs.shift(); if (j) { j(); setTimeout(step, 0); } else { matrix = rows; renderMatrix(); } };
    setTimeout(step, 0);
  }
  function renderMatrix() {
    const base = matrix[0].base, m = (v) => (v >= 0 ? "+" : "−") + Math.abs(v * 1e3).toFixed(v * 1e3 > -10 && v * 1e3 < 10 ? 1 : 0);
    const cell = (v, ref) => { const d = v - ref, rel = Math.abs(d) / Math.max(Math.abs(ref), 1e-3); return `<td class="${rel > 0.1 ? "fn-hi" : rel > 0.03 ? "fn-mid" : ""}">${m(d)}</td>`; };
    Fz.matrix.innerHTML = `<table><thead><tr><th>Fault (half severity)</th><th>ΔV (mV)</th><th>ΔHFR</th><th>ΔR electrodes</th><th>ΔR channel</th><th>ΔR thermal</th><th>electrode-arc peak</th><th>ΔT<sub>max</sub> (K)</th><th>ΔV–i shape [7]</th><th>Review, Table 3 [6]</th></tr></thead><tbody>` +
      matrix.slice(1).map(({ f, s, shape }) => `<tr><td>${f.name}<br><small>${f.what(0.5, params)}</small></td><td>${((s.r.V - base.r.V) * 1e3).toFixed(1)}</td>${cell(s.hfr, base.hfr)}${cell(s.Rel, base.Rel)}${cell(s.Rch, base.Rch)}${cell(s.Rth, base.Rth)}<td>${fmtF(s.fpk)}${Math.abs(Math.log10(s.fpk / base.fpk)) > 0.05 ? (s.fpk > base.fpk ? " ↑" : " ↓") : ""}</td><td>${(s.r.Tmax - base.r.Tmax).toFixed(2)}</td><td><small>${shape.label}</small></td><td><small>${f.review}</small></td></tr>`).join("") +
      `</tbody></table><p class="fn-note">Changes in mΩ cm² unless stated, at ${state.i.toFixed(2)} A cm⁻² against the healthy cell (HFR ${(base.hfr * 1e3).toFixed(0)}, electrodes ${(base.Rel * 1e3).toFixed(0)}, channel ${(base.Rch * 1e3).toFixed(0)}, thermal ${(base.Rth * 1e3).toFixed(1)} mΩ cm²; electrode-arc peak ${fmtF(base.fpk)}). Shading marks changes above 3 % and 10 % of the healthy value. "Electrodes" is the DC resistance of both electrodes with O₂ diffusion through the GDL and acid film; "channel" is the extra resistance from O₂ depletion along the channel; "thermal" is the electro-thermal coupling, negative because heating lowers the resistance.</p>`;
  }
  function drawBars(cv, cats, sets) {
    const T = theme(), pr = Math.min(window.devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    cv.width = W * pr; cv.height = H * pr;
    const ctx = cv.getContext("2d"); ctx.setTransform(pr, 0, 0, pr, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.font = `11px ${T.font}`;
    const m = { l: 52, r: 14, t: 26, b: 40 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
    const all = sets.flatMap((s) => s.v), hi = Math.max(0, ...all) * 1.15, lo = Math.min(0, ...all) * 1.15 - 1e-6;
    const py = (v) => m.t + ((hi - v) / (hi - lo)) * ph;
    ctx.strokeStyle = T.line; ctx.fillStyle = T.gray; ctx.textAlign = "right";
    for (const v of niceTicks(lo, hi, 5)) { ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(m.l, py(v)); ctx.lineTo(m.l + pw, py(v)); ctx.stroke(); ctx.globalAlpha = 1; ctx.fillText(fmtTick(v), m.l - 6, py(v) + 4); }
    const gw = pw / cats.length, bw = (gw * 0.7) / sets.length;
    cats.forEach((c, k) => {
      sets.forEach((s, j) => { const x = m.l + k * gw + gw * 0.15 + j * bw, y0 = py(0), y1 = py(s.v[k]); ctx.fillStyle = s.color; ctx.fillRect(x, Math.min(y0, y1), bw - 2, Math.abs(y1 - y0)); });
      ctx.fillStyle = T.text; ctx.textAlign = "center"; ctx.fillText(c, m.l + k * gw + gw / 2, m.t + ph + 16);
    });
    ctx.strokeStyle = T.gray; ctx.beginPath(); ctx.moveTo(m.l, py(0)); ctx.lineTo(m.l + pw, py(0)); ctx.stroke();
    ctx.save(); ctx.translate(12, m.t + ph / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = "center"; ctx.fillStyle = T.text; ctx.fillText("resistance (mΩ cm²)", 0, 0); ctx.restore();
    let x = m.l + 8; ctx.textAlign = "left";
    for (const s of sets) { ctx.fillStyle = s.color; ctx.fillRect(x, 8, 12, 10); ctx.fillStyle = T.text; ctx.fillText(s.label, x + 16, 17); x += 30 + ctx.measureText(s.label).width; }
  }
  function renderFault() {
    if (!fault) return;
    const T = theme(), { f, base, flt } = fault;
    Fz.readout.innerHTML = [
      ["Fault", f.name], ["Severity", f.what(fstate.s, params)],
      ["ΔV", ((flt.r.V - base.r.V) * 1e3).toFixed(1) + " mV"], ["ΔHFR", ((flt.hfr - base.hfr) * 1e3).toFixed(1) + " mΩ cm²"],
      ["ΔT_max", (flt.r.Tmax - base.r.Tmax).toFixed(2) + " K"],
    ].map(([k, v]) => `<span><em>${k}</em><b>${v}</b></span>`).join("");
    const decade = (arr) => arr.filter((p) => Math.abs(Math.log10(p.f) - Math.round(Math.log10(p.f))) < 1e-6 && p.f >= 0.1 && p.f <= 1e4);
    const xmax = Math.ceil((Math.max(...base.full.map((p) => p.re), ...flt.full.map((p) => p.re)) * 1.12) / 0.05) * 0.05;
    drawChart(Fz.nyq.cv, {
      equal: true, x: { min: 0, max: xmax, label: "Re Z (Ω cm²)" }, y: { min: -0.04, label: "−Im Z (Ω cm²)" },
      hlines: [{ y: 0, color: T.gray }],
      series: [
        { pts: base.full.map((p) => [p.re, -p.im]), color: T.cool, width: 1.8, dash: [6, 3] },
        { pts: flt.full.map((p) => [p.re, -p.im]), color: T.hot, width: 2.2, tags: decade(flt.full).map((p) => [p.re, -p.im, fmtF(p.f)]) },
      ],
      legend: [["healthy", T.cool, [6, 3]], ["faulted", T.hot]],
    });
    drawBars(Fz.bars.cv, ["HFR", "electrodes", "channel", "thermal"], [
      { label: "healthy", color: T.cool, v: [base.hfr, base.Rel, base.Rch, base.Rth].map((v) => v * 1e3) },
      { label: "faulted", color: T.hot, v: [flt.hfr, flt.Rel, flt.Rch, flt.Rth].map((v) => v * 1e3) },
    ]);
    const g0 = fault.dBase.tau.map((t, k) => [t, fault.dBase.gamma[k]]).filter(([t]) => t <= 1e2);
    const g1 = fault.dFlt.tau.map((t, k) => [t, fault.dFlt.gamma[k]]).filter(([t]) => t <= 1e2);
    drawChart(Fz.drt.cv, {
      x: { min: 1e-6, max: 1e2, log: true, label: "relaxation time τ (s), isothermal" },
      y: { min: 0, max: Math.max(...g0.map((p) => p[1]), ...g1.map((p) => p[1])) * 1.15, label: "γ (Ω cm²)" },
      series: [{ pts: g1, color: T.hot, width: 2.2 }, { pts: g0, color: T.cool, dash: [6, 3], width: 1.8 }],
      legend: [["healthy", T.cool, [6, 3]], ["faulted", T.hot]],
    });
    drawChart(Fz.polc.cv, {
      x: { min: 0, max: 1.2, label: "current density (A cm⁻²)" }, y: { min: 0.2, max: 1.0, label: "voltage (V)" },
      series: [{ pts: fault.pb.map((q) => [q.i, q.V]), color: T.cool, dash: [6, 3], width: 1.8 }, { pts: fault.pf.map((q) => [q.i, q.V]), color: T.hot, width: 2.2 }],
      markers: [{ x: state.i, y: flt.r.V, color: T.hot }, { x: state.i, y: base.r.V, color: T.cool, hollow: true }],
      legend: [["healthy", T.cool, [6, 3]], ["faulted", T.hot]],
    });
    const sh = dvShape(fault.pb, fault.pf);
    const dvp = sh.pts.map(([i, d]) => [i, d * 1e3]);
    const dvMax = Math.max(5, ...dvp.map((p) => Math.abs(p[1])));
    drawChart(Fz.dv.cv, {
      x: { min: 0, max: 1.2, label: "current density (A cm⁻²)" },
      y: { min: Math.min(0, ...dvp.map((p) => p[1])) * 1.15, max: dvMax * 1.15, label: "ΔV (mV)" },
      hlines: [{ y: 0, color: T.gray }],
      series: [
        ...(sh.fit ? [{ pts: [[0, sh.fit.a * 1e3], [sh.iTop, (sh.fit.a + sh.fit.b * sh.iTop) * 1e3]], color: T.gray, dash: [4, 3], width: 1.4 }] : []),
        { pts: dvp, color: T.hot, width: 2.2 },
      ],
      legend: [["ΔV", T.hot], ...(sh.fit ? [["straight line through the low and mid-current points", T.gray, [4, 3]]] : [])],
    });
    Fz.dvNote.innerHTML = `<b>${sh.label}.</b> ${sh.detail}`;
  }


  // property ranges and transport checks (separate host)
  const sensHost = document.getElementById("fuelcell-sens");
  const SENS = [
    { key: "kPlate", label: "Bipolar plate k", lo: 20, hi: 100, fmt: (v) => v.toFixed(0) + " W m⁻¹ K⁻¹", src: "[7] §10.3.2" },
    { key: "kGdl", label: "GDL k, through-plane", lo: 0.1, hi: 0.5, fmt: (v) => v.toFixed(2) + " W m⁻¹ K⁻¹", src: "[7] §10.3.2" },
    { key: "gdlAniso", label: "GDL in-plane / through-plane k", lo: 2, hi: 10, fmt: (v) => v.toFixed(0) + "×", src: "“several times higher” [7]; assumed" },
    { key: "RcTh", label: "Plate/GDL contact resistance", f: [0.5, 2], fmt: (v) => (v * 1e4).toFixed(1) + " K cm² W⁻¹", src: "assumed; PTFE, MPL and compression raise it [11]" },
    { key: "kCl", label: "Catalyst layer k", f: [0.7, 1.3], fmt: (v) => v.toFixed(2) + " W m⁻¹ K⁻¹", src: "assumed ±30 %" },
    { key: "kMem", label: "Membrane k", f: [0.7, 1.3], fmt: (v) => v.toFixed(2) + " W m⁻¹ K⁻¹", src: "assumed ±30 %" },
    { key: "hCool", label: "Coolant heat-transfer coefficient", f: [0.5, 2], fmt: (v) => Math.round(v).toLocaleString("en-GB") + " W m⁻² K⁻¹", src: "assumed" },
    { key: "kRH", label: "Membrane conductivity: humidity term", lo: 0, hi: 1, fmt: (v) => (v * 100).toFixed(0) + " %", src: "0: highly doped PBI [15]; 100 %: [14]" },
    { key: "EaFilm", label: "Acid-film O₂ permeability, activation energy", lo: 0, hi: 35000, fmt: (v) => (v / 1000).toFixed(0) + " kJ mol⁻¹", src: "0: solubility falls as D rises [19]; 24.7: [17, 18]" },
    { key: "sigRef", label: "Membrane conductivity (160 °C, dry)", lo: 0.07, hi: 0.13, fmt: (v) => v.toFixed(2) + " S cm⁻¹", src: "doping level [2]" },
    { key: "sigCl", label: "CL proton conductivity", lo: 0.02, hi: 0.08, fmt: (v) => v.toFixed(2) + " S cm⁻¹", src: "assumed" },
    { key: "gdlDAniso", label: "GDL in-plane / through-plane O₂ diffusivity", lo: 1, hi: 3, fmt: (v) => v.toFixed(1) + "×", src: "assumed; fibres lie in plane" },
    { key: "Sh", label: "Channel Sherwood number", lo: 4.86, hi: 5.39, fmt: (v) => v.toFixed(2), src: "[7] §6.5.2" },
  ];
  const S = {};
  if (sensHost) {
    sensHost.innerHTML = "";
    S.readout = el("div", "fn-readout"); sensHost.appendChild(S.readout);
    const g = el("div", "fn-grid"); sensHost.appendChild(g);
    S.tor = chartCard(g, "Hottest cathode CL: change over each property range");
    S.torV = chartCard(g, "Cell voltage: change over each property range");
    const tc = card("Property ranges", "fn-wide"); S.table = el("div", "fn-table"); tc.body.appendChild(S.table); sensHost.appendChild(tc.el);
    const mc = card("Oxygen transport from channel to catalyst", "fn-wide"); S.mass = el("div", "fn-table"); mc.body.appendChild(S.mass); sensHost.appendChild(mc.el);
    const g2 = el("div", "fn-grid"); sensHost.appendChild(g2);
    S.o2 = chartCard(g2, "Across half a channel pitch: oxygen at the catalyst layer");
    S.o2r = el("div", "fn-table"); const oc = card("Under-rib oxygen: grid check"); oc.body.appendChild(S.o2r); g2.appendChild(oc.el);
  }
  let sens = null, sTimer = 0, sKey = "";
  function scheduleSens() {
    if (!sensHost || !near.get(sensHost)) return;
    const key = JSON.stringify(params) + state.i;
    if (key === sKey) return;
    clearTimeout(sTimer);
    sTimer = setTimeout(() => {
      sKey = key;
      S.readout.innerHTML = `<span><em>Status</em><b>computing…</b></span>`;
      const run = (p) => { const r = solve(p, state.i, { ...GRID, iters: 10 }); return { dT: r.TccMax - p.Tin, V: r.V }; };
      const base = run({ ...params }), rows = [], jobs = [];
      for (const c of SENS) jobs.push(() => {
        const v0 = params[c.key], lo = c.f ? v0 * c.f[0] : c.lo, hi = c.f ? v0 * c.f[1] : c.hi;
        rows.push({ c, v0, lo, hi, a: run({ ...params, [c.key]: lo }), b: run({ ...params, [c.key]: hi }) });
      });
      jobs.push(() => {
        const P = { ...DEFAULTS, ...params }, T = 433.15;
        const w = (1 - P.fRib) * P.pitch, Dh = (2 * w * P.hCh) / (w + P.hCh);
        const D = (2.2e-5 * Math.pow(T / 293.2, 1.75)) / P.p, Rgdl = P.Lgdl / (Math.pow(P.epsGdl, 1.5) * D), Rch = rChannel(P, T);
        const i1 = 1.0, v1 = solve(params, i1, { ...GRID, iters: 10 }).V, v1n = solve({ ...params, Sh: 1e6 }, i1, { ...GRID, iters: 10 }).V;
        const o2 = [1, 2, 4].map((mm) => o2Gdl2D(P, mm)), o2g = gci(o2[2].R2D, o2[1].R2D, o2[0].R2D);
        const v1d = solve({ ...params, spreadO2: false }, i1, { ...GRID, iters: 10 }).V;
        sens = { base, rows, mass: { Dh, D, hm: (P.Sh * D) / Dh, Rch, Rgdl, Rfilm: P.Rfilm, v1, v1n, v1d, i1, o2: o2[2], o2g, R2D: o2[2].R2D / D, R2Dlim: o2[2].R2Dlim / D } };
        renderSens();
      });
      const step = () => { const j = jobs.shift(); if (j) { j(); setTimeout(step, 0); } };
      setTimeout(step, 0);
    }, 350);
  }
  function renderSens() {
    if (!sens) return;
    const T = theme(), { base, rows, mass } = sens;
    const r = rows.map((x) => ({ ...x, dTlo: x.a.dT - base.dT, dThi: x.b.dT - base.dT, dVlo: (x.a.V - base.V) * 1e3, dVhi: (x.b.V - base.V) * 1e3 }));
    const byT = [...r].sort((p, q) => Math.abs(q.dThi - q.dTlo) - Math.abs(p.dThi - p.dTlo));
    const byV = [...r].sort((p, q) => Math.abs(q.dVhi - q.dVlo) - Math.abs(p.dVhi - p.dVlo));
    S.readout.innerHTML = [["Operating point", state.i.toFixed(2) + " A cm⁻²"], ["Hottest CL above coolant inlet", base.dT.toFixed(2) + " K"], ["Cell voltage", base.V.toFixed(3) + " V"],
      ["Largest effect on T", byT[0].c.label], ["Largest effect on V", byV[0].c.label]].map(([k, v]) => `<span><em>${k}</em><b>${v}</b></span>`).join("");
    drawTornado(S.tor.cv, byT.map((x) => ({ label: x.c.label, lo: x.dTlo, hi: x.dThi })), "change in hottest-CL temperature (K)", T);
    drawTornado(S.torV.cv, byV.map((x) => ({ label: x.c.label, lo: x.dVlo, hi: x.dVhi })), "change in cell voltage (mV)", T);
    const f2 = (v, d = 2) => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(d);
    S.table.innerHTML = `<table><thead><tr><th>Property</th><th>Model value</th><th>Low – high</th><th>ΔT<sub>CL,max</sub> (K)</th><th>ΔV (mV)</th><th>Range from</th></tr></thead><tbody>` +
      byT.map((x) => `<tr><td>${x.c.label}</td><td>${x.c.fmt(x.v0)}</td><td>${x.c.fmt(x.lo)} – ${x.c.fmt(x.hi)}</td><td>${f2(x.dTlo)} / ${f2(x.dThi)}</td><td>${f2(x.dVlo, 1)} / ${f2(x.dVhi, 1)}</td><td><small>${x.c.src}</small></td></tr>`).join("") +
      `</tbody></table><p class="fn-note">Each property is set to the low and then the high end of its range with everything else at the slider values, at ${state.i.toFixed(2)} A cm⁻². Bars are sorted by their span; the left segment is the low end, the right the high end.</p>`;
    const Rsp = mass.R2D - mass.Rch - mass.Rgdl, tot = mass.R2D + mass.Rfilm, o = mass.o2;
    const row = (a, R, b) => `<tr><td>${a}</td><td>${R.toFixed(1)}</td><td>${((100 * R) / tot).toFixed(0)} %</td><td>${b}</td></tr>`;
    S.mass.innerHTML = `<table><thead><tr><th>Step</th><th>Resistance (s m⁻¹)</th><th>Share</th><th>Basis</th></tr></thead><tbody>` +
      row("Channel to GDL surface (convective)", mass.Rch, `D<sub>h</sub> / (Sh D) over the open channel area: D<sub>h</sub> = ${(mass.Dh * 1e3).toFixed(2)} mm, Sh = ${params.Sh}, h<sub>m</sub> = ${(mass.hm * 100).toFixed(1)} cm s⁻¹ [7]`) +
      row("Through the GDL (diffusion)", mass.Rgdl, `L / (ε<sup>1.5</sup> D), D<sub>O₂–N₂</sub> = ${(mass.D * 1e4).toFixed(2)} cm² s⁻¹ at 160 °C`) +
      row("Sideways in the GDL to under the ribs (2-D)", Rsp, `in-plane diffusivity ${params.gdlDAniso.toFixed(1)} × through-plane; same solver as the heat spreading, ${o.nx} × ${o.ny} volumes, GCI ${(100 * mass.o2g.gci).toFixed(2)} %`) +
      row("Through the acid film over the Pt", mass.Rfilm, "effective film resistance") +
      `</tbody></table><p class="fn-note">The first three rows are the pressure-dependent part of the oxygen path (R<sub>P</sub>) and the film is the pressure-independent part (R<sub>NP</sub>) in the split of [13]. ` +
      `At ${mass.i1.toFixed(1)} A cm⁻² the channel boundary layer costs ${((mass.v1n - mass.v1) * 1e3).toFixed(0)} mV and the walk to under the ribs ${((mass.v1d - mass.v1) * 1e3).toFixed(0)} mV, both against the same film resistance.</p>`;
    // profile across the half pitch
    const xs = o.xc.map((x) => x * 1e3), mean = o.drop.reduce((a, v) => a + v, 0) / o.drop.length;
    const dropN = o.drop.map((v) => v / mean), flux = o.fluxLim;
    const ymax = Math.ceil(Math.max(...dropN, ...flux) * 2) / 2 + 0.5, xe = o.xOpen * 1e3, xm = (params.pitch / 2) * 1e3;
    drawChart(S.o2.cv, {
      x: { min: 0, max: xm, label: "distance from the channel centre (mm)", ticks: niceTicks(0, xm, 6) },
      y: { min: 0, max: ymax, label: "÷ mean over the pitch" },
      bands: [{ x0: 0, x1: xe, color: T.band || "rgba(120,160,220,0.12)", label: "" }],
      hlines: [{ y: 1, color: T.gray }],
      series: [{ pts: xs.map((x, k) => [x, dropN[k]]), color: T.hot, width: 2.2 }, { pts: xs.map((x, k) => [x, flux[k]]), color: T.primary, width: 2, dash: [6, 3] }],
      legend: [["O₂ drop from the channel", T.hot], ["current at the limit", T.primary, [6, 3]]],
    });
    const fc = flux[0], fr = flux[flux.length - 1];
    S.o2r.innerHTML = `<table><tbody>` +
      `<tr><td>2-D resistance, channel + GDL</td><td>${mass.R2D.toFixed(1)} s m⁻¹ (1-D: ${(mass.Rch + mass.Rgdl).toFixed(1)})</td></tr>` +
      `<tr><td>Same at the limiting current</td><td>${mass.R2Dlim.toFixed(1)} s m⁻¹</td></tr>` +
      `<tr><td>O₂ drop, rib centre / channel centre</td><td>${(dropN[dropN.length - 1] / dropN[0]).toFixed(2)}</td></tr>` +
      `<tr><td>Limiting current, rib centre / channel centre</td><td>${(fr / fc).toFixed(2)}</td></tr>` +
      `<tr><td>Grid (32m × 8m volumes, m = 1, 2, 4)</td><td>GCI ${(100 * mass.o2g.gci).toFixed(2)} %, order ${mass.o2g.p.toFixed(2)}</td></tr>` +
      `</tbody></table><p class="fn-note">Shaded: under the channel. Red: O₂ drop from the channel to the CL face for uniform current. Dashed: local current at the limiting current. The acid film is the same everywhere, so it caps how far the current can shift towards the channel even at the limiting current.</p>`;
  }

  // local current under the channel and under the rib (separate host)
  const ribHost = document.getElementById("fuelcell-rib"), R = {};
  if (ribHost) {
    ribHost.innerHTML = "";
    const u = el("div", "fn-ui");
    for (const c of [controls[0],
      { key: "pitch", label: "Channel + rib pitch", min: 1.0e-3, max: 4.0e-3, step: 0.1e-3, unit: "mm", fmt: (v) => (v * 1e3).toFixed(1) },
      { key: "fRib", label: "Rib share of the area", min: 0.25, max: 0.75, step: 0.05, unit: "%", fmt: (v) => (v * 100).toFixed(0) },
      { key: "gdlDAniso", label: "GDL in-plane / through-plane O₂ diffusivity", min: 1, max: 3, step: 0.1, unit: "×", fmt: (v) => v.toFixed(1) },
      { key: "ribStrain", label: "GDL compression under the ribs", min: 0, max: 0.35, step: 0.05, unit: "%", fmt: (v) => (v * 100).toFixed(0) },
    ]) addSlider(c, u);
    ribHost.appendChild(u);
    R.readout = el("div", "fn-readout"); ribHost.appendChild(R.readout);
    const g = el("div", "fn-grid"); ribHost.appendChild(g);
    R.i = chartCard(g, "Local current across half a pitch");
    R.o2 = chartCard(g, "Oxygen across half a pitch, mid-channel");
    R.load = chartCard(g, "Rib-to-channel current ratio against load");
    const c = card("Rib against channel, by position along the cell"); R.table = el("div", "fn-table"); c.body.appendChild(R.table); g.appendChild(c.el);
  }
  const busy = (out) => { out.innerHTML = `<span><em>Status</em><b>computing…</b></span>`; };
  const waiting = {}; // set while a block's result is out of date, so that a repaint does not mix old results with new settings
  let ribRes = null, ribTimer = 0, ribKey = "", ribRun = 0;
  function scheduleRib() {
    if (!ribHost || !near.get(ribHost)) return;
    const key = JSON.stringify(params) + state.i;
    if (key === ribKey) return;
    clearTimeout(ribTimer); ribRun++; waiting.rib = true; busy(R.readout);
    ribTimer = setTimeout(() => {
      ribKey = key; waiting.rib = false;
      const at = (i) => { const r = solve(params, i, { ...GRID, iters: 12 }); return r.V > 0 ? r : null; };
      const r = at(state.i), pos = [0, GRID.ny / 2, GRID.ny - 1];
      const load = [], run = ++ribRun, todo = [0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
      ribRes = { r, load, c: r && pos.map((j) => ribChannel(r, j, { m: 1 })) };
      renderRib();
      const next = () => { // the load curve, a point at a time so that the page stays responsive
        if (run !== ribRun) return;
        const i = todo.shift(), q = i && at(i);
        if (q) { load.push([i, ribChannel(q, pos[1], { m: 1 }).ratio]); setTimeout(next, 0); } else renderRib();
      };
      if (r) setTimeout(next, 0);
    }, 250);
  }
  function renderRib() {
    if (!ribRes || waiting.rib) return;
    const T = theme(), { r, c, load } = ribRes;
    if (!r) {
      R.readout.innerHTML = `<span><em>Status</em><b>beyond the limiting current</b></span>`; R.table.innerHTML = `<p class="fn-note">The cell cannot carry this current with these settings. Lower the current, or narrow the ribs.</p>`;
      return;
    }
    const P = r.P, xm = (P.pitch / 2) * 1e3, xe = c[1].xOpen * 1e3, name = ["inlet", "middle", "outlet"], col = [T.warm, T.primary, T.hot];
    const band = [{ x0: 0, x1: xe, color: "rgba(120,160,220,0.12)" }], xax = { min: 0, max: xm, label: "distance from the channel centre (mm)", ticks: niceTicks(0, xm, 6) };
    const dT = Math.max(...c[1].dT) - Math.min(...c[1].dT);
    R.readout.innerHTML = [["Cell voltage", r.V.toFixed(3) + " V"], ["Under the channel, mean (mid-cell)", c[1].iCh.toFixed(3) + " A cm⁻²"], ["Under the rib, mean (mid-cell)", c[1].iRib.toFixed(3) + " A cm⁻²"],
      ["Rib centre / channel centre", c[1].ratio.toFixed(3)], ["CL hotter under the channel by", dT.toFixed(2) + " K"]].map(([k, v]) => `<span><em>${k}</em><b>${v}</b></span>`).join("");
    const rel = c.map((q) => q.i.map((v) => v / q.iSeg)), lo = Math.min(...rel.flat()), hi = Math.max(...rel.flat());
    drawChart(R.i.cv, { x: xax, y: { min: Math.floor((lo - 0.02) * 20) / 20, max: Math.ceil((hi + 0.04) * 20) / 20, label: "i ÷ mean of the segment" }, bands: band, hlines: [{ y: 1, color: T.gray }],
      series: c.map((q, k) => ({ pts: q.xc.map((x, n) => [x * 1e3, rel[k][n]]), color: col[k], width: 2 })), legend: name.map((n, k) => [n, col[k]]) });
    const pf = c[1].xO2, seg = r.seg[GRID.ny / 2], pt = c[1].pcl.map((v) => v / seg.pO2);
    drawChart(R.o2.cv, { x: xax, y: { min: 0, max: 1.15, label: "O₂ ÷ channel value" }, bands: band, hlines: [{ y: 1, color: T.gray }],
      series: [{ pts: c[1].xc.map((x, n) => [x * 1e3, pf[n]]), color: T.primary, width: 2 }, { pts: c[1].xc.map((x, n) => [x * 1e3, pt[n]]), color: T.hot, width: 2 }],
      legend: [["at the GDL/CL interface", T.primary], ["at the Pt, after the acid film", T.hot]] });
    drawChart(R.load.cv, { x: { min: 0, max: 1.05, label: "current density (A cm⁻²)" }, y: { min: Math.min(0.7, Math.floor(Math.min(c[1].ratio, ...load.map((q) => q[1])) * 10) / 10), max: 1.02, label: "i rib centre ÷ i channel centre" }, hlines: [{ y: 1, color: T.gray }],
      series: [{ pts: load, color: T.primary, width: 2.2 }], markers: [{ x: state.i, y: c[1].ratio, color: T.hot }] });
    R.table.innerHTML = `<table><thead><tr><th></th>${name.map((n) => `<th style="white-space:nowrap">${n}</th>`).join("")}</tr></thead><tbody>` +
      [["Segment current (A cm⁻²)", (q) => q.iSeg.toFixed(3)], ["Mean under the channel", (q) => q.iCh.toFixed(3)], ["Mean under the rib", (q) => q.iRib.toFixed(3)], ["Rib centre / channel centre", (q) => q.ratio.toFixed(3)],
        ["CL temperature, channel − rib (K)", (q) => (q.dT[0] - q.dT[q.nx - 1]).toFixed(2)], ["Voltage against the resistance model (mV)", (q) => ((q.V - r.V) * 1e3).toFixed(2)]]
        .map(([k, f]) => `<tr><td>${k}</td>${c.map((q) => `<td style="white-space:nowrap">${f(q).replace("-", "−")}</td>`).join("")}</tr>`).join("") +
      `</tbody></table><p class="fn-note">Shaded in the charts: under the channel. The last row is the voltage of the resolved solution minus that of the cell model, which carries the rib effect only as a resistance.</p>`;
  }

  // operating temperature: voltage against acid life (separate host)
  const tempHost = document.getElementById("fuelcell-temp"), Q = {};
  if (tempHost) {
    tempHost.innerHTML = "";
    const u = el("div", "fn-ui"); for (const c of [controls[0], controls[1], controls[2]]) addSlider(c, u);
    tempHost.appendChild(u);
    Q.readout = el("div", "fn-readout"); tempHost.appendChild(Q.readout);
    const g = el("div", "fn-grid"); tempHost.appendChild(g);
    Q.V = chartCard(g, "Cell voltage against coolant inlet temperature"); Q.L = chartCard(g, "Hours to evaporate the acid inventory");
  }
  const INV = 360, FIELD = ACID_FIELD; // g/m² acid inventory [20]; share of the saturated loss that reproduces the 50,000 h estimate of [20]
  const hours = (loss) => (INV * 1e6) / loss / 3600;
  let tmp = null, tTimer = 0, tKey = "";
  function scheduleTemp() {
    if (!tempHost || !near.get(tempHost)) return;
    const key = JSON.stringify(params) + state.i;
    if (key === tKey) return;
    clearTimeout(tTimer); waiting.temp = true; busy(Q.readout);
    tTimer = setTimeout(() => {
      tKey = key; waiting.temp = false;
      const at = (Tin) => { const r = solve({ ...params, Tin }, state.i, { ...GRID, iters: 12 }); return r.V > 0 ? { T: Tin, V: r.V, loss: acidLoss(r) } : null; };
      tmp = { list: [130, 140, 150, 160, 170, 180, 190, 200].map(at).filter(Boolean), now: at(params.Tin), up: at(params.Tin + 10) };
      renderTemp();
    }, 300);
  }
  function renderTemp() {
    if (!tmp || waiting.temp) return;
    const T = theme(), { list, now, up } = tmp;
    if (!now || !up || list.length < 2) { Q.readout.innerHTML = `<span><em>Status</em><b>beyond the limiting current</b></span>`; return; }
    const h = (v) => (v >= 1e4 ? (Math.round(v / 1000) * 1000).toLocaleString("en-GB") : (Math.round(v / 100) * 100).toLocaleString("en-GB")) + " h";
    Q.readout.innerHTML = [["Cell voltage", now.V.toFixed(3) + " V"], ["Acid loss, saturated exhaust", now.loss.toFixed(1) + " µg m⁻² s⁻¹"], ["Acid life, saturated exhaust", h(hours(now.loss))], ["Acid life, scaled to [20]", h(hours(now.loss * FIELD))],
      ["10 K hotter: voltage", "+" + ((up.V - now.V) * 1e3).toFixed(0) + " mV"], ["10 K hotter: acid life", "÷ " + (up.loss / now.loss).toFixed(2)]].map(([k, v]) => `<span><em>${k}</em><b>${v}</b></span>`).join("");
    const x = { min: 130, max: 200, label: "coolant inlet temperature (°C)" }, vs = list.map((q) => q.V);
    drawChart(Q.V.cv, { x, y: { min: Math.floor((Math.min(...vs) - 0.01) * 20) / 20, max: Math.ceil((Math.max(...vs) + 0.01) * 20) / 20, label: "V" }, series: [{ pts: list.map((q) => [q.T, q.V]), color: T.primary, width: 2.2 }], markers: [{ x: now.T, y: now.V, color: T.hot }] });
    const lo = list.map((q) => [q.T, hours(q.loss)]), hi = list.map((q) => [q.T, hours(q.loss * FIELD)]);
    drawChart(Q.L.cv, { x, y: { min: Math.min(100, Math.pow(10, Math.floor(Math.log10(lo[lo.length - 1][1])))), max: 1e7, log: true, label: "hours" }, areas: [{ top: hi, bot: lo, color: T.warm, alpha: 0.18 }],
      hlines: [{ y: 50000, color: T.gray, dash: [4, 3] }], series: [{ pts: hi, color: T.primary, width: 2 }, { pts: lo, color: T.hot, width: 2 }], legend: [["scaled to [20]", T.primary], ["exhaust saturated with acid", T.hot], ["50,000 h", T.gray, [4, 3]]] });
  }

  // flow fields: channels and ribs, finer channels, rib-free foam (separate host)
  const flowHost = document.getElementById("fuelcell-flow"), W = {};
  const fl = { fine: 1.2, H: 0.55, passes: 1, film: "acid" };
  if (flowHost) {
    flowHost.innerHTML = "";
    const u = el("div", "fn-ui"); addSlider(controls[0], u);
    for (const [k, lab, min, max, step, fmt] of [
      ["fine", "Pitch of the finer channels", 0.6, 2.2, 0.1, (v) => v.toFixed(1) + " mm"],
      ["H", "Foam thickness after pressing (1.6 mm before)", 0.5, 1.5, 0.05, (v) => v.toFixed(2) + " mm"],
      ["passes", "Serpentine passes of the channels", 1, 9, 1, (v) => (v === 1 ? "1 (straight)" : String(v))],
    ]) {
      const l = el("label", "fn-ctl");
      l.innerHTML = `<span>${lab}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${fl[k]}" aria-label="${lab}"><b></b>`;
      const inp = l.querySelector("input"), out = l.querySelector("b"), show = () => { out.textContent = fmt(fl[k]); };
      inp.addEventListener("input", () => { fl[k] = parseFloat(inp.value); show(); scheduleFlow(); });
      show(); u.appendChild(l);
    }
    const seg = el("div"); seg.style.cssText = "grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px";
    const kinds = [["acid", "Electrode flooded with free acid (as calibrated)"], ["ion", "Electrode with a phosphonated ionomer (film 20 s/m)"]];
    for (const [k, lab] of kinds) {
      const b = el("button", "fn-chip", lab); b.type = "button"; b.setAttribute("aria-pressed", k === fl.film);
      b.addEventListener("click", () => { fl.film = k; [...seg.children].forEach((x, j) => x.setAttribute("aria-pressed", kinds[j][0] === k)); scheduleFlow(); });
      seg.appendChild(b);
    }
    u.appendChild(seg); flowHost.appendChild(u);
    W.readout = el("div", "fn-readout"); flowHost.appendChild(W.readout);
    const g = el("div", "fn-grid"); flowHost.appendChild(g);
    W.pol = chartCard(g, "Polarisation"); W.gain = chartCard(g, "Voltage gained over the standard channels");
    W.dp = chartCard(g, "Cathode pressure drop");
    const c = card("The four flow fields at the operating current"); W.table = el("div", "fn-table"); c.body.appendChild(W.table); g.appendChild(c.el);
  }
  const FL_NAMES = ["Standard channels", "Finer channels", "Foam on the GDL", "Foam, no GDL"];
  const flowSets = () => {
    const base = { ...params, ...(fl.film === "ion" ? { Rfilm: 20 } : {}) }, foam = { ...base, flow: "foam", ...foamAt(fl.H * 1e-3) };
    return [base, { ...base, pitch: fl.fine * 1e-3 }, foam, { ...foam, Lgdl: 10e-6 }];
  };
  let flow = null, flTimer = 0, flKey = "", flRun = 0;
  function scheduleFlow() {
    if (!flowHost || !near.get(flowHost)) return;
    const key = JSON.stringify(params) + state.i + JSON.stringify(fl);
    if (key === flKey) return;
    clearTimeout(flTimer); waiting.flow = true; busy(W.readout);
    const run = ++flRun;
    flTimer = setTimeout(() => {
      flKey = key;
      const sets = flowSets(), at = (P, i) => { const r = solve(P, i, { ...GRID, iters: 12 }); return r.V > 0 ? r : null; };
      const res = { sets, now: sets.map((P) => at(P, state.i)), pol: sets.map(() => []), imax: fl.film === "ion" ? 2 : 1 };
      const todo = []; for (let k = 0; k < 12; k++) for (let j = 0; j < 4; j++) todo.push([j, [0.02, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1][k] * res.imax]);
      const next = () => { // a point at a time, so that the page stays responsive
        if (run !== flRun) return;
        const q = todo.shift();
        if (!q) { flow = res; waiting.flow = false; renderFlow(); return; }
        const r = at(res.sets[q[0]], q[1]); if (r) res.pol[q[0]].push([q[1], r.V]);
        setTimeout(next, 0);
      };
      next();
    }, 250);
  }
  function renderFlow() {
    if (!flow || waiting.flow) return;
    const T = theme(), { sets, now, pol, imax } = flow, col = [T.gray, T.cool, T.warm, T.hot], leg = FL_NAMES.map((n, k) => [n, col[k]]);
    const dp = (P, i) => pressureDrop(P, i, fl.passes);
    const list = [0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((x) => x * imax), x = { min: 0, max: imax * 1.02, label: "current density (A cm⁻²)" };
    const b = now[0], gain = (k) => (b && now[k] ? ((now[k].V - b.V) * 1e3 >= 0 ? "+" : "−") + Math.abs((now[k].V - b.V) * 1e3).toFixed(0) + " mV" : "—");
    W.readout.innerHTML = [["Standard channels", b ? b.V.toFixed(3) + " V" : "beyond the limit"], ["Finer channels", gain(1)], ["Foam on the GDL", gain(2)], ["Foam, no GDL", gain(3)]].map(([k, v]) => `<span><em>${k}</em><b>${v}</b></span>`).join("");
    drawChart(W.pol.cv, { x, y: { min: 0, max: 1, label: "V" }, series: pol.map((pts, k) => ({ pts, color: col[k], width: 2 })), legend: leg });
    const dv = [1, 2, 3].map((k) => pol[k].map(([i, V]) => { const q = pol[0].find((r) => r[0] === i); return q ? [i, (V - q[1]) * 1e3] : null; }).filter(Boolean)), all = dv.flat().map((q) => q[1]);
    const top = niceTicks(0, Math.max(10, ...all) * 1.1, 5);
    drawChart(W.gain.cv, { x, y: { min: Math.min(0, Math.floor(Math.min(0, ...all))), max: Math.max(...top, ...all.map((v) => v * 1.12)), label: "mV" }, hlines: [{ y: 0, color: T.gray }], vlines: [{ x: state.i, color: T.line }], series: dv.map((pts, k) => ({ pts, color: col[k + 1], width: 2 })), legend: leg.slice(1) });
    const P3 = [0, 1, 2].map((k) => list.map((i) => [i, dp(sets[k], i).dp])), mx = Math.max(...P3.flat().map((q) => q[1])), mn = Math.min(...P3.flat().map((q) => q[1]));
    drawChart(W.dp.cv, { x, y: { min: Math.pow(10, Math.floor(Math.log10(mn))), max: Math.pow(10, Math.ceil(Math.log10(mx) + 0.15)), log: true, label: "Pa" }, series: P3.map((pts, k) => ({ pts, color: col[k], width: 2 })), legend: [leg[0], leg[1], ["Foam (either)", col[2]]] });
    const Tm = params.Tin + 273.15 + 5, D = (2.2e-5 * Math.pow(Tm / 293.2, 1.75)) / params.p;
    const rows = [["Cell voltage (V)", (P, r) => (r ? r.V.toFixed(3) : "—")], ["O₂ resistance, gas side (s m⁻¹)", (P) => (o2Gdl2D({ ...DEFAULTS, ...P }).R2D / D).toFixed(1)],
      ["Hottest CL above coolant inlet (K)", (P, r) => (r ? (r.TccMax - P.Tin).toFixed(1) : "—")], ["Pressure drop (Pa)", (P) => dp(P, state.i).dp.toFixed(0)],
      ["Flow work, ideal (mW cm⁻²)", (P) => dp(P, state.i).pump.toFixed(2)], ["Cell power (mW cm⁻²)", (P, r) => (r ? (r.V * state.i * 1e3).toFixed(0) : "—")]];
    W.table.innerHTML = `<table><thead><tr><th></th>${["Std", "Finer", "Foam", "Foam, no GDL"].map((n, k) => `<th${k < 3 ? ' style="white-space:nowrap"' : ""}>${n}</th>`).join("")}</tr></thead><tbody>` +
      rows.map(([n, f]) => `<tr><td>${n}</td>${sets.map((P, k) => `<td style="white-space:nowrap">${f(P, now[k])}</td>`).join("")}</tr>`).join("") + `</tbody></table>`;
  }

  // decay over thousands of hours (separate host)
  const ageHost = document.getElementById("fuelcell-age"), Y = {};
  const ag = { cyc: 10, m0: 36, dVc: "purge", n: 3 };
  const agDV = { none: 200e-6, purge: 26e-6 }; // V per start-stop at 0.2 A/cm²: Schmidt & Baurmeister 2008; stack with inert anode purge and cathode oxygen consumption, 15 min on / 10 min off, in [21]
  if (ageHost) {
    ageHost.innerHTML = "";
    const u = el("div", "fn-ui"); addSlider(controls[0], u); addSlider(controls[1], u);
    for (const [k, lab, min, max, step, fmt] of [
      ["cyc", "Start-stops per 1000 h", 0, 80, 1, (v) => String(v)],
      ["m0", "Acid inventory", 10, 40, 1, (v) => v + " mg cm⁻²"],
    ]) {
      const l = el("label", "fn-ctl");
      l.innerHTML = `<span>${lab}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${ag[k]}" aria-label="${lab}"><b></b>`;
      const inp = l.querySelector("input"), out = l.querySelector("b"), show = () => { out.textContent = fmt(ag[k]); };
      inp.addEventListener("input", () => { ag[k] = parseFloat(inp.value); show(); scheduleAge(); });
      show(); u.appendChild(l);
    }
    for (const [key, opts] of [["dVc", [["purge", "Anode purged and cathode oxygen used up at each stop (26 µV)"], ["none", "Stops without protection (200 µV)"]]], ["n", [[3, "Pt growth as in the long test (d³ ∝ t)"], [11, "Fast start, then slow (d¹¹ ∝ t)"]]]]) {
      const seg = el("div"); seg.style.cssText = "grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px";
      for (const [v, lab] of opts) {
        const b = el("button", "fn-chip", lab); b.type = "button"; b.setAttribute("aria-pressed", ag[key] === v);
        b.addEventListener("click", () => { ag[key] = v; [...seg.children].forEach((x, j) => x.setAttribute("aria-pressed", opts[j][0] === v)); scheduleAge(); });
        seg.appendChild(b);
      }
      u.appendChild(seg);
    }
    ageHost.appendChild(u);
    Y.readout = el("div", "fn-readout"); ageHost.appendChild(Y.readout);
    const g = el("div", "fn-grid"); ageHost.appendChild(g);
    Y.V = chartCard(g, "Cell voltage over time"); Y.loss = chartCard(g, "What the loss is made of, aged as in the long test");
    Y.state = chartCard(g, "Platinum size and acid left");
    const c = card("Milestones"); Y.table = el("div", "fn-table"); c.body.appendChild(Y.table); g.appendChild(c.el);
  }
  let age = null, aTimer = 0, aKey = "", aRun = 0;
  function scheduleAge() {
    if (!ageHost || !near.get(ageHost)) return;
    const key = JSON.stringify(params) + state.i + JSON.stringify(ag);
    if (key === aKey) return;
    clearTimeout(aTimer); waiting.age = true; busy(Y.readout);
    const run = ++aRun;
    aTimer = setTimeout(() => {
      const o = { n: ag.n, m0: ag.m0, cyc: ag.cyc, dVc: agDV[ag.dVc] }, first = ageing(params, state.i, [], o), res = {}, END = 40000;
      const done = () => { aKey = key; age = first && { ...res, tKnee: first.tKnee, V0: first.V0, END }; waiting.age = false; renderAge(); };
      if (!first) return done();
      const stop = Math.min(END, first.tKnee), t = [0, 500, 1500, 3000, 6000, 10000, 15000, 20000, 30000, END].filter((x) => x < stop * 0.97).concat(stop);
      const jobs = ["aged", "best"], next = () => { if (run !== aRun) return; const m = jobs.shift(); if (!m) return done(); res[m] = ageing(params, state.i, t, { ...o, mea: m }).pts; setTimeout(next, 0); };
      next();
    }, 250);
  }
  function renderAge() {
    if (!ageHost || waiting.age || !aKey) return;
    if (!age) { Y.readout.innerHTML = `<span><em>Status</em><b>beyond the limiting current</b></span>`; Y.table.innerHTML = ""; return; }
    const T = theme(), { aged, best, tKnee, V0, END } = age, stop = aged[aged.length - 1].t, kh = (t) => t / 1000;
    const lerp = (pts, t, f) => { if (t > stop) return null; const k = Math.max(1, pts.findIndex((q) => q.t >= t)), a = pts[k - 1], b = pts[k], x = (t - a.t) / (b.t - a.t); return f(a) + x * (f(b) - f(a)); };
    const cross = (pts) => { const k = pts.findIndex((q) => q.V < 0.9 * V0); if (k < 1) return null; const a = pts[k - 1], b = pts[k]; return a.t + ((a.V - 0.9 * V0) / (a.V - b.V)) * (b.t - a.t); };
    const h = (t) => (Math.round(t / 100) * 100).toLocaleString("en-GB"), ten = (pts) => { const t = cross(pts); return t ? h(t) + " h" : "after " + h(stop) + " h"; };
    const at = (t) => { const a = lerp(aged, t, (q) => q.V), b = lerp(best, t, (q) => q.V); return a === null ? "past the turn" : `${a.toFixed(3)}–${b.toFixed(3)} V`; };
    Y.readout.innerHTML = [["Fresh cell", V0.toFixed(3) + " V"], ["After 10,000 h", at(10000)], ["10 % loss, aged as tested", ten(aged)], ["10 % loss, best reported", ten(best)], ["Quarter of the acid gone (plain PBI turned here)", h(tKnee / 2) + " h"], ["Half gone (rapid decay)", h(tKnee) + " h"]].map(([k, v]) => `<span><em>${k}</em><b>${v}</b></span>`).join("");
    const x = { min: 0, max: END / 1000, label: "operating time (1000 h)" }, turn = [[tKnee / 2, "¼ acid gone"], [tKnee, "½ gone"]].filter(([t]) => t < END).map(([t, label]) => ({ x: kh(t), color: T.gray, label }));
    const lo = aged.map((q) => [kh(q.t), q.V]), hi = best.map((q) => [kh(q.t), q.V]), vm = Math.min(...lo.map((q) => q[1]));
    drawChart(Y.V.cv, { x, y: { min: Math.floor((vm - 0.01) * 20) / 20, max: Math.ceil((V0 + 0.02) * 20) / 20, label: "V" }, areas: [{ top: hi, bot: lo, color: T.warm, alpha: 0.18 }], hlines: [{ y: 0.9 * V0, color: T.gray, dash: [4, 3] }], vlines: turn,
      series: [{ pts: hi, color: T.primary, width: 2 }, { pts: lo, color: T.hot, width: 2 }], legend: [["best reported", T.primary], ["aged as in the long test", T.hot], ["10 % loss", T.gray, [4, 3]]] });
    const L = [["Pt growth", "dPt", T.hot], ["acid loss", "dAcid", T.primary], ["unresolved", "dRest", T.gray], ["start-stops", "dCyc", T.warm]], mx = Math.max(10, ...aged.flatMap((q) => L.map((l) => q[l[1]] * 1e3)));
    drawChart(Y.loss.cv, { x, y: { min: 0, max: mx * 1.2, label: "mV lost" }, vlines: turn, series: L.map(([, k, c]) => ({ pts: aged.map((q) => [kh(q.t), q[k] * 1e3]), color: c, width: 2 })), legend: L.map(([n, , c]) => [n, c]) });
    const dm = Math.max(10, Math.ceil(aged[aged.length - 1].d + 0.5));
    drawChart(Y.state.cv, { x, y: { min: 4, max: dm, label: "Pt size (nm)" }, y2: { min: 0, max: 100, label: "acid left (%)" }, vlines: turn, series: [{ pts: aged.map((q) => [kh(q.t), q.d]), color: T.hot, width: 2 }, { pts: best.map((q) => [kh(q.t), q.d]), color: T.primary, width: 2 }, { pts: aged.map((q) => [kh(q.t), 100 * q.acid]), color: T.gray, width: 2, dash: [5, 3], y2: true }],
      legend: [["Pt, as tested", T.hot], ["Pt, best", T.primary], ["acid", T.gray, [5, 3]]] });
    const ts = [1000, 5000, 10000, 20000, 40000];
    Y.table.innerHTML = `<table><thead><tr><th style="white-space:nowrap">Hours</th><th>As tested (V)</th><th>Best (V)</th><th>Pt area, as tested</th><th>Acid left</th></tr></thead><tbody>` +
      ts.map((t) => { const f = (p, g) => { const v = lerp(p, t, g); return v === null ? "—" : v; }, n = (v, d, k = 1, un = "") => (v === "—" ? v : (v * k).toFixed(d) + un); return `<tr><td style="white-space:nowrap">${t.toLocaleString("en-GB")}</td><td style="white-space:nowrap">${n(f(aged, (q) => q.V), 3)}</td><td style="white-space:nowrap">${n(f(best, (q) => q.V), 3)}</td><td style="white-space:nowrap">${n(f(aged, (q) => aged[0].d / q.d), 0, 100, " %")}</td><td style="white-space:nowrap">${n(f(aged, (q) => q.acid), 0, 100, " %")}</td></tr>`; }).join("") +
      `</tbody></table><p class="fn-note">A dash marks times after half the acid is gone, where measured cells decay rapidly and the model stops.</p>`;
  }

  // load-step transient (separate host)
  const stepHost = document.getElementById("fuelcell-step");
  const stepState = { from: 0.2, to: 0.6 };
  const St = {};
  if (stepHost) {
    stepHost.innerHTML = "";
    const sui = el("div", "fn-ui");
    for (const [k, lab] of [["from", "Current before the step"], ["to", "Current after the step"]]) {
      const l = el("label", "fn-ctl");
      l.innerHTML = `<span>${lab}</span><input type="range" min="0.05" max="1.0" step="0.05" value="${stepState[k]}" aria-label="${lab}"><b></b>`;
      const inp = l.querySelector("input"), out = l.querySelector("b");
      const show = () => { out.textContent = stepState[k].toFixed(2) + " A cm⁻²"; };
      inp.addEventListener("input", () => { stepState[k] = parseFloat(inp.value); show(); scheduleStep(true); });
      show(); sui.appendChild(l);
    }
    stepHost.appendChild(sui);
    St.readout = el("div", "fn-readout"); stepHost.appendChild(St.readout);
    const g = el("div", "fn-grid"); stepHost.appendChild(g);
    St.T = chartCard(g, "Temperatures after the load step");
    St.V = chartCard(g, "Cell voltage after the load step");
  }
  let stepRes = null, stTimer = 0, stKey = "";
  function scheduleStep(force) {
    if (!stepHost || !near.get(stepHost)) return;
    const key = JSON.stringify(params) + JSON.stringify(stepState);
    if (key === stKey && !force) return;
    clearTimeout(stTimer);
    stTimer = setTimeout(() => {
      stKey = key;
      St.readout.innerHTML = `<span><em>Status</em><b>computing…</b></span>`;
      setTimeout(() => { stepRes = stepResponse(params, stepState.from, stepState.to, { tEnd: 120 }); renderStep(); }, 0);
    }, 400);
  }
  function renderStep() {
    if (!stepRes) return;
    const T = theme(), r = stepRes, n = r.t.length - 1, up = stepState.to >= stepState.from;
    const T0 = r.TclMax[0], T1 = r.steady1.TccMax, dT = T1 - T0;
    const ext = up ? Math.max(...r.TclMax) : Math.min(...r.TclMax), over = up ? ext - T1 : T1 - ext;
    const k63 = r.TclMax.findIndex((v) => (dT >= 0 ? v >= T0 + 0.632 * dT : v <= T0 + 0.632 * dT));
    const kc = r.Tcool.findIndex((v) => Math.abs(v - r.Tcool[0]) >= 0.632 * Math.abs(r.steady1.TcoolOut - r.Tcool[0]));
    St.readout.innerHTML = [
      ["Hottest CL", `${T0.toFixed(1)} → ${T1.toFixed(1)} °C`],
      ["63 % of the CL change", k63 > 0 ? fmtTime(r.t[k63]) : "–"],
      ["63 % of the coolant-outlet change", kc > 0 ? fmtTime(r.t[kc]) : "–"],
      ["Overshoot of the CL temperature", Math.abs(dT) < 1e-3 ? "–" : over > 0.005 ? over.toFixed(2) + " K" : "none"],
      ["Voltage", `${r.V[0].toFixed(3)} → ${r.V[1].toFixed(3)} (0⁺) → ${r.V[n].toFixed(3)} V`],
      ["Thermal recovery", ((r.V[n] - r.V[1]) * 1e3).toFixed(1) + " mV"],
      ["End state vs steady model", Math.abs(r.TclMax[n] - T1).toExponential(1) + " K"],
    ].map(([k, v]) => `<span><em>${k}</em><b>${v}</b></span>`).join("");
    const sel = (key) => r.t.map((t, k) => [t, r[key][k]]).filter(([t]) => t >= 1e-4);
    const all = [...r.TclMax, ...r.Tcool];
    drawChart(St.T.cv, {
      x: { min: 1e-4, max: 120, log: true, label: "time after the step (s)" },
      y: { min: Math.floor(Math.min(...all) - 0.5), max: Math.ceil(Math.max(...all) + 0.5), label: "T (°C)" },
      hlines: [{ y: T1, color: T.gray }],
      series: [{ pts: sel("TclMax"), color: T.hot, width: 2.2 }, { pts: sel("TclMean"), color: T.warm, width: 1.6, dash: [6, 3] }, { pts: sel("Tcool"), color: T.cool, width: 1.8, dash: [2, 3] }],
      legend: [["hottest cathode CL", T.hot], ["mean cathode CL", T.warm, [6, 3]], ["coolant outlet", T.cool, [2, 3]]],
    });
    const vs = sel("V").map(([t, v]) => [t, v * 1e3]), vv = vs.map((p) => p[1]);
    drawChart(St.V.cv, {
      x: { min: 1e-4, max: 120, log: true, label: "time after the step (s)" },
      y: { min: Math.floor(Math.min(...vv) - 1), max: Math.ceil(Math.max(...vv) + 1), label: "V (mV)" },
      hlines: [{ y: r.steady1.V * 1e3, color: T.gray }],
      series: [{ pts: vs, color: T.primary, width: 2.2 }],
      legend: [["cell voltage (grey line: new steady state)", T.primary]],
    });
  }

  let res = null, pol = null, polKey = "", foster = null, study = null;

  function compute(polToo) {
    res = solve(params, state.i, { ...GRID, iters: 10 });
    const key = JSON.stringify(params);
    if (polToo || key !== polKey || !pol) {
      const list = []; for (let i = 0.02; i <= 1.2001; i += 0.04) list.push(+i.toFixed(2));
      pol = polarisation(params, list).filter((p) => p.V > 0.05);
      polKey = key;
    }
    const t = res.thermal[res.jHot];
    foster = fosterNetwork(res.mesh, sourceVector(res.mesh, t.q));
    if (eisHost) {
      params.CdlA = params.CdlC; // anode taken equal to the cathode
      res.P.CdlA = res.P.CdlC = params.CdlC;
      const full = impedance(res, FREQ), iso = impedance(res, FREQ, { thermal: false });
      const el0 = impedance(res, FREQ, { thermal: false, channel: false });
      const elFlat = impedance(res, FREQ, { thermal: false, channel: false, tlm: false });
      const dz = full.map((p, k) => ({ f: p.f, re: p.re - iso[k].re, im: p.im - iso[k].im }));
      // finite-difference DC check at fixed feed flows
      const d = 0.004, fd = (o) => solve(params, state.i + o, { ...GRID, iters: 10, feedI: state.i }).V;
      const dcFD = -(fd(d) - fd(-d)) / (2 * d);
      eis = { full, iso, el0, elFlat, dz, dIso: drt(iso, { lambda: 0.01, tauMax: 1e3, sign: 1 }), dTh: drt(dz, { lambda: 0.01, tauMax: 1e3, sign: -1 }), times: eisTimes(res), dcFD };
    }
    if (faultHost) {
      scheduleFault();
    }
    scheduleSens();
    scheduleStep(false);
    scheduleRib();
    scheduleTemp();
    scheduleFlow();
    scheduleAge();
  }

  function render() {
    if (!res) return;
    const T = theme();
    const r = res;
    const hot = r.thermal[r.jHot];
    // readout
    const items = [
      ["Cell voltage", r.V.toFixed(3) + " V"],
      ["Power", r.power.toFixed(3) + " W cm⁻²"],
      ["Efficiency (LHV)", (100 * r.effLHV).toFixed(1) + " %"],
      ["Heat", r.heat.toFixed(3) + " W cm⁻²"],
      ["Hottest cathode CL", r.TccMax.toFixed(1) + " °C"],
      ["Coolant out", r.TcoolOut.toFixed(1) + " °C"],
      ["Current spread", (100 * r.iStd).toFixed(0) + " % (σ/ī)"],
    ];
    readout.innerHTML = items.map(([k, v]) => `<span><em>${k}</em><b>${v}</b></span>`).join("");

    // ---------- network diagram (lumped per layer)
    const mesh = r.mesh;
    const Tl = {}; for (const name of LAYERS) Tl[name] = mesh.idx[name].reduce((s, j) => s + hot.T[j], 0) / mesh.idx[name].length - 273.15;
    const Tc = hot.Tc - 273.15;
    const lr = layerResistances(params);
    const Rl = {}; for (const l of lr) if (l.layer) Rl[l.layer] = l;
    const sp = [1, 2, 4].map((mm) => spreadingGdl({ ...DEFAULTS, ...params }, mm)), spG = gci(sp[2].Rsp, sp[1].Rsp, sp[0].Rsp);
    const Rsp = sp[2].Rsp, Rfilm = 1 / params.hCool, Rcont = params.RcTh / params.fRib + Rsp;
    const links = [Rfilm + Rl.plateA.R / 2, Rl.plateA.R / 2 + Rcont + Rl.gdlA.R / 2, Rl.gdlA.R / 2 + Rl.clA.R / 2, Rl.clA.R / 2 + Rl.mem.R / 2,
      Rl.mem.R / 2 + Rl.clC.R / 2, Rl.clC.R / 2 + Rl.gdlC.R / 2, Rl.gdlC.R / 2 + Rcont + Rl.plateC.R / 2, Rl.plateC.R / 2 + Rfilm];
    const q = hot.q;
    const heatIn = { clA: q.clA, mem: q.mem, clC: q.clC, plateA: 0, gdlA: q.gdlA + q.contactA, gdlC: q.gdlC + q.contactC, plateC: 0 };
    const tMin = Tc, tMax = Math.max(...Object.values(Tl));
    svgWrap.innerHTML = networkSVG(T, Tc, Tl, links, Rl, heatIn, tMin, tMax);
    // table of elements
    const rows = [["Coolant film, each side", 1 / params.hCool, null, ""]];
    rows.push(["Bipolar plate", Rl.plateA.R, Rl.plateA.C, (params.Lplate * 1e3).toFixed(2) + " mm, k = " + params.kPlate]);
    rows.push(["GDL spreading to the ribs (2-D)", Rsp, null, `in-plane k ${params.gdlAniso.toFixed(1)} × through-plane; ${sp[2].nx} × ${sp[2].ny} volumes over half a ${(params.pitch * 1e3).toFixed(1)} mm pitch, GCI ${(100 * spG.gci).toFixed(2)} %`]);
    rows.push(["Plate/GDL contact (ribs)", params.RcTh / params.fRib, null, `${(params.RcTh * 1e4).toFixed(1)} K cm² W⁻¹ ÷ rib fraction ${params.fRib}`]);
    rows.push(["Gas diffusion layer", Rl.gdlA.R, Rl.gdlA.C, (params.Lgdl * 1e6).toFixed(0) + " µm, k = " + params.kGdl.toFixed(2)]);
    rows.push(["Catalyst layer", Rl.clA.R, Rl.clA.C, (params.Lcl * 1e6).toFixed(0) + " µm, k = " + params.kCl]);
    rows.push(["Membrane (PBI/H₃PO₄)", Rl.mem.R, Rl.mem.C, (params.Lmem * 1e6).toFixed(0) + " µm, k = " + params.kMem]);
    const rTot = 1 / (1 / (Rfilm + Rl.plateA.R + Rcont + Rl.gdlA.R + Rl.clA.R / 2) + 1 / (Rfilm + Rl.plateC.R + Rcont + Rl.gdlC.R + Rl.clC.R / 2));
    netTable.innerHTML =
      `<table><thead><tr><th>Element</th><th>R (K cm² W⁻¹)</th><th>C (J cm⁻² K⁻¹)</th><th>Basis</th></tr></thead><tbody>` +
      rows.map(([n, R, C, b]) => `<tr><td>${n}</td><td>${(R * 1e4).toFixed(3)}</td><td>${C ? (C * 1e-4).toFixed(4) : "–"}</td><td>${b}</td></tr>`).join("") +
      `</tbody></table>` + heatTable(hot.parts, hot.qTot, params) + `<p class="fn-note">` +
      `Resistance from the cathode-CL centre to the coolant, both paths in parallel: ${(rTot * 1e4).toFixed(2)} K cm² W⁻¹. The diagram lumps each layer into one node; the solver uses ${GRID.nx} finite volumes per layer.</p>`;

    // ---------- through-plane profile (equal width per layer)
    const xs = [], pts0 = [], ptsH = [];
    const inlet = r.thermal[0];
    let x0 = 0;
    const bands = [];
    LAYERS.forEach((name, li) => {
      const ids = mesh.idx[name];
      ids.forEach((j, k) => { const x = li + (k + 0.5) / ids.length; xs.push(x); pts0.push([x, inlet.T[j] - 273.15]); ptsH.push([x, hot.T[j] - 273.15]); });
      bands.push({ x0: li, x1: li + 1, color: li % 2 ? "rgba(127,127,127,0.06)" : "rgba(127,127,127,0.0)", label: LAYER_NAMES[name] });
      x0++;
    });
    ptsH.unshift([0, hot.Tc - 273.15]); ptsH.push([7, hot.Tc - 273.15]);
    pts0.unshift([0, inlet.Tc - 273.15]); pts0.push([7, inlet.Tc - 273.15]);
    const allT = ptsH.concat(pts0).map((p) => p[1]);
    const lo = Math.floor(Math.min(...allT) - 0.5), hi = Math.ceil(Math.max(...allT) + 0.5);
    drawChart(cProfile.cv, {
      x: { min: 0, max: 7, label: "anode ← layer (equal widths, not to scale) → cathode", short: "anode ← layer → cathode" },
      y: { min: lo, max: hi, label: "T (°C)" },
      bands,
      series: [{ pts: pts0, color: T.cool, width: 1.6, dash: [5, 3] }, { pts: ptsH, color: T.hot, width: 2 }],
      legend: [["inlet segment", T.cool, [5, 3]], [`hottest segment (${((r.jHot + 0.5) / GRID.ny * 100).toFixed(0)} %)`, T.hot]],
    });

    // ---------- along the channel
    const ny = r.seg.length;
    const yy = (j) => (j + 0.5) / ny;
    const iRel = r.seg.map((g, j) => [yy(j), g.i / r.iMean]);
    const tcl = r.seg.map((g, j) => [yy(j), g.Tcc - 273.15]);
    const tco = r.thermal.map((t, j) => [yy(j), t.Tc - 273.15]);
    const tAll = tcl.concat(tco).map((p) => p[1]);
    drawChart(cChannel.cv, {
      x: { min: 0, max: 1, label: "position along the channel, y / L" },
      y: { min: 0, max: Math.max(1.6, Math.ceil(Math.max(...iRel.map((p) => p[1])) * 5) / 5), label: "local i / mean i" },
      y2: { min: Math.floor(Math.min(...tAll)), max: Math.ceil(Math.max(...tAll) + 0.5), label: "T (°C)" },
      series: [{ pts: iRel, color: T.primary, width: 2 }, { pts: tcl, color: T.hot, y2: true }, { pts: tco, color: T.cool, y2: true, dash: [5, 3] }],
      legend: [["current density", T.primary], ["cathode CL", T.hot], ["coolant", T.cool, [5, 3]]],
    });

    // ---------- polarisation
    const pV = pol.map((p) => [p.i, p.V]);
    const pIR = pol.map((p) => [p.i, p.V + p.ohm]);
    const pE = pol.map((p) => [p.i, p.E]);
    drawChart(cPol.cv, {
      x: { min: 0, max: 1.2, label: "current density (A cm⁻²)" },
      y: { min: 0.2, max: 1.25, label: "voltage (V)" },
      series: [{ pts: pE, color: T.gray, dash: [2, 3], width: 1.4 }, { pts: pIR, color: T.violet, dash: [6, 3], width: 1.4 }, { pts: pV, color: T.primary, width: 2.2 }],
      markers: [
        { x: CALIBRATION.i, y: CALIBRATION.V, color: T.warm, shape: "square", label: "calibration point [2]" },
        { x: 0, y: ocv(params), color: T.gray, hollow: true },
        { x: state.i, y: r.V, color: T.hot, label: r.V.toFixed(3) + " V" },
      ],
      legend: [["Nernst", T.gray, [2, 3]], ["iR-free", T.violet, [6, 3]], ["cell", T.primary]],
    });

    // ---------- voltage loss breakdown
    renderVlb(T, r);

    // ---------- thermal impedance
    const zp = []; for (let e = -5; e <= 3.0001; e += 0.05) { const t = Math.pow(10, e); zp.push([t, zth(foster, t) * 1e4]); }
    const zMax = zp[zp.length - 1][1];
    const groups = condenseFoster(foster, 4);
    drawChart(cZth.cv, {
      x: { min: 1e-5, max: 1e3, log: true, label: "time after a heat step (s)" },
      y: { min: 0, max: Math.ceil(zMax * 1.1), label: "Z_th (K cm² W⁻¹)" },
      series: [{ pts: zp, color: T.hot, width: 2.2 }],
      vlines: groups.map((g) => ({ x: g.tau, color: T.gray })),
    });
    fosterBox.innerHTML =
      `<table><thead><tr><th>Foster term</th><th>R<sub>i</sub> (K cm² W⁻¹)</th><th>τ<sub>i</sub></th><th>Dominated by</th></tr></thead><tbody>` +
      groups.map((g, k) => `<tr><td>${k + 1}</td><td>${(g.R * 1e4).toFixed(3)}</td><td>${fmtTime(g.tau)}</td><td>${tauOwner(g.tau)}</td></tr>`).join("") +
      `</tbody></table><p class="fn-note">Z<sub>th</sub>(t) = Σ R<sub>i</sub>(1 − e<sup>−t/τ<sub>i</sub></sup>), computed exactly from the ${foster.length} eigenmodes of the discretised network and grouped here by time constant. Steady value ${zMax.toFixed(2)} K cm² W⁻¹.</p>`;

    if (study) renderStudy();
    if (eis) renderEIS();
    if (fault) renderFault();
    if (matrix) renderMatrix();
    if (sens) renderSens();
    if (stepRes) renderStep();
    renderRib();
    renderTemp();
    renderFlow();
    renderAge();
  }

  function renderVlb(T, r) {
    const pts = pol.filter((p) => p.vlb && p.i >= 0.04);
    let cum = pts.map((p) => [p.i, p.V]);
    const areas = [], legend = [];
    for (const it of VLB) {
      const top = cum.map(([x, y], k) => [x, y + pts[k].vlb[it.key]]);
      areas.push({ top, bot: cum, color: it.color });
      cum = top;
    }
    drawChart(cVlb.cv, {
      x: { min: 0, max: 1.2, label: "current density (A cm⁻²)" },
      y: { min: 0.2, max: 1.3, label: "voltage (V)" },
      areas,
      series: [{ pts: pts.map((p) => [p.i, p.V]), color: T.text, width: 1.6 }, { pts: pts.map((p) => [p.i, p.vlb.Eref]), color: T.gray, width: 1.2, dash: [2, 3] }],
      markers: [{ x: state.i, y: r.V, color: T.hot }],
      legend: [["cell voltage", T.text], ["reference", T.gray, [2, 3]]],
    });
    const b = vlb(res), tot = b.Eref - b.V;
    vlbBox.innerHTML = `<table><thead><tr><th>Loss</th><th>mV</th><th>Share</th><th>Group</th></tr></thead><tbody>` +
      [...VLB].reverse().map((it) => `<tr><td><span class="fn-sw" style="background:${it.color}"></span>${it.label}</td><td>${(b[it.key] * 1e3).toFixed(1)}</td><td>${((100 * b[it.key]) / tot).toFixed(1)} %</td><td>${it.group}</td></tr>`).join("") +
      `<tr><td><b>Reference (Nernst, inlet gas, local T)</b></td><td>${(b.Eref * 1e3).toFixed(0)}</td><td></td><td></td></tr>` +
      `<tr><td><b>Cell voltage</b></td><td>${(b.V * 1e3).toFixed(1)}</td><td></td><td>closure ${(Math.abs(b.check) * 1e6).toFixed(2)} µV</td></tr>` +
      `</tbody></table><p class="fn-note">Bands in the chart are stacked from the cell voltage upwards in the order of this table, read from the bottom. Each loss is taken segment by segment and averaged with the local current as weight, after the voltage loss breakdown of [13]. The cathode overpotential is split exactly: kinetics at the inlet O₂, the extra ORR current that burns crossover H₂, the O₂ used up along the channel, and the drops across the gas path (R<sub>P</sub>) and the acid film (R<sub>NP</sub>). The Nernst terms give the down-the-channel loss of [13] §9.10; the water term is large because the inlet air is dry.</p>`;
  }

  function renderStudy() {
    const T = theme();
    const { y, x } = study;
    const rel = (arr, key, ref) => arr.map((r) => [r.n, Math.max(Math.abs((r[key] - ref) / ref), 1e-9)]);
    const fy = { V: extrap(y, "V"), T: extrap(y, "T"), s: extrap(y, "s") };
    const fx = { T: extrap(x, "T"), z: extrap(x, "z"), R: extrap(x, "R") };
    const ymin = 1e-7;
    drawChart(cGy.cv, {
      x: { min: 4, max: 400, log: true, label: "segments along the channel", ticks: [5, 10, 20, 40, 80, 160, 320], fmt: (v) => String(v) },
      y: { min: ymin, max: 0.1, log: true, label: "relative error vs extrapolated" },
      series: [
        { pts: rel(y, "V", fy.V), color: T.primary, dots: true },
        { pts: rel(y, "T", fy.T), color: T.hot, dots: true },
        { pts: rel(y, "s", fy.s), color: T.green, dots: true },
        { pts: [[5, 0.02], [320, 0.02 / 4096]], color: T.gray, dash: [2, 3], width: 1 },
      ],
      vlines: [{ x: GRID.ny, color: T.warm, dash: [] }],
      legend: [["V", T.primary], ["mean T_CL", T.hot], ["σ/ī", T.green], ["slope 2", T.gray, [2, 3]]],
    });
    drawChart(cGx.cv, {
      x: { min: 0.8, max: 80, log: true, label: "finite volumes per layer", ticks: [1, 2, 4, 8, 16, 32, 64], fmt: (v) => String(v) },
      y: { min: ymin, max: 0.1, log: true, label: "relative error vs extrapolated" },
      series: [
        { pts: rel(x, "T", fx.T), color: T.hot, dots: true },
        { pts: rel(x, "z", fx.z), color: T.violet, dots: true },
        { pts: rel(x, "R", fx.R), color: T.cool, dots: true },
        { pts: [[1, 0.05], [64, 0.05 / 4096]], color: T.gray, dash: [2, 3], width: 1 },
      ],
      vlines: [{ x: GRID.nx, color: T.warm, dash: [] }],
      legend: [["CL temperature rise", T.hot], ["Z_th(0.1 s)", T.violet], ["R_th", T.cool], ["slope 2", T.gray, [2, 3]]],
    });
    const row = (arr, k, keys) => {
      if (k < 2) return keys.map(() => "–");
      return keys.map((key) => {
        const g = gci(arr[k][key], arr[k - 1][key], arr[k - 2][key]);
        return `${(100 * g.gci).toFixed(g.gci < 1e-5 ? 5 : 3)} % <small>(p = ${g.p.toFixed(2)})</small>`;
      });
    };
    gTable.innerHTML =
      `<table><thead><tr><th>Segments</th><th>V (V)</th><th>GCI V</th><th>GCI mean T<sub>CL</sub></th><th>GCI σ/ī</th></tr></thead><tbody>` +
      y.map((r, k) => { const g = row(y, k, ["V", "T", "s"]); return `<tr class="${r.n === GRID.ny ? "fn-pick" : ""}"><td>${r.n}</td><td>${r.V.toFixed(5)}</td><td>${g[0]}</td><td>${g[1]}</td><td>${g[2]}</td></tr>`; }).join("") +
      `</tbody></table><table><thead><tr><th>Volumes per layer</th><th>ΔT<sub>CL</sub> (K)</th><th>GCI ΔT<sub>CL</sub></th><th>GCI Z<sub>th</sub>(0.1 s)</th><th>GCI R<sub>th</sub></th></tr></thead><tbody>` +
      x.map((r, k) => { const g = row(x, k, ["T", "z", "R"]); return `<tr class="${r.n === GRID.nx ? "fn-pick" : ""}"><td>${r.n}</td><td>${r.T.toFixed(4)}</td><td>${g[0]}</td><td>${g[1]}</td><td>${g[2]}</td></tr>`; }).join("") +
      `</tbody></table><p class="fn-note">Computed live in your browser at 0.6 A cm⁻² with the default parameters. GCI is the grid convergence index of the finer grid in each triplet (refinement ratio 2, safety factor 1.25) [3]; p is the observed order of accuracy. Highlighted rows are the grids used above: the coarsest for which every monitored quantity has GCI below 0.2 %.</p>`;
  }

  function renderEIS() {
    const T = theme();
    const { full, iso, el0, elFlat, dz, dIso, dTh, times, dcFD } = eis;
    const n = full.length, hfr = full[n - 1].re, z0 = full[0].re, zi0 = iso[0].re, dR = dz[0].re;
    // inductive (thermal) loop: lowest frequencies where Im Z > 0
    const ind = full.filter((p) => p.im > 0);
    const fInd = ind.length ? ind.reduce((a, b) => (b.im > a.im ? b : a)).f : null;
    const peaksPos = []; for (let k = 1; k < n - 1; k++) if (dz[k].im > dz[k - 1].im && dz[k].im >= dz[k + 1].im && dz[k].im > 1e-5) peaksPos.push(dz[k].f);
    const items = [
      ["HFR (steady model)", res.loss.hfr.toFixed(3) + " Ω cm²"],
      ["Re Z at 100 kHz", hfr.toFixed(3) + " Ω cm²"],
      ["DC resistance (1 mHz)", z0.toFixed(3) + " Ω cm²"],
      ["of which thermal coupling", (dR >= 0 ? "+" : "") + dR.toFixed(4) + " Ω cm² (" + ((100 * dR) / (zi0 - hfr)).toFixed(1) + " % of R_pol)"],
      ["Inductive loop", fInd ? "peak at " + fmtF(fInd) : "none"],
      ["DC check (finite difference)", dcFD.toFixed(3) + " Ω cm²"],
      ["CL proton resistance R_p", (res.seg.reduce((a, g) => a + g.Rp, 0) / res.seg.length * 1e3).toFixed(0) + " mΩ cm²"],
      ["CL proton loss η_p", (res.loss.prot * 1e3).toFixed(1) + " mV"],
      ["Electrode-arc apex", fmtF(el0.reduce((a, b) => (b.im < a.im ? b : a)).f)],
    ];
    E.readout.innerHTML = items.map(([k, v]) => `<span><em>${k}</em><b>${v}</b></span>`).join("");
    // Nyquist
    const decade = (arr) => arr.filter((p) => Math.abs(Math.log10(p.f) - Math.round(Math.log10(p.f))) < 1e-6 && p.f >= 0.1 && p.f <= 1e4);
    const xmax = Math.ceil((Math.max(...full.map((p) => p.re), ...iso.map((p) => p.re)) * 1.05) / 0.05) * 0.05;
    drawChart(E.nyq.cv, {
      equal: true,
      x: { min: 0, max: xmax, label: "Re Z (Ω cm²)" },
      y: { min: -0.04, label: "−Im Z (Ω cm²)" },
      hlines: [{ y: 0, color: T.gray }],
      series: [
        { pts: el0.map((p) => [p.re, -p.im]), color: T.gray, dash: [2, 3], width: 1.4 },
        { pts: iso.map((p) => [p.re, -p.im]), color: T.cool, dash: [6, 3], width: 1.6 },
        { pts: full.map((p) => [p.re, -p.im]), color: T.hot, width: 2.2, tags: decade(full).map((p) => [p.re, -p.im, fmtF(p.f)]) },
      ],
      legend: [["electrodes only", T.gray, [2, 3]], ["+ channel O₂/H₂O (isothermal)", T.cool, [6, 3]], ["+ thermal coupling (full)", T.hot]],
    });
    // thermal contribution vs frequency
    const yr = Math.max(...dz.map((p) => Math.max(Math.abs(p.re), Math.abs(p.im)))) * 1.15;
    drawChart(E.dz.cv, {
      x: { min: 1e-3, max: 1e3, log: true, label: "frequency (Hz)" },
      y: { min: -yr * 1e3, max: yr * 1e3, label: "ΔZ (mΩ cm²)" },
      hlines: [{ y: 0, color: T.gray }],
      vlines: peaksPos.map((f) => ({ x: f, color: T.gray, label: fmtF(f) })),
      series: [
        { pts: dz.filter((p) => p.f <= 1e3).map((p) => [p.f, p.re * 1e3]), color: T.hot, width: 2 },
        { pts: dz.filter((p) => p.f <= 1e3).map((p) => [p.f, p.im * 1e3]), color: T.violet, width: 2, dash: [6, 3] },
      ],
      legend: [["Re ΔZ", T.hot], ["Im ΔZ (> 0: inductive)", T.violet, [6, 3]]],
    });
    // DRT: isothermal cell (γ ≥ 0, left axis) and thermal coupling (γ ≤ 0, right axis)
    const g0 = dIso.tau.map((t, k) => [t, dIso.gamma[k]]).filter(([t]) => t <= 1e2);
    const gT = dTh.tau.map((t, k) => [t, dTh.gamma[k] * 1e3]).filter(([t]) => t <= 1e2);
    const ymax = Math.max(...g0.map((p) => p[1])) * 1.15, tmin = Math.min(...gT.map((p) => p[1])) * 1.15 || -1;
    const marks = [["anode", times.anode], ["ORR", times.orr], ["GDL", times.gdl], ["channel residence", times.channel]];
    drawChart(E.drt.cv, {
      x: { min: 1e-6, max: 1e2, log: true, label: "relaxation time τ (s)" },
      y: { min: -ymax, max: ymax, label: "γ, cell (Ω cm²)" }, // symmetric so both zeros line up
      y2: { min: tmin, max: -tmin, label: "γ, thermal coupling (mΩ cm²)" },
      hlines: [{ y: 0, color: T.gray }],
      vlines: marks.map(([lab, t]) => ({ x: t, color: T.gray, label: lab })),
      series: [{ pts: g0, color: T.cool, width: 2 }, { pts: gT, color: T.hot, width: 2, y2: true }],
      legend: [["isothermal cell (left)", T.cool], ["thermal coupling (right)", T.hot]],
    });
    // high-frequency zoom: transmission line vs flat electrode
    const hfp = (arr) => arr.filter((p) => p.f >= 30).map((p) => [p.re, -p.im]);
    const hx0 = Math.floor((elFlat[elFlat.length - 1].re - 0.01) * 100) / 100;
    drawChart(E.hf.cv, {
      equal: true, x: { min: hx0, max: hx0 + 0.07, label: "Re Z (Ω cm²), electrodes only" }, y: { min: -0.005, label: "−Im Z (Ω cm²)" },
      hlines: [{ y: 0, color: T.gray }],
      series: [
        { pts: hfp(elFlat), color: T.gray, dash: [6, 3], width: 1.6 },
        { pts: hfp(el0), color: T.primary, width: 2.2, tags: decade(el0).filter((p) => p.f >= 1e3).map((p) => [p.re, -p.im, fmtF(p.f)]) },
      ],
      legend: [["R_p = 0", T.gray, [6, 3]], ["transmission line", T.primary]],
    });
    const P = res.P;
    const rows = [
      ["Anode charge transfer (HOR)", fmtTime(times.anode), fmtF(1 / (2 * Math.PI * times.anode)), "R_ct,a × C_dl", "above 200 Hz, with proton conduction [4]"],
      ["Cathode charge transfer (ORR)", fmtTime(times.orr), fmtF(1 / (2 * Math.PI * times.orr)), "R_ct,c × C_dl (C_dl = " + (P.CdlC * 1e3).toFixed(1) + " mF cm⁻² [5])", "10–50 Hz [4]"],
      ["Proton transport in the cathode CL", fmtTime(times.proton), fmtF(1 / (2 * Math.PI * times.proton)), "R_p × C_dl, R_p = L_CL/σ_CL (transmission line [8])", "45° branch before the arc; little effect on its frequency [5]"],
      ["O₂ diffusion in the GDL", fmtTime(times.gdl), fmtF(1 / (2 * Math.PI * times.gdl)), "ε L² / D_eff", "merged with the ORR arc"],
      ["O₂ depletion along the channel", fmtTime(times.channel), fmtF(1 / (2 * Math.PI * times.channel)), "gas residence time (" + (P.hCh * 1e3).toFixed(1) + " mm channels [5])", "~1 Hz [4]"],
      ["Through-plane heating of the MEA", peaksPos.length > 1 ? fmtTime(1 / (2 * Math.PI * peaksPos[peaksPos.length - 1])) : "–", peaksPos.length > 1 ? fmtF(peaksPos[peaksPos.length - 1]) : "–", "thermal network (G + jωC)", "not separated in measured spectra"],
      ["Cell heating with the coolant", peaksPos.length ? fmtTime(1 / (2 * Math.PI * peaksPos[0])) : "–", peaksPos.length ? fmtF(peaksPos[0]) : "–", "cell heat capacity × A / Ċ_coolant", "below the usual 0.1 Hz cut-off"],
    ];
    E.table.innerHTML = `<table><thead><tr><th>Process</th><th>τ</th><th>f = 1/2πτ</th><th>Model basis</th><th>Measured HT-PEMFC</th></tr></thead><tbody>` +
      rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("") +
      `</tbody></table><p class="fn-note">Thermal rows give the frequencies where the inductive part of ΔZ peaks. The DRT is fitted to the model spectrum as it would be to measured data (Tikhonov, second-difference penalty, 10 points per decade): γ ≥ 0 for the isothermal cell and γ ≤ 0 for the thermal coupling, whose relaxations act like negative resistances. The near plug-flow channel response is steeper than any single RC arc, so the isothermal fit leaves a residual of about 2 % of the polarisation resistance.</p>`;
  }

  // grid study, run in slices so the page stays responsive
  function runStudy() {
    gTable.innerHTML = `<p class="fn-note">Running the grid study…</p>`;
    const jobs = [];
    const y = [], x = [];
    for (const n of [5, 10, 20, 40, 80, 160, 320]) jobs.push(() => { const r = solve(DEFAULTS, 0.6, { ny: n, nx: 8, iters: 10 }); y.push({ n, V: r.V, T: r.TccMean - DEFAULTS.Tin, s: r.iStd }); });
    for (const n of [1, 2, 4, 8, 16, 32, 64]) jobs.push(() => {
      const r = solve(DEFAULTS, 0.6, { ny: 40, nx: n, iters: 10 });
      const fo = fosterNetwork(r.mesh, sourceVector(r.mesh, r.thermal[r.jHot].q));
      x.push({ n, T: r.TccMean - DEFAULTS.Tin, z: zth(fo, 0.1), R: zth(fo, 1e7) });
    });
    const step = () => {
      const job = jobs.shift();
      if (job) { job(); setTimeout(step, 0); } else { study = { y, x }; renderStudy(); }
    };
    setTimeout(step, 0);
  }

  let pending = 0, polDirty = false;
  function schedule(pol) {
    polDirty = polDirty || pol;
    if (pending) return;
    pending = requestAnimationFrame(() => {
      pending = 0;
      compute(polDirty);
      polDirty = false;
      render();
    });
  }

  compute(true);
  render();
  whenNear(ribHost, scheduleRib);
  whenNear(faultHost, () => { const k = JSON.stringify(params) + state.i + JSON.stringify(fstate); if (k !== fKey) { fKey = k; scheduleFault(); } });
  whenNear(sensHost, scheduleSens);
  whenNear(stepHost, () => scheduleStep(false));
  whenNear(tempHost, scheduleTemp);
  whenNear(flowHost, scheduleFlow);
  whenNear(ageHost, scheduleAge);
  new ResizeObserver(() => render()).observe(root);
  new MutationObserver(() => render()).observe(document.documentElement, { attributes: true, attributeFilter: ["data-dark", "class", "style"] });
  // start the grid study once the section is near the viewport
  const io = new IntersectionObserver((en) => {
    if (en.some((e) => e.isIntersecting)) { io.disconnect(); runStudy(); }
  }, { rootMargin: "400px" });
  io.observe(gridCard.el);
}

// ------------------------------------------------------------------ helpers
// horizontal tornado bars: items [{label, lo, hi}] (changes at the low and high end of each range)
function drawTornado(cv, items, xlabel, T) {
  const pr = Math.min(window.devicePixelRatio || 1, 2), W = cv.clientWidth;
  const H = Math.max(cv.clientHeight, 40 + items.length * 24);
  cv.style.height = H + "px";
  if (!W) return;
  cv.width = W * pr; cv.height = H * pr;
  const ctx = cv.getContext("2d"); ctx.setTransform(pr, 0, 0, pr, 0, 0); ctx.clearRect(0, 0, W, H);
  ctx.font = `11px ${T.font}`;
  const lw = Math.min(W * 0.5, Math.max(...items.map((x) => ctx.measureText(x.label).width)) + 14), m = { l: lw, r: 16, t: 24, b: 36 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
  const ext = Math.max(1e-6, ...items.flatMap((x) => [Math.abs(x.lo), Math.abs(x.hi)])) * 1.1;
  const px = (v) => m.l + ((v + ext) / (2 * ext)) * pw, rowH = ph / items.length;
  ctx.strokeStyle = T.line; ctx.fillStyle = T.gray; ctx.textAlign = "center";
  for (const v of niceTicks(-ext, ext, 5)) { ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(px(v), m.t); ctx.lineTo(px(v), m.t + ph); ctx.stroke(); ctx.globalAlpha = 1; ctx.fillText(fmtTick(v), px(v), m.t + ph + 14); }
  items.forEach((x, k) => {
    const y = m.t + k * rowH + rowH * 0.2, h = rowH * 0.6;
    ctx.fillStyle = T.cool; ctx.fillRect(Math.min(px(0), px(x.lo)), y, Math.abs(px(x.lo) - px(0)), h);
    ctx.fillStyle = T.hot; ctx.fillRect(Math.min(px(0), px(x.hi)), y, Math.abs(px(x.hi) - px(0)), h);
    ctx.fillStyle = T.text; ctx.textAlign = "right"; ctx.fillText(x.label, m.l - 8, y + h * 0.75);
  });
  ctx.strokeStyle = T.gray; ctx.beginPath(); ctx.moveTo(px(0), m.t); ctx.lineTo(px(0), m.t + ph); ctx.stroke();
  ctx.fillStyle = T.text; ctx.textAlign = "center"; ctx.fillText(xlabel, m.l + pw / 2, H - 6);
  ctx.textAlign = "left"; ctx.fillStyle = T.cool; ctx.fillRect(m.l, 6, 12, 10); ctx.fillStyle = T.text; ctx.fillText("low end", m.l + 16, 15);
  ctx.fillStyle = T.hot; ctx.fillRect(m.l + 80, 6, 12, 10); ctx.fillStyle = T.text; ctx.fillText("high end", m.l + 96, 15);
}
const PLIST = []; for (let i = 0.02; i <= 1.2001; i += 0.06) PLIST.push(+i.toFixed(2));
// shape of the voltage-loss curve ΔV(i) = V(healthy) − V(faulted), read as in [7] §7.6.2.5:
// flat → activation loss (catalyst area), straight through the origin → ohmic, steepening → mass transport
function dvShape(pb, pf) {
  const vb = new Map(pb.map((q) => [q.i, q.V])), pts = [];
  for (const q of pf) if (vb.has(q.i) && q.V > 0.1 && vb.get(q.i) > 0.1) pts.push([q.i, vb.get(q.i) - q.V]);
  const out = { pts, fit: null, iTop: 0 };
  const big = pts.length ? Math.max(...pts.map((p) => Math.abs(p[1]))) : 0;
  if (pts.length < 5 || big < 3e-3) return { ...out, label: "too small to classify", detail: `The loss stays below 3 mV over the whole curve, so its shape says nothing. This fault shows up in the temperatures or the impedance rather than in the polarisation curve.` };
  const at = (i) => { let b = pts[0]; for (const p of pts) if (Math.abs(p[0] - i) < Math.abs(b[0] - i)) b = p; return b; };
  const top = pts[pts.length - 1], lo = at(0.1), mid = at(top[0] / 2);
  const b = (mid[1] - lo[1]) / (mid[0] - lo[0]), a = lo[1] - b * lo[0];
  const lin = a + b * top[0], curv = top[1] - lin, ref = Math.max(Math.abs(top[1]), Math.abs(mid[1]));
  out.fit = { a, b }; out.iTop = top[0];
  const nums = `Line through ${lo[0].toFixed(2)} and ${mid[0].toFixed(2)} A cm⁻²: intercept ${(a * 1e3).toFixed(1)} mV, slope ${(b * 1e3).toFixed(0)} mΩ cm²; at ${top[0].toFixed(2)} A cm⁻² the loss is ${(top[1] * 1e3).toFixed(1)} mV against ${(lin * 1e3).toFixed(1)} mV on the line.`;
  if (curv > 0.2 * ref && curv > 2e-3) return { ...out, label: "steepens at high current: mass transport", detail: `${nums} The loss grows faster than linearly near the limiting current, the signature of reactant transport (GDL, acid film or channel) in [7] §7.6.2.5.` };
  if (curv < -0.2 * ref && curv < -2e-3) return { ...out, label: "rises then levels off: kinetic, saturating", detail: `${nums} A loss that climbs at low current and then flattens follows Butler–Volmer kinetics with a small exchange current, here the anode; it is neither the flat line nor the ohmic ramp of [7] §7.6.2.5.` };
  if (Math.abs(a) > 0.5 * Math.abs(mid[1])) return { ...out, label: "flat: activation loss (catalyst area)", detail: `${nums} A loss that hardly changes with current is what [7] §7.6.2.5 reads as lost electrochemical surface area: with Tafel kinetics a smaller exchange current shifts the whole curve down by the same amount.` };
  return { ...out, label: "straight through the origin: ohmic", detail: `${nums} A loss proportional to current is what [7] §7.6.2.5 reads as a rise in membrane or contact resistance. If the HFR has not moved, the resistance sits in an electrode instead, as with CO on the anode.` };
}
function extrap(arr, key) {
  const n = arr.length;
  const g = gci(arr[n - 1][key], arr[n - 2][key], arr[n - 3][key]);
  return Number.isFinite(g.fext) ? g.fext : arr[n - 1][key];
}
// heat sources by mechanism and layer, following the energy source terms of [7], Table 3.2
function heatTable(p, qTot, P) {
  const w = (v) => (v * 1e-4).toFixed(Math.abs(v * 1e-4) < 0.01 ? 4 : 3);
  const pc = (v) => ((100 * v) / qTot).toFixed(1);
  const rows = [
    ["Reversible (entropy) heat, cathode share", "cathode CL", p.revC, "(E<sub>th</sub> − E<sub>rev</sub>) i − anode share"],
    ["Reversible (Peltier) heat, anode share", "anode CL", p.revA, `T S<sub>a</sub> i / 2F, S<sub>a</sub> = ${P.SrevA.toFixed(0)} J mol⁻¹ K⁻¹`],
    ["ORR overpotential", "cathode CL", p.orr, "η<sub>c</sub> i"],
    ["Proton transport in the CL", "cathode CL", p.protCl, "η<sub>p</sub> i (ionic Joule heat)"],
    ["H₂ crossover burning", "cathode CL", p.xover, "E<sub>th</sub> i<sub>X</sub>"],
    ["HOR overpotential", "anode CL", p.hor, "η<sub>a</sub> i"],
    ["Proton Joule heat", "membrane", p.mem, "i² R<sub>mem</sub>"],
    ["Electronic Joule heat", "both GDLs", p.gdl, "i² L<sub>GDL</sub>/σ<sub>GDL</sub>, each side"],
    ["Contact Joule heat", "plate/GDL interfaces", p.contact, "i² (R<sub>el</sub> − 2 R<sub>GDL</sub>)"],
  ];
  return `<table><thead><tr><th>Heat source at this point</th><th>Released in</th><th>W cm⁻²</th><th>Share</th><th>Term</th></tr></thead><tbody>` +
    rows.map(([n, l, v, t]) => `<tr><td>${n}</td><td>${l}</td><td>${w(v)}</td><td>${pc(v)} %</td><td>${t}</td></tr>`).join("") +
    `<tr><td><b>Total</b></td><td></td><td><b>${w(qTot)}</b></td><td>100 %</td><td>(E<sub>th</sub> − V) i + E<sub>th</sub> i<sub>X</sub></td></tr></tbody></table>`;
}
function fmtF(f) {
  if (f >= 1000) return +(f / 1000).toPrecision(2) + " kHz";
  if (f >= 1) return +f.toPrecision(2) + " Hz";
  return +(f * 1000).toPrecision(2) + " mHz";
}
function fmtTime(t) {
  if (t < 1e-3) return (t * 1e6).toFixed(0) + " µs";
  if (t < 1) return (t * 1e3).toFixed(1) + " ms";
  return t.toFixed(2) + " s";
}
function tauOwner(t) {
  if (t < 2e-4) return "catalyst layers and membrane";
  if (t < 5e-3) return "GDL";
  if (t < 0.05) return "GDL and contacts";
  return "bipolar plates and coolant film";
}
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
function card(title, cls) {
  const c = el("section", "fn-card" + (cls ? " " + cls : ""));
  c.appendChild(el("h3", "fn-h", title));
  const body = el("div", "fn-body");
  c.appendChild(body);
  return { el: c, body };
}
function chartCard(parent, title, small) {
  const c = card(title);
  const cv = el("canvas", "fn-cv" + (small ? " fn-cv-s" : ""));
  cv.setAttribute("role", "img");
  cv.setAttribute("aria-label", title);
  c.body.appendChild(cv);
  parent.appendChild(c.el);
  return { card: c, cv };
}

function networkSVG(T, Tc, Tl, links, Rl, heatIn, tMin, tMax) {
  const W = 1000, H = 250, yW = 105, yG = 200;
  const n = 7, x0 = 70, x1 = W - 70;
  const step = (x1 - x0) / 8;
  const nx = (k) => x0 + step * (k + 1);
  const t01 = (t) => (t - tMin) / Math.max(1e-6, tMax - tMin);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Equivalent thermal resistance-capacitance network through the cell" xmlns="http://www.w3.org/2000/svg" style="font-family:${T.font};font-size:12px">`;
  // coolant terminals
  const term = (x, label) =>
    `<rect x="${x - 26}" y="${yW - 16}" width="52" height="32" rx="5" fill="${tColor(0)}" opacity="0.85"/>` +
    `<text x="${x}" y="${yW + 4}" text-anchor="middle" fill="#1f2326">${Tc.toFixed(1)}</text>` +
    `<text x="${x}" y="${yW + 34}" text-anchor="middle" fill="${T.gray}">${label}</text>` +
    `<line x1="${x}" y1="${yW + 40}" x2="${x}" y2="${yG}" stroke="${T.gray}" stroke-dasharray="3 3"/>`;
  s += term(x0, "coolant");
  s += term(x1, "coolant");
  s += `<line x1="${x0}" y1="${yG}" x2="${x1}" y2="${yG}" stroke="${T.gray}"/><text x="${W / 2}" y="${yG + 22}" text-anchor="middle" fill="${T.gray}">coolant temperature reference (thermal ground)</text>`;
  // resistors between nodes
  const xsN = [x0, ...Array.from({ length: n }, (_, k) => nx(k)), x1];
  for (let k = 0; k < 8; k++) {
    const a = xsN[k] + (k === 0 ? 26 : 13), b = xsN[k + 1] - (k === 7 ? 26 : 13);
    const mid = (a + b) / 2, rw = Math.min(46, (b - a) - 8);
    s += `<line x1="${a}" y1="${yW}" x2="${b}" y2="${yW}" stroke="${T.text}" stroke-width="1.3"/>`;
    s += `<rect x="${mid - rw / 2}" y="${yW - 7}" width="${rw}" height="14" fill="none" stroke="${T.text}" stroke-width="1.3" style="fill:var(--background,#fff)"/>`;
    s += `<text x="${mid}" y="${yW + 24}" text-anchor="middle" fill="${T.gray}" style="font-size:11px">${(links[k] * 1e4).toFixed(2)}</text>`;
  }
  // nodes with capacitors and heat sources
  LAYERS.forEach((name, k) => {
    const x = nx(k), t = Tl[name];
    s += `<line x1="${x}" y1="${yW + 13}" x2="${x}" y2="${yG - 26}" stroke="${T.text}" stroke-width="1.2"/>`;
    s += `<line x1="${x - 11}" y1="${yG - 26}" x2="${x + 11}" y2="${yG - 26}" stroke="${T.text}" stroke-width="2"/><line x1="${x - 11}" y1="${yG - 20}" x2="${x + 11}" y2="${yG - 20}" stroke="${T.text}" stroke-width="2"/>`;
    s += `<line x1="${x}" y1="${yG - 20}" x2="${x}" y2="${yG}" stroke="${T.text}" stroke-width="1.2"/>`;
    s += `<text x="${x + 14}" y="${yG - 28}" fill="${T.gray}" style="font-size:10px">${(Rl[name].C * 1e-4).toFixed(3)}</text>`;
    s += `<circle cx="${x}" cy="${yW}" r="13" fill="${tColor(t01(t))}" stroke="${T.text}" stroke-width="1"/>`;
    s += `<text x="${x}" y="${yW - 40}" text-anchor="middle" fill="${T.text}">${LAYER_NAMES[name]}</text>`;
    s += `<text x="${x}" y="${yW - 24}" text-anchor="middle" fill="${T.text}" style="font-weight:600">${t.toFixed(1)}</text>`;
    const q = heatIn[name];
    if (q > 50) {
      const len = Math.min(26, 8 + 10 * Math.log10(1 + q / 500));
      s += `<line x1="${x}" y1="${yW - 70 - len}" x2="${x}" y2="${yW - 54}" stroke="${T.hot}" stroke-width="2.2"/><path d="M${x - 5},${yW - 59} L${x},${yW - 50} L${x + 5},${yW - 59} Z" fill="${T.hot}"/>`;
      s += `<text x="${x + 7}" y="${yW - 72}" fill="${T.hot}" style="font-size:11px">${(q * 1e-4).toFixed(q * 1e-4 < 0.01 ? 4 : 3)}</text>`;
    }
  });
  s += `<text x="8" y="16" fill="${T.gray}" style="font-size:11px">node T (°C) · R between nodes (K cm² W⁻¹) · C to ground (J cm⁻² K⁻¹) · heat in (W cm⁻²)</text>`;
  s += `<text x="${x0}" y="${H - 6}" text-anchor="middle" fill="${T.gray}" style="font-size:11px">anode side</text><text x="${x1}" y="${H - 6}" text-anchor="middle" fill="${T.gray}" style="font-size:11px">cathode side</text>`;
  return s + "</svg>";
}

const host = document.getElementById("fuelcell-network");
if (host) mount(host);
