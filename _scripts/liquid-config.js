// Site settings for the liquid thermal-fluid background (see _scripts/liquid-fluid-background.js).
// Colours, speed and interaction can be tuned here; see the README in the effect package for every option.
(function () {
  var DARK = {
    palette: ["#2b3035", "#6c8391", "#8fa5a3", "#8b8199", "#ad8f88"], // Morandi: charcoal, dusty blue, grey teal, mauve, clay rose
    brightness: 0.7,
    grid: 0.02,
    intensity: 1.0,
    dissipation: 0.05,
    depth: 1.0,
    distortion: 1.0,
    vorticity: 6,
  };
  var LIGHT = {
    palette: ["#efebe6", "#dde3e5", "#dfe3d9", "#e3dce3", "#ebdfd8"], // Morandi pales: oat, mist blue, sage, lilac grey, blush
    brightness: 1.04,
    grid: 0.02,
    // softer surface lighting on the pale theme; distortion / vorticity are scaled up so the flow itself is unchanged
    intensity: 0.4,
    dissipation: 0.0, // no fading towards dark on the pale theme
    depth: 0.3, //      flatter light/dark variation
    distortion: 2.5,
    vorticity: 15,
  };
  // pages that keep a plain background (no liquid layer, no drifting H2 molecules), e.g. pages with their own 3D scene
  var PLAIN_PAGES = [/\/coldplate\/?(index\.html)?$/, /\/fuelcell\/?(index\.html)?$/, /\/vapour-chamber\/?(index\.html)?$/, /\/heat-pipe\/?(index\.html)?$/, /\/ai-chip-vapour-chamber\/?(index\.html)?$/, /\/mgh2-twin\/?(index\.html)?$/, /\/methanol-reforming\/?(index\.html)?$/, /\/hts-cryo-cascade\/?(index\.html)?$/, /\/visitors\/?(index\.html)?$/];
  if (PLAIN_PAGES.some(function (re) { return re.test(location.pathname); })) {
    window.LIQUID_FLUID_AUTO = false;
    document.documentElement.setAttribute("data-plain-bg", "");
  }
  function theme() {
    return document.documentElement.dataset.dark === "false" ? LIGHT : DARK;
  }
  window.LIQUID_FLUID_CONFIG = Object.assign(
    {
      flowSpeed: 1.0, //        overall speed of the liquid
      viscosity: 0.35, //       0–1, higher = smoother and calmer
      colorBlend: 0.35, //      how fast new colour flows in
      mouseRadius: 0.1, //      size of the stir around the cursor
      mouseForce: 1.0, //       how hard the cursor pushes the liquid
      heatRate: 1.0, //         how fast the cursor heats the liquid
      coolingTime: 3.0, //      seconds for heat to fade
      thermalOpacity: 0.75, //  visibility of the thermal colours
      iridescence: 0.15, //     keep the sheen subtle for the muted palette
      // thermal colour map in muted Morandi tones (same order: cool navy -> cyan -> green/yellow -> orange -> soft red -> white)
      thermalStops: [
        [0.0, "#3b4a63"],
        [0.22, "#5f82a3"],
        [0.36, "#82adb4"],
        [0.5, "#9fbb9b"],
        [0.62, "#d5c78f"],
        [0.75, "#d9a275"],
        [0.88, "#c77d70"],
        [1.0, "#f3e9df"],
      ],
    },
    theme()
  );
  // follow the site's light / dark switch
  new MutationObserver(function () {
    var bg = window.LiquidFluidBackground && window.LiquidFluidBackground.instance;
    if (bg) bg.update(theme());
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-dark"] });
})();
