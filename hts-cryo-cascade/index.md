---
title: LH₂ cold cascade for a superconducting powertrain
description: Interactive model of how liquid hydrogen, on its way to a fuel cell, cools a 2 MW REBCO-stator motor, an HTS link and a cryogenic GaN inverter, with component models from published data.
---

# {% include icon.html icon="fa-solid fa-snowflake" %}The LH₂ cold cascade of a superconducting powertrain

A hydrogen-electric aircraft that stores its fuel as a liquid carries its own cryogen.
The hydrogen leaves the tank at about 23 K and must reach the fuel cell near room temperature, and on the way it can absorb the heat of every cryogenic component in the powertrain: a superconducting motor, a superconducting cable, and power electronics that run better when cold.
Airbus's Cryoprop demonstrator follows this route, with liquid hydrogen cooling a helium loop that in turn cools the cables, the power electronics and a 2 MW-class superconducting motor.

The catch is that the hydrogen flow follows the fuel cell's power, while some of the cryogenic heat does not.
This page models the whole cascade, component by component, so you can see where the cold runs out and what it costs to make up the difference.

<style>
  .tw-frame { position: relative; margin: 26px 0 10px; border: 1px solid var(--light-gray); border-radius: 10px; overflow: hidden; background: #070d16; }
  .tw-frame iframe { display: block; width: 100%; height: 1320px; border: 0; }
  .tw-bar { display: flex; flex-wrap: wrap; gap: 10px 18px; align-items: center; justify-content: space-between; margin: 0 0 18px; font-family: var(--code); font-size: 12px; color: var(--gray); text-align: left; }
  .tw-bar a { color: var(--primary); }
  table th, table td { text-align: left; vertical-align: top; }
  @media (max-width: 900px) { .tw-frame iframe { height: 2000px; } }
  @media (max-width: 600px) { .tw-frame iframe { height: 2800px; } }
</style>

<div class="tw-frame"><iframe id="cc-lab" src="{{ '/hts-cryo-cascade/app.html' | relative_url }}" title="LH2 cold cascade for a superconducting powertrain" loading="lazy" allow="fullscreen" allowfullscreen></iframe></div>
<div class="tw-bar"><span>Drag to rotate · scroll to zoom · press "Fly the mission" to run a 128-minute flight · needs WebGL2</span><a href="{{ '/hts-cryo-cascade/app.html' | relative_url }}" target="_blank" rel="noopener">Open full screen ↗</a></div>

<script>
  (function () {
    var f = document.getElementById("cc-lab");
    if (!f) return;
    window.addEventListener("message", function (e) {
      var d = e.data;
      if (e.origin === location.origin && e.source === f.contentWindow && d && typeof d.fsHeight === "number") {
        f.style.height = Math.max(600, d.fsHeight) + "px";
      }
    });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (en) {
        try { f.contentWindow.postMessage({ twinVisible: en[0].isIntersecting }, location.origin); } catch (err) {}
      }).observe(f);
    }
  })();
</script>

## What the model shows

**At take-off the hydrogen has cold to spare.** At 2 MW shaft power the fuel cell draws about 121 kg/h of hydrogen. Boiling it and warming it to 38 K can absorb about 20 kW, more than five times the 3.8 kW the helium loop collects from the motor and the link. The inverter's 10 kW of loss is absorbed too, mostly while the hydrogen is still boiling.

**In descent and taxi it does not.** Most of the motor's cryogenic heat is magnetisation loss in the REBCO stator tapes, driven by the rotor field sweeping past them at 333 Hz. With a constant-speed propeller that loss barely changes with throttle, but the hydrogen flow falls with the fuel cell's power. At 15 % power the hydrogen can take only 3.3 kW below 38 K, so about 0.5 kW must be removed some other way. A cryocooler at 33 K needs roughly 40 W of electrical input per watt of heat lifted, so this 0.5 kW deficit costs about 20 kW of fuel-cell power. Over the modelled mission the deficit lasts 38 minutes.

**Colder is not always better.** Lowering the helium supply temperature raises the tapes' critical current, which in this partial-penetration regime reduces the magnetisation loss. But it also narrows the temperature range over which the hydrogen can absorb heat, and any make-up cooling becomes more expensive. Try the He supply slider during descent.

**Catalysing ortho–para conversion does not rescue the motor stage.** Below 40 K the equilibrium ortho fraction is close to zero, so the conversion only adds cooling capacity in the warmer inverter stage, where there is already a surplus.

## Component models

Every component uses a published model or published data. The table states what each one rests on.

| Component | Model | Source of numbers |
|---|---|---|
| Reference motor | 2 MW, 1000 rpm, 40 poles (333 Hz), REBCO stator of 48 coils × 4 turns × 27 parallel 4 mm tapes, 1308 A peak phase current, coils at 40 K | Pardo, Colle, Dorget and Ahmed, AC loss modelling in a 2 MW-class REBCO HTS motor for hydrogen-electric aircraft, arXiv:2602.19731 (2026) |
| REBCO critical current | $I\_c(B,T)$ fit to Faraday Factory tape: power-law field dependence with temperature-scaled $I\_{c0}$, $B\_0$ and $B\_\mathrm{irr}$; reproduces the stated 700 A at 15 K, 15 T | arXiv:2411.18124, Table III; scaled to a 1 µm superconducting layer |
| Stator AC loss | Norris thin-strip transport loss plus Brandt thin-strip magnetisation loss. The effective perpendicular field amplitude (33 mT) is fitted so the reference point gives the 3.5 kW computed in the finite-element study; the slider rescales that anchor | Norris (1970); Brandt and Indenbom (1993) |
| HTS AC link | Norris transport loss, 10 tapes per phase, plus 1 W/m static heat in-leak (assumed) | — |
| Torque tube | Thin-walled Ti-6Al-4V tube sized for rated torque at 150 MPa shear, conduction from 300 K integrated over the NIST $k(T)$ fit; supports add 30 % | NIST cryogenic material properties |
| Cryostat radiation | Modified Lockheed MLI equation, 30 layers at 20 layers/cm | Lockheed coefficients for unperforated DAM with silk net |
| Current leads | Copper leads at the Wiedemann–Franz optimum, $\dot Q/I = \sqrt{L\_0 (T\_h^2 - T\_c^2)}$ = 45 W/kA from 300 to 80 K, intercepted in the inverter cold box | Standard result; matches the 40–50 W/kA quoted for optimised leads |
| Rotor eddy loss, joints | 5 W rotor eddy loss with a low-ripple drive; 12 W terminal resistance | NASA HEMM drive study (< 5 W); Pardo et al. (< 12 W) |
| Helium loop | 15 bar, 10 K rise, 0.3 bar pressure drop, cold circulator at 50 % efficiency whose work enters the loop | Gaseous He at 35 K was NASA's choice for its cryogenic motor study |
| Cryogenic inverter | GaN, 1 % loss at 300 K, 60 % conduction. On-resistance scales as $(T/300)^{1.4}$, about 7× lower at 77 K | GaN HEMTs show 5–8× lower $R\_\mathrm{on}$ at cryogenic temperature (ORNL/UTK; Oxford) |
| Cryocooler | $W = \dot Q\,(T\_h - T\_c)/(\eta\_\mathrm{fc} T\_c)$ with 20 % of Carnot | NASA 20 K cryocooler: 17.7 % of Carnot |
| Hydrogen and helium | Real-fluid enthalpy of para-hydrogen at 2 bar and helium at 15 bar | CoolProp |
| Ortho–para | Equilibrium heat of conversion from the rotational partition function ($\theta\_r$ = 85.4 K) | Statistical mechanics |

## How the cascade is solved

The fuel cell sets the hydrogen flow,

$$
\dot m_{\mathrm{H_2}} = \frac{P_\mathrm{fc}}{\eta_\mathrm{fc}\,\mathrm{LHV}},
\qquad
P_\mathrm{fc} = \frac{P_\mathrm{shaft}}{\eta_\mathrm{m}} + P_\mathrm{AC} + P_\mathrm{inv}(T_\mathrm{inv}) + P_\mathrm{cryocooler} + P_\mathrm{circulator},
$$

so make-up cooling feeds back into the hydrogen flow, and the model iterates until both agree.

**Stage 1 (HX1, helium loop).** The hydrogen can leave at no more than the helium return temperature minus the pinch, which caps the heat it can take:

$$
\dot Q_{1,\max} = \dot m_{\mathrm{H_2}}\,\left[h(T_\mathrm{He,ret} - \Delta T_\mathrm{pinch}) - h_\mathrm{liq}\right],
\qquad
\dot Q_\mathrm{def} = \max\left(0,\ \dot Q_1 - \dot Q_{1,\max}\right).
$$

**Stage 2 (inverter cold box).** The cold plate stays at its set point while the hydrogen has cold to spare. If it runs short, the plate temperature floats up until the hydrogen's capacity matches the inverter's loss, which itself rises with temperature.

**Stage 3.** Fuel-cell waste heat warms the hydrogen to 300 K. This is a free radiator: 135 kW at take-off.

## Quench transient

The panel under the cascade follows one stator coil, the 27-tape bundle wound four turns (3.6 m), through a quench. It solves the one-dimensional heat balance along the conductor,

$$
C(T)\,\frac{\partial T}{\partial t} = \frac{\partial}{\partial x}\!\left(K(T)\,\frac{\partial T}{\partial x}\right) + q_\mathrm{AC}(T) + \left\langle \frac{\rho_\mathrm{Cu}(T)}{A_\mathrm{Cu}}\,\lvert i\rvert\,\max\!\left(0,\ \lvert i\rvert - I_c(T)\right)\right\rangle_\mathrm{cycle} + q_\mathrm{pulse} - hP\,(T - T_\mathrm{gas}),
$$

where the current above $I\_c$ is pushed into the copper stabiliser and the Joule heat is averaged over one 333 Hz cycle. The AC loss $q\_\mathrm{AC}$ is the same calibrated Norris and Brandt loss as in the cascade, so it changes as the tapes warm. Heat capacity and conductance per metre combine copper (NIST OFHC fits, RRR 100), Hastelloy C-276 substrate (values approximated from Lu, Choi and Zhou, 2008) and 8 mm² of G-10 potting per metre (NIST fit; the potting area is an assumption). Copper resistivity uses a Bloch–Grüneisen phonon term scaled to 1.54 × 10⁻⁸ Ω m at 273 K, plus the residual resistivity for RRR 100. Magnetoresistance is neglected, which makes hot-spot temperatures somewhat optimistic.

Protection works as in a real drive. The resistive voltage over the coil must exceed a threshold for 10 ms, then the inverter ramps the current down with a time constant $\tau$.

What it shows:

- **The reference stator is very stable.** With 27 tapes sharing 1.3 kA, each tape runs at under 10 % of its critical current, the current-sharing temperature is 72 K, and a local heat pulse of several joules dies away without a quench.
- **Its weak point is the coolant, not a disturbance.** If the helium stops circulating at full load, the stator's 20 W/m of AC loss warms the potted winding from 40 K to the current-sharing temperature in about 6 s. That is the window for detecting the flow failure and derating. Because the whole coil warms together, the quench is uniform and easy to detect.
- **A lean conductor behaves like a classic HTS magnet.** With 6 tapes, the copper carries over 2700 A/mm² once the tape goes normal. The normal zone creeps along at tens of mm/s, which is the same order as the 3–8 mm/s measured in REBCO pancake coils at 30–50 K. The hot spot therefore heats quickly while the resistive voltage stays small. Detection threshold and dump time constant now decide whether the coil survives: try $\tau$ = 0.5 s, or turn protection off.

The propagation velocity shown beside the simulated one is Wilson's adiabatic estimate, $v = (I/C)\sqrt{\rho K / (A\_\mathrm{Cu}(T\_t - T\_0))}$ with properties at $T\_t = (T\_\mathrm{cs} + T\_c)/2$. The solver source is [quench.js](https://github.com/bristol-thermal-lab/bristol-thermal-lab.github.io/blob/main/hts-cryo-cascade/quench.js).

## Limits

- The AC loss magnitude is anchored to one finite-element result. Its trends with temperature and current come from thin-strip theory, which ignores the shielding between stacked tapes and the armature's own field.
- The quench model follows one coil in one dimension: no turn-to-turn heat flow, equal current sharing between the tapes of a bundle, and no magnetoresistance. After the current is dumped, the rotor field keeps sweeping the stator, so magnetisation loss continues until the motor stops.
- Flight phases are treated as steady states. The thermal mass of the motor and of the helium inventory would smooth the transitions.
- The layout and pipe lengths in the 3D view are schematic. Tank pressure is fixed at 2 bar, and tank heat leak and boil-off management are not modelled.
- The source code, in Python with the same equations, is at [tools/lh2_cryo_cascade.py](https://github.com/bristol-thermal-lab/bristol-thermal-lab.github.io/blob/main/tools/lh2_cryo_cascade.py). The browser version reproduces it to the digits printed.

## References

1. E. Pardo, A. Colle, R. Dorget, M. E. Ahmed, "AC loss modelling in a 2 MW-class REBCO high temperature superconducting motor for hydrogen-electric aircraft", [arXiv:2602.19731](https://arxiv.org/abs/2602.19731), 2026.
2. "Influence of critical current distribution on operation, quench detection and protection of HTS pancake coils", [arXiv:2411.18124](https://arxiv.org/abs/2411.18124) (REBCO $J\_c(B,T)$ fit).
3. J. J. Scheidler et al., "Conclusions of a cryogenic motor configuration study for aircraft propulsion", NASA, [ITEC 2026](https://ntrs.nasa.gov/citations/20260002305).
4. NASA High-Efficiency Megawatt Motor: [thermal design of the conductively cooled HTS rotor](https://tfaws.nasa.gov/wp-content/uploads/TFAWS23-CR-6-Presentation.pdf) and [drive design for rotor loss minimisation](https://ntrs.nasa.gov/citations/20220008866).
5. NIST cryogenic material properties: [Ti-6Al-4V](https://trc.nist.gov/cryogenics/materials/Ti6Al4V/Ti6Al4V_rev.htm).
6. B. T. Nugent et al., "Characterization testing of a 20 Kelvin cryocooler for space applications", [NASA](https://ntrs.nasa.gov/api/citations/20260005078/downloads/NUGENT_Updated.pdf).
7. "SiC and GaN devices with cryogenic cooling", [IEEE Open Journal of Power Electronics](https://www.osti.gov/biblio/1817397), 2021.
8. NIST cryogenic material properties: [OFHC copper](https://trc.nist.gov/cryogenics/materials/OFHC%20Copper/OFHC_Copper_rev1.htm) and [G-10 CR](https://trc.nist.gov/cryogenics/materials/G-10%20CR%20Fiberglass%20Epoxy/G10CRFiberglassEpoxy_rev.htm).
9. J. Lu, E. S. Choi, H. D. Zhou, "Physical properties of Hastelloy C-276 at cryogenic temperatures", J. Appl. Phys. 103, 064908 (2008).
10. Quench behaviour of a REBCO impregnated pancake coil with 75 µm copper stabiliser, normal-zone propagation 3–8 mm/s at 30–50 K, [ICEC/ICMC 2014](https://indico.cern.ch/event/244641/contributions/1563370).
11. M. Bonura, C. Senatore, "An equation for the quench propagation velocity valid for high field magnet use of REBCO coated conductors", [arXiv:1606.05073](https://arxiv.org/abs/1606.05073); M. N. Wilson, Superconducting Magnets, Oxford, 1983.
12. Airbus, [Cryoprop superconducting propulsion demonstrator](https://airbus.com/en/newsroom/press-releases/2024-05-airbus-takes-superconductivity-research-for-hydrogen-powered), 2024.

{%
  include button.html
  link="research"
  text="Our research on hydrogen fuel cells for clean aviation"
  icon="fa-solid fa-arrow-right"
  flip=true
  style="bare"
%}
