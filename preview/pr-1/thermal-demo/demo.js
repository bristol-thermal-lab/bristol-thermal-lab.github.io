(function () {
  var params = [
    ["sourceRadius", "Heat source radius", 60, 200, 1, "px"],
    ["diffusionRadius", "Diffusion radius", 120, 400, 1, "px"],
    ["heatingResponse", "Heating response", 50, 500, 10, "ms"],
    ["peakHeatingTime", "Peak heating time", 0.5, 3, 0.1, "s"],
    ["coolingDuration", "Cooling duration", 1, 6, 0.1, "s"],
    ["opacity", "Thermal opacity", 0.1, 1, 0.01, ""],
    ["turbulence", "Turbulence", 0, 1, 0.05, ""],
    ["buoyancy", "Buoyant drift", 0, 60, 1, "px/s"],
    ["cellSize", "Grid cell size", 3, 14, 1, "px"],
    ["maxFPS", "Target frame rate", 20, 120, 5, "fps"],
  ];
  var cfg = Object.assign({}, ThermalField.defaults, window.THERMAL_FIELD_CONFIG || {});
  delete cfg.container;
  var box = document.getElementById("controls");
  var fx;

  function start() {
    ThermalField.destroy();
    fx = ThermalField.init(cfg);
    var s = document.getElementById("status");
    if (!fx) s.textContent = "Effect disabled (touch device or reduced motion).";
    else s.textContent = "Running: " + fx.mode + (fx.mode === "canvas" ? " (fallback)" : "");
    if (fx) cfg.cellSize = fx.cfg.cellSize;
    show();
  }
  function show() {
    var out = {};
    params.forEach(function (p) { out[p[0]] = cfg[p[0]]; });
    out.blendMode = cfg.blendMode; out.renderer = cfg.renderer;
    document.getElementById("cfg").textContent = "ThermalField.init(" + JSON.stringify(out, null, 2) + ");";
    params.forEach(function (p) {
      var el = document.getElementById("in-" + p[0]);
      if (el) { el.value = cfg[p[0]]; document.getElementById("v-" + p[0]).textContent = cfg[p[0]] + " " + p[5]; }
    });
  }
  params.forEach(function (p) {
    var wrap = document.createElement("div");
    wrap.innerHTML = '<label for="in-' + p[0] + '">' + p[1] + ' <b id="v-' + p[0] + '"></b></label>' +
      '<input type="range" id="in-' + p[0] + '" min="' + p[2] + '" max="' + p[3] + '" step="' + p[4] + '">';
    box.appendChild(wrap);
    wrap.querySelector("input").addEventListener("input", function (e) {
      cfg[p[0]] = parseFloat(e.target.value);
      if (fx) fx.update(cfg);
      show();
    });
  });
  document.getElementById("renderer").addEventListener("change", function (e) { cfg.renderer = e.target.value; start(); });
  document.getElementById("blend").addEventListener("change", function (e) { cfg.blendMode = e.target.value; if (fx) fx.update(cfg); show(); });
  document.getElementById("reset").addEventListener("click", function () {
    cfg = Object.assign({}, ThermalField.defaults); delete cfg.container;
    document.getElementById("renderer").value = "auto"; document.getElementById("blend").value = "auto";
    start();
  });
  document.getElementById("copy").addEventListener("click", function () {
    var t = document.getElementById("cfg").textContent;
    if (navigator.clipboard) navigator.clipboard.writeText(t);
    this.textContent = "Copied"; var b = this; setTimeout(function () { b.textContent = "Copy config"; }, 1200);
  });
  start();
})();
