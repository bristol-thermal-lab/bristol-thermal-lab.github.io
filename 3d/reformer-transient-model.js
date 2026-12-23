// Load steps of a packed-bed methanol steam reformer: 1D pseudo-homogeneous model, no DOM.
// Kinetics: Peppley et al. (1999), dual-site Langmuir–Hinshelwood, three reversible reactions (Cu/ZnO/Al2O3).
// Gas composition is quasi-steady (residence time well below the thermal time constant); the bed temperature is the state.
// Benchmark: Grenko et al. (2025), Chem. Eng. J. 507, 160623 (2D model).
const R = 8.314, RK = 8.314e-3;
export const SP = ["MeOH", "H2O", "H2", "CO2", "CO"];
const MW = [32.04, 18.02, 2.016, 44.01, 28.01]; // g/mol
const CP = [59.5, 35.2, 29.3, 44.6, 29.8]; // J/(mol K), mean values for 200–300 °C
const LAM = [0.034, 0.036, 0.27, 0.033, 0.037]; // W/(m K), approximate values near 250 °C
const MU = [1.6e-5, 1.75e-5, 1.2e-5, 2.4e-5, 2.6e-5]; // Pa s, approximate values near 250 °C
const CS1 = 7.5e-6, CS1A = 1.5e-5, CS2 = 7.5e-6, CS2A = 1.5e-5; // site densities, mol/m²
const SA = 45e3; // active area, m²/kg; only the product ACT·SA matters
export const ACT = 1.3628; // activity multiplier: X = 0.95 at 501 K, 200 kg s/mol, 3 bar, S/C 1.5 (isothermal)
const kads = (dS, dH, T) => Math.exp(dS / R - dH / (RK * T));

// temperature-dependent constants
export function constants(T) {
  const KW = Math.exp(4577.8 / T - 4.33), KD = Math.exp(0.2192 / RK - 90.5 / (RK * T));
  return {
    kR: 7.4e14 * Math.exp(-102.8 / (RK * T)), kW: 5.9e13 * Math.exp(-87.6 / (RK * T)), kD: 3.8e20 * Math.exp(-170 / (RK * T)),
    K1: kads(-41.8, -20, T), KF: kads(179.2, 100, T), KO: kads(-44.5, -20, T), KH1: Math.sqrt(kads(-100.8, -50, T)),
    K2: kads(30, -20, T), KO2: kads(30, -20, T), KH2: Math.sqrt(kads(-46.2, -50, T)), KW, KD, KR: KW * KD,
  };
}
// rates of steam reforming, water–gas shift and decomposition, mol/(kg s); n: molar flows (any scale), P in bar
export function rates(n, k, P, out) {
  const s = P / (n[0] + n[1] + n[2] + n[3] + n[4]);
  const pM = Math.max(n[0], 1e-14) * s, pW = Math.max(n[1], 1e-14) * s, pH = Math.max(n[2], 1e-14) * s, pC2 = Math.max(n[3], 1e-14) * s, pC = Math.max(n[4], 1e-14) * s;
  const h = Math.sqrt(pH), a = SA * ACT;
  const d1 = 1 + (k.K1 * pM) / h + k.KF * pC2 * h + (k.KO * pW) / h;
  const d2 = (1 + (k.K2 * pM) / h + (k.KO2 * pW) / h) * (1 + k.KH2 * h);
  out[0] = (a * k.kR * k.K1 * (pM / h) * (1 - (pH ** 3 * pC2) / (k.KR * pM * pW)) * CS1 * CS1A) / (d1 * (1 + k.KH1 * h));
  out[1] = (a * k.kW * k.KO * ((pC * pW) / h) * (1 - (pH * pC2) / (k.KW * pC * pW)) * CS1 * CS1) / (d1 * d1);
  out[2] = (a * k.kD * k.K2 * (pM / h) * (1 - (pH * pH * pC) / (k.KD * pM)) * CS2 * CS2A) / d2;
  return out;
}
const DHR = (T) => { const d = T - 298.15; return [49.4e3 + (-94.7 + 3 * 29.3 + 44.6) * d, -41.1e3 + (-35.2 - 29.8 + 29.3 + 44.6) * d, 90.5e3 + (-59.5 + 2 * 29.3 + 29.8) * d]; };

export const DEFAULTS = {
  d: 0.02, L: 0.5, P: 3, SC: 1.5, Tin: 250, // tube bore and length (m), bar, –, feed temperature (°C)
  WF0: 200, WF1: 100, Tw0: 228, Tw1: 246, // catalyst mass / methanol feed (kg s/mol) and wall temperature (°C), before and after
  tau: 0, // first-order lag of the wall temperature after the step, s (0: the wall steps with the load)
  eps: 0.4, rhop: 2000, cps: 800, dp: 1.5e-3, lamS: 1.0, // bed: voidage, pellet density, heat capacity, diameter, conductivity
  fU: 2, // multiplier on the wall-to-bed coefficient, chosen on one benchmark case (20 mm, L/d 25)
};
export function makeReactor(o, N = 100) {
  const p = { ...DEFAULTS, ...o }, A = (Math.PI * p.d * p.d) / 4, rhob = p.rhop * (1 - p.eps), dz = p.L / N;
  const Tin = p.Tin + 273.15, feed = [1, p.SC, 1e-4, 1e-6, 1e-6], r = [0, 0, 0], sub = 3;
  const flux = (WF) => (rhob * p.L) / WF; // mol methanol/(m² s)
  // wall-to-bed coefficient lumped over the radius, W/(m² K)
  function U(n) {
    const t = n[0] + n[1] + n[2] + n[3] + n[4];
    let l1 = 0, l2 = 0, mu = 0, sq = 0, cp = 0, M = 0;
    for (let j = 0; j < 5; j++) { const y = Math.max(n[j], 1e-14) / t, q = Math.sqrt(MW[j]); l1 += y * LAM[j]; l2 += y / LAM[j]; mu += y * MU[j] * q; sq += y * q; cp += y * CP[j]; M += (y * MW[j]) / 1000; }
    const lam = 0.5 * (l1 + 1 / l2); mu /= sq;
    const Re = (t * M * p.dp) / mu, Pr = (mu * (cp / M)) / lam, k = p.lamS / lam;
    const l0 = lam * Math.pow(k, 0.28 - 0.757 * Math.log10(p.eps) - 0.057 * Math.log10(k));
    const ler = l0 + (lam * Re * Pr) / (8.65 * (1 + 19.4 * (p.dp / p.d) ** 2)), hw = (lam / p.dp) * (2 * p.eps + 0.0835 * Math.pow(Re, 0.91));
    return p.fU / (1 / hw + p.d / 2 / (4 * ler));
  }
  // march the gas along the bed at temperatures T; returns the outlet flows and dT/dt
  function rhs(T, WF, Tw, dT) {
    const G = flux(WF); let n = feed.map((x) => x * G), Tup = Tin;
    const f = (m, k, q) => { rates(m, k, p.P, r); q[0] = rhob * (-r[0] - r[2]); q[1] = rhob * (-r[0] - r[1]); q[2] = rhob * (3 * r[0] + r[1] + 2 * r[2]); q[3] = rhob * (r[0] + r[1]); q[4] = rhob * (r[2] - r[1]); return q; };
    const k1 = Array(5), k2 = Array(5), k3 = Array(5), k4 = Array(5), m = Array(5), h = dz / sub;
    for (let i = 0; i < N; i++) {
      const k = constants(T[i]), n0 = n.slice();
      for (let s = 0; s < sub; s++) {
        f(n, k, k1); for (let j = 0; j < 5; j++) m[j] = Math.max(1e-12, n[j] + (h / 2) * k1[j]);
        f(m, k, k2); for (let j = 0; j < 5; j++) m[j] = Math.max(1e-12, n[j] + (h / 2) * k2[j]);
        f(m, k, k3); for (let j = 0; j < 5; j++) m[j] = Math.max(1e-12, n[j] + h * k3[j]);
        f(m, k, k4); for (let j = 0; j < 5; j++) n[j] = Math.max(1e-12, n[j] + (h / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
      }
      if (dT) {
        // extents from the mole balance: decomposition + reforming = methanol used; carbon monoxide = decomposition − shift
        f(n, k, k1); const a = r.slice(); f(n0, k, k2); const b = r; // trapezium over the cell for the split of the heat
        const w = [a[0] + b[0], a[1] + b[1], a[2] + b[2]], used = n0[0] - n[0], dCO = n[4] - n0[4];
        const xD = w[0] + w[2] > 0 ? (used * w[2]) / (w[0] + w[2]) : 0, xR = used - xD, xW = xD - dCO, H = DHR(T[i]);
        const q = -(xR * H[0] + xW * H[1] + xD * H[2]) / dz; // W/m³
        let Cg = 0, Ct = (p.P * 1e5) / (R * T[i]), tot = 0; for (let j = 0; j < 5; j++) { Cg += n[j] * CP[j]; tot += n[j]; }
        const Cv = rhob * p.cps + p.eps * Ct * (Cg / tot);
        dT[i] = ((-Cg * (T[i] - Tup)) / dz + q + ((4 * U(n)) / p.d) * (Tw - T[i])) / Cv;
        Tup = T[i];
      }
    }
    return n;
  }
  const out = (n, WF) => { const G = flux(WF); return { X: 1 - n[0] / G, CO: n[4] / (n[0] + n[2] + n[3] + n[4]), H2: n[2] / G }; };
  function step(T, WF, Tw, dt, d1, d2) { // Heun
    rhs(T, WF, Tw, d1); const T2 = T.map((x, i) => x + dt * d1[i]);
    rhs(T2, WF, Tw, d2); return T.map((x, i) => x + (dt / 2) * (d1[i] + d2[i]));
  }
  function steady(WF, TwC) {
    let T = Array(N).fill(TwC + 273.15); const d1 = Array(N), d2 = Array(N), Tw = TwC + 273.15;
    for (let k = 0; k < 6000; k++) { T = step(T, WF, Tw, p.dt || 0.4, d1, d2); if (k % 20 === 0 && Math.max(...d1.map(Math.abs)) < 2e-5) break; }
    return { T, ...out(rhs(T, WF, Tw), WF) };
  }
  return { p, N, dz, W: rhob * A * p.L, rhs, out, step, steady };
}
// load step at t = 0; returns both steady states and the outlet against time
export function loadStep(o, tEnd = 200, dt = 0.25, N = 100) {
  const S = makeReactor({ ...o, dt }, N), p = S.p, a = S.steady(p.WF0, p.Tw0), b = S.steady(p.WF1, p.Tw1);
  let T = a.T.slice(); const d1 = Array(N), d2 = Array(N), res = { t: [], X: [], CO: [], H2: [], T: [], a, b, p, dz: S.dz };
  const wall = (t) => 273.15 + (p.tau > 0 ? p.Tw1 + (p.Tw0 - p.Tw1) * Math.exp(-t / p.tau) : p.Tw1);
  const nS = Math.round(tEnd / dt);
  for (let k = 0; k <= nS; k++) {
    const t = k * dt, e = S.out(S.rhs(T, p.WF1, wall(t)), p.WF1);
    res.t.push(t); res.X.push(e.X); res.CO.push(e.CO); res.H2.push(e.H2); res.T.push(T);
    T = S.step(T, p.WF1, wall(t + dt / 2), dt, d1, d2);
  }
  // time to stay within 5 % of the new conversion (null: not reached); peak of dry CO over its new steady value
  let last = -1; res.X.forEach((x, k) => { if (Math.abs(x - b.X) > 0.05 * b.X) last = k; });
  res.t5 = last + 1 < res.t.length ? res.t[last + 1] : null;
  res.Xmin = Math.min(...res.X); res.COmax = Math.max(...res.CO); res.COover = res.COmax / b.CO - 1;
  return res;
}
