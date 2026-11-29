---
title: Thermal field demo
---

# {% include icon.html icon="fa-solid fa-temperature-high" %}Thermal field

Move your mouse anywhere on this site and the cursor becomes a heat source, seen through an infrared camera.
Rest it in one place and the spot heats up; move it and it leaves a trail that keeps diffusing while it cools back to ambient.
The field is solved in real time on your graphics card from the transient heat equation, ∂T/∂t = α∇²T + Q − T/τ.

{% include section.html %}

## Try the parameters

<style>
  .tf-panel { margin: 24px 0; padding: 20px 22px; border: 1px solid var(--light-gray); border-radius: 8px; background: var(--panel); text-align: left; }
  .tf-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px 28px; }
  .tf-grid label { display: block; font-family: var(--code); font-size: 12px; letter-spacing: 1px; text-transform: uppercase; color: var(--gray); }
  .tf-grid label b { float: right; color: var(--primary); font-weight: 500; }
  .tf-grid input[type=range] { width: 100%; accent-color: var(--primary); }
  .tf-row { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; margin-top: 16px; }
  .tf-row button, .tf-row select { font-family: var(--code); font-size: 13px; color: var(--text); background: var(--background-alt); border: 1px solid var(--light-gray); border-radius: 6px; padding: 8px 12px; cursor: pointer; }
  .tf-row button:hover { border-color: var(--primary); }
  .tf-status { font-family: var(--code); font-size: 12px; color: var(--gray); }
  .tf-panel pre { margin: 0; font-size: 12px; white-space: pre-wrap; }
</style>

<div class="tf-panel">
    <div class="tf-grid" id="controls"></div>
    <div class="tf-row">
      <select id="renderer" aria-label="Renderer">
        <option value="auto">Renderer: auto (WebGL2 → Canvas 2D)</option>
        <option value="webgl">Renderer: WebGL2 only</option>
        <option value="canvas">Renderer: Canvas 2D fallback</option>
      </select>
      <select id="blend" aria-label="Blend mode">
        <option value="auto">Blend: auto</option>
        <option value="screen">Blend: screen</option>
        <option value="normal">Blend: normal</option>
        <option value="lighten">Blend: lighten</option>
      </select>
      <button id="reset">Reset defaults</button>
      <button id="copy">Copy config</button>
      <span class="tf-status" id="status"></span>
    </div>
  </div>

  <div class="tf-panel">
    
    <pre id="cfg"></pre>
  </div>

<script src="demo.js"></script>
