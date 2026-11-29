/*!
 * ThermalField — mouse-driven infrared heat-source effect
 *
 * The cursor is a moving heat source on a 2D grid. Each frame the grid is
 * advanced with an explicit finite-difference solution of
 *
 *     dT/dt = alpha * laplacian(T) + Q(x, y, t) - T / tau  (+ slight buoyant drift)
 *
 * and the temperature field is drawn with an infrared colour map. Heat keeps
 * diffusing after the cursor leaves, so trails spread out while they cool.
 *
 * Renderer: WebGL2 (float textures, GLSL) with an automatic Canvas 2D fallback.
 * The overlay uses pointer-events: none, so it never blocks the page.
 *
 * Usage:
 *   <script src="thermal-field.js"></script>          // starts automatically
 *   window.THERMAL_FIELD_CONFIG = { opacity: 0.5 };    // optional, set before the script
 *   window.THERMAL_FIELD_AUTO = false;                 // optional: start manually
 *   const fx = ThermalField.init({ ... });             // manual start
 *   fx.update({ sourceRadius: 140 });                  // change parameters live
 *   fx.destroy();
 */
(function () {
  "use strict";

  var DEFAULTS = {
    sourceRadius: 120, // px   visible radius of the heat input (100–150)
    diffusionRadius: 250, // px   how far heat spreads while it cools (200–300)
    heatingResponse: 200, // ms   how quickly the source follows the cursor and powers up (100–300)
    peakHeatingTime: 1.5, // s    time for a stationary cursor to reach full heat (1–2)
    coolingDuration: 3, // s    time for residual heat to return to ambient (2–4)
    opacity: 0.6, //      maximum opacity of the thermal layer (0.3–0.75)
    maxFPS: 60, //        target frame rate
    cellSize: 6, // px   simulation cell size (smaller = finer, more GPU work)
    turbulence: 0.35, //  0–1  irregularity of the heat input
    buoyancy: 14, // px/s slow upward drift of warm air
    stillTimeout: 8, // s    switch the source off if the cursor rests this long (0 = never)
    blendMode: "auto", //  "auto" | any CSS mix-blend-mode ("screen", "normal", …)
    zIndex: 9999,
    enableOnTouch: false, // touch devices: off by default; true = finger drags heat
    respectReducedMotion: true,
    renderer: "auto", //  "auto" | "webgl" | "canvas"
    container: null, //   element to cover; null = whole viewport (position: fixed)
  };

  // infrared palette: dark blue → blue → cyan → green → yellow → orange → red → white-yellow
  var STOPS = [
    [0.0, [0, 0, 40]],
    [0.14, [0, 30, 255]],
    [0.3, [0, 210, 255]],
    [0.45, [0, 230, 120]],
    [0.6, [255, 235, 0]],
    [0.73, [255, 150, 0]],
    [0.86, [255, 30, 0]],
    [1.0, [255, 252, 230]],
  ];

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function clamp(x, a, b) {
    return x < a ? a : x > b ? b : x;
  }
  function smoothstep(a, b, x) {
    var t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function assign(target) {
    for (var i = 1; i < arguments.length; i++) {
      var s = arguments[i];
      if (s) for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) target[k] = s[k];
    }
    return target;
  }

  function buildLUT() {
    var lut = new Uint8ClampedArray(256 * 3);
    for (var i = 0; i < 256; i++) {
      var t = i / 255,
        k = 0;
      while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k++;
      var a = STOPS[k],
        b = STOPS[k + 1];
      var f = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
      f = f * f * (3 - 2 * f); // smooth between stops: no visible bands
      for (var j = 0; j < 3; j++) lut[i * 3 + j] = lerp(a[1][j], b[1][j], f);
    }
    return lut;
  }

  // tone mapping shared by both renderers: T = 1 at peak heating → red; hotter → white
  var TONE_K = 1.6;
  function tone(T) {
    return 1 - Math.exp(-TONE_K * Math.max(T, 0));
  }

  // ------------------------------------------------------------------------
  // physics parameters derived from the user-facing config
  // ------------------------------------------------------------------------
  function physics(cfg) {
    var cell = cfg.cellSize;
    var D = Math.max(0.5, cfg.coolingDuration);
    var tau = D / 2.2; // with diffusion spreading, residual heat is near-invisible after D
    var sigma0 = cfg.sourceRadius / 2; // px, Gaussian sigma of the source
    var sigmaD = Math.max(cfg.diffusionRadius / 2, sigma0 * 1.05);
    // spread of a Gaussian under diffusion: sigma^2 = sigma0^2 + 2 alpha t
    var alphaPx = (sigmaD * sigmaD - sigma0 * sigma0) / (2 * D); // px^2/s
    var tp = Math.max(0.2, cfg.peakHeatingTime);
    // stationary source with decay only: T(t) = Q tau (1 - e^-t/tau)  → T(tp) = 1
    // ×1.9 compensates for heat that diffuses away from the centre while heating
    var Q = (1.9 / (tau * (1 - Math.exp(-tp / tau)))) * (1 + alphaPx / 30000);
    return {
      tau: tau,
      alpha: alphaPx / (cell * cell), // cells^2/s
      sigma: sigma0 / cell, // cells
      Q: Q,
      buoy: cfg.buoyancy / cell, // cells/s
      resp: Math.max(0.01, cfg.heatingResponse / 1000),
    };
  }

  // ------------------------------------------------------------------------
  // WebGL2 backend
  // ------------------------------------------------------------------------
  var VS =
    "#version 300 es\n" +
    "in vec2 aPos; out vec2 vUv;\n" +
    "void main(){ vUv = aPos*0.5+0.5; gl_Position = vec4(aPos,0.,1.); }";

  var SIM_FS =
    "#version 300 es\n" +
    "precision highp float;\n" +
    "uniform sampler2D uT; uniform vec2 uTexel; uniform float uAD; uniform float uDecay;\n" +
    "uniform vec2 uP0; uniform vec2 uP1; uniform float uQdt; uniform float uSig2;\n" +
    "uniform float uTime; uniform float uTurb; uniform float uBuoy;\n" +
    "in vec2 vUv; out vec4 o;\n" +
    "float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }\n" +
    "float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);\n" +
    "  return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }\n" +
    "void main(){\n" +
    "  vec2 uv = vUv - vec2(0., uBuoy)*uTexel;\n" + // warm air drifts upwards
    "  float c = texture(uT, uv).r;\n" +
    "  float l = texture(uT, uv - vec2(uTexel.x,0.)).r;\n" +
    "  float r = texture(uT, uv + vec2(uTexel.x,0.)).r;\n" +
    "  float d = texture(uT, uv - vec2(0.,uTexel.y)).r;\n" +
    "  float u = texture(uT, uv + vec2(0.,uTexel.y)).r;\n" +
    "  float T = c + uAD*(l+r+u+d-4.*c);\n" + // diffusion
    "  vec2 p = gl_FragCoord.xy; vec2 s = uP1-uP0; float L = dot(s,s);\n" +
    "  float k = L > 1e-6 ? clamp(dot(p-uP0,s)/L, 0., 1.) : 0.;\n" +
    "  vec2 q = p-(uP0+s*k); float g = exp(-dot(q,q)/(2.*uSig2));\n" +
    "  float n = vn(p*0.09 + vec2(uTime*0.7, -uTime*0.9)) + 0.5*vn(p*0.23 - uTime*1.3);\n" +
    "  T += uQdt * g * (1. + uTurb*(n/1.5*2. - 1.));\n" + // heat input
    "  T *= uDecay;\n" + // cooling to ambient
    "  o = vec4(max(T,0.),0.,0.,1.);\n" +
    "}";

  function renderFS() {
    // colour map as GLSL piecewise smooth interpolation
    var s = "";
    for (var i = 0; i < STOPS.length; i++) {
      var c = STOPS[i][1];
      s +=
        "const vec3 C" + i + " = vec3(" +
        (c[0] / 255).toFixed(4) + "," + (c[1] / 255).toFixed(4) + "," + (c[2] / 255).toFixed(4) + ");\n" +
        "const float S" + i + " = " + STOPS[i][0].toFixed(4) + ";\n";
    }
    var m = "vec3 cmap(float t){ vec3 c = C0;\n";
    for (var j = 0; j < STOPS.length - 1; j++)
      m += "  c = mix(c, C" + (j + 1) + ", smoothstep(S" + j + ", S" + (j + 1) + ", t));\n";
    m += "  return c; }\n";
    return (
      "#version 300 es\n" +
      "precision highp float;\n" +
      s + m +
      "uniform sampler2D uT; uniform float uOpacity; uniform float uK;\n" +
      "in vec2 vUv; out vec4 o;\n" +
      "void main(){\n" +
      "  float T = texture(uT, vUv).r;\n" +
      "  float v = 1. - exp(-uK*T);\n" +
      "  float a = uOpacity * smoothstep(0.012, 0.3, v);\n" +
      "  o = vec4(cmap(v)*a, a);\n" + // premultiplied alpha
      "}"
    );
  }

  function GLBackend(canvas) {
    var gl = canvas.getContext("webgl2", { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) throw new Error("no webgl2");
    if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("no float render targets");
    gl.getExtension("OES_texture_float_linear");
    this.gl = gl;
    this.canvas = canvas;

    function sh(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    function prog(fs) {
      var p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(p, 0, "aPos");
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      var u = {},
        n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (var i = 0; i < n; i++) {
        var name = gl.getActiveUniform(p, i).name;
        u[name] = gl.getUniformLocation(p, name);
      }
      return { p: p, u: u };
    }
    this.sim = prog(SIM_FS);
    this.ren = prog(renderFS());

    var vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    var vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.tex = [];
    this.fbo = [];
    this.w = this.h = 0;
  }
  GLBackend.prototype.resize = function (gw, gh, pw, ph) {
    var gl = this.gl;
    this.canvas.width = pw;
    this.canvas.height = ph;
    if (gw === this.w && gh === this.h) return;
    this.w = gw;
    this.h = gh;
    for (var i = 0; i < 2; i++) {
      if (this.tex[i]) gl.deleteTexture(this.tex[i]);
      if (this.fbo[i]) gl.deleteFramebuffer(this.fbo[i]);
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, gw, gh, 0, gl.RGBA, gl.HALF_FLOAT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      var f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      this.tex[i] = t;
      this.fbo[i] = f;
    }
    this.cur = 0;
    this.clear();
  };
  GLBackend.prototype.clear = function () {
    var gl = this.gl;
    for (var i = 0; i < 2; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[i]);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clear(gl.COLOR_BUFFER_BIT);
  };
  // one explicit sub-step; source segment p0→p1 in cell coordinates (y up)
  GLBackend.prototype.step = function (s) {
    var gl = this.gl,
      u = this.sim.u,
      src = this.cur,
      dst = 1 - src;
    gl.useProgram(this.sim.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[dst]);
    gl.viewport(0, 0, this.w, this.h);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[src]);
    gl.uniform1i(u.uT, 0);
    gl.uniform2f(u.uTexel, 1 / this.w, 1 / this.h);
    gl.uniform1f(u.uAD, s.ad);
    gl.uniform1f(u.uDecay, s.decay);
    gl.uniform2f(u.uP0, s.x0, s.y0);
    gl.uniform2f(u.uP1, s.x1, s.y1);
    gl.uniform1f(u.uQdt, s.qdt);
    gl.uniform1f(u.uSig2, s.sig * s.sig);
    gl.uniform1f(u.uTime, s.time);
    gl.uniform1f(u.uTurb, s.turb);
    gl.uniform1f(u.uBuoy, s.buoy);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.cur = dst;
  };
  GLBackend.prototype.render = function (opacity) {
    var gl = this.gl,
      u = this.ren.u;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.ren.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[this.cur]);
    gl.uniform1i(u.uT, 0);
    gl.uniform1f(u.uOpacity, opacity);
    gl.uniform1f(u.uK, TONE_K);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  GLBackend.prototype.maxT = function () {
    // debugging / tests only (slow)
    var gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[this.cur]);
    var px = new Float32Array(this.w * this.h * 4);
    gl.readPixels(0, 0, this.w, this.h, gl.RGBA, gl.FLOAT, px);
    var m = 0;
    for (var i = 0; i < px.length; i += 4) if (px[i] > m) m = px[i];
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return m;
  };
  GLBackend.prototype.destroy = function () {
    var ext = this.gl.getExtension("WEBGL_lose_context");
    if (ext) ext.loseContext();
  };

  // ------------------------------------------------------------------------
  // Canvas 2D fallback (same model on the CPU, at a coarser grid)
  // ------------------------------------------------------------------------
  function CPUBackend(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.lut = buildLUT();
    this.w = this.h = 0;
    canvas.style.imageRendering = "auto"; // CSS upscaling gives smooth bilinear edges
  }
  CPUBackend.prototype.resize = function (gw, gh) {
    if (gw === this.w && gh === this.h) return;
    this.w = gw;
    this.h = gh;
    this.canvas.width = gw;
    this.canvas.height = gh;
    this.a = new Float32Array(gw * gh);
    this.b = new Float32Array(gw * gh);
    this.img = this.ctx.createImageData(gw, gh);
  };
  CPUBackend.prototype.clear = function () {
    this.a.fill(0);
    this.b.fill(0);
    this.ctx.clearRect(0, 0, this.w, this.h);
  };
  CPUBackend.prototype.step = function (s) {
    var w = this.w,
      h = this.h,
      A = this.a,
      B = this.b;
    var ad = s.ad,
      decay = s.decay,
      sig2 = 2 * s.sig * s.sig;
    var sx = s.x1 - s.x0,
      sy = s.y1 - s.y0,
      L = sx * sx + sy * sy;
    var reach = s.sig * 3.5;
    var minX = Math.max(0, Math.floor(Math.min(s.x0, s.x1) - reach)),
      maxX = Math.min(w - 1, Math.ceil(Math.max(s.x0, s.x1) + reach));
    var minY = Math.max(0, Math.floor(Math.min(s.y0, s.y1) - reach)),
      maxY = Math.min(h - 1, Math.ceil(Math.max(s.y0, s.y1) + reach));
    var shift = s.buoy; // fraction of a cell, upward (y up)
    for (var y = 0; y < h; y++) {
      // y index stored with y up to match the WebGL path
      var ys = y - shift,
        y0 = Math.floor(ys),
        fy = ys - y0;
      var r0 = clamp(y0, 0, h - 1) * w,
        r1 = clamp(y0 + 1, 0, h - 1) * w;
      var rm = (y > 0 ? y - 1 : 0) * w,
        rp = (y < h - 1 ? y + 1 : h - 1) * w,
        rc = y * w;
      for (var x = 0; x < w; x++) {
        var xm = x > 0 ? x - 1 : 0,
          xp = x < w - 1 ? x + 1 : w - 1;
        var c = A[r0 + x] * (1 - fy) + A[r1 + x] * fy;
        var T = c + ad * (A[rc + xm] + A[rc + xp] + A[rm + x] + A[rp + x] - 4 * A[rc + x]);
        if (s.qdt > 0 && x >= minX && x <= maxX && y >= minY && y <= maxY) {
          var px = x + 0.5,
            py = y + 0.5;
          var k = L > 1e-6 ? clamp(((px - s.x0) * sx + (py - s.y0) * sy) / L, 0, 1) : 0;
          var qx = px - (s.x0 + sx * k),
            qy = py - (s.y0 + sy * k);
          var n = Math.sin(px * 0.31 + s.time * 1.7) * Math.cos(py * 0.27 - s.time * 1.3);
          T += s.qdt * Math.exp(-(qx * qx + qy * qy) / sig2) * (1 + s.turb * n);
        }
        T *= decay;
        B[rc + x] = T > 0 ? T : 0;
      }
    }
    this.a = B;
    this.b = A;
  };
  CPUBackend.prototype.render = function (opacity) {
    var w = this.w,
      h = this.h,
      A = this.a,
      d = this.img.data,
      lut = this.lut;
    for (var y = 0; y < h; y++) {
      var src = (h - 1 - y) * w; // flip: simulation is y-up, canvas is y-down
      var dst = y * w * 4;
      for (var x = 0; x < w; x++) {
        var v = tone(A[src + x]);
        var a = opacity * smoothstep(0.012, 0.3, v);
        var k = ((v * 255) | 0) * 3;
        var o = dst + x * 4;
        d[o] = lut[k];
        d[o + 1] = lut[k + 1];
        d[o + 2] = lut[k + 2];
        d[o + 3] = a * 255;
      }
    }
    this.ctx.putImageData(this.img, 0, 0);
  };
  CPUBackend.prototype.maxT = function () {
    var m = 0;
    for (var i = 0; i < this.a.length; i++) if (this.a[i] > m) m = this.a[i];
    return m;
  };
  CPUBackend.prototype.destroy = function () {};

  // ------------------------------------------------------------------------
  // controller
  // ------------------------------------------------------------------------
  function isTouchOnly() {
    return window.matchMedia && window.matchMedia("(hover: none) and (pointer: coarse)").matches;
  }

  function pageIsDark() {
    var el = document.body,
      bg = "";
    while (el) {
      bg = getComputedStyle(el).backgroundColor;
      if (bg && bg !== "transparent" && !/rgba\(.*,\s*0\)$/.test(bg)) break;
      el = el.parentElement;
    }
    var m = bg && bg.match(/\d+(\.\d+)?/g);
    if (!m) return false;
    var lum = (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
    return lum < 0.45;
  }

  function ThermalFieldInstance(userCfg) {
    this.cfg = assign({}, DEFAULTS, userCfg);
    this.state = {
      tx: 0, ty: 0, // target (cursor) in css px, y down
      x: 0, y: 0, // smoothed source position
      px: 0, py: 0, // previous smoothed position
      inside: false,
      power: 0,
      lastMove: 0,
      lastHeat: -1e9,
      time: 0,
      running: false,
      started: false,
    };
    this._raf = 0;
    this._last = 0;
    this._acc = 0;
    this._build();
    this._listen();
  }

  ThermalFieldInstance.prototype._build = function () {
    var cfg = this.cfg;
    var canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.className = "thermal-field-layer";
    var host = cfg.container;
    var st = canvas.style;
    st.position = host ? "absolute" : "fixed";
    st.left = st.top = "0";
    st.width = st.height = "100%";
    st.pointerEvents = "none";
    st.zIndex = String(cfg.zIndex);
    st.display = "none";
    if (host) {
      if (getComputedStyle(host).position === "static") host.style.position = "relative";
      host.appendChild(canvas);
    } else document.body.appendChild(canvas);
    this.canvas = canvas;
    this.backend = null;
    if (cfg.renderer !== "canvas") {
      try {
        this.backend = new GLBackend(canvas);
        this.mode = "webgl";
      } catch (e) {
        this.backend = null;
        // a canvas that has had a webgl context requested cannot give a 2d one
        var c2 = canvas.cloneNode(false);
        canvas.parentNode.replaceChild(c2, canvas);
        this.canvas = canvas = c2;
      }
    }
    if (!this.backend) {
      if (cfg.renderer === "webgl") throw new Error("ThermalField: WebGL2 unavailable");
      if (cfg.cellSize < 9) this.cfg.cellSize = 9; // keep the CPU path light
      this.backend = new CPUBackend(canvas);
      this.mode = "canvas";
    }
    this._applyBlend();
    this._resize();
  };

  ThermalFieldInstance.prototype._applyBlend = function () {
    var b = this.cfg.blendMode;
    if (b === "auto") b = pageIsDark() ? "screen" : "normal";
    this.canvas.style.mixBlendMode = b;
  };

  ThermalFieldInstance.prototype._size = function () {
    var host = this.cfg.container;
    if (host) {
      var r = host.getBoundingClientRect();
      return { w: r.width, h: r.height, left: r.left, top: r.top };
    }
    return { w: window.innerWidth, h: window.innerHeight, left: 0, top: 0 };
  };

  ThermalFieldInstance.prototype._resize = function () {
    var s = this._size();
    var cell = this.cfg.cellSize;
    var gw = Math.max(8, Math.ceil(s.w / cell)),
      gh = Math.max(8, Math.ceil(s.h / cell));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.gw = gw;
    this.gh = gh;
    this.backend.resize(gw, gh, Math.round(s.w * dpr), Math.round(s.h * dpr));
    this.phys = physics(this.cfg);
  };

  ThermalFieldInstance.prototype._listen = function () {
    var self = this,
      cfg = this.cfg;
    this._onMove = function (e) {
      if (e.pointerType === "touch" && !cfg.enableOnTouch) return;
      var s = self._size();
      var x = e.clientX - s.left,
        y = e.clientY - s.top;
      var inside = x >= 0 && y >= 0 && x <= s.w && y <= s.h;
      var st = self.state;
      if (inside && !st.inside) {
        // heating onset: start the source where the cursor is, not where it left
        st.x = st.px = x;
        st.y = st.py = y;
      }
      st.tx = x;
      st.ty = y;
      st.inside = inside;
      st.lastMove = performance.now();
      self._wake();
    };
    this._onLeave = function (e) {
      if (!e.relatedTarget) self.state.inside = false;
    };
    this._onBlur = function () {
      self.state.inside = false;
    };
    this._onResize = function () {
      self._resize();
    };
    this._onTouchEnd = function () {
      if (cfg.enableOnTouch) self.state.inside = false;
    };
    window.addEventListener("pointermove", this._onMove, { passive: true });
    window.addEventListener("pointerdown", this._onMove, { passive: true });
    window.addEventListener("pointerup", this._onTouchEnd, { passive: true });
    document.addEventListener("mouseout", this._onLeave);
    window.addEventListener("blur", this._onBlur);
    window.addEventListener("resize", this._onResize);
    this._mo = new MutationObserver(function () {
      self._applyBlend();
    });
    this._mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-dark", "class", "style"] });
  };

  ThermalFieldInstance.prototype._wake = function () {
    if (this.state.running) return;
    this.state.running = true;
    this.canvas.style.display = "block";
    this._last = performance.now();
    var self = this;
    this._raf = requestAnimationFrame(function (t) {
      self._frame(t);
    });
  };

  ThermalFieldInstance.prototype._sleep = function () {
    this.state.running = false;
    this.backend.clear();
    this.canvas.style.display = "none"; // idle: page completely unchanged
  };

  ThermalFieldInstance.prototype._frame = function (now) {
    var self = this,
      cfg = this.cfg,
      st = this.state,
      ph = this.phys;
    if (!st.running) return;
    this._raf = requestAnimationFrame(function (t) {
      self._frame(t);
    });

    var dt = Math.min(0.05, (now - this._last) / 1000);
    var minDt = 1 / Math.max(10, cfg.maxFPS) - 0.002;
    if (dt < minDt) return; // frame-rate cap
    this._last = now;
    st.time += dt;

    // source on while the cursor is over the area (and has not rested too long)
    var still = cfg.stillTimeout > 0 && now - st.lastMove > cfg.stillTimeout * 1000;
    var target = st.inside && !still ? 1 : 0;
    var kr = 1 - Math.exp(-dt / ph.resp);
    st.power += (target - st.power) * kr; // heating response
    st.px = st.x;
    st.py = st.y;
    st.x += (st.tx - st.x) * kr; // smooth tracking
    st.y += (st.ty - st.y) * kr;
    if (st.power > 0.002) st.lastHeat = now;

    // explicit scheme: alpha*dt/dx^2 <= 0.2 per sub-step for stability
    var n = Math.max(1, Math.ceil((ph.alpha * dt) / 0.2));
    if (n > 40) n = 40;
    var sdt = dt / n;
    var cell = cfg.cellSize,
      gh = this.gh;
    // segment from previous to current position → continuous trail, no dotted gaps
    var x0 = st.px / cell,
      y0 = gh - st.py / cell,
      x1 = st.x / cell,
      y1 = gh - st.y / cell;
    var segLen = Math.hypot(x1 - x0, y1 - y0);
    var spread = 1 / (1 + segLen / (ph.sigma * 2.5)); // same energy per unit time when moving fast
    var p = {
      ad: ph.alpha * sdt,
      decay: Math.exp(-sdt / ph.tau),
      sig: ph.sigma,
      qdt: ph.Q * sdt * st.power * spread,
      turb: cfg.turbulence,
      buoy: ph.buoy * sdt,
      time: st.time,
    };
    for (var i = 0; i < n; i++) {
      var a = i / n,
        b = (i + 1) / n;
      p.x0 = x0 + (x1 - x0) * a;
      p.y0 = y0 + (y1 - y0) * a;
      p.x1 = x0 + (x1 - x0) * b;
      p.y1 = y0 + (y1 - y0) * b;
      this.backend.step(p);
    }
    this.backend.render(cfg.opacity);

    // recovery: once everything has cooled back to ambient, stop and go transparent
    if (st.power < 0.002 && now - st.lastHeat > cfg.coolingDuration * 1000 * 1.6 + 400) this._sleep();
  };

  ThermalFieldInstance.prototype.update = function (partial) {
    var oldCell = this.cfg.cellSize;
    assign(this.cfg, partial);
    if (this.mode === "canvas" && this.cfg.cellSize < 9) this.cfg.cellSize = 9;
    this.canvas.style.zIndex = String(this.cfg.zIndex);
    this._applyBlend();
    if (this.cfg.cellSize !== oldCell) this._resize();
    this.phys = physics(this.cfg);
    return this;
  };

  ThermalFieldInstance.prototype.maxTemperature = function () {
    return this.backend.maxT();
  };

  ThermalFieldInstance.prototype.destroy = function () {
    cancelAnimationFrame(this._raf);
    this.state.running = false;
    window.removeEventListener("pointermove", this._onMove);
    window.removeEventListener("pointerdown", this._onMove);
    window.removeEventListener("pointerup", this._onTouchEnd);
    document.removeEventListener("mouseout", this._onLeave);
    window.removeEventListener("blur", this._onBlur);
    window.removeEventListener("resize", this._onResize);
    if (this._mo) this._mo.disconnect();
    this.backend.destroy();
    if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
  };

  var instance = null;
  var ThermalField = {
    defaults: DEFAULTS,
    init: function (cfg) {
      if (instance) instance.destroy();
      var merged = assign({}, DEFAULTS, cfg);
      if (merged.respectReducedMotion && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)
        return null;
      if (isTouchOnly() && !merged.enableOnTouch) return null; // touch fallback: effect off
      instance = new ThermalFieldInstance(merged);
      return instance;
    },
    get instance() {
      return instance;
    },
    destroy: function () {
      if (instance) instance.destroy();
      instance = null;
    },
  };
  window.ThermalField = ThermalField;

  if (window.THERMAL_FIELD_AUTO !== false) {
    var start = function () {
      if (window.THERMAL_FIELD_AUTO === false || instance) return;
      ThermalField.init(window.THERMAL_FIELD_CONFIG || {});
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else start();
  }
})();
