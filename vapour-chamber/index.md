---
title: Vapour chamber
description: Interactive 3D cutaway of a copper–water vapour chamber with a zoned sintered wick, support pillars and optimised feeding posts.
---

# {% include icon.html icon="fa-solid fa-cube" %}Vapour chamber with a zoned wick

A 200 × 100 × 8 mm copper–water vapour chamber spreading 300 W from a 10 × 10 mm chip at its centre.
The model is our v0.2 zoned design, drawn at true scale: a sintered copper wick whose powder size and thickness change across the plate, support pillars that hold the lid, and slender feeding posts that carry condensate straight down to the evaporator.
Drag to orbit, scroll or pinch to zoom, and hover over or tap any point to read the local wick thickness, powder size and vapour gap.

<style>
  #vaporchamber-3d { position: relative; margin: 28px 0 8px; border: 1px solid var(--light-gray); border-radius: 10px; background: color-mix(in srgb, var(--background-alt) 55%, transparent); overflow: hidden; }
  #vaporchamber-3d .vc-stage { position: relative; width: 100%; aspect-ratio: 16 / 10; max-height: 78vh; min-height: 340px; touch-action: none; }
  #vaporchamber-3d .vc-stage canvas { display: block; width: 100%; height: 100%; cursor: grab; }
  #vaporchamber-3d .vc-stage canvas:active { cursor: grabbing; }
  #vaporchamber-3d .vc-tags { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
  #vaporchamber-3d .vc-tag { position: absolute; transform: translate(-50%, calc(-100% - var(--lead, 8px))); font-family: var(--code); font-size: 11px; letter-spacing: 0.5px; color: var(--text); background: var(--panel); border: 1px solid var(--light-gray); border-radius: 4px; padding: 2px 7px; white-space: nowrap; }
  #vaporchamber-3d .vc-tag::after { content: ""; position: absolute; left: 50%; top: 100%; width: 1px; height: var(--lead, 8px); background: var(--gray); }
  #vaporchamber-3d .vc-legend, #vaporchamber-3d .vc-readout { position: absolute; top: 10px; background: var(--panel); border: 1px solid var(--light-gray); border-radius: 6px; padding: 7px 10px; font-size: 12px; line-height: 1.5; color: var(--text); pointer-events: none; }
  #vaporchamber-3d .vc-legend { left: 10px; display: grid; gap: 1px; font-family: var(--code); font-size: 11px; }
  #vaporchamber-3d .vc-legend em { font-style: normal; color: var(--gray); }
  #vaporchamber-3d .vc-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; vertical-align: -1px; }
  #vaporchamber-3d .vc-ramp { display: inline-flex; align-items: center; gap: 6px; }
  #vaporchamber-3d .vc-ramp b { display: block; width: 90px; height: 8px; border-radius: 3px; }
  #vaporchamber-3d .vc-readout { right: 10px; max-width: min(330px, 46%); }
  #vaporchamber-3d .vc-readout b { font-weight: 600; }
  #vaporchamber-3d .vc-ui { display: flex; flex-wrap: wrap; gap: 10px 12px; align-items: center; padding: 12px 14px; border-top: 1px solid var(--light-gray); background: var(--panel); }
  .vc-group { display: inline-flex; flex-wrap: wrap; border: 1px solid var(--light-gray); border-radius: 6px; overflow: hidden; }
  .vc-group button { font-family: var(--code); font-size: 12px; letter-spacing: 0.3px; color: var(--gray); background: transparent; border: 0; border-right: 1px solid var(--light-gray); padding: 7px 10px; cursor: pointer; }
  .vc-group button:last-child { border-right: 0; }
  .vc-group button:hover { color: var(--text); }
  .vc-group button[aria-pressed="true"] { color: var(--text); background: color-mix(in srgb, var(--primary) 22%, transparent); }
  #vaporchamber-3d .vc-cut { display: inline-flex; align-items: center; gap: 8px; font-family: var(--code); font-size: 12px; color: var(--gray); }
  #vaporchamber-3d .vc-cut input { width: 150px; accent-color: var(--primary); }
  #vaporchamber-3d .vc-cut b { color: var(--text); font-weight: 500; min-width: 92px; }
  #vaporchamber-3d:not(.vc-ready) { min-height: 360px; display: grid; place-items: center; color: var(--gray); font-family: var(--code); font-size: 12px; }
  #vaporchamber-3d.vc-fallback { padding: 24px; }
  #vaporchamber-section .vc-sectitle { margin: 0 0 10px; }
  #vaporchamber-section .vc-zoom { margin-bottom: 10px; }
  #vaporchamber-section .vc-fig { border: 1px solid var(--light-gray); border-radius: 10px; overflow: hidden; }
  #vaporchamber-section canvas { display: block; width: 100%; }
  #vaporchamber-section .vc-key { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 10px 0 0; padding: 0; list-style: none; font-size: 0.9rem; color: var(--dark-gray); }
  #vaporchamber-section .vc-key b { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; background: var(--text); color: var(--background); font-family: var(--code); font-size: 11px; margin-right: 6px; }
  #vaporchamber-3d, #vaporchamber-section { text-align: left; }
  table th, table td { text-align: left; vertical-align: top; }
  .vc-sw { display: inline-block; width: 11px; height: 11px; border-radius: 2px; margin-right: 6px; vertical-align: -1px; }
  @media (max-width: 700px) {
    #vaporchamber-3d .vc-stage { aspect-ratio: 4 / 5; }
    #vaporchamber-3d .vc-tag { font-size: 9px; padding: 1px 5px; }
    #vaporchamber-3d .vc-legend { font-size: 9.5px; padding: 5px 7px; }
    #vaporchamber-3d .vc-readout { top: auto; bottom: 10px; left: 10px; right: 10px; max-width: none; }
  }
</style>

<div id="vaporchamber-3d">Loading 3D model…</div>

<script type="module" src="{{ '/assets/3d/vaporchamber.js' | relative_url }}"></script>

The flow particles are illustrative: vapour leaves the evaporator pad and spreads under the lid, while liquid creeps back through the wick, fastest in the coarse 200 µm arteries.

{% include section.html %}

<div id="vaporchamber-section"></div>

The section follows the section slider above. When the 3D model is not cut, a thin line on the model marks where the section is taken. The drawing shows the geometry used in the calculation: wick thickness on the 0.625 mm grid, and pillars and posts drawn at the chord width the section line cuts through.

{% include section.html %}

## Layer stack, bottom to top

| Layer | Material and size |
|---|---|
| Chip | 10 × 10 mm, 300 W (300 W cm⁻²), bonded to the centre of the base |
| Base | Copper, 1.5 mm |
| Evaporator wick | Sintered copper powder, porosity 0.6, 0.2–2.6 mm thick, zoned by powder size (next table) |
| Vapour space | Cavity height 5.0 mm; the vapour gap is smallest over the arteries (2.0 mm) and 3.6 mm over the evaporator pad |
| Condenser wick | 50 µm powder, porosity 0.5, 0.4 mm; a 0.4 mm wick also lines the side walls |
| Lid | Copper, 1.5 mm, on a cold plate with h = 6000 W m⁻² K⁻¹ and 75 °C coolant |
| Side frame | Solid copper, 10 mm wide and 5 mm high |

## Evaporator wick zones (porosity 0.6 throughout)

| Zone | Powder | Thickness | Area |
|---|---|---|---|
| Evaporator pad (chip ± 2 mm, 14 × 14 mm) | <span class="vc-sw" style="background:#dbe2e4"></span>50 µm | 1.0 mm | 1.96 cm² |
| Thin wick around the centre and between arteries | <span class="vc-sw" style="background:#dbe2e4"></span>50 µm | 0.2–2.6 mm, mean 0.59 | 39.4 cm² |
| Middle zone | <span class="vc-sw" style="background:#a3b6c0"></span>100 µm | 0.4–2.6 mm, mean 1.14 | 67.5 cm² |
| End arteries | <span class="vc-sw" style="background:#5f7686"></span>200 µm | 0.8–2.6 mm, mean 1.20 | 37.1 cm² |

The 50 µm area includes the evaporator pad. By thickness: about 46 cm² is at most 0.45 mm, 54 cm² is 0.45–1.05 mm, 18 cm² is 1.05–2.0 mm and 26 cm² (the main arteries) is 2.0–2.6 mm. Every zone is at least four particle diameters thick.

## Support pillars and feeding posts

| Part | Specification |
|---|---|
| Support pillars | Ø3 mm sintered columns (50 µm, porosity 0.5) on a 15 mm square grid, 58 in total, none within ± 8 mm of the chip. Each stands on the evaporator wick and meets the condenser wick, so its height is 5.0 mm minus the local wick thickness minus 0.4 mm, i.e. 2.0–3.5 mm. The arteries run along the pillar rows, so condensate drains down the pillars straight into them. |
| Feeding posts (optimised) | Ø1 mm, 124 in total: 20 around the evaporator pad at 1.25 mm pitch, centred about 6.9 mm from the chip centre, and 104 scattered further out. |
| Feeding posts (simplified) | Only the 20 around the pad. The in-plane capillary-limit power drops by only about 4%, and the part is much easier to make. |

The feeding posts come from discretising the optimised area fraction: points are chosen by error diffusion on a 1.25 mm grid of Ø1 mm sites. Dense regions could use thicker, sparser posts with the same area fraction, for example Ø1.5 mm at 1.9 mm pitch, to widen the 0.25 mm gaps between posts.

## Performance (same copper powder mass, 2.5D model)

| Design | In-plane capillary-limit power | In-plane capillary margin | Chip T<sub>max</sub> |
|---|---|---|---|
| Baseline: uniform 50 µm, porosity 0.5, 0.8 mm | 0.84 / 0.76 kW | 2.8 / 2.5 | 116.8 / 96.1 °C |
| Zoned wick + 124 feeding posts (shown) | 4.96 / 3.51 kW | 16.5 / 11.7 | 135.9 / 96.6 °C |
| Zoned wick + 20 feeding posts | 4.75 / 3.40 kW | 15.8 / 11.3 | 135.9 / 96.6 °C |
| Control: uniform 50 µm, porosity 0.6, 1.0 mm + 20 posts | 1.86 / 1.57 kW | 6.2 / 5.2 | 133.7 / 96.5 °C |
| Control: uniform 200 µm, porosity 0.6, 1.0 mm + 20 posts | 4.15 / 3.74 kW | 13.8 / 12.5 | 133.7 / 96.5 °C |

In each cell the first value is for a conduction-only evaporator (a conservative upper bound on chip temperature, provided the pad does not dry out) and the second uses a literature boiling resistance of 0.05 K cm² W⁻¹ over the chip footprint.

### What these numbers do and do not show

- **The margin is not the maximum power of the device.** It covers single-phase, in-plane liquid supply only. Boiling, vapour venting and dry-out inside the evaporator pad are not modelled, and they may set a lower limit.
- **Whether the v0.2 pad can sustain 300 W cm⁻² is an open question.** Published results for a 1 cm² heat source vary widely: [sintered copper wicks tested on their own](https://doi.org/10.1016/j.ijheatmasstransfer.2021.121887) dried out at 83–191 W cm⁻², while a [complete vapour chamber with a plain sintered wick](https://doi.org/10.1016/j.ijheatmasstransfer.2023.125116) reached about 460 W cm⁻². We are revising the evaporator and plan to test it.
- **Not all of the gain over the baseline comes from zoning.** The zoned wick has porosity 0.6 and the baseline 0.5. The two controls have the same porosity, copper mass and 20 posts as the zoned wick. Against the 50 µm control the zoned wick carries 2.2–2.6 times as much; against the 200 µm control it is about equal (14 % higher in the first case, 9 % lower in the second). Coarse powder has a lower capillary pressure, so it leaves less reserve for tilt and for the pressure losses that this model omits.
- **Porosity 0.6 is a design assumption, not a measured value.** Loosely packed spherical powder is usually denser, so reaching 0.6 may need a pore former. With the same geometry at porosity 0.5, the limit of the 20-post design falls to about 2.6 / 2.0 kW.
- **The powder must be close to spherical.** The permeability relation assumes spheres. [Reported Kozeny–Carman factors](https://doi.org/10.2320/matertrans.M2009152) range from 250 for spherical to 3108 for dendritic copper powder; with the higher value, our estimated margin falls to about 1.

{%
  include button.html
  link="research"
  text="Our research on two-phase thermal management"
  icon="fa-solid fa-arrow-right"
  flip=true
  style="bare"
%}
