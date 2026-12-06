---
title: Diamond microchannel heat sink with a live junction-temperature solver
description: Interactive 3D model of a diamond microchannel heat sink under a GPU + HBM power map, with a two-layer conjugate solver that returns junction temperature, the thermal budget from coolant to junction, and a parametric channel sweep.
---

# {% include icon.html icon="fa-solid fa-cube" %}Diamond microchannel heat sink: from coolant to junction

Diamond conducts heat about five times better than copper, so a diamond heat sink spreads a hotspot sideways before the coolant has to remove it.
Whether that matters for the chip depends on everything between the junction and the coolant: the die itself, the thermal interface material (TIM), the base of the sink, the fins and the coolant temperature rise.
This model solves all of these together in your browser and reports the junction temperature, not just the temperature of the heat-sink surface.

<style>
  .tw-frame { position: relative; margin: 26px 0 10px; border: 1px solid var(--light-gray); border-radius: 10px; overflow: hidden; background: #030812; }
  .tw-frame iframe { display: block; width: 100%; height: min(84vh, 820px); min-height: 560px; border: 0; }
  .tw-bar { display: flex; flex-wrap: wrap; gap: 10px 18px; align-items: center; justify-content: space-between; margin: 0 0 18px; font-family: var(--code); font-size: 12px; color: var(--gray); text-align: left; }
  .tw-bar a { color: var(--primary); }
  table th, table td { text-align: left; vertical-align: top; }
  @media (max-width: 700px) { .tw-frame iframe { height: 82vh; min-height: 520px; } }
</style>

<div class="tw-frame"><iframe id="diamond-mc" src="{{ '/diamond-microchannel/app.html' | relative_url }}" title="Diamond microchannel heat sink with a junction-temperature solver" loading="lazy" allow="fullscreen" allowfullscreen></iframe></div>
<div class="tw-bar"><span>Drag to orbit · scroll or pinch to zoom · hover or tap for local values · needs WebGL</span><a href="{{ '/diamond-microchannel/app.html' | relative_url }}" target="_blank" rel="noopener">Open full screen ↗</a></div>

<script>
  // pause the model's render loop while it is scrolled out of view
  (function () {
    var f = document.getElementById("diamond-mc");
    if (!f || !("IntersectionObserver" in window)) return;
    new IntersectionObserver(function (e) {
      try { f.contentWindow.postMessage({ twinVisible: e[0].isIntersecting }, location.origin); } catch (err) {}
    }).observe(f);
  })();
</script>

The default case is a 20 × 12 mm CVD-diamond sink with 30 channels (200 µm wide, 400 µm deep) carrying water at 1 m/s and 25 °C, under a GPU die and four HBM stacks with three hotspots (130 W in total).
The tabs on the right change the coolant, the channel geometry, the power map, the die and the TIM.
The field buttons at the bottom switch between temperature, velocity, pressure, heat flux and structure; the section slider in **View** cuts across the channels to show the fin comb.

## What you can change

| Tab | Inputs | What to look for |
|---|---|---|
| Coolant | Water, 50 % ethylene glycol–water or HFE-7100; mean channel velocity; inlet temperature | Reynolds number and flow regime, coolant temperature rise, pumping power |
| Geometry | Sink material (diamond, SiC, Cu, AlN, Si); channel count, width and depth; base thickness | Fin efficiency, area enhancement, spreading length $\lambda = \sqrt{k\_s t / U}$ |
| Heat | GPU + HBM, two dies in series along the flow, single hotspot, uniform, or your own hotspots placed by clicking the model | How upstream dies pre-heat the coolant for downstream ones |
| Package | Die material (Si, SiC, GaN, β-Ga₂O₃) and thickness; TIM type or resistance | The thermal budget bar: which layer sets the junction temperature |
| Optimise | Pressure-drop limit and allowable junction temperature | A 110-design sweep of channel count × depth, each a full conjugate solve, plotted against pumping power |

## The model

**Channel hydraulics.** For each design the model computes the hydraulic diameter and aspect ratio of the rectangular channel. In laminar flow it uses the Shah and London correlations for $f\,\mathrm{Re}$ and the fully developed Nusselt number (H1 boundary condition), with a Graetz-number correction for the thermally developing entrance. Above $\mathrm{Re} = 2300$ it switches to the Petukhov friction factor and the Gnielinski correlation. Fin efficiency $\eta = \tanh(mH\_c)/(mH\_c)$ with $m = \sqrt{2h/(k\_s w\_f)}$ gives an effective heat transfer coefficient per unit footprint, $h\_\mathrm{eff} = h\,(w\_c + 2\eta H\_c)/p$, which is placed in series with conduction through the base, $U = (1/h\_\mathrm{eff} + t\_b/k\_s)^{-1}$. The pressure drop is the friction loss plus an inlet and outlet loss of 1.5 dynamic heads.

**Two conducting layers.** The die (or HBM stack) and the sink are each solved as a 2D plane on a 96 × 56 grid. Heat is generated at the junction of a back-side-cooled flip-chip die:

$$
k\_d t\_d \nabla^2 T\_j - g\,(T\_j - T\_s) + q'' = 0, \qquad g = \left(\frac{t\_d}{k\_d} + R''\_\mathrm{TIM}\right)^{-1}
$$

$$
k\_s t\_\mathrm{eff} \nabla^2 T\_s - U\,(T\_s - T\_f) + g\,(T\_j - T\_s) = 0
$$

The die conducts sideways only within its own footprint, so separate dies do not share heat through the die layer. HBM stacks use an effective through-stack conductivity of 60 W m⁻¹ K⁻¹ over 720 µm.

**Coolant.** Each row of cells owns its share of channels. The fluid temperature is marched from inlet to outlet by an energy balance, so channels under a hotspot run hotter than their neighbours. The planes and the coolant are relaxed together by successive over-relaxation until the largest change per sweep is below 4 × 10⁻⁴ K.

**Thermal budget.** At the hottest junction cell the rise above the inlet is split into the coolant temperature rise, convection plus base conduction, the TIM and the die. The TIM and die shares are divided in proportion to their 1D resistances.

## The same heat sink as an RC circuit

Heat conduction obeys the same equations as current in a resistor network: temperature plays the part of voltage, heat flow the part of current, thermal resistance R the part of electrical resistance, and heat capacity C = ρcV the part of capacitance.
The model below rebuilds the heat sink in exactly that form. Every 0.5 × 0.5 mm cell becomes a ladder of resistors and capacitors running from the junction through the die, the TIM, the diamond base and the fins to the coolant. The junction power is a current source, the inlet temperature is a voltage source, and the coolant carrying heat downstream is a one-way advection element.
It reads its inputs from the model above, so any change you make there is picked up here: same coolant, channels, power map, die and TIM.

<div class="tw-frame"><iframe id="diamond-rc" src="{{ '/diamond-microchannel/rc.html' | relative_url }}" title="Thermal RC network of the diamond microchannel heat sink" loading="lazy" allow="fullscreen" allowfullscreen></iframe></div>
<div class="tw-bar"><span>Drag to orbit · click the map to move the drawn window · hover or tap a part for its value</span><a href="{{ '/diamond-microchannel/rc.html' | relative_url }}" target="_blank" rel="noopener">Open full screen ↗</a></div>

<script>
  (function () {
    var f = document.getElementById("diamond-rc");
    if (!f || !("IntersectionObserver" in window)) return;
    new IntersectionObserver(function (e) {
      try { f.contentWindow.postMessage({ twinVisible: e[0].isIntersecting }, location.origin); } catch (err) {}
    }).observe(f);
  })();
</script>

The full network has 40 × 24 cells and 4,800 nodes. Drawing every part would hide the structure, so the 3D view shows a 6 × 4-cell window of the network, centred on the hottest junction. You can move it on the map. Dashed stubs at the edge of the window are connections to the rest of the network, which is solved but not drawn.

The solver works in three ways:

- **Live transient.** Backward-Euler time steps on the full network, with a banded LU factorisation computed once (about 50 ms). Each step then costs about 1.5 ms. The oscilloscope follows the hottest cell under DC, step or pulsed power.
- **Step response Z<sub>th</sub>(t).** Time steps that double from 0.4 µs to 3 s, with the network refactorised at each new step size.
- **Thermal impedance |Z<sub>th</sub>(jω)|.** A Foster RC network fitted to the step response with non-negative least squares, then evaluated in the frequency domain. This is the same route that the JEDEC JESD51-14 transient method uses.

### Choosing the grid

The cell size was chosen by a grid-convergence study. The junction temperature rise was solved for eight design cases on grids from 20 × 12 to 120 × 72 cells, and each result was compared with the 120 × 72 solution.

| Case | 20 × 12 (1 mm) | 30 × 18 | **40 × 24 (0.5 mm)** | 50 × 30 |
|---|---|---|---|---|
| Default (GPU + HBM, Si, indium) | −1.8 % | 0.0 % | **−0.1 %** | +0.2 % |
| Grease TIM (0.15 K·cm²/W) | −0.9 % | −0.1 % | **−0.2 %** | 0.0 % |
| β-Ga₂O₃ die | −5.1 % | −1.7 % | **−0.7 %** | −0.6 % |
| Single hotspot, ×6 peak | −2.8 % | −1.4 % | **−1.2 %** | −0.5 % |
| Tandem dies | −1.6 % | −0.4 % | **−0.2 %** | −0.1 % |
| HFE-7100 coolant | −0.2 % | +0.1 % | **0.0 %** | +0.1 % |
| 60 channels, 4 m/s | −3.8 % | −0.4 % | **−0.5 %** | 0.0 % |
| Silicon sink | +2.1 % | +0.5 % | **+0.5 %** | 0.0 % |
| Banded LU time (laptop, one core) | 7 ms | 19 ms | **49 ms** | 134 ms |

The 40 × 24 grid keeps the error within 1.2 % in every case, and within 0.7 % in all but the sharpest hotspot. Its 0.5 mm cells also line up with the edges of the 9 × 7 mm GPU die. The next grid up does not reduce the error consistently but almost triples the cost, so 40 × 24 is the best balance between accuracy and speed. At the default settings the RC network gives T<sub>j,max</sub> = 71.2 °C, against 71.0 °C from the model above, which treats the coolant temperature in each cell slightly differently.

## Limits

This is a reduced-order model for exploring trends. It assumes single-phase flow with constant fluid properties, equal flow in every channel, no conduction along the fluid, and no heat loss from the outside of the package. The warning for onset of nucleate boiling compares the wall temperature with the saturation temperature at 1 atm; it does not model boiling. The drawing exaggerates the vertical scale by about three times. Check final designs with a full 3D conjugate CFD model and with measurements.
