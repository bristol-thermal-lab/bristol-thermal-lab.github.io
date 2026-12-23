---
title: A methanol reformer during a load step
description: Interactive model of a packed-bed methanol steam reformer when the load changes, showing the dip in conversion, the CO peak and the hydrogen left for a fuel cell.
---

# {% include icon.html icon="fa-solid fa-cube" %}A methanol reformer during a load step

A fuel cell can change its power in seconds. The reformer that feeds it cannot, because steam reforming absorbs heat and the catalyst bed takes time to warm up or cool down.
When the load rises, more methanol arrives before the bed is hot enough, so some of it leaves unconverted. When the load falls, the bed is briefly too hot for the smaller flow and makes extra CO.
This page solves a packed-bed tube through such a step. Pick a case or move the sliders.

<style>
  #reformer-transient { margin: 26px 0 10px; }
  #reformer-transient:empty::before { content: "Loading the reformer model…"; color: var(--gray); font-family: var(--code); font-size: 12px; }
  #reformer-transient .rt-pre { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }
  #reformer-transient .rt-pre button { font-family: var(--code); font-size: 12px; padding: 7px 12px; border: 1px solid var(--light-gray); border-radius: 8px; background: var(--panel, transparent); color: var(--text); cursor: pointer; }
  #reformer-transient .rt-pre button[aria-pressed="true"] { border-color: var(--primary); box-shadow: inset 0 0 0 1px var(--primary); }
  #reformer-transient .rt-grid { display: grid; grid-template-columns: 290px 1fr; gap: 22px; text-align: left; }
  #reformer-transient .rt-ctl { display: grid; gap: 6px; align-content: start; font-family: var(--code); font-size: 12px; color: var(--gray); }
  #reformer-transient .rt-ctl label { display: grid; grid-template-columns: 1fr auto; }
  #reformer-transient .rt-ctl output { color: var(--text); }
  #reformer-transient .rt-ctl input { grid-column: 1 / -1; width: 100%; accent-color: var(--primary); }
  #reformer-transient .rt-cards { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; align-content: start; }
  #reformer-transient .rt-card { background: var(--panel, transparent); border: 1px solid var(--light-gray); border-radius: 8px; padding: 8px 12px; font-family: var(--code); }
  #reformer-transient .rt-card span { display: block; font-size: 11px; color: var(--gray); }
  #reformer-transient .rt-card b { display: block; font-size: 20px; font-weight: normal; color: var(--text); }
  #reformer-transient .rt-card small { font-size: 11px; color: var(--gray); }
  #reformer-transient .rt-charts { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 20px; }
  #reformer-transient figure { margin: 0; background: var(--panel, transparent); border: 1px solid var(--light-gray); border-radius: 8px; padding: 10px; min-width: 0; }
  #reformer-transient canvas { width: 100%; height: 250px; display: block; }
  #reformer-transient figcaption { font-family: var(--code); font-size: 11px; color: var(--gray); margin-top: 6px; text-align: left; }
  table th, table td { text-align: left; vertical-align: top; }
  @media (max-width: 900px) { #reformer-transient .rt-grid, #reformer-transient .rt-charts { grid-template-columns: 1fr; } }
  mjx-container[display="true"] { max-width: 100%; overflow-x: auto; overflow-y: hidden; }
</style>

<div id="reformer-transient"></div>
<script type="module" src="{{ '/assets/3d/reformer-transient.js' | relative_url }}"></script>

A load of 100 % means 100 kg of catalyst per mol/s of methanol, and 50 % means 200 kg s/mol.
The feed enters at 250 °C and 3 bar.

## What the model shows

The numbers are for the starting case, a tube of 20 mm bore and 0.5 m length.

- **Ramp up, 50 to 100 %.** Conversion drops from 85 % to 65 % at once and takes about 30 s to come back, even though the wall steps to its new temperature with the load.
- **Slow heating makes the dip last longer, not much deeper.** With a 60 s lag in the wall temperature, recovery takes about 2 minutes.
- **A fuel cell feels this as missing hydrogen.** With a stoichiometry of 1.25 and a current that follows the load at once, the 60 s lag leaves the cell short of hydrogen for about 25 s. The current has to rise more slowly, or a battery has to cover the gap.
- **Ramp down, 100 to 50 %.** Dry-gas CO jumps to 0.8 %, about twice its new steady value, then falls as the bed cools.
- **Keeping the wall hot at part load removes the dip.** The price is more CO before the step, 1.0 % instead of 0.4 %.

## How far to trust it

Grenko et al. [1] simulated the same steps with a two-dimensional model of four tubes, and the starting case is one of them. The wall heat transfer here is tuned to the recovery time of that tube.
CO peaks after a ramp down come out too high in long tubes, so treat them as an upper estimate.
The same group has since tested a two-dimensional dynamic model against experiments [3]. This page has not been compared with those data.

## The model

**Kinetics.** Peppley et al. [2] describe steam reforming, the water–gas shift and methanol decomposition on Cu/ZnO/Al₂O₃ with a dual-site surface mechanism. All three reactions are reversible.
The activity is scaled so that an isothermal bed at 228 °C and 200 kg s/mol converts 95 % of the methanol, the design point used in the paper.

**Bed.** One temperature describes gas and catalyst at each point along the tube:

$$
\left[\rho_b c_s + \varepsilon C c_p\right]\frac{\partial T}{\partial t} = -\sum_j N_j c_{p,j}\,\frac{\partial T}{\partial z} + \rho_b \sum_k (-\Delta H_k)\, r_k + \frac{4U}{d}\,(T_w - T)
$$

Here $\rho_b c_s$ is the heat capacity of the bed, $N_j$ the molar flux of species $j$ and $T_w$ the wall temperature.
The gas composition is taken as steady at each instant, because gas crosses the bed much faster than the bed changes temperature.

**Wall heat transfer.** $U$ lumps the wall film and the radial conduction of the bed, both from packed-bed correlations. It is multiplied by 2, a factor chosen to match the recovery time that Grenko et al. [1] give for the tube of the starting case. It is kept for every other tube.

## Limits of the model

| Limit | Effect |
|---|---|
| No radial temperature profile | The core of a wide tube is colder than the average, and CO peaks in long tubes come out too high. |
| Wall temperature is imposed | A real burner runs on the fuel cell's off-gas, so its heat also changes with the load. The lag slider only imitates this. |
| Assumed values | The paper does not state its steam-to-carbon ratio or bed properties in full. This page assumes a ratio of 1.5 at the start, a voidage of 0.4 and a bed density of 1200 kg/m³. |
| No pellet diffusion or pressure drop | Both would lower the conversion somewhat, mainly at high load. |
| Above 260 °C | Outside the range Peppley et al. fitted (160–260 °C). |

## References

1. B. Grenko, W. de Jong, R. van de Ketterij and L. van Biert, "Dynamic modelling of methanol steam reforming to hydrogen in a packed bed reactor for shipboard fuel cells", *Chem. Eng. J.* 507 (2025) 160623. [doi:10.1016/j.cej.2025.160623](https://doi.org/10.1016/j.cej.2025.160623)
2. B. A. Peppley, J. C. Amphlett, L. M. Kearns and R. F. Mann, "Methanol–steam reforming on Cu/ZnO/Al₂O₃ catalysts. Part 2. A comprehensive kinetic model", *Appl. Catal. A* 179 (1999) 31–49.
3. B. Grenko, L. van Biert, R. van de Ketterij and W. de Jong, "Experimental validation of a dynamic 2D model for catalytic methanol steam reforming in a fixed bed reactor", *Chem. Eng. J.* 545 (2026) 179613. [doi:10.1016/j.cej.2026.179613](https://doi.org/10.1016/j.cej.2026.179613)

{%
  include button.html
  link="reformate-htpem"
  text="What the reformate does to the fuel cell"
  icon="fa-solid fa-arrow-right"
  flip=true
  style="bare"
%}
