// Heat pipe operating limits, a line-for-line port of tools/heat_pipe_limits.py (same equations, same defaults).
// Water properties come from a 2 °C table generated with CoolProp (IAPWS-95) and are interpolated linearly.
// All quantities in SI inside the model; the inputs od, L are in mm and d_s in µm for convenience.

export const LIMITS = ["capillary", "boiling", "sonic", "entrainment", "viscous"];
const G = 9.81;

export function makeModel(DATA) {
  const T0 = DATA.T[0], dT = DATA.T[1] - DATA.T[0], n = DATA.T.length;
  const KEYS = ["P", "rho_l", "rho_v", "mu_l", "mu_v", "k_l", "sigma", "h_fg"];

  function props(Tc) {
    const x = Math.min(Math.max((Tc - T0) / dT, 0), n - 1.000001);
    const i = Math.floor(x), f = x - i, p = { T: Tc + 273.15 };
    for (const k of KEYS) p[k] = DATA[k][i] * (1 - f) + DATA[k][i + 1] * f;
    return p;
  }

  // catalogue-style geometry: wall 0.30 / wick 0.45 mm up to 6 mm OD, 0.35 / 0.55 mm above;
  // evaporator and condenser each a quarter of the length, at most 60 mm
  function geometry(s) {
    const thin = s.od <= 6;
    const ro = s.od / 2e3, ri = ro - (thin ? 0.3e-3 : 0.35e-3), rv = ri - (thin ? 0.45e-3 : 0.55e-3);
    const L = s.L / 1e3, Le = Math.min(0.25 * s.L, 60) / 1e3, Lc = Le;
    return {
      ro, ri, rv, L, Le, Lc,
      La: L - Le - Lc,
      Leff: L - Le - Lc + 0.5 * (Le + Lc),
      Av: Math.PI * rv * rv,
      Aw: Math.PI * (ri * ri - rv * rv),
      tilt: s.tilt,
    };
  }

  function wick(s) {
    const ds = s.ds * 1e-6, e = s.eps;
    return {
      ds, eps: e,
      rc: 0.21 * ds,
      K: (ds * ds * e ** 3) / (150 * (1 - e) ** 2),
      rn: s.rn ?? 2.54e-7,
      keff(kl, ks = 390) {
        return (kl * (2 * kl + ks - 2 * (1 - e) * (kl - ks))) / (2 * kl + ks + (1 - e) * (kl - ks));
      },
    };
  }

  function capillary(g, w, p) {
    const dPcap = (2 * p.sigma) / w.rc;
    const dPg = p.rho_l * G * g.L * Math.sin((g.tilt * Math.PI) / 180);
    const dPavail = dPcap - dPg;
    if (dPavail <= 0) return { q: 0, Re: 0, Ma: 0, dPcap, dPg, dPavail };
    const Fl = p.mu_l / (w.K * g.Aw * p.rho_l * p.h_fg);
    const Fv = (8 * p.mu_v) / (Math.PI * g.rv ** 4 * p.rho_v * p.h_fg);
    const Re = (q) => (2 * q) / (Math.PI * g.rv * p.mu_v * p.h_fg);
    let q = dPavail / ((Fl + Fv) * g.Leff);
    if (Re(q) > 2300) {
      for (let k = 0; k < 200; k++) {
        const fRe = 0.079 * Re(q) ** 0.75;
        const qn = dPavail / ((Fl + Fv * Math.max(1, fRe / 16)) * g.Leff);
        if (Math.abs(qn - q) < 1e-6 * q) break;
        q = 0.5 * (q + qn);
      }
    }
    const u = q / (p.rho_v * g.Av * p.h_fg);
    return { q, Re: Re(q), Ma: u / Math.sqrt((1.33 * p.P) / p.rho_v), dPcap, dPg, dPavail, Fl, Fv };
  }

  function evaluate(s, Tc = s.T) {
    const g = geometry(s), w = wick(s), p = props(Tc);
    const cap = capillary(g, w, p);
    const ke = w.keff(p.k_l);
    const r = {
      T: Tc,
      capillary: cap.q,
      boiling: ((2 * Math.PI * g.Le * ke * p.T) / (p.h_fg * p.rho_v * Math.log(g.ri / g.rv))) * ((2 * p.sigma) / w.rn - (2 * p.sigma) / w.rc),
      sonic: 0.474 * g.Av * p.h_fg * Math.sqrt(p.rho_v * p.P),
      entrainment: g.Av * p.h_fg * Math.sqrt((p.sigma * p.rho_v) / (2 * w.rc)),
      viscous: (g.Av * g.rv * g.rv * p.h_fg * p.rho_v * p.P) / (16 * p.mu_v * g.Leff),
      Re: cap.Re, Ma: cap.Ma, cap, g, w, p,
    };
    r.qmax = Math.min(...LIMITS.map((k) => r[k]));
    r.gov = LIMITS.find((k) => r[k] === r.qmax);
    return r;
  }

  return { props, geometry, wick, evaluate, Trange: [T0, DATA.T[n - 1]] };
}
