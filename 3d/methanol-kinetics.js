// Methanol steam reforming on Cu/ZnO/Al2O3 (BASF K3-110): the three-reaction Langmuir-Hinshelwood model of
// Peppley, Amphlett, Kearns and Mann, Appl. Catal. A 179 (1999) 31-49, Eqs. (67)-(69), Table 2 and p. 40.
//   R: CH3OH + H2O <-> CO2 + 3 H2,   W: CO + H2O <-> CO2 + H2,   D: CH3OH <-> CO + 2 H2
// Fitted at 433-533 K. Partial pressures in bar, rates in mol/(s kg catalyst).
const R = 8.314462, C1 = 7.5e-6, C1a = 1.5e-5; // mol/m², sites 1 and 2, sites 1a and 2a
// Active surface, m²/kg. The paper gives no number. 4.4e4 reproduces the eight conversions of its Fig. 8 (513 and 533 K,
// 1 bar) to about 1 %; later papers use 1.02e5 for fresh catalyst. It only scales the catalyst mass.
export const SURFACE = 4.4e4;
// Overall equilibrium constants (bar², -, bar²): Gurau et al., Int. J. Hydrogen Energy 45 (2020) 31745, Table 1. K_D = K_R/K_W.
export const Keq = (T) => { const KR = Math.exp(24.39 - 7060 / T), KW = Math.exp(-4.67 + 4773 / T); return { KR, KW, KD: KR / KW }; };

// rate function at a fixed temperature: p = [CH3OH, H2O, H2, CO2, CO] in bar -> [rR, rW, rD]
export function rateAt(T) {
  const vh = (dS, dH) => Math.exp(dS / R - (dH * 1e3) / (R * T)), ar = (k, E) => k * Math.exp((-E * 1e3) / (R * T)), K = Keq(T);
  const kM1 = vh(-41.8, -20), kO1 = vh(-44.5, -20), kF1 = vh(179.2, 100), kM2 = vh(30, -20), kO2 = vh(30, -20);
  const kH1 = vh(-100.8, -50), kH2 = vh(-46.2, -50); // tabulated in bar^-0.5, so these are K_H^(1/2)
  const a = ar(7.4e14, 102.8) * kM1 * C1 * C1a * SURFACE, b = ar(5.9e13, 87.6) * kO1 * C1 * C1 * SURFACE, c = ar(3.8e20, 170) * kM2 * C1 * C1a * SURFACE;
  return ([pM, pW, pH, pC, pO]) => {
    const h = Math.sqrt(Math.max(pH, 1e-6)), m = pM / h, w = pW / h;
    const d1 = 1 + kM1 * m + kF1 * pC * h + kO1 * w, d2 = 1 + kM2 * m + kO2 * w;
    return [
      (a * (m - (pH ** 3 * pC) / (K.KR * Math.max(pW, 1e-6) * h))) / (d1 * (1 + kH1 * h)),
      (b * ((pO * pW) / h - (pH * pC) / (K.KW * h))) / (d1 * d1),
      (c * (m - (pH ** 2 * pO) / (K.KD * h))) / (d2 * (1 + kH2 * h)),
    ];
  };
}
// Isothermal, isobaric plug flow with S mol steam per mol CH3OH. WF = catalyst mass / methanol feed, kg s/mol.
// Bogacki-Shampine 3(2) with step control; returns moles per mole of CH3OH fed.
export function plugFlow(T, P, S, WF, tol = 1e-6) {
  const rate = rateAt(T), moles = (x) => [Math.max(0, 1 - x[0] - x[2]), Math.max(0, S - x[0] - x[1]), Math.max(0, 3 * x[0] + x[1] + 2 * x[2]), Math.max(0, x[0] + x[1]), Math.max(0, x[2] - x[1])];
  const f = (x) => { const n = moles(x), t = n[0] + n[1] + n[2] + n[3] + n[4]; return rate(n.map((v) => (v / t) * P)); };
  const add = (x, h, ...ks) => x.map((v, j) => v + h * ks.reduce((s, [c, k]) => s + c * k[j], 0));
  let x = [0, 0, 0], w = 0, h = WF * 1e-6, k1 = f(x);
  for (let it = 0; it < 200000 && w < WF; it++) {
    h = Math.min(h, WF - w);
    const k2 = f(add(x, h, [1 / 2, k1])), k3 = f(add(x, h, [3 / 4, k2])), xn = add(x, h, [2 / 9, k1], [1 / 3, k2], [4 / 9, k3]), k4 = f(xn);
    const err = Math.max(...x.map((_, j) => Math.abs(h * (-5 / 72 * k1[j] + k2[j] / 12 + k3[j] / 9 - k4[j] / 8)))) / tol;
    if (err <= 1) { w += h; x = xn; k1 = k4; if (WF - w < 1e-12 * WF) break; }
    h *= Math.min(4, Math.max(0.2, 0.85 * Math.pow(Math.max(err, 1e-6), -1 / 3)));
  }
  const n = moles(x);
  return { n: { MeOH: n[0], H2O: n[1], H2: n[2], CO2: n[3], CO: n[4] }, X: x[0] + x[2] };
}
