// Methanol reformate into an HT-PEM fuel cell: reformer composition, CO coverage of the anode, voltage penalty and the
// heat balance of the reformer–fuel-cell–burner system. Mounts into <div id="reformate-htpem"></div>.
// Cell model: fuelcell-model.js (same calibrated cell as the fuel-cell page) with a reformate anode feed.
import { solve, thetaCODhar, pSat, DEFAULTS } from "./fuelcell-model.js";
import { plugFlow } from "./methanol-kinetics.js";

const GRID = { ny: 12, nx: 3, iters: 4 }; // coarse grid: voltages within 0.1 mV of the fine grid used on the fuel-cell page

// ------------------------------------------------------------------ reformer, simple model (as on the methanol-reforming page)
// MSR CH3OH + H2O -> CO2 + 3 H2 with conversion X = 1 - exp(-Da); rWGS CO2 + H2 <-> CO + H2O at a fraction eta of
// its equilibrium extent (Moe 1962). Calibrated to X = 0.90 at 280 °C, 3 bar, S/C 1.3, 20 mL/min.
const RR = 8.314, T0 = 553.15, P0 = 3, S0 = 1.3, F0 = 20, EA_MSR = 90e3, EA_CO = 120e3, DA0 = Math.log(10), ETA0 = 0.3;
const kWGS = (T) => Math.exp(4577.8 / T - 4.33);
export function reformer(Tc, P, S, Fl) {
  const T = Tc + 273.15;
  const Da = DA0 * Math.exp((-EA_MSR / RR) * (1 / T - 1 / T0)) * (F0 / Fl) * Math.pow(S / S0, 0.2) * Math.pow(P / P0, -0.15);
  let X = 1 - Math.exp(-Da);
  if (X > 0.98 * S) X = 0.98 * S;
  const K = 1 / kWGS(T), a = 1 - K, b = S - X + 4 * K * X, c = 3 * K * X * X;
  const xiEq = (-b + Math.sqrt(b * b + 4 * a * c)) / (2 * a);
  const eta = Math.min(1, ETA0 * Math.exp((EA_CO / RR) * (1 / T0 - 1 / T)) * Math.sqrt(F0 / Fl));
  const xi = eta * xiEq;
  const n = { H2: 3 * X - xi, CO2: X - xi, CO: xi, H2O: S - X + xi, MeOH: 1 - X }; // mol per mol CH3OH fed
  const tot = 1 + S + 2 * X, y = {};
  for (const k in n) y[k] = n[k] / tot;
  return { X, xi, n, y, tot };
}

// Reformer with the measured three-reaction kinetics. The catalyst mass is the one that gives X = 0.90 at the same reference point.
export const molMeOH = (Fl, S) => Fl / (40.45 + 18.02 * S) / 60; // mol/s of methanol in Fl mL/min of liquid premix
export const CATALYST = 0.1205; // kg
export function reformerKinetic(Tc, P, S, Fl) {
  const { n, X } = plugFlow(Tc + 273.15, P, S, CATALYST / molMeOH(Fl, S)), tot = 1 + S + 2 * X, y = {};
  for (const k in n) y[k] = n[k] / tot;
  return { X, xi: n.CO, n, y, tot }; // xi: mol CO per mol CH3OH; the heat of reaction depends only on X and xi, not on the route
}

// ------------------------------------------------------------------ energy balance per mol CH3OH fed (liquid, 25 °C)
const LHV = { MeOHl: 638.1, MeOHg: 676.2, H2: 241.8, CO: 283.0 }; // kJ/mol
const DH = { msr: 49.5, rwgs: 41.2, vapMeOH: 37.6, vapH2O: 44.0 }; // kJ/mol at 25 °C
const CPG = { MeOH: 0.044, H2O: 0.034 }; // mean gas heat capacities, kJ/(mol K)
// boiling point of water at p (bar), from the Antoine fit used by the cell model
function tBoil(pBar) {
  let lo = 300, hi = 500;
  for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (pSat(m) * 1.01325 < pBar) lo = m; else hi = m; }
  return lo - 273.15;
}
export function balance(ref, o) {
  const { n } = ref, S = o.S;
  const tPre = o.Tcell - 10; // feed preheated by the cell coolant to 10 K below the cell
  const canEvap = tPre > tBoil(o.Pref) && !o.keepHeat; // keepHeat: the cell heat goes to hot water, the burner evaporates
  const qEvap = DH.vapMeOH + S * DH.vapH2O + (CPG.MeOH + S * CPG.H2O) * Math.max(0, tPre - 25);
  const qHigh = (CPG.MeOH + S * CPG.H2O) * (o.Tref - Math.min(o.Tref, tPre)) + DH.msr * ref.X + DH.rwgs * ref.xi;
  const h2Used = n.H2 / o.lamH2, pel = h2Used * 2 * 96485.33 * o.V / 1000; // kJ per mol CH3OH
  const qCell = h2Used * LHV.H2 - pel;
  const burn = o.etaB * ((n.H2 - h2Used) * LHV.H2 + n.CO * LHV.CO + n.MeOH * LHV.MeOHg);
  const byCell = canEvap ? Math.min(qEvap, qCell) : 0; // the cell gives no more than it has
  const qHot = qHigh + qEvap - byCell; // what the burner must supply
  const extra = Math.max(0, qHot - burn) / (o.etaB * LHV.MeOHl); // extra methanol burnt, mol per mol to the reformer
  const eff = pel / (LHV.MeOHl * (1 + extra));
  const surplusBurn = Math.max(0, burn - qHot), surplusCell = qCell - byCell;
  const effTotal = eff + (surplusBurn + surplusCell) / (LHV.MeOHl * (1 + extra)); // upper limit: no heat losses, no pumps or fans
  return { qEvap, qHigh, qHot, h2Used, pel, qCell, burn, extra, eff, effTotal, canEvap, byCell, byBurner: qEvap - byCell, tBoil: tBoil(o.Pref), surplusBurn, surplusCell };
}

// ------------------------------------------------------------------ theme and chart helper
function theme() {
  const cs = getComputedStyle(document.documentElement);
  const v = (n, d) => (cs.getPropertyValue(n) || d).trim() || d;
  return { text: v("--text", "#3e4146"), gray: v("--gray", "#8a847c"), line: v("--light-gray", "#d2cbc1"), primary: v("--primary", "#6d8593"), font: v("--code", "monospace") };
}
const COL = ["#6d8593", "#c0755f", "#8fae8b", "#d9a275", "#8b7a9c", "#7f9fb0"];
function ticks(min, max, n = 5) {
  const span = max - min, m = Math.pow(10, Math.floor(Math.log10(span / n)));
  const st = [1, 2, 2.5, 5, 10].map((k) => k * m).find((s) => span / s <= n);
  const out = [];
  for (let v = Math.ceil(min / st - 1e-9) * st; v <= max + 1e-9; v += st) out.push(+v.toFixed(10));
  return out;
}
function chart(cv, cfg) {
  const T = theme(), pr = Math.min(window.devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight;
  if (!W || !H) return;
  cv.width = W * pr; cv.height = H * pr;
  const c = cv.getContext("2d");
  c.setTransform(pr, 0, 0, pr, 0, 0); c.clearRect(0, 0, W, H); c.font = `11px ${T.font}`;
  const L = 52, R = 12, Tp = 12, B = 36, pw = W - L - R, ph = H - Tp - B;
  const lx = (x) => (cfg.logx ? Math.log10(x) : x);
  const [x0, x1] = cfg.xr.map(lx), [y0, y1] = cfg.yr;
  const X = (x) => L + ((lx(x) - x0) / (x1 - x0)) * pw, Y = (y) => Tp + (1 - (y - y0) / (y1 - y0)) * ph;
  c.strokeStyle = T.line; c.fillStyle = T.gray; c.lineWidth = 1;
  const xt = cfg.logx ? cfg.xticks : ticks(cfg.xr[0], cfg.xr[1]);
  for (const t of xt) { const x = X(t); c.beginPath(); c.moveTo(x, Tp); c.lineTo(x, Tp + ph); c.globalAlpha = 0.35; c.stroke(); c.globalAlpha = 1; c.textAlign = "center"; c.fillText(cfg.xfmt ? cfg.xfmt(t) : String(t), x, Tp + ph + 14); }
  for (const t of ticks(y0, y1)) { const y = Y(t); c.beginPath(); c.moveTo(L, y); c.lineTo(L + pw, y); c.globalAlpha = 0.35; c.stroke(); c.globalAlpha = 1; c.textAlign = "right"; c.fillText(String(t), L - 6, y + 4); }
  c.textAlign = "center"; c.fillText(cfg.xl, L + pw / 2, H - 6);
  c.save(); c.translate(12, Tp + ph / 2); c.rotate(-Math.PI / 2); c.fillText(cfg.yl, 0, 0); c.restore();
  c.save(); c.beginPath(); c.rect(L, Tp, pw, ph); c.clip();
  cfg.series.forEach((s, k) => {
    c.strokeStyle = s.color || COL[k % COL.length]; c.lineWidth = 2; c.setLineDash(s.dash || []);
    c.beginPath(); let on = false;
    s.pts.forEach(([x, y]) => { if (!Number.isFinite(y)) { on = false; return; } on ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y)); on = true; });
    c.stroke(); c.setLineDash([]);
    (s.marks || []).forEach(([x, y]) => { c.fillStyle = s.color || COL[k % COL.length]; c.beginPath(); c.arc(X(x), Y(y), 3.5, 0, 7); c.fill(); });
  });
  c.restore();
  // legend
  let lxp = L + 8, lyp = Tp + 14;
  c.textAlign = "left";
  cfg.series.forEach((s, k) => {
    if (!s.name) return;
    c.strokeStyle = s.color || COL[k % COL.length]; c.lineWidth = 2; c.setLineDash(s.dash || []);
    c.beginPath(); c.moveTo(lxp, lyp - 4); c.lineTo(lxp + 18, lyp - 4); c.stroke(); c.setLineDash([]);
    c.fillStyle = T.text; c.fillText(s.name, lxp + 24, lyp); lyp += 15;
  });
}

// ------------------------------------------------------------------ UI
const CTL = [
  ["Tref", "Reformer bed temperature", 220, 340, 5, 280, (v) => `${v} °C`],
  ["Pref", "Reformer pressure", 1, 6, 0.1, 3, (v) => `${(+v).toFixed(1)} bar`],
  ["S", "Steam-to-carbon ratio", 1.0, 2.5, 0.05, 1.3, (v) => (+v).toFixed(2)],
  ["Fl", "Methanol–water feed (liquid)", 5, 50, 1, 20, (v) => `${v} mL/min`],
  ["Tcell", "Cell temperature", 130, 200, 5, 160, (v) => `${v} °C`],
  ["i", "Mean current density", 0.05, 0.6, 0.05, 0.2, (v) => `${(+v).toFixed(2)} A/cm²`],
  ["lamH2", "Hydrogen stoichiometry λ_H₂", 1.05, 2, 0.05, 1.25, (v) => (+v).toFixed(2)],
  ["etaB", "Burner and heat-exchanger efficiency", 0.6, 1, 0.05, 0.85, (v) => `${Math.round(v * 100)} %`],
];
const pct = (x, d = 1) => `${(100 * x).toFixed(d)} %`;
const ppm = (x) => (x >= 0.01 ? pct(x, 2) : `${Math.round(x * 1e6)} ppm`);

function mount(root) {
  root.innerHTML = `
  <div class="rh-grid">
    <div class="rh-ctl">${CTL.map(([k, l, a, b, s, v]) => `<label>${l} <output id="rh-${k}-o"></output><input type="range" id="rh-${k}" min="${a}" max="${b}" step="${s}" value="${v}"></label>`).join("")}
      <label>Reformer kinetics <select id="rh-kin"><option value="full">Three reactions (measured)</option><option value="simple">Simple (methanol page)</option></select></label>
      <label class="rh-chk"><input type="checkbox" id="rh-keep"> Keep the cell heat for hot water (burner evaporates the feed)</label>
      <label class="rh-chk"><input type="checkbox" id="rh-prox"> CO clean-up after the reformer (set the CO left)</label>
      <label id="rh-cobox" hidden>CO left after clean-up <output id="rh-co-o"></output><input type="range" id="rh-co" min="1" max="4.5" step="0.05" value="3"></label>
    </div>
    <div class="rh-out">
      <div class="rh-cards" id="rh-cards"></div>
      <table class="rh-tab" id="rh-comp"></table>
    </div>
  </div>
  <div class="rh-charts">
    <figure><canvas id="rh-pol"></canvas><figcaption>Polarisation at the chosen cell temperature: pure H₂, reformate without CO (dilution and depletion only) and the actual reformate.</figcaption></figure>
    <figure><canvas id="rh-theta"></canvas><figcaption>Along the anode channel at the chosen current: CO coverage θ_CO and H₂ partial pressure (inlet → outlet).</figcaption></figure>
    <figure><canvas id="rh-map"></canvas><figcaption>Voltage lost to CO alone (same feed with the CO booked as CO₂ as the baseline), against the CO/H₂ ratio of the feed, at the chosen current density and λ_H₂. Dots: the present feed.</figcaption></figure>
    <figure><canvas id="rh-heat"></canvas><figcaption>Energy per mole of methanol (kJ/mol, LHV basis): where the fuel goes, and what the reformer needs.</figcaption></figure>
  </div>
  <p class="rh-status" id="rh-status"></p>`;
  const $ = (id) => root.querySelector("#" + id);
  const val = () => Object.fromEntries(CTL.map(([k]) => [k, +$("rh-" + k).value]));
  let job = 0;
  const run = async () => {
    const my = ++job, o = val();
    CTL.forEach(([k, , , , , , f]) => ($("rh-" + k + "-o").textContent = f(o[k])));
    const prox = $("rh-prox").checked; $("rh-cobox").hidden = !prox;
    const coSet = Math.pow(10, +$("rh-co").value) * 1e-6; $("rh-co-o").textContent = ppm(coSet);
    o.keepHeat = $("rh-keep").checked;
    const ref = ($("rh-kin").value === "full" ? reformerKinetic : reformer)(o.Tref, o.Pref, o.S, o.Fl);
    // anode feed: the wet reformate, or the same gas with its CO cut to the set level (CO replaced by CO2)
    const y = { ...ref.y };
    if (prox && y.CO > coSet) { y.CO2 += y.CO - coSet; y.CO = coSet; }
    const anode = { H2: y.H2, CO2: y.CO2, CO: y.CO, H2O: y.H2O, MeOH: y.MeOH };
    const P = { Tin: o.Tcell, lamH2: o.lamH2 };
    const noCO = { ...anode, CO2: anode.CO2 + anode.CO, CO: 0 };
    const yieldUI = () => new Promise((r) => setTimeout(r, 0));
    const status = (t) => ($("rh-status").textContent = t);
    status("Solving the cell…");
    const rRef = solve({ ...P, anode }, o.i, GRID), rNo = solve({ ...P, anode: noCO }, o.i, GRID), rH2 = solve(P, o.i, GRID);
    const bal = balance(ref, { ...o, V: rRef.V });
    const nMeOH = molMeOH(o.Fl, o.S); // mol/s
    const Pst = bal.pel * 1000 * nMeOH; // W
    const th = rRef.seg.map((s) => s.thetaCO);
    $("rh-cards").innerHTML = [
      ["Cell voltage", `${rRef.V.toFixed(3)} V`, `pure H₂ ${rH2.V.toFixed(3)} V`],
      ["Lost to dilution", `${((rH2.V - rNo.V) * 1000).toFixed(0)} mV`, "lower p_H₂ in the Nernst and anode terms"],
      ["Lost to CO", `${((rNo.V - rRef.V) * 1000).toFixed(0)} mV`, `θ_CO ${th[0].toFixed(2)} → ${th[th.length - 1].toFixed(2)}`],
      ["System efficiency", pct(bal.eff), `electricity / methanol LHV${bal.extra > 0 ? `, +${pct(bal.extra, 0)} methanol to the burner` : ""}`],
      ["Stack supported", `${Pst.toFixed(0)} W`, `${Math.round(Pst / (rRef.V * o.i * DEFAULTS.area))} cells of ${DEFAULTS.area} cm²`],
      ["Feed evaporation", bal.byCell <= 0 ? "burner" : bal.byBurner > 0.5 ? "coolant + burner" : "cell coolant", bal.byCell > 0 && bal.byBurner > 0.5 ? `the cell covers ${pct(bal.byCell / bal.qEvap, 0)} of it` : `water boils at ${bal.tBoil.toFixed(0)} °C at ${o.Pref.toFixed(1)} bar`],
      ["Cell heat to spare", `${(bal.surplusCell * 1000 * nMeOH).toFixed(0)} W`, `at about ${o.Tcell} °C`],
      ["Burner heat to spare", `${(bal.surplusBurn * 1000 * nMeOH).toFixed(0)} W`, bal.surplusBurn > 0 ? (ref.n.MeOH * LHV.MeOHg > (ref.n.H2 - bal.h2Used) * LHV.H2 ? "mostly from unreformed methanol" : "λ_H₂ could come down") : "the off-gas alone is not enough"],
      ["Electricity + heat", `≤ ${pct(bal.effTotal)}`, "upper limit: no heat losses, pumps or fans"],
    ].map(([a, b, c]) => `<div class="rh-card"><span>${a}</span><b>${b}</b><small>${c}</small></div>`).join("");
    $("rh-comp").innerHTML = `<tr><th>Wet reformate</th>${["H2", "CO2", "CO", "H2O", "MeOH"].map((k) => `<th>${k.replace("2", "₂")}</th>`).join("")}<th>CO/H₂</th></tr>
      <tr><td>Reformer outlet (X ${pct(ref.X, 0)})</td>${["H2", "CO2", "CO", "H2O", "MeOH"].map((k) => `<td>${k === "CO" ? ppm(ref.y[k]) : pct(ref.y[k])}</td>`).join("")}<td>${ppm(ref.y.CO / ref.y.H2)}</td></tr>
      ${prox ? `<tr><td>Anode feed after clean-up</td>${["H2", "CO2", "CO", "H2O", "MeOH"].map((k) => `<td>${k === "CO" ? ppm(anode[k]) : pct(anode[k])}</td>`).join("")}<td>${ppm(anode.CO / anode.H2)}</td></tr>` : ""}`;
    // along the channel
    const xs = rRef.seg.map((_, j) => (j + 0.5) / rRef.seg.length);
    chart($("rh-theta"), { xr: [0, 1], yr: [0, 1], xl: "position along the channel (–)", yl: "θ_CO,  p_H₂ (atm)",
      series: [{ name: "θ_CO", pts: xs.map((x, j) => [x, th[j]]) }, { name: "p_H₂", pts: xs.map((x, j) => [x, rRef.seg[j].pH2]), dash: [5, 4] }] });
    drawHeat($("rh-heat"), bal);
    await yieldUI(); if (my !== job) return;
    // polarisation
    const iList = [0.02, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8];
    const curves = [[], [], []];
    for (const ii of iList) {
      curves[0].push([ii, solve(P, ii, GRID).V]);
      curves[1].push([ii, solve({ ...P, anode: noCO }, ii, GRID).V]);
      curves[2].push([ii, solve({ ...P, anode }, ii, GRID).V]);
      status(`Polarisation curves… ${Math.round((100 * curves[0].length) / iList.length)} %`);
      await yieldUI(); if (my !== job) return;
    }
    chart($("rh-pol"), { xr: [0, 0.8], yr: [0.2, 1.0], xl: "current density (A/cm²)", yl: "cell voltage (V)",
      series: [{ name: "pure H₂", pts: curves[0] }, { name: "reformate, no CO", pts: curves[1], dash: [5, 4] }, { name: "reformate", pts: curves[2], marks: [[o.i, rRef.V]] }] });
    // CO penalty against CO level for four temperatures
    const lev = [1e-4, 3e-4, 1e-3, 3e-3, 1e-2, 3e-2, 6e-2];
    const temps = [140, 160, 180, 200], ser = [];
    for (const Tc of temps) {
      const base = solve({ Tin: Tc, lamH2: o.lamH2, anode: noCO }, o.i, GRID).V, pts = [];
      for (const r of lev) {
        const a = { ...noCO, CO: r * noCO.H2, CO2: noCO.CO2 - r * noCO.H2 };
        pts.push([r * 1e6, 1000 * (base - solve({ Tin: Tc, lamH2: o.lamH2, anode: a }, o.i, GRID).V)]);
      }
      ser.push({ name: `${Tc} °C`, pts, marks: Tc === o.Tcell ? [[Math.max(100, (1e6 * anode.CO) / anode.H2), 1000 * (rNo.V - rRef.V)]] : [] });
      status(`CO penalty map… ${temps.indexOf(Tc) + 1}/${temps.length}`);
      await yieldUI(); if (my !== job) return;
    }
    const ymax = Math.max(20, ...ser.flatMap((s) => s.pts.map((p) => p[1]))) * 1.1;
    chart($("rh-map"), { logx: true, xr: [100, 6e4], xticks: [100, 1e3, 1e4, 6e4], xfmt: (t) => (t >= 1e4 ? `${t / 1e4} %` : `${t} ppm`),
      yr: [0, Math.ceil(ymax / 10) * 10], xl: "CO / H₂ in the feed", yl: "voltage lost to CO (mV)", series: ser });
    status("");
  };
  let tmr;
  root.querySelectorAll("input, select").forEach((el) => el.addEventListener("input", () => { clearTimeout(tmr); tmr = setTimeout(run, 120); }));
  window.addEventListener("resize", () => { clearTimeout(tmr); tmr = setTimeout(run, 200); });
  run();
}

// horizontal stacked bars: fuel use (top) and reformer heat demand and supply (bottom)
function drawHeat(cv, b) {
  const T = theme(), pr = Math.min(window.devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight;
  if (!W || !H) return;
  cv.width = W * pr; cv.height = H * pr;
  const c = cv.getContext("2d");
  c.setTransform(pr, 0, 0, pr, 0, 0); c.clearRect(0, 0, W, H); c.font = `11px ${T.font}`;
  const L = 110, R = 14, scale = (W - L - R) / Math.max(LHV.MeOHl * (1 + b.extra), b.qHot, b.burn + 1);
  const rows = [
    ["Methanol in", [["electricity", b.pel, COL[0]], ["cell heat", b.qCell, COL[3]], ["rest: off-gas, losses", Math.max(0, LHV.MeOHl * (1 + b.extra) - b.pel - b.qCell), COL[1]]]],
    ["Burner gives", [["heat to reformer", b.burn, COL[1]]]],
    ["Reformer needs", [["evaporation", b.byBurner, COL[4]], ["superheat + reaction", b.qHigh, COL[2]]]],
    ["Cell coolant", [["evaporates feed", b.byCell, COL[4]], ["spare (CHP)", Math.max(0, b.surplusCell), COL[3]]]],
  ];
  const rh = (H - 58) / rows.length;
  rows.forEach(([lab, parts], r) => {
    const y = 8 + r * rh;
    c.fillStyle = T.text; c.textAlign = "right"; c.fillText(lab, L - 8, y + rh / 2);
    let x = L;
    parts.forEach(([n, v, col]) => {
      if (v <= 0) return;
      const w = v * scale;
      c.fillStyle = col; c.globalAlpha = 0.85; c.fillRect(x, y + 4, w, rh - 14); c.globalAlpha = 1;
      c.fillStyle = "#fff"; c.textAlign = "left";
      const full = `${n} ${v.toFixed(0)}`;
      if (c.measureText(full).width < w - 8) c.fillText(full, x + 5, y + rh / 2);
      else if (w > 26) c.fillText(v.toFixed(0), x + 4, y + rh / 2);
      x += w;
    });
  });
  const key = [["electricity", COL[0]], ["cell heat", COL[3]], ["off-gas", COL[1]], ["evaporation", COL[4]], ["reaction", COL[2]]];
  let kx = 10, ky = H - 34;
  key.forEach(([n, col]) => {
    const w = c.measureText(n).width + 20;
    if (kx + w > W - 4) { kx = 10; ky += 13; }
    c.fillStyle = col; c.fillRect(kx, ky - 8, 9, 9); c.fillStyle = T.gray; c.textAlign = "left"; c.fillText(n, kx + 13, ky); kx += w;
  });
  c.fillStyle = T.gray; c.textAlign = "left";
  c.fillText(b.surplusBurn >= 0 ? `burner surplus ${b.surplusBurn.toFixed(0)} kJ/mol` : `burner short by ${(-b.surplusBurn).toFixed(0)} kJ/mol → extra methanol burnt`, 10, H - 6);
}

const el = document.getElementById("reformate-htpem");
if (el) mount(el);
