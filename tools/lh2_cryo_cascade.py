"""
LH2 cold-cascade model for a hydrogen-electric, superconducting powertrain.

Thermal Management & Clean Energy Lab, University of Bristol.
Reference model behind https://bristol-thermal-lab.github.io/hts-cryo-cascade/

Architecture (quasi-steady):
    LH2 tank (para-H2, 2 bar) -> HX1 (He loop) -> HX2 (cold box: cryogenic GaN inverter + lead intercepts)
    -> HX3 (warmed by fuel-cell waste heat) -> PEM fuel cell
    He loop:  HX1 -> REBCO stator / cold rotor of the motor -> HTS AC link -> cold circulator -> HX1
    Copper current leads bring the fuel-cell DC bus from 300 K into the inverter cold box.

Component models and where their numbers come from
--------------------------------------------------
REBCO Ic(B,T)     Faraday Factory 4 mm tape fit (arXiv:2411.18124, Table III), scaled to the
                  superconducting-layer thickness.
AC loss           Norris (transport) + Brandt thin-strip (perpendicular field) formulae; the
                  effective perpendicular field amplitude is fitted so that the 2 MW-class
                  REBCO-stator motor of Pardo et al. (arXiv:2602.19731: 1000 rpm, 333 Hz, 40 K,
                  48 coils x 4 turns x 27 tapes, 1308 A peak) gives its computed 3.5 kW.
Torque tube       Ti-6Al-4V, NIST cryogenic thermal-conductivity fit, integrated 300 K -> T_cold.
Radiation         Modified Lockheed MLI equation (unperforated DAM / silk net coefficients).
Current leads     Wiedemann-Franz optimum for conduction-cooled copper leads,
                  Q/I = sqrt(L0 (Th^2 - Tc^2)).
Inverter          GaN HEMT conduction loss scaled with R_on(T)/R_on(300 K) = (T/300)^1.4
                  (5-8x reduction at 77 K reported for GaN), switching loss held constant.
Cryocooler        Make-up cooling at fraction-of-Carnot eta_fc (NASA 20 K cooler: 17.7 % of Carnot).
Fluids            CoolProp: ParaHydrogen at tank pressure, Helium at loop pressure.
Ortho-para        Optional catalyst in HX2; heat of conversion from rotational partition sums.

Run:  python lh2_cryo_cascade.py          (prints the rated point and a mission profile)
      python lh2_cryo_cascade.py --tables (writes the property tables used by the web page)
"""
import json, math, sys
import numpy as np
import CoolProp.CoolProp as CP

MU0 = 4e-7 * math.pi
L0 = 2.45e-8           # Lorenz number, W Ohm / K^2
LHV = 119.96e6         # J/kg
P_TANK = 2.0e5         # Pa
P_HE = 15e5            # Pa
T_AMB = 300.0

# ---------------------------------------------------------------- properties
T_SAT = CP.PropsSI('T', 'P', P_TANK, 'Q', 0, 'ParaHydrogen')
H_LIQ = CP.PropsSI('H', 'P', P_TANK, 'Q', 0, 'ParaHydrogen')
H_VAP = CP.PropsSI('H', 'P', P_TANK, 'Q', 1, 'ParaHydrogen')


def h_h2(T):
    """Enthalpy of para-H2 above saturated liquid at tank pressure, J/kg (T>Tsat: vapour)."""
    return CP.PropsSI('H', 'P', P_TANK, 'T', max(T, T_SAT + 1e-3), 'ParaHydrogen') - H_LIQ


def t_from_h(dh):
    """Inverse of h_h2; returns (T, vapour quality or None)."""
    if dh <= H_VAP - H_LIQ:
        return T_SAT, dh / (H_VAP - H_LIQ)
    lo, hi = T_SAT + 1e-3, 400.0
    for _ in range(60):
        mid = 0.5 * (lo + hi)
        if h_h2(mid) < dh:
            lo = mid
        else:
            hi = mid
    return 0.5 * (lo + hi), None


def ortho_para_extra(T):
    """Extra cooling (J/kg) if para-H2 (x_o=0) is catalytically converted to equilibrium at T."""
    theta = 85.4  # rotational temperature of H2, K
    J = np.arange(0, 40)
    E = J * (J + 1) * theta
    w = (2 * J + 1) * np.exp(-E / T)
    even, odd = (J % 2 == 0), (J % 2 == 1)
    Zp, Zo = w[even].sum(), 3 * w[odd].sum()
    Ep = (E[even] * w[even]).sum() / w[even].sum()
    Eo = (E[odd] * w[odd]).sum() / w[odd].sum()
    xo = Zo / (Zp + Zo)
    R_h2 = 8.314462618 / 2.01588e-3
    return xo * (Eo - Ep) * R_h2, xo


# ---------------------------------------------------------------- REBCO
IC00, B000, BIRR00, TC0 = 6098.7, 0.5769, 200.0, 85.0
ALPHA, BETA, GAMMA, Q = 0.48175, 1.4, 1.45, 2.0
D_FIT = 2.4e-6   # A_sc = 9600 um^2 on a 4 mm tape


def ic_tape(T, B, d_sc=1.0e-6):
    """Critical current of a 4 mm REBCO tape (field perpendicular), A."""
    if T >= TC0:
        return 0.0
    t = 1 - T / TC0
    ic0 = IC00 * t ** GAMMA
    b0 = B000 * t
    birr = BIRR00 * t ** BETA
    if B >= birr:
        return 0.0
    return ic0 * (1 + B / b0) ** (-ALPHA) * (1 - B / birr) ** Q * d_sc / D_FIT


def norris_strip(I, Ic):
    """Transport AC loss per cycle per metre, J/m (Norris thin strip)."""
    F = min(I / Ic, 0.999)
    return MU0 * Ic ** 2 / math.pi * ((1 - F) * math.log(1 - F) + (1 + F) * math.log(1 + F) - F ** 2)


def brandt_strip(Bm, Ic, w):
    """Magnetisation loss per cycle per metre, J/m (Brandt thin strip, perpendicular field)."""
    a = w / 2
    Bc = MU0 * Ic / (math.pi * w)           # mu0*Hc = mu0*Jc*d/pi
    x = Bm / Bc
    g = (2 / x) * math.log(math.cosh(x)) - math.tanh(x) if x < 300 else 1 - 2 * math.log(2) / x
    return 4 * math.pi * a ** 2 * Bc * (Bm / MU0) * g   # per cycle (P = nu * this)


# ---------------------------------------------------------------- materials
TI64 = [-5107.8774, 19240.422, -30789.064, 27134.756, -14226.379, 4438.2154, -763.07767, 55.796592, 0]


def k_nist(c, T):
    x = math.log10(T)
    return 10 ** sum(ci * x ** i for i, ci in enumerate(c))


def int_k(c, T1, T2, n=400):
    Ts = np.linspace(T1, T2, n)
    return np.trapezoid([k_nist(c, t) for t in Ts], Ts)


def mli_flux(Th, Tc, N=30, Nbar=20.0, eps=0.043, P_torr=1e-6):
    """Modified Lockheed equation, W/m^2 (unperforated DAM with silk net)."""
    Cr, Cs, Cg = 5.39e-10, 8.95e-8, 1.46e-4
    return (Cr * eps * (Th ** 4.67 - Tc ** 4.67) / N
            + Cs * Nbar ** 2.63 * (Th - Tc) * (Th + Tc) / (2 * (N + 1))
            + Cg * P_torr * (Th ** 0.52 - Tc ** 0.52) / N)


# ---------------------------------------------------------------- default design (2 MW class)
DEFAULT = dict(
    P_rated=2.0e6, load=1.0,
    rpm=1000, pole_pairs=20,
    n_coils=48, turns=4, n_par=27, L_turn=0.90,          # stator winding (Pardo et al.)
    I_peak_rated=1308.15, w_tape=4e-3, d_sc=1.0e-6, B_peak=0.8,
    T_ref_coil=40.0, P_ac_ref=3500.0,                     # calibration point
    eta_motor_other=0.997,                                # bearings, windage, warm iron (not cryogenic)
    rotor_eddy=5.0, joints=12.0,                          # W (HEMM drive; Pardo terminals)
    r_tt=0.12, L_tt=0.15, tau_allow=150e6, support_frac=0.3,
    A_cryostat=2.0, mli_layers=30,
    L_cable=20.0, q_cable=1.0,                            # HTS AC link inverter->motor: W/m static heat in-leak
    n_link=10, B_link=0.1,                                # tapes per phase, self-field for Ic
    V_dc=800.0, hts_lead_W_per_kA=2.0,                    # 80 K -> He-loop transition, per kA rms per phase
    T_he_supply=33.0, dT_he=10.0, dp_he=0.3e5, eta_circ=0.5, dT_wall=2.0,
    pinch=5.0,
    inv_loss_300K=0.010, inv_cond_share=0.6, rds_exp=1.4, rds_floor=0.12, T_inv_min=80.0,
    eta_fc=0.50,
    eta_cc=0.20, makeup='cryocooler',                     # or 'boiloff'
    ortho_para=False,
)


def calibrate_bperp(p):
    """Effective perpendicular field amplitude that reproduces the reference AC loss."""
    f = p['rpm'] / 60 * p['pole_pairs']
    L_tape = p['n_coils'] * p['turns'] * p['L_turn'] * p['n_par']
    Ic = ic_tape(p['T_ref_coil'], p['B_peak'], p['d_sc'])
    It = p['I_peak_rated'] / p['n_par']
    q_tr = norris_strip(It, Ic)
    lo, hi = 1e-4, 2.0
    for _ in range(80):
        mid = math.sqrt(lo * hi)
        P = f * L_tape * (q_tr + brandt_strip(mid, Ic, p['w_tape']))
        lo, hi = (mid, hi) if P < p['P_ac_ref'] else (lo, mid)
    return math.sqrt(lo * hi)


def solve(p=None, **kw):
    p = dict(DEFAULT if p is None else p); p.update(kw)
    if 'B_perp' not in p:
        p['B_perp'] = calibrate_bperp(p)
    load = p['load']
    P_shaft = p['P_rated'] * load
    f = p['rpm'] / 60 * p['pole_pairs']
    L_tape = p['n_coils'] * p['turns'] * p['L_turn'] * p['n_par']
    T_coil = p['T_he_supply'] + p['dT_he'] / 2 + p['dT_wall']

    # ---- motor cryogenic loads (He loop)
    Ic = ic_tape(T_coil, p['B_peak'], p['d_sc'])
    It = p['I_peak_rated'] * load / p['n_par']
    P_tr = f * L_tape * norris_strip(It, Ic) if It > 0 else 0.0
    P_mag = f * L_tape * brandt_strip(p['B_perp'], Ic, p['w_tape'])
    torque = p['P_rated'] / (p['rpm'] * 2 * math.pi / 60)
    A_tt = torque / (p['r_tt'] * p['tau_allow'])            # thin-walled tube, rated torque
    Q_tt = (1 + p['support_frac']) * A_tt / p['L_tt'] * int_k(TI64, T_coil, T_AMB)
    Q_rad = p['A_cryostat'] * mli_flux(T_AMB, T_coil, N=p['mli_layers'])
    Q_cable = p['L_cable'] * p['q_cable']
    Ic_link = ic_tape(T_coil, p['B_link'], p['d_sc'])
    I_ph = p['I_peak_rated'] * load
    P_link_ac = 3 * p['n_link'] * f * p['L_cable'] * norris_strip(I_ph / p['n_link'], Ic_link) if I_ph > 0 else 0.0

    # ---- electrical chain (iterate: aux power feeds back into the fuel-cell load)
    eta_m = p['eta_motor_other']
    P_aux, T_inv = 0.0, p['T_inv_min']
    for _ in range(40):
        P_motor_in = P_shaft / eta_m + P_tr + P_mag + P_link_ac + p['joints']   # cold electrical losses
        r = max(p['rds_floor'], (T_inv / 300) ** p['rds_exp'])
        P_inv_loss300 = p['inv_loss_300K'] * p['P_rated']
        P_inv_loss = P_inv_loss300 * ((1 - p['inv_cond_share']) * load + p['inv_cond_share'] * r * load ** 2)
        P_dc = P_motor_in + P_inv_loss
        P_fc = P_dc + P_aux
        m_h2 = P_fc / (p['eta_fc'] * LHV)
        I_dc = P_fc / p['V_dc']
        Q_lead_cu = 2 * I_dc * math.sqrt(L0 * (T_AMB ** 2 - T_inv ** 2))   # to inverter stage
        Q_lead_hts = 3 * (I_ph / math.sqrt(2)) / 1e3 * p['hts_lead_W_per_kA']  # inverter (T_inv) -> He-cooled link

        Q1_noncirc = P_tr + P_mag + p['rotor_eddy'] + p['joints'] + Q_tt + Q_rad + Q_cable + P_link_ac + Q_lead_hts
        T_ret = p['T_he_supply'] + p['dT_he']
        cp_he = CP.PropsSI('C', 'P', P_HE, 'T', p['T_he_supply'] + p['dT_he'] / 2, 'Helium')
        rho_he = CP.PropsSI('D', 'P', P_HE, 'T', p['T_he_supply'] + p['dT_he'] / 2, 'Helium')
        # cold circulator: its work ends up in the loop
        m_he = Q1_noncirc / (cp_he * p['dT_he'])
        for _ in range(5):
            W_circ = m_he * p['dp_he'] / (rho_he * p['eta_circ'])
            m_he = (Q1_noncirc + W_circ) / (cp_he * p['dT_he'])
        Q1 = Q1_noncirc + W_circ

        # ---- stage 1: HX1, H2 can leave at most at T_ret - pinch
        cap1 = m_h2 * h_h2(T_ret - p['pinch'])
        supply_ok = p['T_he_supply'] >= T_SAT + p['pinch']
        def1 = max(0.0, Q1 - cap1) if supply_ok else Q1
        dh1 = min(Q1, cap1) / m_h2 if m_h2 > 0 else 0
        T1, x1 = t_from_h(dh1)

        # ---- stage 2: inverter cold plate; plate floats up if the stream runs short of cold
        Q2_at = lambda Ti: (P_inv_loss300 * ((1 - p['inv_cond_share']) * load
                            + p['inv_cond_share'] * max(p['rds_floor'], (Ti / 300) ** p['rds_exp']) * load ** 2)
                            + 2 * I_dc * math.sqrt(L0 * (T_AMB ** 2 - Ti ** 2)))
        def cap2(Ti):
            dh = h_h2(Ti - p['pinch']) - dh1
            if p['ortho_para']:
                dh += ortho_para_extra(Ti - p['pinch'])[0]
            return m_h2 * max(dh, 0)
        Ti = p['T_inv_min']
        if cap2(Ti) < Q2_at(Ti):
            lo, hi = p['T_inv_min'], 400.0
            for _ in range(60):
                mid = 0.5 * (lo + hi)
                lo, hi = (mid, hi) if cap2(mid) < Q2_at(mid) else (lo, mid)
            Ti = 0.5 * (lo + hi)
        T_inv_new = Ti
        Q2 = Q2_at(T_inv_new)
        dh2 = dh1 + Q2 / m_h2
        if p['ortho_para']:
            dh2 -= min(ortho_para_extra(T_inv_new - p['pinch'])[0], Q2 / m_h2)
        T2, x2 = t_from_h(dh2)

        # ---- make-up for stage-1 deficit
        W_cc, m_extra = 0.0, 0.0
        if def1 > 0:
            Tc = p['T_he_supply']
            if p['makeup'] == 'cryocooler':
                W_cc = def1 / (p['eta_cc'] * Tc / (T_AMB - Tc))
            else:
                m_extra = def1 / h_h2(T_ret - p['pinch'])
        P_aux_new = W_cc + (W_circ / 0.9)            # circulator motor efficiency 90 %
        if abs(P_aux_new - P_aux) < 1e-3 and abs(T_inv_new - T_inv) < 1e-3:
            break
        P_aux, T_inv = P_aux_new, T_inv_new

    Q3 = m_h2 * (h_h2(T_AMB) - dh2) if T2 < T_AMB else 0.0
    Q_fc_heat = P_fc * (1 / p['eta_fc'] - 1)
    return dict(
        P_shaft=P_shaft, P_fc=P_fc, m_h2=m_h2, m_h2_kgph=m_h2 * 3600, m_extra_kgph=m_extra * 3600,
        f=f, T_coil=T_coil, Ic=Ic, It=It, Ic_margin=Ic / It if It > 0 else float('inf'), B_perp=p['B_perp'],
        P_ac_transport=P_tr, P_ac_mag=P_mag, Q_torque_tube=Q_tt, Q_rad=Q_rad, Q_cable=Q_cable, P_link_ac=P_link_ac,
        Q_lead_hts=Q_lead_hts, Q_lead_cu=Q_lead_cu, W_circ=W_circ, m_he=m_he,
        Q1=Q1, cap1=cap1, def1=def1, T1=T1, x1=x1,
        P_inv_loss=P_inv_loss, T_inv=T_inv, Q2=Q2, T2=T2,
        W_cryocooler=W_cc, Q3_from_fc=Q3, Q_fc_heat=Q_fc_heat,
        eta_chain=P_shaft / (m_h2 * LHV + m_extra * LHV),
    )


def report(r):
    print(f"P_shaft {r['P_shaft']/1e6:.2f} MW  P_fc {r['P_fc']/1e6:.3f} MW  H2 {r['m_h2_kgph']:.1f} kg/h"
          f"  extra LH2 {r['m_extra_kgph']:.2f} kg/h  chain eff (shaft/LHV) {100*r['eta_chain']:.2f} %")
    print(f"  coil {r['T_coil']:.1f} K  f {r['f']:.0f} Hz  Ic {r['Ic']:.0f} A  I_tape {r['It']:.1f} A  margin {r['Ic_margin']:.1f}"
          f"  B_perp,eff {1e3*r['B_perp']:.1f} mT")
    print(f"  stage 1 (He): AC {r['P_ac_mag']+r['P_ac_transport']:.0f} W (transport {r['P_ac_transport']:.1f})"
          f"  torque tube {r['Q_torque_tube']:.1f}  MLI {r['Q_rad']:.2f}  link {r['Q_cable']:.0f}+{r['P_link_ac']:.1f} AC"
          f"  HTS leads {r['Q_lead_hts']:.1f}  circulator {r['W_circ']:.1f}  = {r['Q1']:.0f} W"
          f"  | capacity {r['cap1']:.0f} W  deficit {r['def1']:.0f} W  -> H2 at {r['T1']:.1f} K"
          + (f" (x={r['x1']:.2f})" if r['x1'] is not None else ""))
    print(f"  stage 2 (inverter): loss {r['P_inv_loss']/1e3:.2f} kW + Cu leads {r['Q_lead_cu']:.0f} W"
          f"  plate {r['T_inv']:.1f} K  -> H2 at {r['T2']:.1f} K")
    print(f"  stage 3: {r['Q3_from_fc']/1e3:.1f} kW from FC waste heat ({r['Q_fc_heat']/1e6:.2f} MW available)"
          f"  cryocooler {r['W_cryocooler']/1e3:.2f} kW")


def write_tables(path):
    Ts = [round(t, 2) for t in np.concatenate([np.linspace(T_SAT + 0.01, 60, 60), np.linspace(61, 330, 270)])]
    hs = [h_h2(t) for t in Ts]
    op = [ortho_para_extra(t)[0] for t in Ts]
    he_T = list(range(20, 81, 2))
    he_cp = [CP.PropsSI('C', 'P', P_HE, 'T', t, 'Helium') for t in he_T]
    he_rho = [CP.PropsSI('D', 'P', P_HE, 'T', t, 'Helium') for t in he_T]
    tt = [round(int_k(TI64, t, T_AMB), 3) for t in range(20, 121)]
    out = dict(source='CoolProp %s; para-H2 at %.1f bar, He at %.0f bar' % (CP.get_global_param_string('version'), P_TANK / 1e5, P_HE / 1e5),
               T_sat=T_SAT, h_latent=H_VAP - H_LIQ, h2_T=Ts, h2_h=[round(h, 1) for h in hs], op_extra=[round(x, 1) for x in op],
               he_T=he_T, he_cp=[round(x, 1) for x in he_cp], he_rho=[round(x, 3) for x in he_rho],
               ti64_intk_T=list(range(20, 121)), ti64_intk=tt)
    json.dump(out, open(path, 'w'))
    print('wrote', path)


if __name__ == '__main__':
    if '--tables' in sys.argv:
        write_tables(sys.argv[sys.argv.index('--tables') + 1] if len(sys.argv) > sys.argv.index('--tables') + 1 else 'lh2_tables.json')
        sys.exit()
    print('Checks')
    print(f"  para-H2 at 2 bar: Tsat {T_SAT:.2f} K, latent {(H_VAP-H_LIQ)/1e3:.1f} kJ/kg")
    print(f"  Ic fit, 2.4 um layer: Ic(15 K, 15 T) = {ic_tape(15, 15, 2.4e-6):.0f} A (paper: 700 A)")
    print(f"  Cu lead optimum 300->20 K: {1e3*math.sqrt(L0*(300**2-20**2)):.1f} W/kA; 300->80 K: {1e3*math.sqrt(L0*(300**2-80**2)):.1f} W/kA")
    print(f"  Ti-6Al-4V int k 40->300 K: {int_k(TI64, 40, 300):.0f} W/m;  MLI 300->40 K, 30 layers: {mli_flux(300, 40):.2f} W/m2")
    print(f"  ortho-para extra cooling to 80 K: {ortho_para_extra(80)[0]/1e3:.0f} kJ/kg (x_o,eq={ortho_para_extra(80)[1]:.3f});"
          f" to 300 K: {ortho_para_extra(300)[0]/1e3:.0f} kJ/kg (x_o,eq={ortho_para_extra(300)[1]:.3f})")
    print('\nRated point')
    report(solve())
    print('\nMission (constant-speed propeller, quasi-steady)')
    for name, ld in [('take-off', 1.0), ('climb', 0.85), ('cruise', 0.6), ('descent', 0.15), ('taxi', 0.08)]:
        print(f'-- {name} ({ld:.0%})'); report(solve(load=ld))
    print('\nDescent with LH2 boil-off make-up instead of cryocooler'); report(solve(load=0.15, makeup='boiloff'))
    print('\nRated, He supply 28 K'); report(solve(T_he_supply=28))
    print('\nDescent with ortho-para catalyst'); report(solve(load=0.15, ortho_para=True))
