// 1-D quench transient of one REBCO stator coil of the LH2 cold-cascade motor.
// Thermal Management & Clean Energy Lab, University of Bristol.
//
// The conductor is the stack of n_par parallel 4 mm REBCO tapes that forms one turn bundle
// (27 tapes in the reference motor), followed along the 4-turn coil (3.6 m). Current is shared
// equally between tapes. Per unit length:
//   C(T) dT/dt = d/dx( K(T) dT/dx ) + q_AC(T) + q_Joule(T,I) + q_pulse - hP (T - T_gas)
// q_AC     Norris + Brandt thin-strip loss with the cascade model's calibrated field (same as model.js)
// q_Joule  current sharing: the current above Ic flows in the copper, averaged over one AC cycle
// C, K     NIST OFHC copper (RRR 100) fits; Hastelloy C-276 values approximated from Lu et al. (2008)
// rho_Cu   Bloch-Grueneisen phonon term + residual term for RRR 100 (no magnetoresistance)
// Protection: resistive voltage above threshold for a validation time -> current decays with tau.
import { icTape, norrisStrip, brandtStrip, calibrateBperp, DEFAULT } from './model.js';

// ---------------------------------------------------------------- materials
export function kCu(T) {   // NIST OFHC copper, RRR = 100, W/(m K), 4-300 K
  const t = Math.max(4, Math.min(T, 300)), s = Math.sqrt(t);
  const num = 2.2154 - 0.88068 * s + 0.29505 * t - 0.04831 * t * s + 0.003207 * t * t;
  const den = 1 - 0.47461 * s + 0.13871 * t - 0.02043 * t * s + 0.001281 * t * t;
  return Math.pow(10, num / den);
}
export function cpCu(T) {  // NIST OFHC copper, J/(kg K), 4-300 K
  const x = Math.log10(Math.max(4, Math.min(T, 300)));
  const c = [-1.91844, -0.15973, 8.61013, -18.996, 21.9661, -12.7328, 3.54322, -0.3797];
  let s = 0, p = 1; for (const ci of c) { s += ci * p; p *= x; }
  return Math.pow(10, s) * (T > 300 ? 1 + 0.0002 * (T - 300) : 1);
}
// Hastelloy C-276, approximate values after Lu, Choi & Zhou, J. Appl. Phys. 103, 064908 (2008)
const H_T = [10, 20, 30, 40, 60, 80, 100, 150, 200, 250, 300, 400];
const H_CP = [2.5, 7, 18, 38, 85, 145, 195, 280, 340, 385, 405, 430];
const H_K = [1.5, 3.0, 3.9, 4.6, 5.8, 6.8, 7.5, 8.6, 9.4, 10.1, 10.7, 11.8];
function lin(xs, ys, x) { if (x <= xs[0]) return ys[0]; for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys[ys.length - 1]; }
const cpH = (T) => lin(H_T, H_CP, T), kH = (T) => lin(H_T, H_K, T);
export function cpG10(T) {  // NIST G-10 CR, J/(kg K), 4-300 K
  const x = Math.log10(Math.max(4, Math.min(T, 300)));
  const c = [-2.4083, 7.6006, -8.2982, 7.3301, -4.2386, 1.4294, -0.24396, 0.015236];
  let s = 0, q = 1; for (const ci of c) { s += ci * q; q *= x; }
  return Math.pow(10, s);
}

// copper resistivity: Bloch-Grueneisen (theta_R = 330 K) scaled to 1.543e-8 Ohm m at 273 K, plus residual
const RHO273 = 1.543e-8, THETA = 330;
function bgIntegral(z) { let s = 0; const n = 400, h = z / n; for (let i = 1; i <= n; i++) { const x = (i - 0.5) * h; s += Math.pow(x, 5) / ((Math.exp(x) - 1) * (1 - Math.exp(-x))) * h; } return s; }
const bg = (T) => Math.pow(T / THETA, 5) * bgIntegral(THETA / T);
const BG273 = bg(273);
const RHO_T = [], RHO_V = [];
for (let T = 4; T <= 420; T += 2) { RHO_T.push(T); RHO_V.push(RHO273 * bg(T) / BG273); }
export function rhoCu(T, RRR = 100) { return RHO273 / RRR + lin(RHO_T, RHO_V, T); }

// ---------------------------------------------------------------- scenario defaults
export const QDEFAULT = {
  scenario: 'pulse',        // 'pulse' | 'coolant'
  n_par: 27, t_cu: 20e-6, t_h: 50e-6, w: 4e-3, d_sc: 1e-6, RRR: 100,
  I_peak: 1308.15, f: 333.33, B_peak: 0.8,
  T_gas: 38, hP: 10.1,       // W/(m K): gives the cascade model's 2 K coil-to-gas difference at 3.5 kW
  L: 3.6, N: 0,              // 0: chosen by scenario
  A_pot: 8e-6,               // m^2 of G-10-like potting/former per metre of bundle (assumed)
  E_pulse: 2.0, L_pulse: 0.01, t_pulse: 0.01,   // J, m, s
  defect: 1.0, L_defect: 0.02,                  // local Ic multiplier at the centre
  V_th: 0.1, t_val: 0.01, tau: 0.1, protect: true,
  t_end: 60,
};

export function simulate(over = {}) {
  const p = Object.assign({}, QDEFAULT, over);
  const B_perp = calibrateBperp(DEFAULT);
  const n = p.n_par, Acu = n * p.w * p.t_cu, Ah = n * p.w * p.t_h;
  const N = p.N || (p.scenario === 'coolant' ? 121 : 721), half = p.L / 2, dx = half / (N - 1);
  const xs = Array.from({ length: N }, (_, i) => i * dx);
  const defectAt = xs.map((x) => (x <= p.L_defect / 2 ? p.defect : 1));
  const pulseW = (x) => (x <= p.L_pulse / 2 ? 1 : 0);
  const PH = 24, phases = Array.from({ length: PH }, (_, k) => Math.abs(Math.sin((k + 0.5) / PH * Math.PI)));

  const C = (T) => Acu * 8960 * cpCu(T) + Ah * 8890 * cpH(T) + p.A_pot * 1900 * cpG10(T);
  const K = (T) => Acu * kCu(T) + Ah * kH(T);
  const IcTot = (T, i) => n * icTape(T, p.B_peak, p.d_sc) * defectAt[i];
  function qAC(T, I) {
    const ict = icTape(T, p.B_peak, p.d_sc); if (ict <= 0) return 0;
    const It = I / n, tr = It > 0 ? norrisStrip(Math.min(It, 0.999 * ict), ict) : 0;
    return n * p.f * (tr + brandtStrip(B_perp, ict, p.w));
  }
  function qJ(T, I, i) {               // cycle-averaged current-sharing heat, W/m
    const ic = IcTot(T, i); if (I <= ic) return 0;
    const r = rhoCu(T, p.RRR) / Acu; let s = 0;
    for (const ph of phases) { const ii = I * ph; if (ii > ic) s += ii * (ii - ic); }
    return r * s / PH;
  }
  function eRes(T, I, i) { const ic = IcTot(T, i); return I > ic ? rhoCu(T, p.RRR) / Acu * (I - ic) : 0; } // V/m at current peak
  // current-sharing temperature
  let Tcs = 90; { let lo = 4, hi = 85; for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (n * icTape(m, p.B_peak, p.d_sc) > p.I_peak) lo = m; else hi = m; } Tcs = (lo + hi) / 2; }

  // initial steady state
  let T0 = p.T_gas + 2; for (let k = 0; k < 50; k++) T0 = p.T_gas + qAC(T0, p.I_peak) / p.hP;
  let T = new Float64Array(N).fill(T0);
  let t = 0, I = p.I_peak, tDet = null, tOver = null, tQuench = null, Tpeak = T0, miits = 0;
  const hist = { t: [], Tmax: [], I: [], V: [], nz: [], front: [] }, frames = [];
  let nextFrame = 0, nextHist = 0;
  const a = new Float64Array(N), b = new Float64Array(N), c = new Float64Array(N), d = new Float64Array(N);
  const frameDt = p.scenario === 'coolant' ? 0.25 : 0.02;
  let steps = 0;
  while (t < p.t_end && steps < 200000) {
    steps++;
    const hP = p.scenario === 'coolant' ? 0 : p.hP;
    // sources at T^n
    const q = new Float64Array(N); let V = 0, nz = 0, front = 0, maxT = 0, maxRate = 0;
    for (let i = 0; i < N; i++) {
      q[i] = qAC(T[i], I) + qJ(T[i], I, i) - hP * (T[i] - p.T_gas);
      if (p.scenario === 'pulse' && t < p.t_pulse) q[i] += pulseW(xs[i]) * p.E_pulse / (p.L_pulse * p.t_pulse); // E spread over the pulse length
      const e = eRes(T[i], I, i); V += e * dx * (i === 0 || i === N - 1 ? 1 : 2); if (e > 0) { nz += dx * (i === 0 || i === N - 1 ? 1 : 2); front = xs[i]; }
      maxT = Math.max(maxT, T[i]); maxRate = Math.max(maxRate, Math.abs(q[i]) / C(T[i]));
    }
    // adaptive step: limit source-driven change to 1 K and resolve pulse / dump
    let dt = Math.min(0.05, 1.0 / Math.max(maxRate, 1e-9));
    if (p.scenario === 'pulse' && t < p.t_pulse) dt = Math.min(dt, p.t_pulse / 20);
    if (tDet != null) dt = Math.min(dt, p.tau / 20);
    dt = Math.max(dt, 2e-5);
    // record
    if (t >= nextHist) { hist.t.push(t); hist.Tmax.push(maxT); hist.I.push(I); hist.V.push(V); hist.nz.push(nz); hist.front.push(front); nextHist = t + Math.min(frameDt / 4, 0.05); }
    if (t >= nextFrame) { frames.push({ t, T: Array.from(T), I, V }); nextFrame = t + frameDt; }
    if (V > 0 && tQuench == null && nz > 0) tQuench = t;
    // detection
    if (p.protect && tDet == null) { if (V > p.V_th) { if (tOver == null) tOver = t; if (t - tOver >= p.t_val) tDet = t; } else tOver = null; }
    // implicit conduction (backward Euler), explicit sources
    for (let i = 0; i < N; i++) {
      const Ci = C(T[i]) / dt;
      const kw = i > 0 ? 0.5 * (K(T[i]) + K(T[i - 1])) / (dx * dx) : 0;
      const ke = i < N - 1 ? 0.5 * (K(T[i]) + K(T[i + 1])) / (dx * dx) : 0;
      const fw = i === N - 1 ? 2 : 1, fe = i === 0 ? 2 : 1;        // mirror (adiabatic / symmetry) boundaries
      a[i] = -kw * fw; c[i] = -ke * fe; b[i] = Ci + kw * fw + ke * fe; d[i] = Ci * T[i] + q[i];
    }
    for (let i = 1; i < N; i++) { const m = a[i] / b[i - 1]; b[i] -= m * c[i - 1]; d[i] -= m * d[i - 1]; }
    const Tn = new Float64Array(N); Tn[N - 1] = d[N - 1] / b[N - 1];
    for (let i = N - 2; i >= 0; i--) Tn[i] = (d[i] - c[i] * Tn[i + 1]) / b[i];
    T = Tn; t += dt;
    if (tQuench != null) miits += 0.5 * I * I * dt / 1e6;     // from quench onset; rms^2 = peak^2 / 2, MA^2 s
    const mT = Math.max(...T); Tpeak = Math.max(Tpeak, mT);
    if (tDet != null) I = p.I_peak * Math.exp(-(t - tDet) / p.tau);
    if (mT > 450) break;
    if (tDet != null && t - tDet > Math.max(6 * p.tau, p.scenario === 'coolant' ? 3 : 0.5) && (mT < Tpeak - 1 || p.scenario === 'coolant')) break;
    if (tDet == null && t > (p.scenario === 'pulse' ? p.t_pulse + 1 : 5) && V === 0 && mT < Math.min(Tcs - 1, T0 + 3)) break;   // recovered
  }
  frames.push({ t, T: Array.from(T), I, V: 0 });
  // propagation velocity from the normal-zone history (front = half the normal length)
  let nzpv = null;
  if (tQuench != null) {
    const pts = hist.t.map((tt, k) => [tt, hist.front[k]]).filter(([tt, z]) => z > 0.015 && z < half * 0.9 && (tDet == null || tt < tDet));
    if (pts.length > 4) { const [t1, z1] = pts[Math.floor(pts.length * 0.3)], [t2, z2] = pts[pts.length - 1]; if (t2 > t1) nzpv = (z2 - z1) / (t2 - t1); }
  }
  // adiabatic propagation velocity (Wilson), properties at T_t = (T_cs + T_c)/2, rms current
  const Tt = (Tcs + 85) / 2, Irms = p.I_peak / Math.SQRT2;
  const nzpvA = Irms / C(Tt) * Math.sqrt(rhoCu(Tt, p.RRR) * K(Tt) / (Acu * Math.max(1, Tt - T0)));
  return { p, xs, frames, hist, T0, Tcs, tQuench, tDet, Tpeak, miits, nzpv, nzpvA, recovered: tDet == null && Math.max(...T) < Tcs, Acu, Jcu: p.I_peak / Acu, qAC0: qAC(T0, p.I_peak) };
}
