/*
  Lab visual effects:
  - thermal-camera heat map in the site header
  - rising vapour bubbles behind headings
  - glowing H2 molecules drifting across the page
*/

{
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // colour map (Morandi-toned): slate -> dusty indigo -> mauve -> clay rose -> terracotta -> sand -> cream
  const stops = [
    [0.0, [31, 34, 38]],
    [0.22, [58, 70, 96]],
    [0.42, [104, 98, 128]],
    [0.6, [166, 112, 118]],
    [0.75, [201, 140, 108]],
    [0.9, [222, 192, 146]],
    [1.0, [243, 236, 226]],
  ];
  const lut = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 0;
    while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const [t0, c0] = stops[k];
    const [t1, c1] = stops[k + 1];
    const f = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    for (let j = 0; j < 3; j++) lut[i * 3 + j] = c0[j] + (c1[j] - c0[j]) * f;
  }

  const thermal = (header) => {
    const canvas = document.createElement("canvas");
    canvas.id = "lab-thermal";
    header.prepend(canvas);
    const readout = document.createElement("div");
    readout.className = "thermal-readout";
    header.append(readout);
    readout.innerHTML = "IR&nbsp;CAM&nbsp;·&nbsp;20&nbsp;°C<span class='thermal-scale'></span>";
    const peakText = document.createTextNode("");
    readout.append(peakText);
    let lastPeak = "";
    const interval = document.documentElement.hasAttribute("data-plain-bg") ? 66 : 33;

    const ctx = canvas.getContext("2d");
    const low = document.createElement("canvas");
    const lctx = low.getContext("2d");
    let W, H, w, h, img, dpr;

    // hot spots, like dies on a power module
    const spots = Array.from({ length: 6 }, (_, i) => ({
      x: 0.1 + i * 0.16,
      y: 0.72,
      ax: 0.03 + Math.random() * 0.05,
      ay: 0.08 + Math.random() * 0.12,
      fx: 0.1 + Math.random() * 0.15,
      fy: 0.08 + Math.random() * 0.12,
      p: Math.random() * 6.28,
      a: 0.45 + Math.random() * 0.3,
      r: 70 + Math.random() * 50,
    }));

    // vapour bubbles rising through the banner
    const bubbles = Array.from({ length: 26 }, () => newBubble(true));
    function newBubble(anywhere) {
      return {
        x: Math.random(),
        y: anywhere ? Math.random() : 1.05,
        r: 1.5 + Math.random() * 4,
        v: 0.0015 + Math.random() * 0.003,
        w: Math.random() * 6.28,
      };
    }

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.width = header.clientWidth * dpr;
      H = canvas.height = header.clientHeight * dpr;
      w = low.width = 140;
      h = low.height = Math.max(20, Math.round((140 * H) / W));
      img = lctx.createImageData(w, h);
    };
    resize();
    new ResizeObserver(resize).observe(header);

    let t = 0;
    const frame = () => {
      t += 1 / 60;
      const d = img.data;
      let max = 0;
      for (let j = 0; j < h; j++) {
        const yn = j / h;
        for (let i = 0; i < w; i++) {
          const xn = i / w;
          // background with a slow convective shimmer
          let v =
            0.1 +
            0.05 * Math.sin(xn * 9 + t * 0.6) * Math.cos(yn * 7 - t * 0.4) +
            0.12 * yn;
          for (const s of spots) {
            const sx = s.x + s.ax * Math.sin(t * s.fx + s.p);
            const sy = s.y + s.ay * Math.sin(t * s.fy + s.p * 1.3);
            const dx = ((xn - sx) * W) / dpr;
            const dy = ((yn - sy) * H) / dpr;
            v += s.a * Math.exp(-(dx * dx + dy * dy) / (s.r * s.r));
          }
          v = Math.min(1, Math.max(0, v * 0.7));
          if (v > max) max = v;
          const k = (v * 255) | 0;
          const o = (j * w + i) * 4;
          d[o] = lut[k * 3];
          d[o + 1] = lut[k * 3 + 1];
          d[o + 2] = lut[k * 3 + 2];
          d[o + 3] = 255;
        }
      }
      lctx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(low, 0, 0, W, H);

      // bubbles
      ctx.lineWidth = Math.max(1, W / 1400);
      for (const b of bubbles) {
        b.y -= b.v;
        b.w += 0.05;
        if (b.y < -0.05) Object.assign(b, newBubble(false));
        const x = (b.x + 0.006 * Math.sin(b.w)) * W;
        const y = b.y * H;
        const r = b.r * (W / 1400) * 1.6;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 6.283);
        ctx.strokeStyle = "rgba(255,255,255,0.45)";
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.25, 0, 6.283);
        ctx.fillStyle = "rgba(255,255,255,0.5)";
        ctx.fill();
      }

      const peak = (20 + max * 105).toFixed(1) + "\u00a0°C";
      if (peak !== lastPeak) {
        lastPeak = peak;
        peakText.nodeValue = peak;
      }

      if (!reduce) setTimeout(() => requestAnimationFrame(frame), interval);
    };
    frame();
  };

  const vapour = () => {
    document.querySelectorAll("main h1, main h2").forEach((heading) => {
      if (heading.querySelector(".vapour")) return;
      const layer = document.createElement("span");
      layer.className = "vapour";
      layer.setAttribute("aria-hidden", "true");
      for (let n = 0; n < 9; n++) {
        const b = document.createElement("i");
        const size = 3 + Math.random() * 8;
        b.style.left = Math.random() * 100 + "%";
        b.style.width = b.style.height = size + "px";
        b.style.animationDuration = 4 + Math.random() * 6 + "s";
        b.style.animationDelay = -Math.random() * 10 + "s";
        b.style.setProperty("--dx", (Math.random() * 20 - 10).toFixed(1) + "px");
        layer.append(b);
      }
      heading.append(layer);
    });
  };

  const hydrogen = () => {
    const canvas = document.createElement("canvas");
    canvas.id = "lab-h2-layer";
    canvas.setAttribute("aria-hidden", "true");
    document.body.prepend(canvas);
    const ctx = canvas.getContext("2d");
    let W, H, dpr;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.width = window.innerWidth * dpr;
      H = canvas.height = window.innerHeight * dpr;
    };
    resize();
    window.addEventListener("resize", resize);

    const mols = Array.from({ length: 22 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.0006,
      vy: (Math.random() - 0.5) * 0.0006,
      a: Math.random() * 6.28,
      va: (Math.random() - 0.5) * 0.01,
      s: 0.7 + Math.random() * 0.8,
    }));

    const frame = () => {
      ctx.clearRect(0, 0, W, H);
      const color =
        getComputedStyle(document.documentElement)
          .getPropertyValue("--primary")
          .trim() || "#22d3ee";
      for (const m of mols) {
        m.x = (m.x + m.vx + 1) % 1;
        m.y = (m.y + m.vy + 1) % 1;
        m.a += m.va;
        const x = m.x * W;
        const y = m.y * H;
        const r = 3.2 * m.s * dpr;
        const bond = 9 * m.s * dpr;
        const dx = Math.cos(m.a) * bond;
        const dy = Math.sin(m.a) * bond;
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.shadowColor = color;
        ctx.shadowBlur = 12 * dpr;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2 * dpr;
        ctx.beginPath();
        ctx.moveTo(x - dx / 2, y - dy / 2);
        ctx.lineTo(x + dx / 2, y + dy / 2);
        ctx.stroke();
        ctx.fillStyle = color;
        for (const sgn of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(x + (sgn * dx) / 2, y + (sgn * dy) / 2, r, 0, 6.283);
          ctx.fill();
        }
        ctx.restore();
      }
      if (!reduce) requestAnimationFrame(frame);
    };
    frame();
  };

  const countUp = () => {
    document.querySelectorAll("[data-count]").forEach((el) => {
      const target = parseInt(el.dataset.count, 10) || 0;
      if (reduce) return (el.textContent = target);
      const t0 = performance.now();
      const step = (now) => {
        const f = Math.min(1, (now - t0) / 1600);
        el.textContent = Math.round(target * (1 - Math.pow(1 - f, 3)));
        if (f < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  };

  const start = () => {
    countUp();
    const header = document.querySelector("header.background");
    if (header) thermal(header);
    const plain = document.documentElement.hasAttribute("data-plain-bg");
    if (!reduce && !plain) vapour();
    if (!plain) hydrogen();
  };

  if (document.readyState === "loading")
    window.addEventListener("DOMContentLoaded", start);
  else start();
}
