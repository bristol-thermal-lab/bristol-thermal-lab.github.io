// Site settings for the mouse-driven thermal field (see _scripts/thermal-field.js).
// Edit these values to tune the effect; the live demo is at /thermal-demo/.
// The site now uses the liquid background (liquid-config.js), which includes the mouse heat source,
// so this overlay is switched off site-wide. It still runs on the /thermal-demo/ page.
window.THERMAL_FIELD_AUTO = false;
window.THERMAL_FIELD_CONFIG = {
  sourceRadius: 120, // px (100–150)
  diffusionRadius: 250, // px (200–300)
  heatingResponse: 200, // ms (100–300)
  peakHeatingTime: 1.5, // s (1–2)
  coolingDuration: 3, // s (2–4)
  opacity: 0.55, // 0.3–0.75
  maxFPS: 60,
  blendMode: "auto", // screen on the dark theme, normal on the light theme
};
