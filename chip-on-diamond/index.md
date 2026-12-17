---
title: Chip-on-diamond cooling for a Rubin-class AI GPU
description: Interactive 3D model of a Rubin-class AI GPU package with CVD diamond bonded to thinned compute dies and a manifold microchannel cold plate, with a steady 3D thermal–hydraulic solver for junction temperature, coolant temperature and pressure drop.
---

# {% include icon.html icon="fa-solid fa-microchip" %}Chip-on-diamond: cooling a Rubin-class AI GPU

The newest AI GPUs put two reticle-size compute dies and eight HBM stacks on one package and dissipate more than 2 kW, with local hotspots of several hundred W/cm².
In a conventional package the heat crosses a thick silicon die, a solder TIM, a copper lid and a second TIM before it reaches the cold plate.
Here we test a different stack: the compute dies are thinned to about 200 µm and bonded directly to a CVD diamond spreader, and the cold plate is a manifold microchannel (MMC) design that feeds water through many short parallel paths.
The model solves conduction through the whole package together with the coolant in the channels, so you can compare junction temperature, HBM temperature and pressure drop across package and cold-plate options.

<style>
  .tw-frame { position: relative; margin: 26px 0 10px; border: 1px solid var(--light-gray); border-radius: 10px; overflow: hidden; background: #0b1220; }
  .tw-frame iframe { display: block; width: 100%; height: min(86vh, 860px); min-height: 580px; border: 0; }
  .tw-bar { display: flex; flex-wrap: wrap; gap: 10px 18px; align-items: center; justify-content: space-between; margin: 0 0 18px; font-family: var(--code); font-size: 12px; color: var(--gray); text-align: left; }
  .tw-bar a { color: var(--primary); }
  table th, table td { text-align: left; vertical-align: top; }
  @media (max-width: 700px) { .tw-frame iframe { height: 82vh; min-height: 520px; } }
</style>

<div class="tw-frame"><iframe id="cod-3d" src="{{ '/chip-on-diamond/app.html' | relative_url }}" title="Chip-on-diamond Rubin-class GPU package with a manifold microchannel cold plate" loading="lazy" allow="fullscreen" allowfullscreen></iframe></div>
<div class="tw-bar"><span>Drag to orbit · scroll or pinch to zoom · hover for materials, sizes and local temperatures · needs WebGL</span><a href="{{ '/chip-on-diamond/app.html' | relative_url }}" target="_blank" rel="noopener">Open full screen ↗</a></div>

<script>
  // pause the model's render loop while it is scrolled out of view
  (function () {
    var f = document.getElementById("cod-3d");
    if (!f || !("IntersectionObserver" in window)) return;
    new IntersectionObserver(function (e) {
      try { f.contentWindow.postMessage({ twinVisible: e[0].isIntersecting }, location.origin); } catch (err) {}
    }).observe(f);
  })();
</script>

The default case is 2.3 kW with hotspots peaking at 770 W/cm², water entering at 45 °C and 2 L/min, a 1500 W/(m·K) diamond spreader and a zoned MMC cold plate with eight inlet manifolds.
Under these conditions the hottest junction sits at about 95 °C and the HBM at about 71 °C.
The zoning assumption is the largest model uncertainty: with half the assumed flow steering the hottest junction rises to about 100 °C, while a ±10 % change in the heat transfer coefficient moves it by about 1 K.

## What you can change

| Control | Options |
|---|---|
| Package | **Chip-on-diamond**: Si die thinned to ~200 µm, 1–3 µm bond, ~575 µm CVD diamond flush with the HBM<br>**Lidded baseline**: full-thickness ~775 µm die, indium TIM1, 3 mm Ni-plated copper lid |
| Cold plate | **Zoned MMC**: 0.1 mm fins, 0.1 mm channels, 0.5 mm tall, with dams that steer flow to the dies and HBM<br>**Uniform MMC**: the same plate without zoning<br>**Centre-fed baseline**: 0.2 mm fins, 0.3 mm channels, 1.5 mm tall, one centre inlet and two end outlets |
| Manifold | Number of inlet manifolds M from 2 to 16, giving 2M parallel paths |
| Operating point | GPU power, hotspot peak flux, coolant inlet temperature, flow rate, diamond conductivity |
| Model uncertainty | Multiplier on the channel heat transfer coefficient (0.7–1.2, default 1.0); zoning effect from 0 % (as uniform) to 100 % (design intent) |
| Maps | Junction (die front side and HBM), spreader, cold-plate base, coolant in the channels |
| View | Vertical scale (true scale at ×1), explode, section cut, manifold and HBM close-ups, X-ray cover |

## How the model works

- **Geometry.** Every part is built in millimetres: an organic substrate with copper planes and BGA, a CoWoS-L interposer with LSI bridges, two 26 × 33 mm compute dies, eight HBM4 12-high stacks drawn die by die, mold compound, TIM2 and the cold plate with its fins, manifold slots, baffles, headers and fittings.
- **Conduction.** A finite-volume model on a 0.6 mm grid over the 84 × 54 mm cold plate, with one or more layers through the die, spreader or lid and the copper base (about 50 000 to 76 000 nodes). Bond, TIM1 and TIM2 enter as interface resistances; HBM has a lower through-stack conductivity to account for its bond lines. Heat is generated in the die front side, so the junction temperature includes the rise across the die from the active layer to the node.
- **Coolant.** Each flow path carries its share of the water from inlet to outlet manifold. The local channel heat transfer coefficient comes from Shah & London laminar correlations for rectangular ducts with a developing-flow correction and fin efficiency; the coolant temperature is marched along every channel and coupled to the conduction solution by outer iterations, which run until the heat carried away by the coolant matches the heat generated to within 0.3 %. A multiplier on h (default 1.0) lets you test the closure: when we fitted the same Shah & London closure, with a developing-flow term, to measured data for an embedded manifold microchannel device ([van Erp et al. 2020](https://doi.org/10.1038/s41586-020-2666-1), as modelled by [Zhang & Guo 2022](https://doi.org/10.1016/j.ijheatmasstransfer.2021.122476)), the best-fit multiplier was 0.9–1.0.
- **Pressure drop.** Channel friction with an apparent friction factor for developing flow, plus manifold, turning and fitting losses, giving the total pressure drop and pumping power.
- **Power map.** Six Gaussian hotspots per die on a background that is lower along the PHY edge facing the HBM, plus 30 W per HBM stack. The total is split so that the dies carry the remainder of the GPU power.

The solver is a Jacobi-preconditioned conjugate gradient that runs in your browser in a second or two per design, and it solves the alternative package and cold plate as well so that the results table can compare them.

## Limits

This is a concept for exploring trade-offs, not NVIDIA’s design.
The package facts (two reticle-size compute dies joined by NV-HBI, 8 × HBM4 12-high, CoWoS-L) follow public reports on NVIDIA Rubin; the substrate and interposer outlines, the HBM footprint, all layer thicknesses and the power map are typical or assumed values.
The substrate side is adiabatic, the coolant is single-phase water, manifold flow shares come from a zoning rule rather than a CFD solution of the manifold, and the diamond is treated as uniform without its fine-grained nucleation layer.
A design based on these results should be checked with 3D conjugate heat transfer CFD and measurements.

**Update, December 2026.** Earlier versions stopped the coolant coupling after a fixed six iterations, before the energy balance had closed: only about 82 % of the heat had reached the coolant, so the hottest junction read about 2 K low and the HBM about 4 K low. The coupling now iterates to convergence. The fixed 1.12 enhancement for the manifold turn has also been replaced by the adjustable multiplier, which defaults to 1.0. Together these raise the default results from 92 °C to 95 °C (junction) and from 66 °C to 71 °C (HBM).

## Sources

- [NVIDIA details the Rubin architecture](https://www.techpowerup.com/350947/nvidia-shares-rubin-gpu-deep-dive-and-die-annotation) (TechPowerUp, July 2026)
- [Frore LiquidJet Diamond cold plates, demonstrated with a 2,300 W Rubin GPU](https://notebookcheck.net/Frore-says-diamonds-are-AI-s-best-friend.1422203.0.html) (Notebookcheck)
- R. K. Shah and A. L. London, *Laminar Flow Forced Convection in Ducts*, Academic Press, 1978.
- R. van Erp et al., [Co-designing electronics with microfluidics for more sustainable cooling](https://doi.org/10.1038/s41586-020-2666-1), *Nature* 585, 211–216, 2020.
- H. Zhang and Z. Guo, [Near-junction microfluidic cooling for GaN HEMT with capped diamond heat spreader](https://doi.org/10.1016/j.ijheatmasstransfer.2021.122476), *Int. J. Heat Mass Transfer* 186, 122476, 2022.

See also our [diamond microchannel heat sink]({{ '/diamond-microchannel/' | relative_url }}) with its thermal RC network and electro-thermal model.
