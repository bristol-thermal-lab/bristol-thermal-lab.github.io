// Site settings for the liquid thermal-fluid background (see _scripts/liquid-fluid-background.js).
// Colours, speed and interaction can be tuned here; see the README in the effect package for every option.
(function () {
  var DARK = {
    palette: ["#060f2e", "#1340e8", "#20b6f5", "#6a3cf0", "#b02a9a"], // navy, electric blue, cyan, violet, magenta
    brightness: 0.62,
    grid: 0.05,
  };
  var LIGHT = {
    palette: ["#eef3fb", "#c9d9f7", "#b4e6f6", "#d6cbf6", "#f1d0ea"], // pale versions for the light theme
    brightness: 1.0,
    grid: 0.03,
  };
  function theme() {
    return document.documentElement.dataset.dark === "false" ? LIGHT : DARK;
  }
  window.LIQUID_FLUID_CONFIG = Object.assign(
    {
      flowSpeed: 1.0, //        overall speed of the liquid
      viscosity: 0.35, //       0–1, higher = smoother and calmer
      distortion: 1.0, //       strength of the swirling flow
      vorticity: 6, //          small-scale swirl strength
      colorBlend: 0.35, //      how fast new colour flows in
      mouseRadius: 0.1, //      size of the stir around the cursor
      mouseForce: 1.0, //       how hard the cursor pushes the liquid
      heatRate: 1.0, //         how fast the cursor heats the liquid
      coolingTime: 3.0, //      seconds for heat to fade
      thermalOpacity: 0.8, //   visibility of the thermal colours
    },
    theme()
  );
  // follow the site's light / dark switch
  new MutationObserver(function () {
    var bg = window.LiquidFluidBackground && window.LiquidFluidBackground.instance;
    if (bg) bg.update(theme());
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-dark"] });
})();
