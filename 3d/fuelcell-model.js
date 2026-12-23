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
//   p_O2 at the catalyst = channel value x (1 - i/i_lim); i_lim from the channel boundary layer (Sherwood) and
//          Bruggeman-corrected diffusion through the GDL, solved in 2-D over half a channel pitch so that O2 also
//          spreads sideways to under the ribs (o2Gdl2D), in series with an effective resistance of the H3PO4 film
//   R_mem  PBI/H3PO4 membrane, Arrhenius conductivity
//   eta_p  proton transport through the cathode CL (linear transmission line, uniform interfacial resistance):
//          eta_p = 2 b ln(sinh ν / ν), ν² = R_p (i + i_X) / b, which tends to i R_p / 3 when ν is small;
//          exact derivative of the transmission-line DC resistance, so steady state and impedance agree
// Heat, per segment, by layer as in the energy source terms of Shams & Ghasabehi (2025), Table 3.2:
//   cathode CL: reversible heat (E_th - E_rev) i less the anode share, ORR overpotential heat, proton Joule
//               heat in the CL (eta_p i) and the heat of the crossover H2 burning at the cathode
//   anode CL:   HOR overpotential heat and the anode share of the reversible (Peltier) heat, T S_a i / 2F
//   membrane:   proton Joule heat;  GDLs: electronic Joule heat;  plate/GDL interfaces: contact Joule heat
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
  i0ref: 1.749e-5, // cathode exchange current density at 160 °C and p_O2 = 0.21 atm, A/cm² (geometric)
  EaORR: 72400, // J/mol, ORR on Pt in H3PO4
  alphaC: 0.754, // cathode transfer coefficient (Tafel slope ~114 mV/dec at 160 °C)
  iX: 0.004, // H2 crossover current, A/cm²
  i0a: 0.25, // anode exchange current density, A/cm²
  sigRef: 0.0908, // membrane conductivity at 160 °C in dry gas (RH → 0), S/cm (refitted with the humidity term, see CALIBRATION)
  EaSig: 20000, // J/mol
  kRH: 1, // weight of the humidity term in the membrane conductivity: 1 = Ma et al. data as correlated by Jiao & Li (2010), 0 = none
  Lmem: 60e-6, // m
  Rel: 0.0314, // electronic and contact resistance, ohm cm²
  Lgdl: 300e-6, // m
  epsGdl: 0.6,
  Rfilm: 130.5, // s/m, O2 transport resistance of the H3PO4 film in the cathode CL at 160 °C
  EaFilm: 24700, // J/mol, activation energy of the film O2 permeability D·c: diffusion 5.9 kcal/mol in 98 % H3PO4
  //              (Scharifker et al. 1987) with the solubility taken as temperature-independent (Klinedinst et al. 1974, ~96 wt%)
  // thermal
  hCool: 3000, // W/(m² K), referred to the active area, each side
  Ccool: 4.0, // coolant heat-capacity rate per cell, W/K (e.g. ~1.8 g/s of heat-transfer oil)
  // dynamics (impedance only)
  CdlC: 0.0109, nC: 0.9, // cathode double layer, F/cm² (Vang et al. 2015 fit: 109 F/m²) and CPE exponent (assumed)
  CdlA: 0.0109, nA: 0.9, // anode double layer, taken equal to the cathode (assumed)
  hCh: 1.0e-3, // cathode channel depth, m (Vang et al. 2015: 1 mm deep, 1.2 mm wide, 1.2 mm lands)
  tauFilm: 1e-4, // diffusion time constant of the H3PO4 film over the cathode catalyst, s (assumed)
  sigCl: 0.04, // effective proton conductivity of the acid-filled cathode CL at 160 °C, S/cm (assumed; R_p = L_cl/σ ≈ 0.05 Ω cm²)
  SrevA: 0, // anode share of the reaction entropy, J/(mol K): 0 = all reversible heat at the cathode (Burheim et al. 2011);
  //           Kjelstrup et al. (2013) report 67 J/(mol K) for the hydrogen electrode in a low-temperature cell
  sigGdl: 1250, // through-plane electronic conductivity of the GDLs, S/m (carbon paper, ~80 mΩ cm)
  thetaCO: 0, // fraction of anode Pt sites blocked by CO (fault studies); HOR needs two free sites, i0a ∝ (1 − θ)²
  RCO: 0.059, // anode resistance added by CO on a reformate feed, ohm cm²: loss = i RCO [1/(1 − θ)² − 1]. The form follows
  //              Dhar et al. (1987), Eq. 3; the size is fitted to the 1 % CO curve of Huang et al. (2024) at 160 °C, 0.1–0.6 A/cm².
  //              Applied to the reformate anode only (thetaCO fault studies keep the plain site-blocking term)
  anode: null, // dry anode feed mole fractions, e.g. methanol reformate { H2, CO2, CO, H2O, CH4, MeOH }; null = pure H2 at p.
  //              With a feed given, p_H2 falls along the channel as H2 is used (CO and the rest pass through), and θ_CO
  //              follows the local CO/H2 ratio and anode temperature (thetaCODhar), overriding thetaCO.
  Lplate: 1.5e-3, kPlate: 20, cPlate: 1.71e6, // m, W/(m K), J/(m³ K)
  kGdl: 0.5, cGdl: 3.6e5,
  Lcl: 20e-6, kCl: 0.27, cCl: 0.9e6,
  kMem: 0.35, cMem: 2.4e6,
  RcTh: 2e-4, // m² K/W thermal contact resistance plate/GDL at the ribs
  fRib: 0.5, // rib (land) fraction of the active area
  pitch: 2.4e-3, // channel + rib pitch, m (1.2 mm channels and 1.2 mm lands [Vang et al. 2015])
  gdlAniso: 5, // GDL in-plane / through-plane thermal conductivity ratio ("several times higher", Shams & Ghasabehi 2026, §10.3.2; assumed 5)
  spread: true, // resolve heat spreading in the GDL from under the channels to the ribs (2-D, see spreadingGdl)
  spreadO2: true, // resolve O2 spreading in the GDL from under the channels to under the ribs (2-D, see o2Gdl2D)
  gdlDAniso: 1.5, // GDL in-plane / through-plane effective diffusivity ratio (assumed)
  ribStrain: 0, // compressive strain of the GDL under the ribs (0 = uncompressed, as calibrated); lowers the O2 diffusivity there
  // flow field: null = channels and ribs; "foam" = a rib-free metal foam between plate and GDL (both sides)
  flow: null,
  hFoam: 0.55e-3, // m, foam thickness after compression (Cho et al. 2026: 1.6 mm Ni foam pressed to 0.55 mm)
  epsFoam: 0.911, // porosity at that thickness, foamAt (Cho et al.: 0.877 by X-ray, 0.914 from the density)
  ksFoam: 80, // W/(m K), nickel near 160 °C; the foam conducts (1 − ε) k_s / 3
  KFoam: 1.09e-9, // m², permeability at that thickness, foamAt
  Sh: 5.39, // Sherwood number for laminar channel flow, uniform wall flux (Shams & Ghasabehi 2026, §6.5.2)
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

// ------------------------------------------------------------------ in-plane spreading in the GDL (heat and O2)
// Heat leaves the catalyst layer over the whole area but enters the plate only through the ribs, and oxygen enters
// the GDL only under the channels but is consumed over the whole area, so both must spread sideways in the GDL.
// One 2-D finite-volume solver serves both: half a channel pitch (channel centre to rib centre, symmetric sides),
// anisotropic conductivity (or diffusivity), a Robin condition on the open part of the top face (the rib contact for
// heat, the channel boundary layer for O2) and no flux on the rest. With a uniform flux from the CL side it returns
// the total resistance R_2D = mean CL-side potential / flux; with a Robin sink on the CL side (o.gBot) it returns
// R_2D = 1 / mean flux for a unit potential at the open face, minus the sink resistance.
// Grid: 32m × 8m cells; m = 4 is used (GCI below 0.5 %, see the page).
// Optional: o.fTP and o.fIP multiply kTP and kIP under the ribs (x > o.xRib), for a compressed GDL; o.flux replaces the
// uniform unit flux at the CL face by a given profile (one value per column).
export function solve2D(o, m = 4) {
  const { L, kTP, kIP, P2, xOpen0, xOpen1, gOpen } = o; // open part of the top face: xOpen0 ≤ x ≤ xOpen1, conductance gOpen per area
  const nx = 32 * m, ny = 8 * m, dx = P2 / nx, dy = L / ny, N = nx * ny;
  const rib = (i) => o.xRib !== undefined && (i + 0.5) * dx > o.xRib;
  const kT = Float64Array.from({ length: nx }, (_, i) => kTP * (rib(i) ? o.fTP : 1));
  const kI = Float64Array.from({ length: nx }, (_, i) => kIP * (rib(i) ? o.fIP : 1));
  const gx = Float64Array.from({ length: nx }, (_, i) => (i < nx - 1 ? (((2 * kI[i] * kI[i + 1]) / (kI[i] + kI[i + 1])) * dy) / dx : 0)); // to column i + 1
  const gy = kT.map((k) => (k * dx) / dy);
  const gTop = new Float64Array(nx), gB = new Float64Array(nx);
  for (let i = 0; i < nx; i++) {
    const a = i * dx, ov = Math.max(0, Math.min(a + dx, xOpen1) - Math.max(a, xOpen0)) / dx;
    gTop[i] = (ov * dx) / (dy / (2 * kT[i]) + 1 / gOpen);
    if (o.gBot) gB[i] = dx / (dy / (2 * kT[i]) + 1 / o.gBot);
  }
  const diag = new Float64Array(N);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) diag[j * nx + i] = (i > 0 ? gx[i - 1] : 0) + gx[i] + (j > 0 ? gy[i] : 0) + (j < ny - 1 ? gy[i] : 0) + (j === ny - 1 ? gTop[i] : 0) + (j === 0 ? gB[i] : 0);
  const Av = (x, y) => { for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; let v = diag[k] * x[k]; if (i > 0) v -= gx[i - 1] * x[k - 1]; if (i < nx - 1) v -= gx[i] * x[k + 1]; if (j > 0) v -= gy[i] * x[k - nx]; if (j < ny - 1) v -= gy[i] * x[k + nx]; y[k] = v; } };
  const b = new Float64Array(N);
  if (o.gBot) for (let i = 0; i < nx; i++) b[(ny - 1) * nx + i] = gTop[i]; // unit potential behind the open face
  else for (let i = 0; i < nx; i++) b[i] = o.flux ? dx * o.flux[i] : dx; // flux into the CL-side faces, unit by default
  const x = new Float64Array(N), r = Float64Array.from(b), z = new Float64Array(N), p = new Float64Array(N), Ap = new Float64Array(N);
  for (let k = 0; k < N; k++) { z[k] = r[k] / diag[k]; p[k] = z[k]; }
  let rz = 0, bn = 0; for (let k = 0; k < N; k++) { rz += r[k] * z[k]; bn += b[k] * b[k]; }
  bn = Math.sqrt(bn);
  for (let it = 0; it < 20000; it++) { // Jacobi-preconditioned conjugate gradients
    Av(p, Ap); let pAp = 0; for (let k = 0; k < N; k++) pAp += p[k] * Ap[k];
    const al = rz / pAp; let rn = 0;
    for (let k = 0; k < N; k++) { x[k] += al * p[k]; r[k] -= al * Ap[k]; rn += r[k] * r[k]; }
    if (Math.sqrt(rn) < 1e-12 * bn) break;
    let rz2 = 0; for (let k = 0; k < N; k++) { z[k] = r[k] / diag[k]; rz2 += r[k] * z[k]; }
    const be = rz2 / rz; rz = rz2; for (let k = 0; k < N; k++) p[k] = z[k] + be * p[k];
  }
  const xc = Array.from({ length: nx }, (_, i) => (i + 0.5) * dx);
  if (o.gBot) { // local flux into the CL face, per area
    const fl = Array.from({ length: nx }, (_, i) => (gB[i] * x[i]) / dx), Nm = fl.reduce((a, v) => a + v, 0) / nx;
    return { R2D: 1 / Nm - 1 / o.gBot, nx, ny, xc, prof: fl.map((v) => v / Nm) };
  }
  const bot = Array.from({ length: nx }, (_, i) => x[i] + ((o.flux ? o.flux[i] : 1) * dy) / (2 * kT[i])); // CL-face potential
  return { R2D: bot.reduce((a, v) => a + v, 0) / nx, nx, ny, xc, prof: bot };
}
const spCache = new Map();
const cached = (key, f) => { if (spCache.has(key)) return spCache.get(key); if (spCache.size > 300) spCache.clear(); const v = f(); spCache.set(key, v); return v; };
// heat: open face = ribs (contact resistance R_c), K m²/W per active area; R_sp = R_2D − L/k_tp − R_c/f_rib
export function spreadingGdl(P, m = 4) {
  const kTP = P.kGdl, L = P.Lgdl, Rc = P.RcTh, fRib = P.fRib, P2 = P.pitch / 2;
  return cached(["h", kTP, P.gdlAniso, L, Rc, fRib, P.pitch, m].join(), () => {
    const r = solve2D({ L, kTP, kIP: kTP * P.gdlAniso, P2, xOpen0: (1 - fRib) * P2, xOpen1: P2, gOpen: 1 / Rc }, m);
    return { R2D: r.R2D, Rsp: Math.max(0, r.R2D - L / kTP - Rc / fRib), nx: r.nx, ny: r.ny };
  });
}
// O2: open face = channel (boundary layer h_m = Sh D / D_h), GDL effective diffusivity ε^1.5 D through-plane and
// gdlDAniso times that in-plane. All conductances scale with the binary diffusivity D, so the solve is done once for
// D = 1 and scaled: R(T) = R̂ / D(T). Returns s/m per active area for D = 1 m²/s: the 2-D channel+GDL resistance (uniform
// consumption, and with the acid-film resistance as a Robin sink), and its 1-D counterpart.
// Rib-free foam: the whole GDL face is open. The gas between the plate and the GDL is taken as a uniform stream that loses
// O2 through one face, for which the resistance from the mean to the wall is H / (3 D_eff), D_eff = ε^1.5 D (dispersion
// by the ligaments, which would lower it, is left out). Heat crosses the full contact and then the foam.
const isFoam = (P) => P.flow === "foam";
const rFoamGas = (P) => P.hFoam / (3 * Math.pow(P.epsFoam, 1.5)); // for D = 1
const rFoamHeat = (P) => (3 * P.hFoam) / ((1 - P.epsFoam) * P.ksFoam);
// thermal resistance between GDL and plate, K m²/W per active area
export const rContact = (P) => (isFoam(P) ? P.RcTh + rFoamHeat(P) : P.RcTh / P.fRib);
function o2Domain(P) {
  const P2 = P.pitch / 2, w = (1 - P.fRib) * P.pitch, Dh = (2 * w * P.hCh) / (w + P.hCh), kTP = Math.pow(P.epsGdl, 1.5);
  return { L: P.Lgdl, kTP, kIP: kTP * P.gdlDAniso, P2, xOpen0: 0, xOpen1: (1 - P.fRib) * P2, gOpen: P.Sh / Dh, ...ribFactors(P) };
}
// GDL squeezed under the ribs by the strain s with an incompressible solid: porosity (ε − s)/(1 − s), Bruggeman
// diffusivity, thickness L(1 − s). The solver keeps the thickness L, so the thinner layer enters as a through-plane
// factor f/(1 − s) and an in-plane factor f (1 − s), which conserves both resistances.
function ribFactors(P) {
  const s = P.ribStrain;
  if (!(s > 0)) return {};
  const f = Math.pow((P.epsGdl - s) / (1 - s) / P.epsGdl, 1.5);
  return { xRib: ((1 - P.fRib) * P.pitch) / 2, fTP: f / (1 - s), fIP: f * (1 - s) };
}
export function o2Gdl2D(P, m = 4) {
  if (isFoam(P)) { const R = P.Lgdl / Math.pow(P.epsGdl, 1.5) + rFoamGas(P); return { R2D: R, R2Dlim: R, R1D: R }; }
  return cached(["o", P.p, P.Lgdl, P.epsGdl, P.gdlDAniso, P.fRib, P.pitch, P.hCh, P.Sh, P.Rfilm, P.EaFilm, P.ribStrain, m].join(), () => {
    const w = (1 - P.fRib) * P.pitch, Dh = (2 * w * P.hCh) / (w + P.hCh), kTP = Math.pow(P.epsGdl, 1.5), base = o2Domain(P);
    const Dref = dO2(443.15, P.p); // the acid-film sink is put in D = 1 units at 170 °C; its weak T dependence is ignored
    const uni = solve2D(base, m), lim = solve2D({ ...base, gBot: 1 / (rFilm(P, 443.15) * Dref) }, m);
    const R1D = P.Lgdl / kTP + Dh / P.Sh / (1 - P.fRib);
    // profiles across the half pitch (x from the channel centre): O2 drop at the CL face for uniform consumption
    // (s/m at D = 1) and the local O2 flux at the limiting current relative to its mean
    return { R2D: uni.R2D, R2Dlim: lim.R2D, R1D, nx: uni.nx, ny: uni.ny, xc: uni.xc, drop: uni.prof, fluxLim: lim.prof, xOpen: base.xOpen1 };
  });
}
const rSpread = (P) => (P.spread && !isFoam(P) ? spreadingGdl(P).Rsp : 0);
// influence matrix of the same 2-D problem: G[k][j] = CL-face potential in column k for a unit flux through column j
// alone (per area). Any flux profile follows by superposition, so the local current can be solved with full coupling.
function influence(key, dom, m) {
  return cached(["G", key, m].join(), () => {
    const nx = 32 * m, cols = [];
    for (let j = 0; j < nx; j++) { const flux = new Float64Array(nx); flux[j] = 1; cols.push(solve2D({ ...dom, flux }, m).prof); }
    return { nx, G: Array.from({ length: nx }, (_, k) => Float64Array.from({ length: nx }, (_, j) => cols[j][k])) };
  });
}

// 1.6 mm nickel foam pressed to a thickness H (m): porosity and permeability between the three states that Wu et al. took
// from X-ray CT with flow simulation (1.5, 1.0 and 0.5 mm), linear in ε and log-linear in K
export function foamAt(H) {
  const t = [[0.5, 0.908, 0.996e-9], [1.0, 0.942, 2.45e-9], [1.5, 0.955, 4.22e-9]], h = H * 1e3, k = h < 1 ? 0 : 1, x = (h - t[k][0]) / 0.5;
  return { hFoam: H, epsFoam: t[k][1] + x * (t[k + 1][1] - t[k][1]), KFoam: t[k][2] * Math.pow(t[k + 1][2] / t[k][2], x) };
}

// Cathode pressure drop, Pa, at the mean of the inlet and outlet flow of air. Square cell of side √A. Channels run
// straight across, or fold into `passes` passes (each pass uses 1/passes of the channels, so the length and the velocity
// both rise by that factor). Laminar friction in rectangular ducts (Shah and London polynomial); Darcy flow in the foam.
// Entrance, bends, manifolds and inertia are left out.
export function pressureDrop(params, i, passes = 1) {
  const P = { ...DEFAULTS, ...params }, A = P.area * 1e-4, W = Math.sqrt(A), T = P.Tin + 273.15, mu = 1.81e-5 * Math.pow(T / 293, 0.7);
  const nIn = ((i + P.iX) * P.area * P.lamAir) / (4 * F * 0.21 * (1 - P.xH2Oin)), nOut = nIn + ((i + P.iX) * P.area) / (4 * F); // O2 out, 2 H2O in
  const Q = (((nIn + nOut) / 2) * RG * T) / (P.p * 101325); // m³/s
  let dp, u, L;
  if (isFoam(P)) { L = W; u = Q / (W * P.hFoam); dp = (mu * u * L) / P.KFoam; } else {
    const w = (1 - P.fRib) * P.pitch, a = Math.min(w, P.hCh) / Math.max(w, P.hCh), Dh = (2 * w * P.hCh) / (w + P.hCh);
    const fRe = 24 * (1 - 1.3553 * a + 1.9467 * a ** 2 - 1.7012 * a ** 3 + 0.9564 * a ** 4 - 0.2537 * a ** 5);
    L = W * passes; u = (Q * passes) / (W * (1 - P.fRib) * P.hCh); dp = (2 * fRe * mu * u * L) / Dh ** 2;
  }
  return { dp, u, L, Q, pump: (1e3 * dp * Q) / P.area }; // pump: ideal flow work, mW/cm²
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
  const Rcont = rContact(P) + rSpread(P); // per active area: rib contact plus in-plane spreading in the GDL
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
  for (const name of ["gdlA", "clA", "mem", "clC", "gdlC"]) {
    if (!q[name]) continue;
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
// with dt and Told: one implicit step of C dT/dt = Q − G T + boundary terms, a0 C (T − Told)/dt on the left
// (backward Euler: a0 = 1 and Told the last state; variable-step BDF2: a0 and Told built from two states)
function solveSteady(mesh, Q, Tc, dt = 0, Told = null, a0 = 1) {
  const { n, G, gL, gR, C } = mesh;
  const a = new Float64Array(n), b = new Float64Array(n), c = new Float64Array(n), d = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    const gl = j === 0 ? gL : G[j - 1];
    const gr = j === n - 1 ? gR : G[j];
    a[j] = j === 0 ? 0 : -G[j - 1];
    c[j] = j === n - 1 ? 0 : -G[j];
    b[j] = gl + gr + (dt ? (a0 * C[j]) / dt : 0);
    d[j] = Q[j] + (j === 0 ? gL * Tc : 0) + (j === n - 1 ? gR * Tc : 0) + (dt ? ((a0 * C[j]) / dt) * Told[j] : 0);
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
// water vapour pressure over liquid water, atm (Antoine, 99–374 °C)
export const pSat = (T) => Math.pow(10, 8.14019 - 1810.94 / (244.485 + T - 273.15)) / 760;
// humidity factor of the PBI/H3PO4 conductivity, B = 1 + c(T)·RH, fitted by Jiao & Li (2010) to the data of Ma et al. (2004);
// RH is the water partial pressure over the saturation pressure at the membrane temperature (a fraction)
function rhFactor(P, T, pH2O) {
  const c = T <= 413.15 ? 0.01704 * T - 4.767 : T <= 453.15 ? 0.1432 * T - 56.89 : 0.7 * T - 309.2;
  return 1 + P.kRH * Math.max(0, c) * (pH2O / pSat(T));
}
const sigma = (P, T, pH2O = 0) => P.sigRef * Math.exp((-P.EaSig / RG) * (1 / T - 1 / 433.15)) * rhFactor(P, T, pH2O); // S/cm
// O2 resistance of the acid film over the Pt, s/m: permeability D·c rises with temperature
export const rFilm = (P, T) => P.Rfilm * Math.exp((P.EaFilm / RG) * (1 / T - 1 / 433.15));
const rProt = (P, T) => (P.Lcl * 100) / (P.sigCl * Math.exp((-P.EaSig / RG) * (1 / T - 1 / 433.15))); // cathode CL, ohm cm²
const rGdlEl = (P) => (P.Lgdl / P.sigGdl) * 1e4; // electronic resistance of one GDL, ohm cm²
function lnSinhc(v) { // ln(sinh v / v)
  if (v < 1e-3) return (v * v) / 6;
  if (v > 20) return v - Math.log(2 * v);
  return Math.log(Math.sinh(v) / v);
}
// proton-transport loss in the cathode CL, V (b: Tafel slope in V per e-fold)
function etaP(b, Rp, i, iX) {
  if (Rp <= 0) return 0;
  return 2 * b * (lnSinhc(Math.sqrt((Rp * (i + iX)) / b)) - lnSinhc(Math.sqrt((Rp * iX) / b)));
}
const dO2 = (T, p) => (2.2e-5 * Math.pow(T / 293.2, 1.75)) / p; // m²/s, O2-N2 binary
// O2 transport resistance from the channel bulk to the GDL surface, s/m per active area: laminar fully developed
// flow, h_m = Sh D / D_h (Shams & Ghasabehi 2026, §6.5.2), over the channel opening (1 − f_rib) of the area
export function rChannel(P, T) {
  if (isFoam(P)) return rFoamGas(P) / dO2(T, P.p);
  if (!P.Sh) return 0;
  const w = (1 - P.fRib) * P.pitch, Dh = (2 * w * P.hCh) / (w + P.hCh);
  return Dh / (P.Sh * dO2(T, P.p)) / (1 - P.fRib);
}
const rGdlO2 = (P, T) => P.Lgdl / (Math.pow(P.epsGdl, 1.5) * dO2(T, P.p));
// channel boundary layer plus GDL, s/m: 2-D with O2 spreading from under the channels to under the ribs, or 1-D
const rGas = (P, T, lim) => (P.spreadO2 && P.Sh ? (lim ? o2Gdl2D(P).R2Dlim : o2Gdl2D(P).R2D) / dO2(T, P.p) : rChannel(P, T) + rGdlO2(P, T));
// At the limiting current the O2 at the Pt is zero everywhere, so the film acts as a uniform linear sink and the
// consumption shifts towards the channel: the 2-D solve with that Robin sink (R2Dlim) is exact there.
function iLim(P, T, pO2) {
  const c = (pO2 * 101325) / (RG * T); // mol/m³
  return (4 * F * c) / (rGas(P, T, true) + rFilm(P, T)) / 1e4; // A/cm²
}

// CO coverage of the anode Pt in hot H3PO4: Temkin isotherm of Dhar et al. (1987, J. Electrochem. Soc. 134, 3021, Eq. 15) at
// 130-190 °C in 100 wt% H3PO4, also used by Nalbant et al. (2018, IJHE 43, 5939, Eq. 35), T in K: θ = 19.9 exp(−7.69e-3 T) + 0.085 ln(x_CO/x_H2)
export function thetaCODhar(T, ratio) {
  if (!(ratio > 0)) return 0;
  return Math.min(0.99, Math.max(0, 19.9 * Math.exp(-7.69e-3 * T) + 0.085 * Math.log(ratio)));
}

// anode overpotential (V). Reformate feed (co = true): Butler–Volmer HOR on the CO-free surface plus a CO resistance, so the loss
// grows in proportion to current as measured. Otherwise (fault studies) CO only blocks sites and lowers the exchange current.
function etaAnode(P, i, T, h, theta, co) {
  const i0 = P.i0a * h * (co ? 1 : (1 - theta) ** 2); // first order in H2 (Tafel–Volmer)
  return ((RG * T) / F) * Math.asinh(i / (2 * i0)) + (co ? i * P.RCO * (1 / (1 - theta) ** 2 - 1) : 0);
}

// local voltage for current density i at local state s (temperatures and partial pressures)
function localV(P, i, s) {
  const iL = iLim(P, s.Tgc, s.pO2);
  if (i >= iL) return -10;
  const pO2cl = s.pO2 * (1 - i / iL);
  const i0 = P.i0ref * Math.exp((-P.EaORR / RG) * (1 / s.Tcc - 1 / 433.15)) * (pO2cl / 0.21);
  const etaC = ((RG * s.Tcc) / (P.alphaC * F)) * Math.log((i + P.iX) / i0);
  const thetaCO = s.thetaCO ?? P.thetaCO;
  const etaA = etaAnode(P, i, s.Tca, (s.pH2 ?? P.p) / P.p, thetaCO, s.thetaCO !== undefined);
  const Rm = (P.Lmem * 100) / sigma(P, s.Tm, s.pH2O); // ohm cm²
  const Rp = rProt(P, s.Tcc), etaPc = etaP((RG * s.Tcc) / (P.alphaC * F), Rp, i, P.iX);
  const E = eRev(s.Tcc, s.pH2, s.pO2, s.pH2O);
  const rg = rGas(P, s.Tgc, true), fGas = rg / (rg + rFilm(P, s.Tgc)); // gas-phase share of the O2 resistance
  return { V: E - etaC - etaPc - etaA - i * (Rm + P.Rel), E, etaC, etaP: etaPc, Rp, etaA, Rm, iL, pO2cl, fGas, thetaCO };
}

// ------------------------------------------------------------------ local current under the channel and under the rib
// One along-channel segment of a converged solve(), resolved across half a channel pitch. The current density i(x)
// shares one cell voltage and follows the local O2 and temperature, which in turn depend on i(x):
//   c(x) = c_channel − ∫ G_O2(x, x') i(x') / 4F dx'      T(x) = T_segment + (θ − mean θ),  θ = ∫ G_heat(x, x') q(x')/2 dx'
// G_O2 and G_heat are influence matrices of the 2-D GDL problem solved by solve2D; the heat q leaves equally through the
// two GDLs. The acid film adds R_film i/4F at each x. Newton iteration in i(x) and V with ∫ i = segment current; the
// temperature profile is updated between Newton sweeps.
export function ribChannel(res, j, opts = {}) {
  const { P } = res, g = res.seg[j], m = opts.m ?? 2, T0 = res.thermal[j].T;
  const Tgc = mean(T0, res.mesh.idx.gdlC), D = dO2(Tgc, P.p);
  const o = influence(["o", P.Lgdl, P.epsGdl, P.gdlDAniso, P.fRib, P.pitch, P.hCh, P.Sh, P.ribStrain].join(), o2Domain(P), m);
  const P2 = P.pitch / 2, nx = o.nx, xc = Array.from({ length: nx }, (_, k) => ((k + 0.5) * P2) / nx);
  const h = opts.heat === false ? null : influence(["h", P.kGdl, P.gdlAniso, P.Lgdl, P.RcTh, P.fRib, P.pitch].join(),
    { L: P.Lgdl, kTP: P.kGdl, kIP: P.kGdl * P.gdlAniso, P2, xOpen0: (1 - P.fRib) * P2, xOpen1: P2, gOpen: 1 / P.RcTh }, m);
  const c0 = (g.pO2 * 101325) / (RG * Tgc), kF = 1e4 / (4 * F); // mol/m³; A/cm² → mol/(m² s) of O2
  const dT = new Float64Array(nx);
  // local voltage at current i and O2 concentration c at the GDL/CL interface
  const Vloc = (i, c, dt) => {
    const Tc = g.Tcc + dt, Ta = g.Tca + dt, Tm = g.Tm + dt, bC = (RG * Tc) / (P.alphaC * F);
    const pcl = ((c - rFilm(P, Tgc + dt) * i * kF) * RG * Tgc) / 101325;
    if (!(pcl > 0)) return NaN;
    const i0 = P.i0ref * Math.exp((-P.EaORR / RG) * (1 / Tc - 1 / 433.15)) * (pcl / 0.21), th = g.thetaCO ?? 0;
    return eRev(Tc, g.pH2, g.pO2, g.pH2O) - bC * Math.log((i + P.iX) / i0) - etaP(bC, rProt(P, Tc), i, P.iX)
      - etaAnode(P, i, Ta, g.pH2 / P.p, th, !!P.anode) - i * ((P.Lmem * 100) / sigma(P, Tm, g.pH2O) + P.Rel);
  };
  const face = (i, k) => { let s = 0; const r = o.G[k]; for (let q = 0; q < nx; q++) s += r[q] * i[q]; return c0 - (s * kF) / D; };
  // start from the distribution at the limiting current, which is feasible at any lower current
  const lim = o2Gdl2D(P, m).fluxLim;
  let i = Float64Array.from(lim, (v) => v * g.i), V = g.V, it = 0, err = 1;
  for (; it < 60; it++) {
    const A = [], b = [];
    for (let k = 0; k < nx; k++) {
      const c = face(i, k), v = Vloc(i[k], c, dT[k]), di = 1e-6 * g.i, dc = 1e-6 * c0;
      const vi = (Vloc(i[k] + di, c, dT[k]) - Vloc(i[k] - di, c, dT[k])) / (2 * di), vc = (Vloc(i[k], c + dc, dT[k]) - Vloc(i[k], c - dc, dT[k])) / (2 * dc);
      const row = new Float64Array(nx + 1);
      for (let q = 0; q < nx; q++) row[q] = (-vc * o.G[k][q] * kF) / D;
      row[k] += vi; row[nx] = -1; A.push(row); b.push(V - v);
    }
    const last = new Float64Array(nx + 1).fill(1 / nx); last[nx] = 0; A.push(last); b.push(g.i - i.reduce((a, v) => a + v, 0) / nx);
    const dx = solveReal(A, b);
    let s = 1, nw;
    for (;;) { // shorten the step until every O2 concentration at the Pt stays positive
      nw = i.map((v, k) => v + s * dx[k]);
      if (s < 1e-6 || nw.every((v, k) => v > 0 && Number.isFinite(Vloc(v, face(nw, k), dT[k])))) break;
      s /= 2;
    }
    i = nw; V += s * dx[nx];
    err = Math.max(...dx.slice(0, nx).map(Math.abs)) / g.i;
    let dTc = 0;
    if (h) { // heat released locally, (E_th − V_electrode losses) i with the crossover heat uniform: only deviations matter
      const q = i.map((v) => ((E_TH - V) * v * 1e4) / 2), th = h.G.map((r) => r.reduce((a, w, n) => a + w * q[n], 0)), tm = th.reduce((a, v) => a + v, 0) / nx;
      th.forEach((v, k) => { dTc = Math.max(dTc, Math.abs(v - tm - dT[k])); dT[k] = v - tm; });
    }
    if (s === 1 && err < 1e-9 && dTc < 1e-7) break;
  }
  const c = xc.map((_, k) => face(i, k)), pcl = c.map((v, k) => ((v - rFilm(P, Tgc + dT[k]) * i[k] * kF) * RG * Tgc) / 101325);
  const nCh = Math.round(nx * (1 - P.fRib)), av = (f, a, b) => { let s = 0; for (let k = a; k < b; k++) s += f[k]; return s / (b - a); };
  return { xc, i: Array.from(i), dT: Array.from(dT), xO2: c.map((v) => v / c0), pcl, V, its: it + 1, err, nx, iSeg: g.i, xOpen: (1 - P.fRib) * P2,
    iCh: av(i, 0, nCh), iRib: av(i, nCh, nx), ratio: i[nx - 1] / i[0] };
}
function solveReal(A, b) { // Gaussian elimination with partial pivoting (in place)
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < n; r++) { const f = A[r][c] / A[c][c]; if (!f) continue; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
  }
  for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < n; k++) s -= A[r][k] * b[k]; b[r] = s / A[r][r]; }
  return b;
}

// ------------------------------------------------------------------ phosphoric acid lost by evaporation
// Upper bound: both exhaust streams leave saturated with H3PO4 vapour at the hottest cathode-CL temperature.
// Vapour pressure: Arrhenius through 160 and 190 °C, set by the loss rates of 3.6 and 19 µg m⁻² s⁻¹ at 0.2 A/cm² and
// λ = 1.2/2.0 in Seselj et al. (2025) (printed there as mg; their own vapour pressure of 3.7 µbar at 190 °C gives µg).
const M_PA = 98.0; // g/mol
const exhaust = (i, lamH2, lamAir) => { const o2 = (lamAir * i * 1e4) / (4 * F); return o2 / 0.21 + (i * 1e4) / (4 * F) + ((lamH2 - 1) * i * 1e4) / (2 * F); }; // mol/(m² s), dry feeds
const PV160 = 3.6e-6 / (M_PA * exhaust(0.2, 1.2, 2)), PV190 = 19e-6 / (M_PA * exhaust(0.2, 1.2, 2)); // atm
const BPV = Math.log(PV190 / PV160) / (1 / 433.15 - 1 / 463.15); // K
export const pvAcid = (T) => PV160 * Math.exp(BPV * (1 / 433.15 - 1 / T)); // atm
export function acidLoss(res) { // saturated upper bound, µg/(m² s)
  const { P } = res;
  return (1e6 * M_PA * exhaust(res.iMean, P.lamH2, P.lamAir) * pvAcid(res.TccMax + 273.15)) / P.p;
}

// ------------------------------------------------------------------ ageing over thousands of hours
// Three measured mechanisms, each a function of time t (h), feed the cell model or its voltage:
//  1. Platinum growth, d^n = d0^n + A t. The sizes of Oono (thesis; J. Power Sources 210 (2012) 366) at 150 °C,
//     3.8 to 4.1 nm in 1029 h and 4.6 to 7.9 nm in 17,860 h, follow n = 2-3 (classical ripening, the default). n = 11 stands
//     for Pt on graphitised carbon in hot H3PO4 (m = n + 1 = 11-13, Bett et al., in Stonehart & Hochmuth, NASA survey, 1981),
//     whose 21 kcal/mol = 88 kJ/mol is used for both. A is set by 4.6 to 7.9 nm. i0 falls with the area, as d0/d.
//  2. Acid loss: `ACID_FIELD` times the saturated-exhaust loss, from an inventory m0. The membrane conductivity falls as
//     (m/m0)^0.7, set by the resistance rise of a cell of Søndergaard et al. (2018); at about half the inventory their cells
//     turned to rapid decay, which is taken as the end of life (KNEE). Oono's cells with plain, uncross-linked PBI turned at
//     14,000, 5000 and 1000 h at 150, 170 and 190 °C, when this rate gives 0.16-0.28 of 19 mg/cm² lost: about a quarter.
//  3. Losses that no mechanism here resolves (acid leaving the catalyst layer, carbon corrosion): a constant rate `rest`, V/h,
//     fitted for each n to the loss of the same cell from 1000 to 14,000 h, before its membrane failed.
// Start-stops add a fixed loss per cycle. MEA "aged" = the cell of Oono et al.; "best" = the slowest decay reported
// (Pingitore et al., 0.69 µV/h over 17,500 h at 160 °C), with its whole loss put on platinum.
export const ACID_FIELD = 0.185, KNEE = 0.5;
export const AGE = { d0: 4.6, d1: 7.9, t1: 17860, T1: 425.2, Ea: 88000, sigExp: 0.7, aged: { f: { 11: 1, 3: 1 }, rest: { 11: 1.64e-6, 3: 1.01e-6 } }, best: { f: { 11: 0.0205, 3: 0.1527 }, rest: { 11: 0, 3: 0 } } };
export function ptSize(t, T, n, f) { // nm, T in K (cathode catalyst layer)
  const r = f * Math.exp((-AGE.Ea / RG) * (1 / T - 1 / AGE.T1));
  return Math.pow(Math.pow(AGE.d0, n) + (r * (Math.pow(AGE.d1, n) - Math.pow(AGE.d0, n)) * t) / AGE.t1, 1 / n);
}
// voltage of the aged cell. o: { mea, n, m0 (mg/cm²), cyc (per 1000 h), dVc (V per cycle), opts }
export function ageing(params, i, times, o = {}) {
  const P = { ...DEFAULTS, ...params }, mea = AGE[o.mea || "aged"], n = o.n || 3, opts = o.opts || { ny: 20, nx: 4, iters: 8 };
  const r0 = solve(P, i, opts); if (!(r0.V > 0)) return null;
  const loss = ACID_FIELD * acidLoss(r0), m0 = (o.m0 || 36) * 1e7, tKnee = ((1 - KNEE) * m0) / loss / 3600; // µg/m², h
  const T = r0.TccMean + 273.15;
  const at = (t) => {
    const d = ptSize(t, T, n, mea.f[n]), a = 1 - (loss * 3600 * t) / m0;
    const pt = solve({ ...P, i0ref: (P.i0ref * AGE.d0) / d }, i, opts).V;
    const all = a >= KNEE - 1e-9 ? solve({ ...P, i0ref: (P.i0ref * AGE.d0) / d, sigRef: P.sigRef * Math.pow(a, AGE.sigExp) }, i, opts).V : NaN;
    const rest = mea.rest[n] * t, cyc = ((o.cyc || 0) * (o.dVc || 0) * t) / 1000;
    return { t, d, acid: a, dPt: r0.V - pt, dAcid: pt - all, dRest: rest, dCyc: cyc, V: all - rest - cyc };
  };
  return { V0: r0.V, loss, tKnee, T, pts: times.map(at) };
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

// quasi-static electrochemistry along the channel for given segment temperatures st and mean current
function electro(P, st, iMean, feedI, ny) {
  const Aseg = (P.area / ny) * 1e-4; // m²
  const Itot = feedI * P.area; // A, sets the reactant feed (mol/s per cell) with the stoichiometry
  const nO2in = (P.lamAir * Itot) / (4 * F);
  const nN2 = (nO2in * 0.79) / 0.21;
  const nH2Oin = ((nO2in + nN2) * P.xH2Oin) / (1 - P.xH2Oin);
  // anode: reformate feed (P.anode) at the hydrogen stoichiometry; CO and the other species pass through unchanged
  const an = P.anode, nH2a0 = (P.lamH2 * Itot) / (2 * F);
  const nOthA = an ? (nH2a0 * (1 - an.H2)) / an.H2 : 0, rCOin = an ? (an.CO || 0) / an.H2 : 0;
  const nCOa = rCOin * nH2a0;
  // march along the channel for a trial voltage; returns the mean current
  const march = (V, keep) => {
    let nO2 = nO2in, nH2O = nH2Oin, nH2 = nH2a0, sum = 0;
    const seg = keep ? [] : null;
    for (let j = 0; j < ny; j++) {
      const s0 = st[j];
      const state = (o2, w, h = nH2) => {
        const tot = o2 + nN2 + w;
        const st = { ...s0, pO2: (P.p * o2) / tot, pH2O: (P.p * w) / tot, pH2: P.p };
        if (an) {
          h = Math.max(h, 1e-12);
          st.pH2 = (P.p * h) / (h + nOthA);
          st.thetaCO = thetaCODhar(s0.Tca, nCOa / h);
        }
        return st;
      };
      // midpoint composition: predictor from the segment inlet, corrector at the midpoint
      let i = localI(P, V, state(nO2, nH2O));
      for (let k = 0; k < 2; k++) {
        const dn = (i * 1e4 * Aseg) / F;
        i = localI(P, V, state(Math.max(nO2 - dn / 8, 1e-12), nH2O + dn / 4, nH2 - dn / 4));
      }
      const dn = (i * 1e4 * Aseg) / F;
      if (keep) {
        const s = state(Math.max(nO2 - dn / 8, 1e-12), nH2O + dn / 4, nH2 - dn / 4);
        seg.push({ i, ...localV(P, i, s), pO2: s.pO2, pH2O: s.pH2O, pH2: s.pH2, Tcc: s.Tcc, Tca: s.Tca, Tm: s.Tm });
      }
      nO2 = Math.max(nO2 - dn / 4, 1e-12);
      nH2 = Math.max(nH2 - dn / 2, 1e-12);
      nH2O += dn / 2;
      sum += i;
    }
    return { mean: sum / ny, seg, nO2out: nO2, nH2out: nH2 };
  };
  // outer: find V so the mean current matches (monotone in V)
  const g = (v) => march(v, false).mean - iMean;
  const g0 = g(0.0);
  // above the limiting current at the present temperatures (e.g. a cold first guess, since the film resistance falls
  // as the cell warms): march at V = 0 so the temperatures can update, and flag it
  const V = g0 < 0 ? 0 : illinois(g, 0.0, 1.3, g0, g(1.3), 1e-9 * Math.max(iMean, 1e-3));
  const m = march(V, true);
  return { V, seg: m.seg, nO2out: m.nO2out, nO2in, nH2in: nH2a0, nH2out: m.nH2out, unreachable: g0 < 0 };
}
// heat by layer (W/m²) for one segment
function segHeat(P, g) {
  const parts = heatParts(P, g, g.i * 1e4);
  const q = {
    clC: parts.revC + parts.orr + parts.protCl + parts.xover,
    clA: parts.revA + parts.hor,
    mem: parts.mem,
    gdlA: parts.gdl / 2, gdlC: parts.gdl / 2,
    contactA: parts.contact / 2, contactC: parts.contact / 2,
  };
  const qTot = q.clC + q.clA + q.mem + q.gdlA + q.gdlC + q.contactA + q.contactC; // W/m²
  return { q, qTot, parts };
}
const segTemps = (mesh, T) => ({ Tcc: mean(T, mesh.idx.clC), Tca: mean(T, mesh.idx.clA), Tm: mean(T, mesh.idx.mem), Tgc: mean(T, mesh.idx.gdlC) });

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
  const feedI = opts.feedI ?? iMean; // opts.feedI fixes the feed at another current (impedance DC check)

  let res = null;
  for (let it = 0; it < iters; it++) {
    const m = electro(P, st, iMean, feedI, ny);
    const V = m.V;
    // thermal solve per segment with the coolant warming along the channel
    let Qup = 0, dTmax = 0;
    const thermal = [];
    for (let j = 0; j < ny; j++) {
      const { q, qTot, parts } = segHeat(P, m.seg[j]);
      const Tc = Tin + (Qup + 0.5 * qTot * Aseg) / P.Ccool;
      Qup += qTot * Aseg;
      const T = solveSteady(mesh, sourceVector(mesh, q), Tc);
      const t = segTemps(mesh, T);
      dTmax = Math.max(dTmax, Math.abs(t.Tcc - st[j].Tcc));
      st[j] = t;
      thermal.push({ T, Tc, q, qTot, parts });
    }
    res = { V: m.unreachable ? NaN : V, seg: m.seg, thermal, mesh, P, nO2out: m.nO2out, nO2in: m.nO2in, nH2in: m.nH2in, nH2out: m.nH2out, Qtot: Qup };
    if (dTmax < 1e-5 && it > 0 && !m.unreachable) break;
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
    P, V, iMean: iM, feedI: opts.feedI ?? iM, power: V * iM,
    effLHV: V / E_TH,
    heat: res.Qtot / (P.area * 1e-4) / 1e4, // W/cm²
    loss: {
      E: avg((g) => g.E),
      act: avg((g) => g.etaC + g.etaA),
      prot: avg((g) => g.etaP),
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

// heat by mechanism (W/m²) for one segment; i in A/m²
function heatParts(P, g, i) {
  const qRevTot = (E_TH - g.E) * i; // reversible heat plus the Nernst term
  const revA = (g.Tca * P.SrevA * i) / (2 * F);
  const Rg = Math.min(rGdlEl(P), P.Rel / 2);
  return {
    revA, revC: qRevTot - revA, orr: g.etaC * i, protCl: g.etaP * i, xover: E_TH * P.iX * 1e4,
    hor: g.etaA * i, mem: i * i * (g.Rm * 1e-4), gdl: 2 * i * i * (Rg * 1e-4), contact: i * i * ((P.Rel - 2 * Rg) * 1e-4),
  };
}

// ------------------------------------------------------------------ load-step transient
// The cell runs steadily at i0; at t = 0 the current steps to i1 and the air and hydrogen flows follow at the same
// stoichiometry (opts.feedI fixes them instead). Electrochemistry, double layers and channel gas are taken as
// quasi-static (time constants of ms up to ~0.1 s); the through-plane network of every segment is marched in time
// with variable-step BDF2 (backward Euler for the first step), the heat sources and coolant temperatures linearly
// extrapolated from the last two steps, and the coolant quasi-static, as in the impedance.
// Time steps grow geometrically from dt0 by the factor `grow` up to tEnd.
// Returns { t[], V[], TclMax[] (hottest cathode CL, °C), TclMean[], Tcool[] (outlet, °C), heat[] (W/cm²), steady0, steady1 }.
export function stepResponse(params, i0, i1, opts = {}) {
  const P = { ...DEFAULTS, ...params };
  const ny = opts.ny ?? 40, nx = opts.nx ?? 8, tEnd = opts.tEnd ?? 120, dt0 = opts.dt0 ?? 1e-4, grow = opts.grow ?? 1.1;
  const r0 = solve(P, i0, { ny, nx, iters: 12 });
  const mesh = r0.mesh, Tin = P.Tin + 273.15, Aseg = (P.area / ny) * 1e-4, feedI = opts.feedI ?? i1, n = mesh.n;
  let T = r0.thermal.map((th) => Float64Array.from(th.T));
  let Tc = r0.thermal.map((th) => th.Tc);
  // every record holds the state at one instant; the first is the old steady state just before the step (t = 0⁻)
  const out = { t: [], V: [], TclMax: [], TclMean: [], Tcool: [], heat: [] };
  const record = (tt, Tn, V, TcoolOut, heat) => {
    let mx = -Infinity, sm = 0;
    for (const Tj of Tn) { const v = mean(Tj, mesh.idx.clC); mx = Math.max(mx, v); sm += v; }
    out.t.push(tt); out.V.push(V); out.Tcool.push(TcoolOut); out.heat.push(heat);
    out.TclMax.push(mx - 273.15); out.TclMean.push(sm / ny - 273.15);
  };
  record(0, T, r0.V, r0.TcoolOut, r0.heat);
  const heatOf = (m) => m.seg.reduce((a, g) => a + segHeat(P, g).qTot, 0) / ny / 1e4;
  let QupLast = (r0.TcoolOut - P.Tin) * P.Ccool;
  let t = 0, dt = dt0, dtPrev = 0, Tprev = null, Qprev = null;
  while (t < tEnd - 1e-12) {
    dt = Math.min(dt, tEnd - t);
    const st = T.map((Tj) => segTemps(mesh, Tj));
    const m = electro(P, st, i1, feedI, ny);
    record(t, T, m.V, P.Tin + QupLast / P.Ccool, heatOf(m)); // t = 0⁺ on the first pass
    const Tn = [], TcN = [], Qnow = [];
    const w = dtPrev ? dt / dtPrev : 0, a0 = w ? (1 + 2 * w) / (1 + w) : 1;
    // the new node temperatures are linear in the local coolant temperature: T = Ta + Tc Tb, with Tb the response
    // to a unit coolant temperature (same for every segment), so the quasi-static coolant is solved implicitly
    const Tb = solveSteady(mesh, new Float64Array(n), 1, dt, new Float64Array(n), a0);
    const bTb = (mesh.gL * (Tb[0] - 1) + mesh.gR * (Tb[n - 1] - 1)) * Aseg; // heat to the coolant per kelvin of Tc
    let Qup = 0;
    for (let j = 0; j < ny; j++) {
      const { q } = segHeat(P, m.seg[j]);
      const Qj = sourceVector(mesh, q);
      Qnow.push(Qj);
      let Qx = Qj, hist = T[j];
      if (w) { // BDF2: extrapolate the heat sources to the new time level, combine the two past states
        Qx = Qj.map((v, k) => v + w * (v - Qprev[j][k]));
        hist = T[j].map((v, k) => ((1 + w) * v - ((w * w) / (1 + w)) * Tprev[j][k]) / a0);
      }
      const Ta = solveSteady(mesh, Qx, 0, dt, hist, a0);
      const aTa = (mesh.gL * Ta[0] + mesh.gR * Ta[n - 1]) * Aseg;
      // coolant at the segment midpoint: Tc = Tin + (Qup + (aTa + bTb Tc)/2) / Ccool
      const Tcj = (Tin + (Qup + 0.5 * aTa) / P.Ccool) / (1 - (0.5 * bTb) / P.Ccool);
      Tn.push(Ta.map((v, k) => v + Tcj * Tb[k]));
      TcN.push(Tcj);
      Qup += aTa + bTb * Tcj;
    }
    Tprev = T; Qprev = Qnow; dtPrev = dt;
    T = Tn; Tc = TcN; t += dt; QupLast = Qup;
    dt *= grow;
  }
  const mEnd = electro(P, T.map((Tj) => segTemps(mesh, Tj)), i1, feedI, ny);
  record(t, T, mEnd.V, P.Tin + QupLast / P.Ccool, heatOf(mEnd));
  out.steady0 = r0;
  out.steady1 = opts.noFinal ? null : solve(P, i1, { ny, nx, iters: 12, feedI: opts.feedI });
  return out;
}

// voltage loss breakdown after Cimenti & Stumper (Jankovic & Stumper 2023, ch. 9): every loss of every segment,
// averaged with the local current as weight. The reference is the Nernst voltage with the inlet gas at the local
// CL temperature; the cathode overpotential is split exactly into kinetics at inlet O2, H2 crossover, O2 depletion
// along the channel, and the drops across the gas path (channel, GDL, under-rib spreading: R_P) and the acid film (R_NP).
export function vlb(res) {
  const P = res.P, pin = P.p * 0.21 * (1 - P.xH2Oin), win = P.p * P.xH2Oin;
  const acc = { Eref: 0, thermoO2: 0, thermoW: 0, kin: 0, xover: 0, chan: 0, gas: 0, film: 0, prot: 0, hor: 0, mem: 0, other: 0 };
  let w = 0;
  for (const g of res.seg) {
    const bC = (RG * g.Tcc) / (P.alphaC * F);
    const i0in = P.i0ref * Math.exp((-P.EaORR / RG) * (1 / g.Tcc - 1 / 433.15)) * (pin / 0.21);
    const Eref = eRev(g.Tcc, P.p, pin, win), pGas = g.pO2 * (1 - (g.i / g.iL) * g.fGas);
    const nO2 = ((RG * g.Tcc) / (4 * F)) * Math.log(pin / g.pO2); // Nernst: O2 used up along the channel
    const v = { Eref, thermoO2: nO2, thermoW: Eref - g.E - nO2, kin: bC * Math.log(g.i / i0in), xover: bC * Math.log((g.i + P.iX) / g.i), chan: bC * Math.log(pin / g.pO2),
      gas: bC * Math.log(g.pO2 / pGas), film: bC * Math.log(pGas / g.pO2cl), prot: g.etaP, hor: g.etaA, mem: g.i * g.Rm, other: g.i * P.Rel };
    for (const k in acc) acc[k] += g.i * v[k];
    w += g.i;
  }
  for (const k in acc) acc[k] /= w;
  const sum = acc.thermoO2 + acc.thermoW + acc.kin + acc.xover + acc.chan + acc.gas + acc.film + acc.prot + acc.hor + acc.mem + acc.other;
  return { ...acc, V: res.V, check: acc.Eref - sum - res.V };
}

// polarisation curve (cheaper settings)
export function polarisation(params, list, opts = { ny: 20, nx: 4, iters: 4 }) {
  return list.map((i) => {
    const r = solve(params, i, opts);
    return { i, V: r.V, E: r.loss.E, act: r.loss.act, ohm: r.loss.ohm, prot: r.loss.prot, Tmax: r.Tmax, vlb: vlb(r) };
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
    if (name === "gdlA") out.push({ name: "Plate/GDL contact", R: rContact(P) }, { name: "GDL spreading to the ribs", R: rSpread(P) });
    out.push({ name: label[name], R: lp[name].L / lp[name].k, C: lp[name].L * lp[name].c, layer: name });
    if (name === "gdlC") out.push({ name: "GDL spreading to the ribs", R: rSpread(P) }, { name: "GDL/plate contact", R: rContact(P) });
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

// ------------------------------------------------------------------ small-signal impedance
// Linearises the converged steady state of solve() and returns Z(f) = -dV/dī (ohm cm²) at fixed feed flows
// and coolant inlet. Couplings: double layers (CPE) at both electrodes, O2 diffusion through GDL and acid film
// (finite-length Warburg), O2 depletion along the channel with gas hold-up (well-mixed segments), and the
// through-plane thermal network (G + jωC) with quasi-static coolant warming. The heat sources respond
// quasi-statically to the current and to the local O2 and H2O mole fractions; their small direct dependence on
// temperature is neglected (it changes the thermal term by under 1 %, see stepResponse).
// opts: { thermal: true, channel: true, tlm: true (cathode CL as a transmission line) }
const cx = (re, im = 0) => ({ re, im });
const cadd = (a, b) => cx(a.re + b.re, a.im + b.im);
const csub = (a, b) => cx(a.re - b.re, a.im - b.im);
const cmul = (a, b) => cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const cdiv = (a, b) => { const d = b.re * b.re + b.im * b.im; return cx((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
const csc = (a, k) => cx(a.re * k, a.im * k);
const cpow = (w, n) => { const m = Math.pow(w, n), ph = (n * Math.PI) / 2; return cx(m * Math.cos(ph), m * Math.sin(ph)); }; // (jω)^n
function csqrt(a) { const r = Math.hypot(a.re, a.im), re = Math.sqrt((r + a.re) / 2), im = Math.sign(a.im || 1) * Math.sqrt(Math.max(0, (r - a.re) / 2)); return cx(re, im); }
function ctanh(a) { // tanh for complex argument, stable for large real part
  if (a.re > 20) return cx(1, 0);
  const e2 = Math.exp(2 * a.re), c = Math.cos(2 * a.im), s = Math.sin(2 * a.im);
  const d = e2 + 1 / e2 + 2 * c;
  return cx((e2 - 1 / e2) / d, (2 * s) / d);
}
// finite-length (transmissive) Warburg shape, 1 at ω = 0
function warburg(w, tau) {
  if (w * tau < 1e-8) return cx(1, 0);
  const z = csqrt(cx(0, w * tau));
  return cdiv(ctanh(z), z);
}
// cathode catalyst layer as a transmission line (de Levie; Eikerling & Kornyshev 1999): interfacial impedance Zi
// (ohm cm², whole layer) distributed along a proton resistance Rp, electron conduction ideal
function tlm(Zi, Rp) {
  if (Rp <= 0) return Zi;
  const s = csqrt(cdiv(cx(Rp), Zi));
  if (Math.hypot(s.re, s.im) < 1e-3) return cadd(Zi, cx(Rp / 3));
  return cmul(Zi, cdiv(s, ctanh(s)));
}
// complex Thomas solve of (G + jωC) x = rhs for two right-hand sides; returns [x1, x2]
function thermalAC(mesh, w, rhs1, rhs2) {
  const { n, G, gL, gR, C } = mesh;
  const br = new Float64Array(n), bi = new Float64Array(n);
  const d = [[new Float64Array(n), new Float64Array(n)], [new Float64Array(n), new Float64Array(n)]];
  for (let j = 0; j < n; j++) {
    br[j] = (j === 0 ? gL : G[j - 1]) + (j === n - 1 ? gR : G[j]);
    bi[j] = w * C[j];
    d[0][0][j] = rhs1[j]; d[1][0][j] = rhs2[j];
  }
  for (let j = 1; j < n; j++) {
    const a = -G[j - 1], c = -G[j - 1]; // sub- and super-diagonal of the previous row
    const den = br[j - 1] * br[j - 1] + bi[j - 1] * bi[j - 1];
    const mr = (a * br[j - 1]) / den, mi = (-a * bi[j - 1]) / den; // m = a / b[j-1]
    br[j] -= mr * c; bi[j] -= mi * c;
    for (const D of d) { D[0][j] -= mr * D[0][j - 1] - mi * D[1][j - 1]; D[1][j] -= mr * D[1][j - 1] + mi * D[0][j - 1]; }
  }
  return d.map(([xr, xi]) => {
    const X = Array(n);
    for (let j = n - 1; j >= 0; j--) {
      let rr = xr[j], ri = xi[j];
      if (j < n - 1) { rr += G[j] * X[j + 1].re; ri += G[j] * X[j + 1].im; }
      X[j] = cdiv(cx(rr, ri), cx(br[j], bi[j]));
    }
    return X;
  });
}
function solveN(A, b) { // small complex system, Gaussian elimination with partial pivoting
  const N = b.length, M = A.map((r, k) => [...r, b[k]]);
  for (let c = 0; c < N; c++) {
    let p = c;
    for (let r = c + 1; r < N; r++) if (Math.hypot(M[r][c].re, M[r][c].im) > Math.hypot(M[p][c].re, M[p][c].im)) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < N; r++) {
      const f = cdiv(M[r][c], M[c][c]);
      for (let k = c; k <= N; k++) M[r][k] = csub(M[r][k], cmul(f, M[c][k]));
    }
  }
  const x = Array.from({ length: N }, () => cx(0));
  for (let r = N - 1; r >= 0; r--) {
    let s = M[r][N];
    for (let k = r + 1; k < N; k++) s = csub(s, cmul(M[r][k], x[k]));
    x[r] = cdiv(s, M[r][r]);
  }
  return x;
}

// per-segment linear coefficients from the steady state
function linearise(res) {
  const { P, seg, thermal, mesh } = res;
  const ny = seg.length, Aseg = (P.area / ny) * 1e-4;
  const Itot = (res.feedI ?? res.iMean) * P.area;
  const nO2in = (P.lamAir * Itot) / (4 * F), nN2 = (nO2in * 0.79) / 0.21;
  const nH2Oin = ((nO2in + nN2) * P.xH2Oin) / (1 - P.xH2Oin);
  let nIn = nO2in + nN2 + nH2Oin, xPrev = nO2in / nIn, wPrev = nH2Oin / nIn;
  const kr = (1e4 * Aseg) / (4 * F);
  return seg.map((g, j) => {
    const Tgc = mean(thermal[j].T, mesh.idx.gdlC);
    const i = g.i, bC = (RG * g.Tcc) / (P.alphaC * F);
    const K = g.pO2 / g.iL;
    const dT = 0.01, Kt = (g.pO2 / iLim(P, Tgc + dT, g.pO2) - g.pO2 / iLim(P, Tgc - dT, g.pO2)) / (2 * dT);
    const Rct = bC / (i + P.iX), betaP = -bC / g.pO2cl, Rmt = -betaP * K;
    const betaT = g.etaC / g.Tcc - P.EaORR / (P.alphaC * F * g.Tcc);
    const i0a = P.i0a * (1 - P.thetaCO) ** 2;
    const x = i / (2 * i0a), RctA = (RG * g.Tca) / F / (2 * i0a * Math.sqrt(1 + x * x));
    const ET = DS / (2 * F) + (RG / (2 * F)) * Math.log((P.p * Math.sqrt(g.pO2)) / Math.max(g.pH2O, 1e-6));
    const Ep = (RG * g.Tcc) / (4 * F * g.pO2), Ew = -(RG * g.Tcc) / (2 * F * Math.max(g.pH2O, 1e-6));
    const Rmem = (T, pw) => (P.Lmem * 100) / sigma(P, T, pw);
    const dRm = (Rmem(g.Tm + 0.01, g.pH2O) - Rmem(g.Tm - 0.01, g.pH2O)) / 0.02; // ∂R_mem/∂T at fixed water vapour
    const dRmp = (Rmem(g.Tm, g.pH2O * 1.001 + 1e-9) - Rmem(g.Tm, g.pH2O * 0.999)) / (g.pH2O * 0.002 + 1e-9); // ∂R_mem/∂p_H2O, ohm cm²/atm
    // cathode CL proton transport: slope of eta_p with current and with temperature
    const Rp = g.Rp, u = i + P.iX, nu = Math.sqrt((Rp * u) / bC);
    const gp = nu < 1e-4 ? Rp / 3 : (bC / u) * (nu / Math.tanh(nu) - 1);
    const gT = (T) => etaP((RG * T) / (P.alphaC * F), rProt(P, T), i, P.iX), dgdT = (gT(g.Tcc + 0.01) - gT(g.Tcc - 0.01)) / 0.02;
    // heat-source sensitivities, W/m² per A/cm²
    const Rg = Math.min(rGdlEl(P), P.Rel / 2), dRev = (1e4 * g.Tca * P.SrevA) / (2 * F);
    const dq = {
      clC: 1e4 * (E_TH - g.E + g.etaC + i * (Rct + Rmt) + g.etaP + i * gp) - dRev, clA: 1e4 * (g.etaA + i * RctA) + dRev, mem: 2e4 * i * g.Rm,
      gdlA: 2e4 * i * Rg, gdlC: 2e4 * i * Rg, contactA: 1e4 * i * (P.Rel - 2 * Rg), contactC: 1e4 * i * (P.Rel - 2 * Rg),
    };
    const r = kr * i, xj = g.pO2 / P.p, wj = g.pH2O / P.p, xOut = 2 * xj - xPrev, wOut = 2 * wj - wPrev;
    const out = { i, Rct, Rmt, Rp, dgdT, betaP, betaT, Kt, RctA, etaA: g.etaA, Tca: g.Tca, ET, Ep, Ew, dRm, dRmp, Rohm: g.Rm + P.Rel, Sq: sourceVector(mesh, dq),
      // heat released per unit change of the local O2 and H2O mole fractions at fixed current (quasi-static):
      // q_clC contains −E i and +η_c i, with ∂E/∂x_O2 = Ep p, ∂η_c/∂x_O2 = βp p, ∂E/∂x_H2O = Ew p
      Sx: sourceVector(mesh, { clC: -1e4 * i * P.p * (Ep - betaP), contactA: 0, contactC: 0 }), Sw: sourceVector(mesh, { clC: -1e4 * i * P.p * Ew, mem: 1e4 * i * i * P.p * dRmp, contactA: 0, contactC: 0 }),
      nIn, xIn: xPrev, xOut, wIn: wPrev, wOut, r, kr, Ng: (P.p * 101325 * Aseg * (isFoam(P) ? P.hFoam * P.epsFoam : P.hCh * (1 - P.fRib))) / (RG * Tgc), tauD: (P.epsGdl * P.Lgdl ** 2) / (Math.pow(P.epsGdl, 1.5) * dO2(Tgc, P.p)),
      wGdl: rGas(P, Tgc) / (rGas(P, Tgc) + rFilm(P, Tgc)) }; // channel boundary layer lumped with the GDL Warburg
    nIn += r; xPrev = xOut; wPrev = wOut;
    return out;
  });
}

export function impedance(res, freqs, opts = {}) {
  const thermalOn = opts.thermal ?? true, channelOn = opts.channel ?? true, tlmOn = opts.tlm ?? true;
  const { P, mesh } = res;
  const lin = res._lin || (res._lin = linearise(res));
  const ny = lin.length, Aseg = (P.area / ny) * 1e-4, n = mesh.n, zero = new Float64Array(n);
  const bnd = new Float64Array(n); bnd[0] = mesh.gL; bnd[n - 1] = mesh.gR;
  const avg = (X, ids) => csc(ids.reduce((s, k) => cadd(s, X[k]), cx(0)), 1 / ids.length);
  return freqs.map((f) => {
    const w = 2 * Math.PI * f;
    const YC = csc(cpow(w, P.nC), P.CdlC), YA = csc(cpow(w, P.nA), P.CdlA);
    let dxPrev = cx(0), dwPrev = cx(0), dnIn = cx(0), dQup = cx(0), sum = cx(0);
    let U = null;
    if (thermalOn) { // layer-temperature and coolant responses to unit heat sources in the cathode CL, anode CL and membrane
      const pk = (X) => ({ cc: avg(X, mesh.idx.clC), gc: avg(X, mesh.idx.gdlC), ca: avg(X, mesh.idx.clA), m: avg(X, mesh.idx.mem) });
      const tc = (X) => cadd(csc(X[0], mesh.gL), csc(X[n - 1], mesh.gR));
      const [H1, H2] = thermalAC(mesh, w, sourceVector(mesh, { clC: 1, contactA: 0, contactC: 0 }), sourceVector(mesh, { clA: 1, contactA: 0, contactC: 0 }));
      const [H3] = thermalAC(mesh, w, sourceVector(mesh, { mem: 1, contactA: 0, contactC: 0 }), zero);
      U = { cl: { h: pk(H1), a: tc(H1) }, ca: { h: pk(H2), a: tc(H2) }, m: { h: pk(H3), a: tc(H3) } };
    }
    for (const L of lin) {
      // electrochemistry: dV = -Zel di + cT·dT + cp dp
      const W = cadd(csc(warburg(w, L.tauD), L.wGdl), csc(warburg(w, P.tauFilm), 1 - L.wGdl));
      const Zf = cadd(cx(L.Rct), csc(W, L.Rmt));
      const D = cadd(cx(1), cmul(YC, Zf));
      const Da = cadd(cx(1), csc(YA, L.RctA));
      const Zel = cadd(cadd(tlm(cdiv(Zf, D), tlmOn ? L.Rp : 0), cdiv(cx(L.RctA), Da)), cx(L.Rohm));
      const cTcc = csub(cx(L.ET - (tlmOn ? L.dgdT : 0)), cdiv(cx(L.betaT), D));
      const cTgc = cdiv(cx(L.betaP * L.i * L.Kt), D);
      const cTca = csc(cdiv(cx(1), Da), -L.etaA / L.Tca);
      const cTm = cx(-L.i * L.dRm);
      const cp = csc(csub(cx(L.Ep), cdiv(cx(L.betaP), D)), P.p), cw = cx((L.Ew - L.i * L.dRmp) * P.p);
      // thermal responses to di (source) and to the coolant temperature
      let hq = { cc: cx(0), gc: cx(0), ca: cx(0), m: cx(0) }, hc = { ...hq }, hx = { ...hq }, hw = { ...hq }, aq = cx(0), ac = cx(0), ax = cx(0), aw = cx(0);
      if (thermalOn) {
        const [Hq, Hc] = thermalAC(mesh, w, L.Sq, bnd);
        const pick = (X) => ({ cc: avg(X, mesh.idx.clC), gc: avg(X, mesh.idx.gdlC), ca: avg(X, mesh.idx.clA), m: avg(X, mesh.idx.mem) });
        const toC = (X) => cadd(csc(X[0], mesh.gL), csc(X[n - 1], mesh.gR));
        hq = pick(Hq); hc = pick(Hc);
        aq = toC(Hq);
        ac = cadd(csc(csub(Hc[0], cx(1)), mesh.gL), csc(csub(Hc[n - 1], cx(1)), mesh.gR));
        if (channelOn) {
          const [Hx, Hw] = thermalAC(mesh, w, L.Sx, L.Sw);
          hx = pick(Hx); hw = pick(Hw); ax = toC(Hx); aw = toC(Hw);
        }
      }
      // heat released at fixed current also depends on temperature: δq = −i δV_T (cathode CL: Tcc and Tgc terms, anode CL,
      // membrane). Close that loop for every driver: δT = (I − K)⁻¹ δT₀, coolant heat a = a₀ + Σ toC(H_s) f_s
      if (thermalOn) {
        const kk = [csc(cTcc, -1e4 * L.i), csc(cTgc, -1e4 * L.i), csc(cTca, -1e4 * L.i), csc(cTm, -1e4 * L.i)];
        const src = [U.cl, U.cl, U.ca, U.m]; // which unit source each layer temperature feeds
        const vec = (h) => [h.cc, h.gc, h.ca, h.m];
        const K = [0, 1, 2, 3].map((l) => [0, 1, 2, 3].map((c) => cmul(vec(src[c].h)[l], kk[c])));
        const IK = K.map((row, l) => row.map((v, c) => csub(cx(l === c ? 1 : 0), v)));
        const close = (h, a) => {
          const t = solveN(IK.map((r) => [...r]), vec(h));
          let a2 = a;
          for (let c = 0; c < 4; c++) a2 = cadd(a2, cmul(src[c].a, cmul(kk[c], t[c])));
          return [{ cc: t[0], gc: t[1], ca: t[2], m: t[3] }, a2];
        };
        [hq, aq] = close(hq, aq); [hc, ac] = close(hc, ac); [hx, ax] = close(hx, ax); [hw, aw] = close(hw, aw);
      }
      const dot = (h) => cadd(cadd(cmul(cTcc, h.cc), cmul(cTgc, h.gc)), cadd(cmul(cTca, h.ca), cmul(cTm, h.m)));
      // box scheme along the channel (second order): unknowns are the segment-midpoint mole fractions
      const ch = (v) => (channelOn ? v : cx(0)), store = cx(2 * (L.nIn + L.r), w * L.Ng), pass = 2 * L.nIn + L.r;
      // unknowns: di, dx (O2 mole fraction), dw (H2O mole fraction), dTc
      const A = [
        [csub(dot(hq), Zel), ch(cadd(cp, dot(hx))), ch(cadd(cw, dot(hw))), dot(hc)],
        [cx(channelOn ? L.kr * (1 + L.xOut) : 0), channelOn ? store : cx(1), cx(0), cx(0)],
        [cx(channelOn ? -L.kr * (2 - L.wOut) : 0), cx(0), channelOn ? store : cx(1), cx(0)],
        [csc(aq, -0.5 * Aseg), csc(ax, -0.5 * Aseg), csc(aw, -0.5 * Aseg), thermalOn ? csub(cx(P.Ccool), csc(ac, 0.5 * Aseg)) : cx(1)],
      ];
      const b = [
        cx(-1),
        channelOn ? cadd(csc(dxPrev, pass), csc(dnIn, L.xIn - L.xOut)) : cx(0),
        channelOn ? cadd(csc(dwPrev, pass), csc(dnIn, L.wIn - L.wOut)) : cx(0),
        thermalOn ? dQup : cx(0),
      ];
      const [di, dx, dw, dTc] = solveN(A, b);
      dwPrev = csub(csc(dw, 2), dwPrev);
      if (thermalOn) dQup = cadd(dQup, csc(cadd(cadd(cmul(aq, di), cmul(ac, dTc)), cadd(cmul(ax, dx), cmul(aw, dw))), Aseg));
      dxPrev = csub(csc(dx, 2), dxPrev); dnIn = cadd(dnIn, csc(di, L.kr));
      sum = cadd(sum, di);
    }
    const Z = cdiv(cx(1), csc(sum, 1 / ny));
    return { f, re: Z.re, im: Z.im };
  });
}

// distribution of relaxation times by Tikhonov regularisation (signed, so inductive features show as negative peaks)
// Z(ω) ≈ R∞ + Σ γk Δlnτ / (1 + jωτk); returns {tau, gamma (ohm cm²), Rinf}
export function drt(spec, opts = {}) {
  const tau = [], perDec = opts.perDecade ?? 10, lo = opts.tauMin ?? 1e-6, hi = opts.tauMax ?? 1e2;
  for (let e = Math.log10(lo); e <= Math.log10(hi) + 1e-9; e += 1 / perDec) tau.push(Math.pow(10, e));
  const dl = Math.log(10) / perDec, K = tau.length, N = K + 1;
  const rows = [], rhs = [];
  for (const s of spec) {
    const w = 2 * Math.PI * s.f;
    const re = [1], im = [0];
    for (const t of tau) { const d = 1 + (w * t) ** 2; re.push(dl / d); im.push((-w * t * dl) / d); }
    rows.push(re, im); rhs.push(s.re, s.im);
  }
  const AtA = Array.from({ length: N }, () => new Float64Array(N)), Atb = new Float64Array(N);
  rows.forEach((r, m) => { for (let a = 0; a < N; a++) { Atb[a] += r[a] * rhs[m]; for (let b = a; b < N; b++) AtA[a][b] += r[a] * r[b]; } });
  let tr = 0; for (let a = 1; a < N; a++) tr += AtA[a][a];
  const lam = (opts.lambda ?? 1e-4) * (tr / K);
  for (let a = 0; a < N; a++) for (let b = 0; b < a; b++) AtA[a][b] = AtA[b][a];
  if (opts.order === 0) for (let a = 1; a < N; a++) AtA[a][a] += lam;
  else { // penalise the second difference of γ (smooth DRT, less ringing)
    for (let k = 1; k + 2 < N; k++) {
      const c = [1, -2, 1], ix = [k, k + 1, k + 2];
      for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) AtA[ix[u]][ix[v]] += lam * c[u] * c[v];
    }
    for (let a = 1; a < N; a++) AtA[a][a] += lam * 1e-3;
  }
  if (opts.sign) { // sign-constrained fit (γ ≥ 0, or ≤ 0 with sign = -1) by projected coordinate descent
    const x = new Float64Array(N), sg = opts.sign;
    const Ax = new Float64Array(N); // Q x
    for (let sweep = 0; sweep < (opts.sweeps ?? 3000); sweep++) {
      let change = 0;
      for (let a = 0; a < N; a++) {
        const r = Atb[a] - (Ax[a] - AtA[a][a] * x[a]);
        let v = r / AtA[a][a];
        if (a > 0 && v * sg < 0) v = 0;
        const dv = v - x[a];
        if (dv !== 0) { for (let b = 0; b < N; b++) Ax[b] += AtA[b][a] * dv; x[a] = v; change = Math.max(change, Math.abs(dv)); }
      }
      if (change < 1e-10) break;
    }
    return { tau, gamma: Array.from(x.slice(1)), Rinf: x[0] };
  }
  // Cholesky
  const Lm = Array.from({ length: N }, () => new Float64Array(N));
  for (let a = 0; a < N; a++) for (let b = 0; b <= a; b++) {
    let s = AtA[a][b];
    for (let k = 0; k < b; k++) s -= Lm[a][k] * Lm[b][k];
    Lm[a][b] = a === b ? Math.sqrt(Math.max(s, 1e-300)) : s / Lm[b][b];
  }
  const y = new Float64Array(N), xv = new Float64Array(N);
  for (let a = 0; a < N; a++) { let s = Atb[a]; for (let k = 0; k < a; k++) s -= Lm[a][k] * y[k]; y[a] = s / Lm[a][a]; }
  for (let a = N - 1; a >= 0; a--) { let s = y[a]; for (let k = a + 1; k < N; k++) s -= Lm[k][a] * xv[k]; xv[a] = s / Lm[a][a]; }
  return { tau, gamma: Array.from(xv.slice(1)), Rinf: xv[0] };
}

// characteristic time constants of the linearised cell (for labelling impedance and DRT plots), s
export function eisTimes(res) {
  const lin = res._lin || (res._lin = linearise(res));
  const P = res.P, m = (f) => lin.reduce((s, L) => s + f(L), 0) / lin.length;
  return {
    anode: m((L) => L.RctA) * P.CdlA,
    orr: m((L) => L.Rct) * P.CdlC,
    proton: m((L) => L.Rp) * P.CdlC,
    gdl: m((L) => L.tauD),
    film: P.tauFilm,
    channel: lin.reduce((s, L) => s + L.Ng, 0) / lin[0].nIn,
  };
}
