---
title: MgH₂ – fuel cell – ORC digital twin
description: Interactive digital twin of a test skid that releases hydrogen from a MgH₂ store, feeds a fuel cell and recovers stack heat with a burner loop and an organic Rankine cycle.
---

# {% include icon.html icon="fa-solid fa-cube" %}MgH₂ hydrogen store, fuel cell and ORC: a digital twin

Magnesium hydride holds 7.6 wt % hydrogen at low pressure, but every kilogram of hydrogen released needs about 37 MJ of heat at 300–400 °C.
Where that heat comes from decides how efficient the whole system is.
This twin puts our coupled model on a test skid drawn to true scale: a MgH₂ reactor heated by a thermal-oil loop, a hydrogen buffer and regulator, a fuel cell (low- or high-temperature PEM, or solid oxide), a hydrogen burner that covers any heat deficit, and a micro-ORC that turns leftover stack heat into power.
The physics runs live in your browser while you change the operating point.

<style>
  .tw-frame { position: relative; margin: 26px 0 10px; border: 1px solid var(--light-gray); border-radius: 10px; overflow: hidden; background: #0c0f12; }
  .tw-frame iframe { display: block; width: 100%; height: min(84vh, 820px); min-height: 560px; border: 0; }
  .tw-bar { display: flex; flex-wrap: wrap; gap: 10px 18px; align-items: center; justify-content: space-between; margin: 0 0 18px; font-family: var(--code); font-size: 12px; color: var(--gray); text-align: left; }
  .tw-bar a { color: var(--primary); }
  table th, table td { text-align: left; vertical-align: top; }
  @media (max-width: 700px) { .tw-frame iframe { height: 78vh; min-height: 480px; } }
</style>

<div class="tw-frame"><iframe id="mgh2-twin" src="{{ '/mgh2-twin/app.html' | relative_url }}" title="MgH₂ – fuel cell – ORC digital twin" loading="lazy" allow="fullscreen" allowfullscreen></iframe></div>
<div class="tw-bar"><span>Drag to orbit · scroll to zoom · click a unit or a tag for details · needs WebGL2</span><a href="{{ '/mgh2-twin/app.html' | relative_url }}" target="_blank" rel="noopener">Open full screen ↗</a></div>

<script>
  // pause the twin's render loop while it is scrolled out of view
  (function () {
    var f = document.getElementById("mgh2-twin");
    if (!f || !("IntersectionObserver" in window)) return;
    new IntersectionObserver(function (e) {
      try { f.contentWindow.postMessage({ twinVisible: e[0].isIntersecting }, location.origin); } catch (err) {}
    }).observe(f);
  })();
</script>

Start with the presets on the left. They are the operating points from our paper: the demonstration point (15 A, 380 °C heat-transfer fluid, 80 L buffer) for each fuel cell, and the TOPSIS-selected optima. Then try the sliders. Time runs 120 times faster than real time by default, so a six-hour discharge takes three minutes.

## What you are looking at

| Tag | Unit | Role in the model |
|---|---|---|
| R-101 | MgH₂ reactor | Annular bed of compacted MgH₂ and expanded natural graphite discs (inner radius 15 mm, outer 65 mm, 400 mm long, 4.0 kg MgH₂, 305 g H₂) around a central thermal-oil tube. The cutaway colours show the live temperature or conversion in 25 radial shells. |
| H-102 | Thermal-oil heater with H₂ burner | Holds the oil at the set temperature. Stack heat is used first if it is hot enough; any deficit is burned from the buffer. The sight glass glows with the burner duty. |
| V-201 / PCV-202 | H₂ buffer and regulator | Sized from 20 to 300 L. The regulator throttles the stack and burner smoothly as the buffer approaches 1.2 bar. |
| FC-301 | Fuel cell | 40 cells; LT-PEMFC (0.70 V, heat at 80 °C), HT-PEMFC (0.62 V, 160 °C) or SOFC (0.78 V, 600 °C). |
| E-401 … E-404 | Micro-ORC | Receives only the stack heat the bed did not take: evaporator, scroll expander and generator, air-cooled condenser, feed pump. |
| CP-001 | Control panel | Its screen shows the live state of the twin. |

The thermal-camera view colours each surface by its modelled temperature; the process overlay animates the hydrogen, thermal-oil, stack-heat and ORC streams at their live flow rates.

## The model

**Bed.** A one-dimensional radial finite-volume model with 25 shells. Each shell stores sensible heat, conducts to its neighbours, and desorbs at a rate set by Arrhenius kinetics and the distance from equilibrium:

$$
\frac{d\alpha_i}{dt} = k_0 \exp\!\left(-\frac{E_a}{R T_i}\right)\,(1-\alpha_i)\,\max\!\left(0,\;1 - \frac{P_\mathrm{bed}}{P_\mathrm{eq}(T_i)}\right),
\qquad
\ln\frac{P_\mathrm{eq}}{P_\mathrm{ref}} = -\frac{\Delta H}{R T} + \frac{\Delta S}{R}
$$

with $\Delta H$ = 74.5 kJ mol⁻¹ and $\Delta S$ = 135 J mol⁻¹ K⁻¹. The inner shell is heated by the oil through a finned wall; the outer shell loses heat through the insulation.

**Buffer and regulator.** The buffer is an ideal gas volume fed by desorption and drawn by the stack and the burner. The regulator supply factor $s$ falls smoothly from 1 to 0 as the buffer pressure approaches 1.2 bar, and a relief valve vents above 15 bar.

**Heat routing.** The stack consumes $N I / 2F$ mol s⁻¹ of hydrogen and rejects heat $\dot Q\_\mathrm{fc} = \dot n\_{\mathrm{H\_2}}\,\mathrm{LHV} - P\_\mathrm{fc}$. If the stack heat is at least 10 K hotter than the oil set point, up to 85 % of it goes to the bed; any remaining demand is met by the H₂ burner at 85 % efficiency. What is left drives the ORC:

$$
P_\mathrm{ORC} = \varepsilon\,\dot Q_\mathrm{left}\,\eta_{II}\left(1 - \frac{T_\mathrm{sink}}{T_\mathrm{fc,heat} - \Delta T_\mathrm{pinch}}\right)
$$

**System efficiency** counts the stack and ORC electricity against the hydrogen actually consumed, corrected for heat still stored in the bed:

$$
\eta_\mathrm{sys} = \frac{E_\mathrm{fc} + E_\mathrm{ORC}}{E_{\mathrm{H_2}} - \Delta U_\mathrm{bed}/\eta_\mathrm{burn}}
$$

The equations are integrated with Heun's method at a step of at most 0.25 s. The browser model is a line-by-line port of the corrected Python model.

## What the twin shows at the paper's demonstration point

Six hours at 15 A, oil at 380 °C, 80 L buffer, fins ×4, insulated shell:

| Fuel cell | η<sub>sys</sub> | Bed conversion ᾱ | H₂ burned for heat | Electricity delivered | of which ORC |
|---|---|---|---|---|---|
| SOFC | 58.5 % | 0.49 | 6.7 % | 2.81 kWh | 0.001 kWh |
| HT-PEMFC | 35.1 % | 0.66 | 36.8 % | 2.46 kWh | 0.27 kWh |
| LT-PEMFC | 36.8 % | 0.66 | 36.8 % | 2.58 kWh | 0.10 kWh |

The SOFC's 600 °C stack heat is hot enough to drive desorption, so the burner barely runs and almost nothing is left for the ORC. PEM stacks reject heat at 80–160 °C, far below the 380 °C the bed needs, so more than a third of the hydrogen is burned to release the rest; their stack heat goes to the ORC instead, which recovers some of the loss. Lowering the oil temperature, raising the fin factor or shrinking the buffer moves these numbers, and the status bar warns when the regulator starts to starve the stack.

## Reference

D. Abdi Lanbaran, …, B. Li, "An efficient metal-hydride desorption–fuel-cell integrated with an ORC-based waste-heat-recovery system: numerical and thermodynamic assessment".

The twin's skid layout follows published hardware: McPhy/CNRS compacted MgH₂–ENG discs, the 1.8 kg and 10 kg MgH₂ tanks of Garrier et al. and Delhomme et al., the SOFC–MgH₂ coupling of Delhomme et al. (2013), commercial HT-PEM stack modules, and micro-ORC modules. The full list with links is under "Real-world references" in the twin's left panel.

{%
  include button.html
  link="research"
  text="Our research on hydrogen storage and integrated energy systems"
  icon="fa-solid fa-arrow-right"
  flip=true
  style="bare"
%}
