---
title: Vapour chamber for a 2.5D GPU package
description: Interactive 3D model of a 2.5D GPU-class package (SoC and four HBM stacks on a silicon interposer) cooled by one vapour chamber with a stepped evaporator base and a zoned sintered wick.
---

# {% include icon.html icon="fa-solid fa-cube" %}One vapour chamber for the SoC and its HBM stacks

AI accelerators put a large compute die and several HBM memory stacks side by side on a silicon interposer.
The dies do not finish at the same height, so a flat lid either leaves a thick, resistive gap over the lower die or needs a separate spreader.
Here a single copper–water vapour chamber covers all five dies. Its base is stepped: over the SoC it drops 0.5 mm into a pocket, and over the taller HBM stacks it stays at the raised level, so every die meets the chamber through the same thin TIM.
The wick inside was designed with the same method as our [zoned-wick vapour chamber]({{ '/vapour-chamber/' | relative_url }}): powder size and thickness vary across the plate at constant powder mass, with support pillars and optimised feeding posts.

Drag to orbit, scroll or pinch to zoom, and click any part to read what it does; clicking the wick shows the local powder and thickness. The explode slider separates the layers, and the section slider cuts the model to show the step.

<style>
  #aivc-3d { position: relative; margin: 28px 0 8px; border: 1px solid var(--light-gray); border-radius: 10px; background: color-mix(in srgb, var(--background-alt) 55%, transparent); overflow: hidden; text-align: left; }
  #aivc-3d .av-stage { position: relative; width: 100%; aspect-ratio: 16 / 10; max-height: 78vh; min-height: 340px; touch-action: none; }
  #aivc-3d .av-stage.av-nogl { aspect-ratio: auto; min-height: 150px; padding: 18px; }
  #aivc-3d .av-stage canvas { display: block; width: 100%; height: 100%; cursor: grab; }
  #aivc-3d .av-stage canvas:active { cursor: grabbing; }
  #aivc-3d .av-tags { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
  #aivc-3d .av-tag { position: absolute; transform: translate(-50%, calc(-100% - 10px)); font-family: var(--code); font-size: 11px; color: var(--text); background: var(--panel); border: 1px solid var(--light-gray); border-radius: 4px; padding: 2px 7px; white-space: nowrap; }
  #aivc-3d .av-tag::after { content: ""; position: absolute; left: 50%; top: 100%; width: 1px; height: 10px; background: var(--gray); }
  #aivc-3d .av-legend, #aivc-3d .av-readout { position: absolute; top: 10px; background: var(--panel); border: 1px solid var(--light-gray); border-radius: 6px; padding: 7px 10px; font-size: 12px; line-height: 1.55; color: var(--text); pointer-events: none; }
  #aivc-3d .av-legend { left: 10px; display: grid; gap: 1px; font-family: var(--code); font-size: 11px; }
  #aivc-3d .av-legend em { font-style: normal; color: var(--gray); }
  #aivc-3d .av-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; vertical-align: -1px; }
  #aivc-3d .av-readout { right: 10px; max-width: min(380px, 52%); }
  #aivc-3d .av-readout b { font-weight: 600; }
  #aivc-3d .av-dim { color: var(--gray); font-family: var(--code); font-size: 11px; }
  #aivc-3d .av-txt { color: var(--dark-gray); }
  #aivc-3d .av-ui { display: flex; flex-wrap: wrap; gap: 10px 18px; align-items: center; padding: 12px 14px; border-top: 1px solid var(--light-gray); background: var(--panel); }
  .av-field { display: inline-flex; align-items: center; gap: 8px; font-family: var(--code); font-size: 12px; color: var(--gray); }
  .av-slider input { width: 130px; accent-color: var(--primary); }
  .av-slider b { color: var(--text); font-weight: 500; min-width: 52px; }
  .av-checks label { display: inline-flex; gap: 5px; align-items: center; margin-right: 8px; cursor: pointer; }
  .av-checks input { accent-color: var(--primary); }
  .av-group { display: inline-flex; border: 1px solid var(--light-gray); border-radius: 6px; overflow: hidden; }
  .av-group button { font-family: var(--code); font-size: 12px; color: var(--gray); background: transparent; border: 0; border-right: 1px solid var(--light-gray); padding: 6px 9px; cursor: pointer; }
  .av-group button:last-child { border-right: 0; }
  .av-group button:hover { color: var(--text); }
  .av-group button[aria-pressed="true"] { color: var(--text); background: color-mix(in srgb, var(--primary) 22%, transparent); }
  #aivc-3d:not(.av-ready) { min-height: 360px; display: grid; place-items: center; color: var(--gray); font-family: var(--code); font-size: 12px; }
  #aivc-section { display: grid; grid-template-columns: 1fr; gap: 14px; margin: 14px 0 6px; text-align: left; }
  #aivc-section .av-fig { border: 1px solid var(--light-gray); border-radius: 10px; overflow: hidden; background: color-mix(in srgb, var(--background-alt) 40%, transparent); padding: 6px; }
  #aivc-section .av-plan { max-width: 560px; width: 100%; justify-self: center; }
  #aivc-section canvas { display: block; width: 100%; }
  .av-sw { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; vertical-align: -1px; border: 1px solid var(--light-gray); }
  table th, table td { text-align: left; vertical-align: top; }
  @media (max-width: 700px) {
    #aivc-3d .av-stage { aspect-ratio: 4 / 5; }
    #aivc-3d .av-tag { font-size: 9px; padding: 1px 5px; }
    #aivc-3d .av-legend { font-size: 9.5px; padding: 5px 7px; }
    #aivc-3d .av-readout { top: auto; bottom: 10px; left: 10px; right: 10px; max-width: none; }
    .av-slider input { width: 110px; }
  }
</style>

<div id="aivc-3d">Loading 3D model…</div>

<script type="module" src="{{ '/assets/3d/aivc.js' | relative_url }}"></script>

Lateral dimensions are to scale (1 model unit = 5 mm); heights are exaggerated, as in the original package model, so that the bumps, the step and the wick can be seen. The vapour particles are illustrative.

## Section and wick plan

The section follows the section slider (at y = 0 when the model is not cut). Copper is brown, the wick is coloured by powder size, and pillars and posts are drawn where the section line cuts them. The plan below shows the whole wick: lighter is thinner, the dashed outlines are the dies, the solid square is the SoC pocket and the red line is the section.

<div id="aivc-section"></div>

## The package and the chamber

| Part | Size and assumption |
|---|---|
| SoC | 23 × 23 mm, 700 W (132 W cm⁻²) |
| HBM stacks | Four, 5.5 × 17 mm, 30 W each (32 W cm⁻²); their tops sit 0.5 mm above the SoC top |
| TIM | 50 µm, 0.05 K cm² W⁻¹ (indium-class) on every die |
| Vapour chamber | 80 × 80 mm copper–water, 4 mm side frame, 72 × 72 mm cavity |
| Base | 1 mm copper. Over the SoC the base and cavity floor drop 0.5 mm into a 26 × 26 mm pocket (SoC + 1.5 mm each side) |
| Cavity | 3.5 mm above the floor (4.0 mm in the pocket); vapour gap at least 1.0 mm everywhere |
| Condenser | 0.4 mm, 50 µm wick (porosity 0.5) under a 1 mm lid; cold plate h = 10 000 W m⁻² K⁻¹, coolant 35 °C |
| Total heat load | 820 W |

The 0.5 mm height difference is an assumption made to show the stepped design. Commercial packages often grind the dies to equal height; where they cannot, the step lets one chamber serve both without a thick TIM.

## Design method

The design repeats the steps of our zoned-wick vapour chamber, extended to five heat sources and a stepped floor:

1. **Liquid model.** The evaporator wick is a 0.5 mm grid. Darcy flow with the local thickness and powder gives the capillary pressure deficit $D = P\_v - P\_l$ from

   $$
   -\nabla\cdot\left(\frac{\rho_l K t}{\mu_l}\,\nabla D\right) + g\,D = \frac{q_w}{h_{fg}}
   $$

   where $q\_w$ is the heat flux reaching the wick, from a conduction model of the base, and $g$ is the feed conductance of the pillars and posts that bring condensate down from the condenser wick. The wick-lined side walls feed the edge. Liquid that crosses the step travels 0.5 mm further, down the step wall.
2. **Capillary limit.**

   $$
   Q_\mathrm{cap} = Q \min_x \left[ \frac{2\sigma / r_c(x)}{D(x) + \Delta P_v} \right]
   $$

   with $r\_c = 0.21\,d\_s$ and the vapour pressure drop $\Delta P\_v$ from a two-dimensional model of the vapour gap.
3. **Temperatures.** Two-dimensional conduction in the 1 mm base, fed through the TIM by the dies and cooled through the wick to the saturated vapour; the vapour temperature follows from the condenser wick, lid and cold plate.
4. **Optimisation at constant powder mass.** The copper powder mass is held at that of a uniform 50 µm, porosity 0.5, 0.8 mm wick. The wick thickness and the feeding-post area fraction are updated by optimality criteria, and after each round every cell takes the coarsest powder (50, 100 or 200 µm) whose capillary pressure still exceeds the local deficit at the limit with a 20 % margin. The evaporator pads (each die plus 1 mm) are fixed at 50 µm and 0.6 mm. The post field is finally turned into Ø1 mm posts by error diffusion on a 1.25 mm grid.

## Result

| Design | In-plane capillary limit | In-plane margin at 820 W | SoC top / HBM top |
|---|---|---|---|
| Uniform wick: 50 µm, porosity 0.5, 0.8 mm, same pillars | 2.2 kW | 2.6 | 62 / 52 °C |
| Zoned wick + 119 optimised feeding posts (shown) | 7.9 kW | 9.6 | 62 / 52 °C |
| Zoned wick + 86 posts within 3.5 mm of the dies | 7.8 kW | 9.5 | 62 / 52 °C |
| Control: uniform 50 µm, porosity 0.6, 1.0 mm, same pillars | 6.5 kW | 8.0 | 66 / 53 °C |
| Control: uniform 100 µm, porosity 0.6, 1.0 mm, same pillars | 9.9 kW | 12.0 | 66 / 53 °C |

All designs hold the same copper powder mass to within 5 %. The vapour temperature is 49 °C in all of them. The temperatures are die-top values with the TIM; the junction is hotter by the die's own conduction resistance. Using a literature evaporator resistance of 0.05 K cm² W⁻¹ instead of wick conduction over the dies changes the first three designs by less than 0.2 K and brings the two controls down to the same 62 / 52 °C. The vapour pressure drop is below 20 Pa against a 12 kPa capillary pressure, so the liquid return sets the limit.

| Wick zone (porosity 0.6) | Powder | Thickness | Area |
|---|---|---|---|
| Evaporator pads and the step wall | <span class="av-sw" style="background:#dbe2e4"></span>50 µm | 0.6 mm on the pads, up to 2.6 mm along the step; mean 0.65 mm | 11.9 cm² |
| Everything else | <span class="av-sw" style="background:#5f7686"></span>200 µm | 0.8–2.6 mm, mean 1.05 mm | 39.9 cm² |

Four things stand out:

- **The optimiser grows arteries.** Thick 200 µm channels run from the support pillars straight to the SoC pocket, and a thick band forms along the step wall, so condensate reaches the 700 W die along short, wide paths. The HBM pads need almost nothing: at 30 W each they are fed from the walls and nearby pillars.
- **Only two powders are needed.** Away from the dies the pressure deficit stays far below what even 200 µm powder can hold, so the 100 µm zone shrinks to almost nothing and was merged into the fine zone. That simplifies sintering to two powders.
- **Most of the gain comes from porosity, not zoning.** The zoned wick has porosity 0.6 and the baseline 0.5. At porosity 0.6 a uniform 50 µm wick already reaches 6.5 kW, and a uniform 100 µm wick exceeds the zoned design. What the zoned design offers is a thin 0.6 mm pad, which keeps the SoC about 4 K cooler than the 1.0 mm uniform wicks if heat crosses the wick by conduction alone.
- **Few posts are needed.** Keeping only the 86 posts closest to the dies loses about 1 % of the capillary limit, which makes the chamber easier to build.

The zoned wick raises the in-plane liquid-supply margin about 3.6 times over the porosity-0.5 baseline, with almost no change in temperature. Re-optimised at porosity 0.5, it gains only about 1.4 times (3.1 kW against 2.2 kW). This margin does not show that the SoC pad is safe from dry-out: boiling and vapour venting inside the pad can set a lower limit, which has not been assessed here.

## Assumptions and limits

- In-plane, single-phase liquid supply only. Boiling inside the SoC pad, vapour venting through the pad and the pressure drop in the condenser wick are not modelled. The capillary limit in the table is therefore not the maximum power of the device. The SoC pad is the main uncertainty, because it is large (23 × 23 mm), fed only from its edges and at low vapour pressure (49 °C), and it needs testing.
- Porosity 0.6 is a design assumption, not a measured value. Loosely packed spherical powder is usually denser, so reaching 0.6 may need a pore former.
- The permeability relation assumes near-spherical powder; irregular or dendritic powder would give a lower limit.
- Uniform heat flux over each die; real GPUs have hot spots well above the 132 W cm⁻² average, which local evaporator resistance and spreading in the die would have to cover.
- The support pillars are on a 12 mm grid and kept clear of the dies; their mechanical design against the vacuum load and clamping force is not checked here.
- Water properties at the vapour temperature (IAPWS-95 via CoolProp); horizontal orientation.

## Code

The design script reproduces every number on this page (the uniform-wick controls and the porosity-0.5 case with `--controls`) and writes the data file the 3D model is drawn from.

{%
  include button.html
  link="tools/ai_vc_design.py"
  text="Download ai_vc_design.py"
  icon="fa-solid fa-download"
  style="bare"
%}

{%
  include button.html
  link="https://github.com/bristol-thermal-lab/bristol-thermal-lab.github.io/blob/main/tools/ai_vc_design.py"
  text="View the source on GitHub"
  icon="fa-brands fa-github"
  style="bare"
%}

## References

1. S. W. Chi, *Heat Pipe Theory and Practice: A Sourcebook*, Hemisphere, 1976.
2. A. Faghri, *Heat Pipe Science and Technology*, 2nd ed., Global Digital Press, 2016.
3. G. P. Peterson, *An Introduction to Heat Pipes: Modeling, Testing, and Applications*, Wiley, 1994.
4. M. P. Bendsøe and O. Sigmund, *Topology Optimization: Theory, Methods, and Applications*, Springer, 2003 (optimality-criteria updates).
5. R. W. Floyd and L. Steinberg, "An adaptive algorithm for spatial greyscale", *Proceedings of the Society for Information Display* 17 (1976) 75–77 (error diffusion).
6. W. Wagner and A. Pruß, "The IAPWS formulation 1995 for the thermodynamic properties of ordinary water substance for general and scientific use", *Journal of Physical and Chemical Reference Data* 31 (2002) 387–535.

{%
  include button.html
  link="research"
  text="Our research on cooling for AI chips"
  icon="fa-solid fa-arrow-right"
  flip=true
  style="bare"
%}
