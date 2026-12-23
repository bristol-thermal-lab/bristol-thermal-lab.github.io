// Grid independence study for the HT-PEM fuel cell model (3d/fuelcell-model.js).
// Run: node tools/fuelcell-grid-study.mjs
// Grid convergence index after Celik et al. (2008), J. Fluids Eng. 130, 078001, refinement ratio 2.
import { solve, ocv, gci, fosterNetwork, zth, sourceVector, DEFAULTS } from "../3d/fuelcell-model.js";

const I = 0.6; // A/cm², a demanding load point
const fmt = (x, d = 4) => (Math.abs(x) < 1e-3 && x !== 0 ? x.toExponential(2) : x.toFixed(d));

function hotZth(r) {
  const j = r.jHot;
  const t = r.thermal[j];
  const Q = sourceVector(r.mesh, t.q);
  const terms = fosterNetwork(r.mesh, Q);
  return { z01: zth(terms, 0.1) * 1e4, z10: zth(terms, 10) * 1e4, zinf: zth(terms, 1e6) * 1e4 }; // K cm²/W
}

console.log(`OCV ${ocv({}).toFixed(4)} V`);
console.log("\nAlong-channel segments (nx = 8):");
const ys = [5, 10, 20, 40, 80, 160, 320];
const Ry = ys.map((ny) => {
  const r = solve({}, I, { ny, nx: 8, iters: 10 });
  return { ny, V: r.V, Tcc: r.TccMean, iStd: r.iStd, iMax: r.iMax };
});
Ry.forEach((r) => console.log(r.ny, r.V.toFixed(6), r.Tcc.toFixed(4), r.iStd.toFixed(5), r.iMax.toFixed(4)));
for (let k = 0; k + 2 < Ry.length; k++) {
  const [c, m, f] = [Ry[k], Ry[k + 1], Ry[k + 2]];
  const gV = gci(f.V, m.V, c.V), gT = gci(f.Tcc - DEFAULTS.Tin, m.Tcc - DEFAULTS.Tin, c.Tcc - DEFAULTS.Tin), gI = gci(f.iStd, m.iStd, c.iStd);
  console.log(`ny ${c.ny}/${m.ny}/${f.ny}: V p=${gV.p.toFixed(2)} GCI=${(100 * gV.gci).toFixed(4)}% | dTcc p=${gT.p.toFixed(2)} GCI=${(100 * gT.gci).toFixed(3)}% | iStd p=${gI.p.toFixed(2)} GCI=${(100 * gI.gci).toFixed(3)}%`);
}

console.log("\nThrough-plane volumes per layer (ny = 40):");
const xs = [1, 2, 4, 8, 16, 32, 64];
const Rx = xs.map((nx) => {
  const r = solve({}, I, { ny: 40, nx, iters: 10 });
  const z = hotZth(r);
  return { nx, V: r.V, dT: r.TccMean - DEFAULTS.Tin, ...z };
});
Rx.forEach((r) => console.log(r.nx, r.V.toFixed(6), r.dT.toFixed(5), r.z01.toFixed(5), r.z10.toFixed(5), r.zinf.toFixed(5)));
for (let k = 0; k + 2 < Rx.length; k++) {
  const [c, m, f] = [Rx[k], Rx[k + 1], Rx[k + 2]];
  const gT = gci(f.dT, m.dT, c.dT), gz = gci(f.z01, m.z01, c.z01), gzi = gci(f.zinf, m.zinf, c.zinf);
  console.log(`nx ${c.nx}/${m.nx}/${f.nx}: dTcc p=${gT.p.toFixed(2)} GCI=${(100 * gT.gci).toFixed(4)}% | Zth(0.1s) p=${gz.p.toFixed(2)} GCI=${(100 * gz.gci).toFixed(4)}% | Rth p=${gzi.p.toFixed(2)} GCI=${(100 * gzi.gci).toFixed(4)}%`);
}

// markdown tables for fuelcell/index.md
const pct = (g) => (100 * g.gci).toFixed(g.gci < 1e-5 ? 5 : 3) + " %";
console.log("\n| Segments | V at 0.6 A cm⁻² (V) | Mean cathode-CL T (°C) | Current non-uniformity σ/ī | GCI V | GCI T | GCI σ/ī |");
console.log("|---|---|---|---|---|---|---|");
Ry.forEach((r, k) => {
  const g = k >= 2 ? [gci(r.V, Ry[k - 1].V, Ry[k - 2].V), gci(r.Tcc - DEFAULTS.Tin, Ry[k - 1].Tcc - DEFAULTS.Tin, Ry[k - 2].Tcc - DEFAULTS.Tin), gci(r.iStd, Ry[k - 1].iStd, Ry[k - 2].iStd)] : null;
  console.log(`| ${r.ny} | ${r.V.toFixed(5)} | ${r.Tcc.toFixed(3)} | ${r.iStd.toFixed(4)} | ${g ? pct(g[0]) : "–"} | ${g ? pct(g[1]) : "–"} | ${g ? pct(g[2]) : "–"} |`);
});
console.log("\n| Volumes per layer | Nodes | Mean cathode-CL rise (K) | Z_th(0.1 s) (K cm² W⁻¹) | R_th (K cm² W⁻¹) | GCI rise | GCI Z_th(0.1 s) | GCI R_th |");
console.log("|---|---|---|---|---|---|---|---|");
Rx.forEach((r, k) => {
  const g = k >= 2 ? [gci(r.dT, Rx[k - 1].dT, Rx[k - 2].dT), gci(r.z01, Rx[k - 1].z01, Rx[k - 2].z01), gci(r.zinf, Rx[k - 1].zinf, Rx[k - 2].zinf)] : null;
  console.log(`| ${r.nx} | ${7 * r.nx} | ${r.dT.toFixed(4)} | ${r.z01.toFixed(4)} | ${r.zinf.toFixed(4)} | ${g ? pct(g[0]) : "–"} | ${g ? pct(g[1]) : "–"} | ${g ? pct(g[2]) : "–"} |`);
});
