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

## Limits

This is a reduced-order model for exploring trends. It assumes single-phase flow with constant fluid properties, equal flow in every channel, no conduction along the fluid, and no heat loss from the outside of the package. The warning for onset of nucleate boiling compares the wall temperature with the saturation temperature at 1 atm; it does not model boiling. The drawing exaggerates the vertical scale by about three times. Check final designs with a full 3D conjugate CFD model and with measurements.
