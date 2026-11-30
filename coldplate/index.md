---
title: Microchannel cold plate
description: Interactive 3D model of a microchannel cold plate, comparing single-phase liquid cooling with two-phase flow boiling.
---

# {% include icon.html icon="fa-solid fa-cube" %}Microchannel cold plate

A microchannel cold plate takes heat away from a power device through many narrow channels machined into a copper base.
Drag to orbit the model, scroll or pinch to zoom, and switch to the temperature view to see where the heat goes.
Your cursor is a heat source too: hover over the plate and the heat spreads through the copper, is carried downstream by the coolant and fades away, much faster with two-phase boiling.
With two-phase flow boiling, the coolant absorbs heat as it turns into vapour, so the plate stays cooler and its temperature is far more uniform than with single-phase liquid cooling.

<style>
  #coldplate-3d { position: relative; margin: 28px 0 8px; border: 1px solid var(--light-gray); border-radius: 10px; background: color-mix(in srgb, var(--background-alt) 55%, transparent); overflow: hidden; }
  #coldplate-3d .cp-stage { position: relative; width: 100%; aspect-ratio: 16 / 10; max-height: 78vh; min-height: 320px; touch-action: none; }
  #coldplate-3d .cp-stage canvas { display: block; width: 100%; height: 100%; cursor: grab; }
  #coldplate-3d .cp-stage canvas:active { cursor: grabbing; }
  #coldplate-3d .cp-labels { position: absolute; inset: 0; pointer-events: none; }
  #coldplate-3d .cp-label { font-family: var(--code); font-size: 11px; letter-spacing: 1px; text-transform: uppercase; color: var(--text); background: var(--panel); border: 1px solid var(--light-gray); border-radius: 4px; padding: 3px 7px; white-space: nowrap; }
  #coldplate-3d .cp-label.cp-in { border-color: #8fa3ae; }
  #coldplate-3d .cp-label.cp-out { border-color: #b9958a; }
  #coldplate-3d .cp-label.cp-muted { color: var(--gray); }
  #coldplate-3d .cp-ui { display: flex; flex-wrap: wrap; gap: 10px 14px; align-items: center; padding: 12px 14px; border-top: 1px solid var(--light-gray); background: var(--panel); }
  #coldplate-3d .cp-group { display: inline-flex; border: 1px solid var(--light-gray); border-radius: 6px; overflow: hidden; }
  #coldplate-3d .cp-group button { font-family: var(--code); font-size: 12px; letter-spacing: 0.5px; color: var(--gray); background: transparent; border: 0; border-right: 1px solid var(--light-gray); padding: 7px 11px; cursor: pointer; }
  #coldplate-3d .cp-group button:last-child { border-right: 0; }
  #coldplate-3d .cp-group button:hover { color: var(--text); }
  #coldplate-3d .cp-group button[aria-pressed="true"] { color: var(--text); background: color-mix(in srgb, var(--primary) 22%, transparent); }
  #coldplate-3d .cp-readout { display: flex; flex-wrap: wrap; gap: 6px 16px; align-items: center; margin-left: auto; font-family: var(--code); font-size: 12px; color: var(--text); }
  #coldplate-3d .cp-readout .cp-note { color: var(--gray); font-size: 11px; }
  #coldplate-3d .cp-bar { display: none; align-items: center; gap: 6px; color: var(--gray); font-size: 11px; }
  #coldplate-3d .cp-bar i { order: 2; display: block; width: 110px; height: 8px; border-radius: 4px; }
  #coldplate-3d .cp-bar em { font-style: normal; }
  #coldplate-3d .cp-bar em:last-child { order: 3; }
  #coldplate-3d.cp-thermal .cp-bar { display: inline-flex; }
  #coldplate-3d:not(.cp-ready) { min-height: 360px; display: grid; place-items: center; color: var(--gray); font-family: var(--code); font-size: 12px; }
  #coldplate-3d.cp-fallback { padding: 24px; }
  @media (max-width: 700px) {
    #coldplate-3d .cp-stage { aspect-ratio: 4 / 5; }
    #coldplate-3d .cp-label { font-size: 9px; padding: 2px 5px; }
    #coldplate-3d .cp-readout { margin-left: 0; }
  }
</style>

<div id="coldplate-3d">Loading 3D model…</div>

<script type="module" src="{{ '/assets/3d/coldplate.js' | relative_url }}"></script>

{% include section.html %}

## What the model shows

- **Microchannels.** Twenty-two parallel channels, each about 0.68 mm wide, are separated by thin copper fins. The fins add surface area, so heat spreads from the base into the coolant over a much larger area than a flat plate would offer.
- **Manifolds and ports.** Coolant enters through the inlet port, spreads across the inlet manifold, flows through the channels and collects in the outlet manifold before leaving the plate.
- **Single-phase cooling.** The liquid warms as it travels, so the downstream end of the plate runs hotter and a strong hot spot forms above the chip.
- **Two-phase flow boiling.** Bubbles nucleate on the channel walls downstream of the hot spot. Latent heat holds the coolant close to its saturation temperature, which lowers the peak temperature and evens out the whole base.

The colours and temperatures come from a simple analytical model chosen to illustrate these trends. They are not simulation or measurement results.

{%
  include button.html
  link="research"
  text="Our research on two-phase thermal management"
  icon="fa-solid fa-arrow-right"
  flip=true
  style="bare"
%}
