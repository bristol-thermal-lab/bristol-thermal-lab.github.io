// Cookie-free, aggregate-only visit counter for the visitor globe (/visitors/).
// Sends one request per page view; nothing is stored in the browser.
(function () {
  try {
    if (location.hostname !== "thermallab.org") return;
    if (navigator.webdriver || navigator.doNotTrack === "1" || window.doNotTrack === "1" || navigator.globalPrivacyControl) return;
    if (window.localStorage && localStorage.getItem("tl-optout") === "1") return;
    fetch("https://api.thermallab.org/hit", { method: "POST", mode: "cors", credentials: "omit", keepalive: true }).catch(function () {});
  } catch (e) {}
})();
