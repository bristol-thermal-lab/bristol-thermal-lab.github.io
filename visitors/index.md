---
title: Visitor globe
description: Where visitors to the Thermal Management & Clean Energy Lab website come from, shown on an interactive globe and counted without cookies or stored IP addresses.
---

# {% include icon.html icon="fa-solid fa-earth-europe" %}Where our visitors come from

People read about our work on two-phase cooling, AI-chip thermal management and hydrogen fuel cells from many parts of the world.
This globe shows, city by city, where visitors to this website connect from, with an arc from each city to our lab in Bristol.

<style>
  .tw-frame { position: relative; margin: 26px 0 10px; border: 1px solid var(--light-gray); border-radius: 10px; overflow: hidden; background: #070d16; }
  .tw-frame iframe { display: block; width: 100%; height: 1200px; border: 0; }
  .tw-bar { display: flex; flex-wrap: wrap; gap: 10px 18px; align-items: center; justify-content: space-between; margin: 0 0 18px; font-family: var(--code); font-size: 12px; color: var(--gray); text-align: left; }
  .tw-bar a { color: var(--primary); }
  @media (max-width: 1100px) { .tw-frame iframe { height: 1900px; } }
  @media (max-width: 640px) { .tw-frame iframe { height: 2300px; } }
</style>

<div class="tw-frame"><iframe id="vg-lab" src="{{ '/visitors/app.html' | relative_url }}" title="Globe of visitor cities" loading="lazy" allow="fullscreen" allowfullscreen></iframe></div>
<div class="tw-bar"><span>Drag to rotate · scroll to zoom · click a city or a country in the lists · needs WebGL</span><a href="{{ '/visitors/app.html' | relative_url }}" target="_blank" rel="noopener">Open full screen ↗</a></div>

<script>
  (function () {
    var f = document.getElementById("vg-lab");
    if (!f) return;
    window.addEventListener("message", function (e) {
      var d = e.data;
      if (e.origin === location.origin && e.source === f.contentWindow && d && typeof d.fsHeight === "number") {
        f.style.height = Math.max(600, d.fsHeight) + "px";
      }
    });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (en) {
        try { f.contentWindow.postMessage({ twinVisible: en[0].isIntersecting }, location.origin); } catch (err) {}
      }).observe(f);
    }
  })();
</script>

## How the counting works

Each page of this site sends one small request when it opens.
The request carries no cookie and nothing that identifies you.
Cloudflare, which serves our domain, adds the approximate city of the connection; this is often the nearest hub of your internet provider rather than where you are.

We keep only totals: for each day and each city, the number of visitors and the number of pages they viewed.
To count a person once per day rather than once per page, a one-way hash of the connection address and browser type is kept together with a random key that changes every day.
Both are deleted after two days, after which the hash cannot be linked to anyone.
No IP address, cookie or browsing history is stored.

Browsers that send a Do Not Track or Global Privacy Control signal are not counted, and you can switch counting off for your browser with the button under the globe.
Search-engine crawlers and other automated clients are filtered out as far as possible, so the totals are a lower bound on real readers.
