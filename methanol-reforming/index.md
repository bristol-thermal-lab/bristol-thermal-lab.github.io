---
title: Operando fibre-optic gas sensing in methanol reforming
description: Interactive demonstrator of hollow-core fibre Raman and fibre-coupled TDLAS sensing of the product gas from a methanol steam reformer, driven by a simplified reactor model.
---

# {% include icon.html icon="fa-solid fa-cube" %}Fibre-optic gas sensing in a methanol reformer

Methanol is an easy way to carry hydrogen. It is a liquid at room temperature, and a copper catalyst at 250–300 °C reforms it with steam into a gas of roughly three parts hydrogen to one part CO₂.
The CO that forms alongside, usually under 2 %, decides whether that gas can go straight into a fuel cell, so it has to be measured where it is made.
This demonstrator shows one concept for doing that: a hollow-core antiresonant fibre (HC-ARF) Raman probe and a fibre-coupled tunable diode laser absorption (TDLAS) line of sight, both looking into the product-gas zone of the reactor through sapphire ports.
Change the operating point and watch the composition, the spectra and the measurement uncertainty respond.

<style>
  .tw-frame { position: relative; margin: 26px 0 10px; border: 1px solid var(--light-gray); border-radius: 10px; overflow: hidden; background: #08111d; }
  .tw-frame iframe { display: block; width: 100%; height: 1480px; border: 0; }
  .tw-bar { display: flex; flex-wrap: wrap; gap: 10px 18px; align-items: center; justify-content: space-between; margin: 0 0 18px; font-family: var(--code); font-size: 12px; color: var(--gray); text-align: left; }
  .tw-bar a { color: var(--primary); }
  table th, table td { text-align: left; vertical-align: top; }
  @media (max-width: 950px) { .tw-frame iframe { height: 2100px; } }
  @media (max-width: 600px) { .tw-frame iframe { height: 3300px; } }
</style>

<div class="tw-frame"><iframe id="fs-lab" src="{{ '/methanol-reforming/app.html' | relative_url }}" title="Fibre-optic operando gas sensing in a methanol reformer" loading="lazy" allow="fullscreen" allowfullscreen></iframe></div>
<div class="tw-bar"><span>Drag to rotate the reactor · scroll to zoom · 3D view needs WebGL2 · all data are synthetic</span><a href="{{ '/methanol-reforming/app.html' | relative_url }}" target="_blank" rel="noopener">Open full screen ↗</a></div>

<script>
  (function () {
    var f = document.getElementById("fs-lab");
    if (!f) return;
    // size the frame to its content, so the page scrolls rather than the frame
    window.addEventListener("message", function (e) {
      var d = e.data;
      if (e.origin === location.origin && e.source === f.contentWindow && d && typeof d.fsHeight === "number") {
        f.style.height = Math.max(600, d.fsHeight) + "px";
      }
    });
    // pause the 3D view and the model while the frame is out of view
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (en) {
        try { f.contentWindow.postMessage({ twinVisible: en[0].isIntersecting }, location.origin); } catch (err) {}
      }).observe(f);
    }
  })();
</script>

## What you are looking at

| Element | Role |
|---|---|
| Catalyst bed | Packed Cu-based reforming catalyst. The pellets glow brighter as the bed temperature rises. A thermowell runs beside the bed, off the optical axis. |
| Sapphire ports and TDLAS beam | A near-infrared line of sight across the product-gas zone above the bed. One laser line each for CO (2.33 µm), CO₂ (2.00 µm) and H₂O (1.39 µm). |
| HC-ARF Raman probe | A gas-filled hollow-core fibre collects Raman scattering from the product gas. Raman sees H₂, which has no infrared absorption, as well as CO, CO₂ and CH₄. |
| Composition fusion | Where both channels see a species, the estimates are combined by inverse-variance weighting. The ± values in the composition panel are the resulting 1σ noise. |

Switch the detection mode to see what each technique alone can and cannot measure: TDLAS only loses hydrogen, while Raman only loses water and measures CO less precisely.

## The model

The reactor model is deliberately small, but it conserves carbon, hydrogen and oxygen exactly. Per mole of methanol fed with $S$ moles of steam, methanol steam reforming converts a fraction $X$:

$$
\mathrm{CH_3OH + H_2O \longrightarrow CO_2 + 3\,H_2},
\qquad
X = 1 - \exp(-Da),
\qquad
Da = Da_0\, \exp\!\left[-\frac{E_a}{R}\left(\frac{1}{T}-\frac{1}{T_0}\right)\right]\frac{F_0}{F}\left(\frac{S}{S_0}\right)^{0.2}\left(\frac{P}{P_0}\right)^{-0.15}
$$

with $E_a = 90$ kJ mol⁻¹ and $Da\_0$ chosen so that $X = 0.90$ at the reference point (280 °C, 3 bar, S/C 1.3, 20 mL min⁻¹ of liquid methanol). Conversion is capped at 98 % of the steam supplied, because the reaction consumes one water per methanol.

CO comes from the reverse water–gas shift. The model finds its equilibrium extent $\xi\_\mathrm{eq}$ from the Moe correlation for the shift constant, then lets the reaction proceed only part of the way there:

$$
\mathrm{CO_2 + H_2 \rightleftharpoons CO + H_2O},
\qquad
\frac{\xi_\mathrm{eq}\,(S - X + \xi_\mathrm{eq})}{(X-\xi_\mathrm{eq})(3X-\xi_\mathrm{eq})} = \frac{1}{K_\mathrm{WGS}(T)},
\qquad
\ln K_\mathrm{WGS} = \frac{4577.8}{T} - 4.33
$$

$$
\xi = \eta\,\xi_\mathrm{eq},
\qquad
\eta = \min\!\left\lbrace 1,\;0.3\,\exp\!\left[\frac{E_\mathrm{CO}}{R}\left(\frac{1}{T_0}-\frac{1}{T}\right)\right]\sqrt{\frac{F_0}{F}}\right\rbrace
$$

with $E\_\mathrm{CO} = 120$ kJ mol⁻¹, so CO rises with temperature and with residence time, as it does on copper catalysts. Mole fractions are reported on a wet basis, including unreacted methanol and steam. Copper catalysts make almost no methane, so CH₄ stays below the detection limit.

**Signals.** Raman intensity scales with number density $n \propto P/T$, mole fraction and an approximate relative scattering cross-section for each band. TDLAS line areas scale with $n$ and mole fraction, while the collisional half-width grows as $\gamma \propto P\,(296/T)^{0.75}$. The peak absorbance therefore changes little with pressure even though the line broadens visibly. Measurement noise scales as $1/\sqrt{n}$, which is why low pressure and high temperature degrade the Raman signal-to-noise ratio.

## What this is not

Every number on this page comes from the model above, not from an instrument. The kinetic constants are order-of-magnitude values chosen to give realistic trends, the Raman cross-sections are approximate, and the TDLAS line strengths are schematic. The demonstrator is for explaining the measurement concept and must not be used for equipment control, process safety or real gas-concentration decisions.

{%
  include button.html
  link="research"
  text="Our research on hydrogen storage and integrated energy systems"
  icon="fa-solid fa-arrow-right"
  flip=true
  style="bare"
%}
