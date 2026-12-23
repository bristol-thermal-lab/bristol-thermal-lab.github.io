// LH2 cold-cascade model for a hydrogen-electric superconducting powertrain.
// JavaScript port of tools/lh2_cryo_cascade.py (same equations, same defaults).
// Thermal Management & Clean Energy Lab, University of Bristol.

const MU0 = 4e-7 * Math.PI, L0 = 2.45e-8, LHV = 119.96e6, T_AMB = 300;

export const DEFAULT = {
  P_rated: 2.0e6, load: 1.0,
  rpm: 1000, pole_pairs: 20,
  n_coils: 48, turns: 4, n_par: 27, L_turn: 0.90,
  I_peak_rated: 1308.15, w_tape: 4e-3, d_sc: 1.0e-6, B_peak: 0.8,
  T_ref_coil: 40.0, P_ac_ref: 3500.0,
  eta_motor_other: 0.997,
  rotor_eddy: 5.0, joints: 12.0,
  r_tt: 0.12, L_tt: 0.15, tau_allow: 150e6, support_frac: 0.3,
  A_cryostat: 2.0, mli_layers: 30,
  L_cable: 20.0, q_cable: 1.0, n_link: 10, B_link: 0.1,
  V_dc: 800.0, hts_lead_W_per_kA: 2.0,
  T_he_supply: 33.0, dT_he: 10.0, dp_he: 0.3e5, eta_circ: 0.5, dT_wall: 2.0,
  pinch: 5.0,
  inv_loss_300K: 0.010, inv_cond_share: 0.6, rds_exp: 1.4, rds_floor: 0.12, T_inv_min: 80.0,
  eta_fc: 0.50,
  eta_cc: 0.20, makeup: 'cryocooler',
  ortho_para: false,
};

// ---------------------------------------------------------------- property tables
let P = null;
export function setProps(p) { P = p; }
function interp(xs, ys, x) {
  if (x <= xs[0]) return ys[0];
  const n = xs.length;
  if (x >= xs[n - 1]) return ys[n - 1] + (ys[n - 1] - ys[n - 2]) / (xs[n - 1] - xs[n - 2]) * (x - xs[n - 1]);
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
  return ys[lo] + (ys[hi] - ys[lo]) * (x - xs[lo]) / (xs[hi] - xs[lo]);
}
// enthalpy of para-H2 above saturated liquid at 2 bar, J/kg
export function hH2(T) { return T <= P.T_sat ? P.h_latent : interp(P.h2_T, P.h2_h, T); }
export function tFromH(dh) {
  if (dh <= P.h_latent) return { T: P.T_sat, x: Math.max(0, dh / P.h_latent) };
  return { T: interp(P.h2_h, P.h2_T, dh), x: null };
}
const opExtra = (T) => interp(P.h2_T, P.op_extra, T);
const heCp = (T) => interp(P.he_T, P.he_cp, T);
const heRho = (T) => interp(P.he_T, P.he_rho, T);
const ti64IntK = (Tc) => interp(P.ti64_intk_T, P.ti64_intk, Tc);

// ---------------------------------------------------------------- REBCO (Faraday Factory fit, arXiv:2411.18124)
const IC00 = 6098.7, B000 = 0.5769, BIRR00 = 200, TC0 = 85, ALPHA = 0.48175, BETA = 1.4, GAMMA = 1.45, Q = 2.0, D_FIT = 2.4e-6;
export function icTape(T, B, d_sc = 1e-6) {
  if (T >= TC0) return 0;
  const t = 1 - T / TC0, ic0 = IC00 * Math.pow(t, GAMMA), b0 = B000 * t, birr = BIRR00 * Math.pow(t, BETA);
  if (B >= birr) return 0;
  return ic0 * Math.pow(1 + B / b0, -ALPHA) * Math.pow(1 - B / birr, Q) * d_sc / D_FIT;
}
export function norrisStrip(I, Ic) {           // J per cycle per metre
  const F = Math.min(I / Ic, 0.999);
  return MU0 * Ic * Ic / Math.PI * ((1 - F) * Math.log(1 - F) + (1 + F) * Math.log(1 + F) - F * F);
}
export function brandtStrip(Bm, Ic, w) {       // J per cycle per metre
  const a = w / 2, Bc = MU0 * Ic / (Math.PI * w), x = Bm / Bc;
  const g = x < 300 ? (2 / x) * Math.log(Math.cosh(x)) - Math.tanh(x) : 1 - 2 * Math.log(2) / x;
  return 4 * Math.PI * a * a * Bc * (Bm / MU0) * g;
}
export function mliFlux(Th, Tc, N = 30, Nbar = 20, eps = 0.043, Ptorr = 1e-6) {
  const Cr = 5.39e-10, Cs = 8.95e-8, Cg = 1.46e-4;
  return Cr * eps * (Math.pow(Th, 4.67) - Math.pow(Tc, 4.67)) / N
    + Cs * Math.pow(Nbar, 2.63) * (Th - Tc) * (Th + Tc) / (2 * (N + 1))
    + Cg * Ptorr * (Math.pow(Th, 0.52) - Math.pow(Tc, 0.52)) / N;
}

export function calibrateBperp(p) {
  const f = p.rpm / 60 * p.pole_pairs, L = p.n_coils * p.turns * p.L_turn * p.n_par;
  const Ic = icTape(p.T_ref_coil, p.B_peak, p.d_sc), It = p.I_peak_rated / p.n_par, qtr = norrisStrip(It, Ic);
  let lo = 1e-4, hi = 2;
  for (let i = 0; i < 80; i++) {
    const mid = Math.sqrt(lo * hi), Pw = f * L * (qtr + brandtStrip(mid, Ic, p.w_tape));
    if (Pw < p.P_ac_ref) lo = mid; else hi = mid;
  }
  return Math.sqrt(lo * hi);
}

export function solve(over = {}) {
  const p = Object.assign({}, DEFAULT, over);
  if (p.B_perp == null) p.B_perp = calibrateBperp(p);
  const load = p.load, P_shaft = p.P_rated * load, f = p.rpm / 60 * p.pole_pairs;
  const L_tape = p.n_coils * p.turns * p.L_turn * p.n_par;
  const T_coil = p.T_he_supply + p.dT_he / 2 + p.dT_wall;

  const Ic = icTape(T_coil, p.B_peak, p.d_sc), It = p.I_peak_rated * load / p.n_par;
  const P_tr = It > 0 && Ic > 0 ? f * L_tape * norrisStrip(It, Ic) : 0;
  const P_mag = Ic > 0 ? f * L_tape * brandtStrip(p.B_perp, Ic, p.w_tape) : 0;
  const torque = p.P_rated / (p.rpm * 2 * Math.PI / 60);
  const A_tt = torque / (p.r_tt * p.tau_allow);
  const Q_tt = (1 + p.support_frac) * A_tt / p.L_tt * ti64IntK(T_coil);
  const Q_rad = p.A_cryostat * mliFlux(T_AMB, T_coil, p.mli_layers);
  const Q_cable = p.L_cable * p.q_cable;
  const Ic_link = icTape(T_coil, p.B_link, p.d_sc), I_ph = p.I_peak_rated * load;
  const P_link_ac = I_ph > 0 && Ic_link > 0 ? 3 * p.n_link * f * p.L_cable * norrisStrip(I_ph / p.n_link, Ic_link) : 0;

  let P_aux = 0, T_inv = p.T_inv_min, r = {};
  for (let it = 0; it < 40; it++) {
    const P_motor_in = P_shaft / p.eta_motor_other + P_tr + P_mag + P_link_ac + p.joints;
    const P_inv300 = p.inv_loss_300K * p.P_rated;
    const invLoss = (Ti) => P_inv300 * ((1 - p.inv_cond_share) * load + p.inv_cond_share * Math.max(p.rds_floor, Math.pow(Ti / 300, p.rds_exp)) * load * load);
    const P_inv_loss = invLoss(T_inv);
    const P_dc = P_motor_in + P_inv_loss, P_fc = P_dc + P_aux;
    const m_h2 = P_fc / (p.eta_fc * LHV), I_dc = P_fc / p.V_dc;
    const Q_lead_hts = 3 * (I_ph / Math.SQRT2) / 1e3 * p.hts_lead_W_per_kA;

    const Q1nc = P_tr + P_mag + p.rotor_eddy + p.joints + Q_tt + Q_rad + Q_cable + P_link_ac + Q_lead_hts;
    const T_ret = p.T_he_supply + p.dT_he, Tm = p.T_he_supply + p.dT_he / 2;
    const cp = heCp(Tm), rho = heRho(Tm);
    let m_he = Q1nc / (cp * p.dT_he), W_circ = 0;
    for (let k = 0; k < 5; k++) { W_circ = m_he * p.dp_he / (rho * p.eta_circ); m_he = (Q1nc + W_circ) / (cp * p.dT_he); }
    const Q1 = Q1nc + W_circ;

    const cap1 = m_h2 * hH2(T_ret - p.pinch);
    const supplyOk = p.T_he_supply >= P.T_sat + p.pinch;
    const def1 = supplyOk ? Math.max(0, Q1 - cap1) : Q1;
    const dh1 = m_h2 > 0 ? Math.min(Q1, supplyOk ? cap1 : 0) / m_h2 : 0;
    const s1 = tFromH(dh1);

    const Q2at = (Ti) => invLoss(Ti) + 2 * I_dc * Math.sqrt(L0 * (T_AMB * T_AMB - Ti * Ti));
    const cap2 = (Ti) => m_h2 * Math.max(0, hH2(Ti - p.pinch) - dh1 + (p.ortho_para ? opExtra(Ti - p.pinch) : 0));
    let Ti = p.T_inv_min;
    if (cap2(Ti) < Q2at(Ti)) {
      let lo = p.T_inv_min, hi = 400;
      for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (cap2(mid) < Q2at(mid)) lo = mid; else hi = mid; }
      Ti = (lo + hi) / 2;
    }
    const Q2 = Q2at(Ti), Q_lead_cu = 2 * I_dc * Math.sqrt(L0 * (T_AMB * T_AMB - Ti * Ti));
    let dh2 = dh1 + Q2 / m_h2;
    if (p.ortho_para) dh2 -= Math.min(opExtra(Ti - p.pinch), Q2 / m_h2);
    const s2 = tFromH(dh2);

    let W_cc = 0, m_extra = 0;
    if (def1 > 0) {
      const Tc = p.T_he_supply;
      if (p.makeup === 'cryocooler') W_cc = def1 / (p.eta_cc * Tc / (T_AMB - Tc));
      else m_extra = def1 / hH2(T_ret - p.pinch);
    }
    const P_aux_new = W_cc + W_circ / 0.9;
    const Q3 = s2.T < T_AMB ? m_h2 * (hH2(T_AMB) - dh2) : 0;
    r = {
      p, P_shaft, P_fc, P_dc, m_h2, m_h2_kgph: m_h2 * 3600, m_extra_kgph: m_extra * 3600,
      f, T_coil, Ic, It, Ic_margin: It > 0 ? Ic / It : Infinity, B_perp: p.B_perp,
      P_ac_tr: P_tr, P_ac_mag: P_mag, Q_tt, Q_rad, Q_cable, P_link_ac, Q_lead_hts, Q_lead_cu,
      rotor_eddy: p.rotor_eddy, joints: p.joints, W_circ, m_he,
      Q1, cap1, def1, T1: s1.T, x1: s1.x, T_ret, dh1,
      P_inv_loss: invLoss(Ti), T_inv: Ti, Q2, T2: s2.T, x2: s2.x, dh2,
      W_cc, P_aux: P_aux_new, Q3, Q_fc_heat: P_fc * (1 / p.eta_fc - 1),
      eta_chain: P_shaft / ((m_h2 + m_extra) * LHV),
    };
    if (Math.abs(P_aux_new - P_aux) < 1e-3 && Math.abs(Ti - T_inv) < 1e-3) break;
    P_aux = P_aux_new; T_inv = Ti;
  }
  return r;
}

export const MISSION = [
  { name: 'Taxi out', min: 10, load: 0.08 },
  { name: 'Take-off', min: 3, load: 1.0 },
  { name: 'Climb', min: 20, load: 0.85 },
  { name: 'Cruise', min: 60, load: 0.60 },
  { name: 'Descent', min: 20, load: 0.15 },
  { name: 'Approach', min: 7, load: 0.35 },
  { name: 'Taxi in', min: 8, load: 0.08 },
];
export function runMission(over = {}) {
  return MISSION.map((s) => {
    const r = solve(Object.assign({}, over, { load: s.load }));
    const h = s.min / 60;
    return { ...s, r, H2_kg: (r.m_h2_kgph + r.m_extra_kgph) * h, extra_kg: r.m_extra_kgph * h, cc_kWh: r.W_cc / 1e3 * h };
  });
}
