// HT-PEM fuel cell model: along-channel electrochemistry coupled to a through-plane thermal network.
// Pure JavaScript (no three.js), shared by the 3D scene (3d/fuelcell.js), the thermal-network section
// (3d/fuelcell-network.js) and the grid study (tools/fuelcell-grid-study.mjs).
//
// Electrochemistry, per along-channel segment (straight co-flow channel, plug flow, isobaric, 1 atm):
//   V = E_rev(T, p) - eta_c - eta_a - i (R_mem(T) + R_el)
//   E_rev  Gibbs energy of H2 + 1/2 O2 -> H2O(g) plus the Nernst term
//   eta_c  Tafel ORR kinetics in H3PO4, first order in O2 at the catalyst, Arrhenius exchange current,
//          with the H2 crossover current adding to the ORR rate (sets the open-circuit voltage)
//   eta_a  symmetric Butler-Volmer HOR
//   p_O2 at the catalyst = channel value x (1 - i/i_lim); i_lim from Bruggeman-corrected gas diffusion
//          through the GDL in series with an effective O2 transport resistance of the H3PO4 film
//   R_mem  PBI/H3PO4 membrane, Arrhenius conductivity
// Heat, per segment: reversible heat (E_th - E_rev) i and cathode overpotential heat in the cathode CL,
//   anode overpotential heat in the anode CL, Joule heat in the membrane, electronic contact Joule heat at
//   the plate/GDL interfaces, and the heat of the crossover H2 burning at the cathode.
// Thermal network, per segment: 1-D finite volumes through plate | GDL | CL | membrane | CL | GDL | plate,
//   thermal contact resistances at the plate/GDL ribs, convection to the coolant on both outer faces.
//   The coolant warms along the channel by an energy balance. Local temperatures feed back into the
//   kinetics, conductivity, Nernst potential and diffusivity (fixed-point iteration).

export const F = 96485.33;
export const RG = 8.314462;
const DH = -241826; // J/mol, H2 + 1/2 O2 -> H2O(g) at 298 K (taken as constant)
const DS = -44.43; // J/(mol K)
export const E_TH = -DH / (2 * F); // thermoneutral voltage on a lower-heating-value basis, ~1.253 V

export const DEFAULTS = {
  // operation
  Tin: 160, // coolant inlet temperature, °C
  p: 1.0, // atm, both sides
  lamH2: 1.2,
  lamAir: 2.0,
  xH2Oin: 0.01, // water mole fraction in the inlet air (ambient air, not humidified)
  area: 50, // active area, cm²
  // electrochemistry (cathode i0 and R_el calibrated, see CALIBRATION)
  i0ref: 1.576e-5, // cathode exchange current density at 160 °C and p_O2 = 0.21 atm, A/cm² (geometric)
  EaORR: 72400, // J/mol, ORR on Pt in H3PO4
  alphaC: 0.754, // cathode transfer coefficient (Tafel slope ~114 mV/dec at 160 °C)
  iX: 0.004, // H2 crossover current, A/cm²
  i0a: 0.25, // anode exchange current density, A/cm²
  sigRef: 0.10, // membrane conductivity at 160 °C, S/cm
  EaSig: 20000, // J/mol
  Lmem: 60e-6, // m
  Rel: 0.0314, // electronic and contact resistance, ohm cm²
  Lgdl: 300e-6, // m
  epsGdl: 0.6,
  Rfilm: 120, // s/m, O2 transport resistance of the H3PO4 film in the cathode CL
  // thermal
  hCool: 3000, // W/(m² K), referred to the active area, each side
  Ccool: 4.0, // coolant heat-capacity rate per cell, W/K (e.g. ~1.8 g/s of heat-transfer oil)
  Lplate: 1.5e-3, kPlate: 20, cPlate: 1.71e6, // m, W/(m K), J/(m³ K)
  kGdl: 0.5, cGdl: 3.6e5,
  Lcl: 20e-6, kCl: 0.27, cCl: 0.9e6,
  kMem: 0.35, cMem: 2.4e6,
  RcTh: 2e-4, // m² K/W thermal contact resistance plate/GDL at the ribs
  fRib: 0.5, // rib (land) fraction of the active area
};

// literature anchor used for calibration
export const CALIBRATION = { i: 0.2, V: 0.648, hfr: 0.09 };

const LAYERS = ["plateA", "gdlA", "clA", "mem", "clC", "gdlC", "plateC"];

function layerProps(P) {
  return {
    plateA: { L: P.Lplate, k: P.kPlate, c: P.cPlate },
    gdlA: { L: P.Lgdl, k: P.kGdl, c: P.cGdl },
    clA: { L: P.Lcl, k: P.kCl, c: P.cCl },
    mem: { L: P.Lmem, k: P.kMem, c: P.cMem },
    clC: { L: P.Lcl, k: P.kCl, c: P.cCl },
    gdlC: { L: P.Lgdl, k: P.kGdl, c: P.cGdl },
    plateC: { L: P.Lplate, k: P.kPlate, c: P.cPlate },
  };
}

// ------------------------------------------------------------------ thermal mesh (through-plane)
export function buildMesh(P, nx) {
  const lp = layerProps(P);
  const nodes = []; // {layer, x (m), dx, k, c}
  let x0 = 0;
  for (const name of LAYERS) {
    const { L, k, c } = lp[name];
    const dx = L / nx;
    for (let j = 0; j < nx; j++) nodes.push({ layer: name, x: x0 + (j + 0.5) * dx, dx, k, c });
    x0 += L;
  }
  const n = nodes.length;
  const Rcont = P.RcTh / P.fRib; // per active area
  // conductances between neighbours (W/(m² K)) and to the coolant at both ends
  const G = new Float64Array(n - 1);
  for (let j = 0; j < n - 1; j++) {
    const a = nodes[j], b = nodes[j + 1];
    let R = a.dx / (2 * a.k) + b.dx / (2 * b.k);
    if ((a.layer === "plateA" && b.layer === "gdlA") || (a.layer === "gdlC" && b.layer === "plateC")) R += Rcont;
    G[j] = 1 / R;
  }
  const gL = 1 / (nodes[0].dx / (2 * nodes[0].k) + 1 / P.hCool);
  const gR = 1 / (nodes[n - 1].dx / (2 * nodes[n - 1].k) + 1 / P.hCool);
  const C = Float64Array.from(nodes, (d) => d.c * d.dx); // J/(m² K)
  const idx = {};
  for (const name of LAYERS) idx[name] = [];
  nodes.forEach((d, j) => idx[d.layer].push(j));
  return { nodes, n, G, gL, gR, C, idx, thickness: x0, Rcont };
}

// heat-source vector (W/m² per node) from per-layer heat fluxes (W/m²), uniform within each layer
export function sourceVector(mesh, q) {
  const Q = new Float64Array(mesh.n);
  for (const name of ["clA", "mem", "clC"]) {
    const ids = mesh.idx[name];
    for (const j of ids) Q[j] += q[name] / ids.length;
  }
  // contact Joule heat is released in the contact plane; split it between the two neighbouring nodes in
  // inverse proportion to their thermal resistance to the plane (exact for the node temperatures)
  const split = (jl, jr, qc) => {
    const nl = mesh.nodes[jl], nr = mesh.nodes[jr];
    const rl = nl.dx / (2 * nl.k) + mesh.Rcont / 2, rr = nr.dx / (2 * nr.k) + mesh.Rcont / 2;
    Q[jl] += (qc * rr) / (rl + rr);
    Q[jr] += (qc * rl) / (rl + rr);
  };
  const pa = mesh.idx.plateA, ga = mesh.idx.gdlA, gc = mesh.idx.gdlC, pc = mesh.idx.plateC;
  split(pa[pa.length - 1], ga[0], q.contactA);
  split(gc[gc.length - 1], pc[0], q.contactC);
  return Q;
}

// steady solve, tridiagonal (Thomas). Returns node temperatures in K.
function solveSteady(mesh, Q, Tc) {
  const { n, G, gL, gR } = mesh;
  const a = new Float64Array(n), b = new Float64Array(n), c = new Float64Array(n), d = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    const gl = j === 0 ? gL : G[j - 1];
    const gr = j === n - 1 ? gR : G[j];
    a[j] = j === 0 ? 0 : -G[j - 1];
    c[j] = j === n - 1 ? 0 : -G[j];
    b[j] = gl + gr;
    d[j] = Q[j] + (j === 0 ? gL * Tc : 0) + (j === n - 1 ? gR * Tc : 0);
  }
  for (let j = 1; j < n; j++) {
    const m = a[j] / b[j - 1];
    b[j] -= m * c[j - 1];
    d[j] -= m * d[j - 1];
  }
  const T = new Float64Array(n);
  T[n - 1] = d[n - 1] / b[n - 1];
  for (let j = n - 2; j >= 0; j--) T[j] = (d[j] - c[j] * T[j + 1]) / b[j];
  return T;
}

const mean = (T, ids) => ids.reduce((s, j) => s + T[j], 0) / ids.length;

// ------------------------------------------------------------------ electrochemistry
function eRev(T, pH2, pO2, pH2O) {
  const dG = DH - T * DS;
  return -dG / (2 * F) + ((RG * T) / (2 * F)) * Math.log((pH2 * Math.sqrt(pO2)) / Math.max(pH2O, 1e-6));
}
const sigma = (P, T) => P.sigRef * Math.exp((-P.EaSig / RG) * (1 / T - 1 / 433.15)); // S/cm
const dO2 = (T, p) => (2.2e-5 * Math.pow(T / 293.2, 1.75)) / p; // m²/s, O2-N2 binary
function iLim(P, T, pO2) {
  const Rgdl = P.Lgdl / (Math.pow(P.epsGdl, 1.5) * dO2(T, P.p));
  const c = (pO2 * 101325) / (RG * T); // mol/m³
  return (4 * F * c) / (Rgdl + P.Rfilm) / 1e4; // A/cm²
}

// local voltage for current density i at local state s (temperatures and partial pressures)
function localV(P, i, s) {
  const iL = iLim(P, s.Tgc, s.pO2);
  if (i >= iL) return -10;
  const pO2cl = s.pO2 * (1 - i / iL);
  const i0 = P.i0ref * Math.exp((-P.EaORR / RG) * (1 / s.Tcc - 1 / 433.15)) * (pO2cl / 0.21);
  const etaC = ((RG * s.Tcc) / (P.alphaC * F)) * Math.log((i + P.iX) / i0);
  const etaA = ((RG * s.Tca) / F) * Math.asinh(i / (2 * P.i0a));
  const Rm = (P.Lmem * 100) / sigma(P, s.Tm); // ohm cm²
  const E = eRev(s.Tcc, s.pH2, s.pO2, s.pH2O);
  return { V: E - etaC - etaA - i * (Rm + P.Rel), E, etaC, etaA, Rm, iL, pO2cl };
}

// root of a monotone function on [a, b] (Illinois variant of regula falsi)
function illinois(f, a, b, fa, fb, tol, maxIt = 80) {
  let side = 0;
  for (let k = 0; k < maxIt; k++) {
    const c = (a * fb - b * fa) / (fb - fa);
    const fc = f(c);
    if (Math.abs(fc) < tol || Math.abs(b - a) < tol * 1e-3) return c;
    if (fc * fb > 0) { b = c; fb = fc; if (side === -1) fa /= 2; side = -1; }
    else { a = c; fa = fc; if (side === 1) fb /= 2; side = 1; }
  }
  return (a * fb - b * fa) / (fb - fa);
}

// current density that gives voltage V at state s (monotone in i)
function localI(P, V, s) {
  const iL = iLim(P, s.Tgc, s.pO2);
  const f = (i) => localV(P, i, s).V - V;
  const f0 = f(0);
  if (f0 <= 0) return 0;
  const hi = iL * (1 - 1e-9);
  return illinois(f, 0, hi, f0, f(hi), 1e-10);
}

// ------------------------------------------------------------------ coupled solve
// opts: { ny: segments along the channel, nx: finite volumes per layer, iters: coupling iterations }
export function solve(params, iMean, opts = {}) {
  const P = { ...DEFAULTS, ...params };
  const ny = opts.ny ?? 40, nx = opts.nx ?? 8, iters = opts.iters ?? 8;
  const mesh = buildMesh(P, nx);
  const Tin = P.Tin + 273.15;
  const Aseg = (P.area / ny) * 1e-4; // m²
  // per-segment temperatures used by the electrochemistry
  const st = Array.from({ length: ny }, () => ({ Tcc: Tin, Tca: Tin, Tm: Tin, Tgc: Tin }));
  // reactant feed (mol/s per cell) fixed by the mean current and stoichiometry
  const Itot = iMean * P.area; // A
  const nO2in = (P.lamAir * Itot) / (4 * F);
  const nN2 = (nO2in * 0.79) / 0.21;
  const nH2Oin = ((nO2in + nN2) * P.xH2Oin) / (1 - P.xH2Oin);

  let res = null;
  for (let it = 0; it < iters; it++) {
    // march along the channel for a trial voltage; returns the mean current
    const march = (V, keep) => {
      let nO2 = nO2in, nH2O = nH2Oin, sum = 0;
      const seg = keep ? [] : null;
      for (let j = 0; j < ny; j++) {
        const s0 = st[j];
        const state = (o2, w) => {
          const tot = o2 + nN2 + w;
          return { ...s0, pO2: (P.p * o2) / tot, pH2O: (P.p * w) / tot, pH2: P.p };
        };
        // midpoint composition: predictor from the segment inlet, corrector at the midpoint
        let i = localI(P, V, state(nO2, nH2O));
        for (let k = 0; k < 2; k++) {
          const dn = (i * 1e4 * Aseg) / F;
          i = localI(P, V, state(Math.max(nO2 - dn / 8, 1e-12), nH2O + dn / 4));
        }
        const dn = (i * 1e4 * Aseg) / F;
        if (keep) {
          const s = state(Math.max(nO2 - dn / 8, 1e-12), nH2O + dn / 4);
          seg.push({ i, ...localV(P, i, s), pO2: s.pO2, pH2O: s.pH2O, Tcc: s.Tcc, Tca: s.Tca, Tm: s.Tm });
        }
        nO2 = Math.max(nO2 - dn / 4, 1e-12);
        nH2O += dn / 2;
        sum += i;
      }
      return { mean: sum / ny, seg, nO2out: nO2 };
    };
    // outer: find V so the mean current matches (monotone in V)
    const g = (v) => march(v, false).mean - iMean;
    const V = illinois(g, 0.0, 1.3, g(0.0), g(1.3), 1e-9 * Math.max(iMean, 1e-3));
    const m = march(V, true);
    // thermal solve per segment with the coolant warming along the channel
    let Qup = 0, dTmax = 0;
    const thermal = [];
    for (let j = 0; j < ny; j++) {
      const g = m.seg[j];
      const i = g.i * 1e4; // A/m²
      const q = {
        clC: (E_TH - g.E) * i + g.etaC * i + E_TH * P.iX * 1e4,
        clA: g.etaA * i,
        mem: i * i * (g.Rm * 1e-4),
        contactA: 0.5 * i * i * (P.Rel * 1e-4),
        contactC: 0.5 * i * i * (P.Rel * 1e-4),
      };
      const qTot = q.clC + q.clA + q.mem + q.contactA + q.contactC; // W/m²
      const Tc = Tin + (Qup + 0.5 * qTot * Aseg) / P.Ccool;
      Qup += qTot * Aseg;
      const T = solveSteady(mesh, sourceVector(mesh, q), Tc);
      const Tcc = mean(T, mesh.idx.clC), Tca = mean(T, mesh.idx.clA), Tm = mean(T, mesh.idx.mem), Tgc = mean(T, mesh.idx.gdlC);
      dTmax = Math.max(dTmax, Math.abs(Tcc - st[j].Tcc));
      st[j] = { Tcc, Tca, Tm, Tgc };
      thermal.push({ T, Tc, q, qTot });
    }
    res = { V, seg: m.seg, thermal, mesh, P, nO2out: m.nO2out, nO2in, Qtot: Qup };
    if (dTmax < 1e-5 && it > 0) break;
  }
  // summary
  const { V, seg, thermal } = res;
  const iArr = seg.map((g) => g.i);
  let Tmax = -Infinity, jHot = 0;
  thermal.forEach((t, j) => {
    const v = Math.max(...t.T);
    if (v > Tmax) { Tmax = v; jHot = j; }
  });
  const avg = (f) => seg.reduce((s, g) => s + f(g), 0) / seg.length;
  const iM = iMean;
  return {
    P, V, iMean: iM, power: V * iM,
    effLHV: V / E_TH,
    heat: res.Qtot / (P.area * 1e-4) / 1e4, // W/cm²
    loss: {
      E: avg((g) => g.E),
      act: avg((g) => g.etaC + g.etaA),
      ohm: avg((g) => g.i * (g.Rm + P.Rel)),
      hfr: avg((g) => g.Rm) + P.Rel,
    },
    seg, thermal, mesh, iMax: Math.max(...iArr), iMin: Math.min(...iArr),
    iStd: Math.sqrt(iArr.reduce((s, v) => s + (v - iM) ** 2, 0) / iArr.length) / iM, // relative
    Tmax: Tmax - 273.15, jHot,
    TccMean: avg((g) => g.Tcc) - 273.15,
    TccMax: Math.max(...seg.map((g) => g.Tcc)) - 273.15,
    TcoolOut: P.Tin + res.Qtot / P.Ccool,
    o2Util: 1 - res.nO2out / res.nO2in,
  };
}

// polarisation curve (cheaper settings)
export function polarisation(params, list, opts = { ny: 20, nx: 4, iters: 4 }) {
  return list.map((i) => {
    const r = solve(params, i, opts);
    return { i, V: r.V, E: r.loss.E, act: r.loss.act, ohm: r.loss.ohm, Tmax: r.Tmax };
  });
}

// ------------------------------------------------------------------ thermal impedance (Foster form from eigenmodes)
// symmetric tridiagonal eigen-solver (implicit QL, Numerical Recipes tqli), eigenvectors in z (row-major n x n)
function tqli(d, e, z, n) {
  for (let i = 1; i < n; i++) e[i - 1] = e[i];
  e[n - 1] = 0;
  for (let l = 0; l < n; l++) {
    let iter = 0, m;
    do {
      for (m = l; m < n - 1; m++) {
        const dd = Math.abs(d[m]) + Math.abs(d[m + 1]);
        if (Math.abs(e[m]) <= Number.EPSILON * dd) break;
      }
      if (m !== l) {
        if (iter++ === 60) break;
        let g = (d[l + 1] - d[l]) / (2 * e[l]);
        let r = Math.hypot(g, 1);
        g = d[m] - d[l] + e[l] / (g + (g >= 0 ? Math.abs(r) : -Math.abs(r)));
        let s = 1, c = 1, p = 0, i;
        for (i = m - 1; i >= l; i--) {
          let f = s * e[i];
          const b = c * e[i];
          e[i + 1] = r = Math.hypot(f, g);
          if (r === 0) { d[i + 1] -= p; e[m] = 0; break; }
          s = f / r; c = g / r; g = d[i + 1] - p; r = (d[i] - g) * s + 2 * c * b; d[i + 1] = g + (p = s * r); g = c * r - b;
          for (let k = 0; k < n; k++) {
            f = z[k * n + i + 1];
            z[k * n + i + 1] = s * z[k * n + i] + c * f;
            z[k * n + i] = c * z[k * n + i] - s * f;
          }
        }
        if (r === 0 && i >= l) continue;
        d[l] -= p; e[l] = g; e[m] = 0;
      }
    } while (m !== l);
  }
}

// Zth(t) of the cathode-CL mean temperature for a heat input with the spatial shape Q (W/m² per node),
// normalised by the total heat (K m²/W). Returns Foster terms {R, tau} sorted by tau.
export function fosterNetwork(mesh, Q) {
  const { n, G, gL, gR, C } = mesh;
  const d = new Float64Array(n), e = new Float64Array(n);
  const s = Float64Array.from(C, (c) => 1 / Math.sqrt(c));
  for (let j = 0; j < n; j++) {
    const kd = (j === 0 ? gL : G[j - 1]) + (j === n - 1 ? gR : G[j]);
    d[j] = kd * s[j] * s[j];
    if (j > 0) e[j] = -G[j - 1] * s[j - 1] * s[j];
  }
  const z = new Float64Array(n * n);
  for (let j = 0; j < n; j++) z[j * n + j] = 1;
  tqli(d, e, z, n);
  const qT = Q.reduce((a, b) => a + b, 0);
  const ids = mesh.idx.clC;
  const terms = [];
  for (let m = 0; m < n; m++) {
    const lam = d[m];
    let proj = 0; // v_m . (C^-1/2 Q)
    for (let j = 0; j < n; j++) proj += z[j * n + m] * s[j] * Q[j];
    let obs = 0; // mean over cathode CL of (C^-1/2 v_m)
    for (const j of ids) obs += s[j] * z[j * n + m];
    obs /= ids.length;
    const R = (obs * proj) / (lam * qT);
    terms.push({ R, tau: 1 / lam });
  }
  terms.sort((a, b) => a.tau - b.tau);
  return terms;
}
export const zth = (terms, t) => terms.reduce((s, m) => s + m.R * (1 - Math.exp(-t / m.tau)), 0);

// condense Foster terms into k groups (by time-constant decade) for a compact table
export function condenseFoster(terms, k = 4) {
  const sig = terms.filter((m) => Math.abs(m.R) > 1e-12);
  const lo = Math.log10(sig[0].tau), hi = Math.log10(sig[sig.length - 1].tau);
  const groups = Array.from({ length: k }, () => ({ R: 0, wt: 0 }));
  for (const m of sig) {
    const g = Math.min(k - 1, Math.floor(((Math.log10(m.tau) - lo) / (hi - lo + 1e-12)) * k));
    groups[g].R += m.R;
    groups[g].wt += m.R * Math.log10(m.tau);
  }
  return groups.filter((g) => Math.abs(g.R) > 1e-12).map((g) => ({ R: g.R, tau: Math.pow(10, g.wt / g.R) }));
}

// layer-by-layer thermal resistances (K m²/W) for the network diagram
export function layerResistances(params) {
  const P = { ...DEFAULTS, ...params };
  const lp = layerProps(P);
  const out = [{ name: "Coolant film (anode)", R: 1 / P.hCool }];
  const label = { plateA: "Bipolar plate", gdlA: "GDL", clA: "Anode CL", mem: "Membrane", clC: "Cathode CL", gdlC: "GDL", plateC: "Bipolar plate" };
  for (const name of LAYERS) {
    if (name === "gdlA") out.push({ name: "Plate/GDL contact", R: P.RcTh / P.fRib });
    out.push({ name: label[name], R: lp[name].L / lp[name].k, C: lp[name].L * lp[name].c, layer: name });
    if (name === "gdlC") out.push({ name: "GDL/plate contact", R: P.RcTh / P.fRib });
  }
  out.push({ name: "Coolant film (cathode)", R: 1 / P.hCool });
  return out;
}

// ------------------------------------------------------------------ grid convergence index (Celik et al., 2008)
// f1 fine, f2 medium, f3 coarse, constant refinement ratio r
export function gci(f1, f2, f3, r = 2) {
  const e21 = f2 - f1, e32 = f3 - f2;
  const ratio = e32 / e21;
  const p = Math.abs(Math.log(Math.abs(ratio)) / Math.log(r));
  const fext = (Math.pow(r, p) * f1 - f2) / (Math.pow(r, p) - 1);
  const ea = Math.abs((f1 - f2) / f1);
  const gciFine = (1.25 * ea) / (Math.pow(r, p) - 1);
  return { p, fext, ea, gci: gciFine, monotone: ratio > 0 };
}

// open-circuit voltage at the inlet composition and coolant temperature
export function ocv(params) {
  const P = { ...DEFAULTS, ...params };
  const T = P.Tin + 273.15;
  const s = { Tcc: T, Tca: T, Tm: T, Tgc: T, pO2: P.p * 0.21 * (1 - P.xH2Oin), pH2O: P.p * P.xH2Oin, pH2: P.p };
  return localV(P, 0, s).V;
}
