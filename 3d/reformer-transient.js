// Load step of a packed-bed methanol reformer: controls, result cards and charts. Mounts into <div id="reformer-transient"></div>.
import { loadStep } from "./reformer-transient-model.js";
import { COL, chart } from "./chart.js";

const CTL = [
  ["d", "Tube bore", 10, 40, 1, 20, (v) => `${v} mm`],
  ["L", "Tube length", 0.3, 3, 0.1, 0.5, (v) => `${(+v).toFixed(1)} m`],
  ["a", "Load before the step", 25, 100, 5, 50, (v) => `${v} %`],
  ["b", "Load after the step", 25, 100, 5, 100, (v) => `${v} %`],
  ["Ta", "Wall temperature before", 200, 290, 1, 228, (v) => `${v} °C`],
  ["Tb", "Wall temperature after", 200, 290, 1, 246, (v) => `${v} °C`],
  ["tau", "Heating lag (time constant)", 0, 120, 10, 0, (v) => (+v ? `${v} s` : "none")],
  ["SC", "Steam-to-carbon ratio", 1.1, 2.5, 0.1, 1.5, (v) => (+v).toFixed(1)],
  ["lam", "Hydrogen stoichiometry of the cell", 1.05, 2, 0.05, 1.25, (v) => (+v).toFixed(2)],
];
const PRE = [
  ["Ramp up", { a: 50, b: 100, Ta: 228, Tb: 246, tau: 0 }],
  ["Ramp down", { a: 100, b: 50, Ta: 246, Tb: 228, tau: 0 }],
  ["Ramp up, slow heating", { a: 50, b: 100, Ta: 228, Tb: 246, tau: 60 }],
  ["Ramp up, wall kept hot", { a: 50, b: 100, Ta: 246, Tb: 246, tau: 0 }],
];
const pc = (x, d = 1) => `${(100 * x).toFixed(d)} %`, WF = (load) => 1e4 / load; // 100 % load = 100 kg s/mol
const SHOW = [0, 5, 20, 60, 200];

function mount(root) {
  root.innerHTML = `
  <div class="rt-pre">${PRE.map(([n], k) => `<button type="button" data-k="${k}">${n}</button>`).join("")}</div>
  <div class="rt-grid">
    <div class="rt-ctl">${CTL.map(([k, l, a, b, s, v]) => `<label>${l} <output id="rt-${k}-o"></output><input type="range" id="rt-${k}" min="${a}" max="${b}" step="${s}" value="${v}"></label>`).join("")}</div>
    <div class="rt-cards" id="rt-cards" aria-live="polite"></div>
  </div>
  <div class="rt-charts">
    <figure><canvas id="rt-plot-x" role="img" aria-label="Methanol conversion against time"></canvas><figcaption>Methanol conversion at the outlet. The step is at 0 s; dashed: the new steady state.</figcaption></figure>
    <figure><canvas id="rt-plot-co" role="img" aria-label="Carbon monoxide against time"></canvas><figcaption>CO in the dry outlet gas. Dashed: the new steady state.</figcaption></figure>
    <figure><canvas id="rt-plot-lam" role="img" aria-label="Hydrogen stoichiometry against time"></canvas><figcaption>Hydrogen stoichiometry of a fuel cell whose current follows the load at once. Below 1 (dashed) there is less hydrogen than the current needs.</figcaption></figure>
    <figure><canvas id="rt-plot-t" role="img" aria-label="Bed temperature along the tube"></canvas><figcaption>Bed temperature along the tube at five times after the step.</figcaption></figure>
  </div>`;
  const $ = (id) => root.querySelector("#" + id);
  function run() {
    const v = {};
    CTL.forEach(([k, , , , , , f]) => { v[k] = +$("rt-" + k).value; $("rt-" + k + "-o").textContent = f(v[k]); });
    root.querySelectorAll(".rt-pre button").forEach((b, k) => b.setAttribute("aria-pressed", Object.entries(PRE[k][1]).every(([q, x]) => v[q] === x)));
    const r = loadStep({ d: v.d / 1000, L: v.L, WF0: WF(v.a), WF1: WF(v.b), Tw0: v.Ta, Tw1: v.Tb, tau: v.tau, SC: v.SC }, 200, 0.5, 50);
    const lam = r.H2.map((h) => (v.lam * h) / r.b.H2), lmin = Math.min(...lam);
    const t0 = [-20, 0], pre = (y, xs) => [...t0.map((t) => [t, y]), ...xs.map((x, k) => [r.t[k], x])];
    const starve = r.t.filter((_, k) => lam[k] < 1).length * 0.5, dips = r.Xmin < r.b.X - 0.005, peaks = r.COover > 0.02;
    $("rt-cards").innerHTML = [
      ["Conversion, steady", `${pc(r.a.X, 0)} → ${pc(r.b.X, 0)}`, "before and after the step"],
      ["Lowest conversion", dips ? pc(r.Xmin, 0) : "no dip", dips ? `${pc(r.b.X - r.Xmin, 0).replace(" %", "")} points below the new steady state` : "stays at or above the new steady state"],
      ["Time to recover", r.t5 === null ? "over 200 s" : `${r.t5.toFixed(0)} s`, "conversion within 5 % of its new value"],
      ["CO in dry gas, steady", `${pc(r.a.CO, 2)} → ${pc(r.b.CO, 2)}`, "before and after the step"],
      ["CO peak", peaks ? pc(r.COmax, 2) : "no peak", peaks ? `${Math.round(100 * r.COover)} % above the new steady value` : "never above the new steady value"],
      ["Lowest H₂ stoichiometry", lmin.toFixed(2), starve ? `below 1 for ${starve < 1 ? "under 1" : Math.round(starve)} s: cut the current or cover with a battery` : "enough hydrogen throughout"],
    ].map(([a, b, c]) => `<div class="rt-card"><span>${a}</span><b>${b}</b><small>${c}</small></div>`).join("");
    const xr = [-20, 200], xl = "time after the step (s)";
    const floor = (y) => Math.max(0, Math.floor(y * 10 - 0.5) / 10);
    chart($("rt-plot-x"), { xr, yr: [floor(Math.min(r.Xmin, r.a.X)), 1], xl, yl: "methanol conversion (–)", series: [{ pts: pre(r.a.X, r.X) }, { pts: [[0, r.b.X], [200, r.b.X]], dash: [5, 4], color: COL[0] }] });
    const cm = 100 * Math.max(r.COmax, r.a.CO) * 1.15;
    chart($("rt-plot-co"), { xr, yr: [0, cm], xl, yl: "CO, dry (%)", series: [{ color: COL[1], pts: pre(100 * r.a.CO, r.CO.map((c) => 100 * c)) }, { color: COL[1], pts: [[0, 100 * r.b.CO], [200, 100 * r.b.CO]], dash: [5, 4] }] });
    chart($("rt-plot-lam"), { xr, yr: [Math.min(0.8, floor(lmin)), Math.max(1.4, ...lam) * 1.05], xl, yl: "H₂ stoichiometry (–)", series: [{ color: COL[2], pts: pre(v.lam, lam) }, { color: COL[1], pts: [[-20, 1], [200, 1]], dash: [5, 4] }] });
    const prof = SHOW.map((t) => r.T[Math.round(t / 0.5)].map((T, i) => [(i + 0.5) * r.dz, T - 273.15])), all = prof.flat().map((q) => q[1]);
    const lo = Math.floor(Math.min(...all) / 10) * 10, hi = Math.ceil(Math.max(...all) / 10) * 10, dashes = [[], [7, 4], [3, 3], [9, 3, 2, 3], []];
    chart($("rt-plot-t"), { xr: [0, v.L], yr: [lo, hi + 0.5 * (hi - lo)], xl: "distance from the inlet (m)", yl: "bed temperature (°C)", series: prof.map((pts, k) => ({ name: `${SHOW[k]} s`, pts, dash: dashes[k], color: COL[[5, 2, 3, 4, 1][k]] })) });
  }
  let tmr; const later = (ms) => { clearTimeout(tmr); tmr = setTimeout(run, ms); };
  root.querySelectorAll("input").forEach((e) => e.addEventListener("input", () => { const [, , , , , , f] = CTL.find(([k]) => "rt-" + k === e.id); $(e.id + "-o").textContent = f(+e.value); later(150); }));
  root.querySelectorAll(".rt-pre button").forEach((b) => b.addEventListener("click", () => { for (const [k, x] of Object.entries(PRE[+b.dataset.k][1])) $("rt-" + k).value = x; run(); }));
  window.addEventListener("resize", () => later(200));
  run();
}
const el = document.getElementById("reformer-transient");
if (el) mount(el);
