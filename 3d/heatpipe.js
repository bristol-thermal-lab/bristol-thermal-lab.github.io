// Interactive heat pipe cutaway and live operating-limit calculator (three.js), bundled by Vite into assets/3d/heatpipe.js.
// Mounts into <div id="heatpipe-3d"></div>, draws the limit map into <div id="heatpipe-map"></div>
// and the validation plot into <div id="heatpipe-validation"></div>.
// The scene is drawn along x with the radius exaggerated ×3; flow particles are illustrative, the numbers are not:
// every readout comes from heatpipe-model.js, a direct port of tools/heat_pipe_limits.py.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import DATA from "./heatpipe-data.json";
import { makeModel, LIMITS } from "./heatpipe-model.js";

const M = makeModel(DATA);
const RX = 3; // radial exaggeration in the 3D view
const DEFAULT = { od: 6, L: 200, tilt: 0, T: 70, Q: 40, ds: 100, eps: 0.5 };
const NAMES = { capillary: "Capillary", boiling: "Boiling", sonic: "Sonic", entrainment: "Entrainment", viscous: "Viscous" };
const LCOL = { capillary: "#6c8391", boiling: "#c77d70", sonic: "#8b8199", entrainment: "#8fa5a3", viscous: "#b89b6a" };
const COL = {
  copper: "#b8876a",
  wet: "#5f7686",
  dry: "#c9a27a",
  fin: "#a9b3b8",
  heater: "#8a6f68",
  hot: "#e0674f",
  vapour: "#d4a08c",
  liquid: "#4f6a7b",
};
const fmtW = (q) => (q >= 1e4 ? `${(q / 1e3).toFixed(0)} kW` : q >= 1e3 ? `${+(q / 1e3).toFixed(1)} kW` : `${q.toFixed(q < 10 ? 1 : 0)} W`);
const css = (n, fb) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || fb;

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------ shared state + listeners
const state = { ...DEFAULT };
const listeners = [];
const emit = () => {
  const r = M.evaluate(state);
  for (const f of listeners) f(r);
};

// ------------------------------------------------------------------ 3D scene
function mount(root) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = window.matchMedia("(max-width: 700px), (pointer: coarse)").matches;
  root.textContent = "";
  root.innerHTML =
    '<div class="hp-stage"><div class="hp-tags"></div>' +
    '<div class="hp-legend"><span><i style="background:' + COL.vapour + '"></i>vapour</span><span><i style="background:' + COL.liquid +
    '"></i>liquid in wick</span><span><i style="background:' + COL.dry + '"></i>dry wick</span><em>radius ×' + RX + "</em><em>gravity ↓</em></div>" +
    '<div class="hp-readout" aria-live="polite"></div></div><div class="hp-ui"></div>';
  const stage = root.querySelector(".hp-stage");
  const tagLayer = root.querySelector(".hp-tags");
  const readout = root.querySelector(".hp-readout");
  buildUI(root.querySelector(".hp-ui"));

  if (!webglAvailable()) {
    stage.classList.add("hp-nogl");
    const p = document.createElement("p");
    p.className = "hp-note";
    p.textContent = "The 3D view needs WebGL, which is not available in this browser. The calculator below still works.";
    stage.prepend(p);
    listeners.push((r) => (readout.innerHTML = readoutHTML(r)));
    root.classList.add("hp-ready");
    return;
  }

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(0x000000, 0);
  stage.prepend(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Interactive 3D cutaway of a sintered copper–water heat pipe with an evaporator block and a finned condenser");

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.8;
  const sun = new THREE.DirectionalLight("#fff4e6", 1.3);
  sun.position.set(-60, 160, 220);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight("#dfe6ea", "#3a3530", 0.5));

  const camera = new THREE.PerspectiveCamera(30, 1, 1, 5000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.screenSpacePanning = true;
  controls.minDistance = 40;
  controls.maxDistance = 1400;

  const pipe = new THREE.Group(); // rotated by the tilt
  scene.add(pipe);
  let parts = new THREE.Group();
  pipe.add(parts);

  // sintered-powder texture for the cut faces of the wick
  const dotTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const x = c.getContext("2d");
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 128, 128);
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 190; k++) {
      const px = rnd() * 128, py = rnd() * 128, r = 3 + rnd() * 3;
      const gr = x.createRadialGradient(px - r * 0.3, py - r * 0.3, 0.5, px, py, r);
      gr.addColorStop(0, "#ffffff");
      gr.addColorStop(1, "#8d8d8d");
      x.fillStyle = gr;
      x.beginPath();
      x.arc(px, py, r, 0, 7);
      x.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const cuMat = new THREE.MeshStandardMaterial({ color: COL.copper, metalness: 0.6, roughness: 0.38, side: THREE.DoubleSide });
  const cuCut = new THREE.MeshStandardMaterial({ color: "#c99877", metalness: 0.35, roughness: 0.5, side: THREE.DoubleSide });
  const wickMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.05, side: THREE.DoubleSide });
  const wickCut = new THREE.MeshStandardMaterial({ vertexColors: true, map: dotTex, roughness: 0.85, metalness: 0.05, side: THREE.DoubleSide });
  const finMat = new THREE.MeshStandardMaterial({ color: COL.fin, metalness: 0.5, roughness: 0.45, side: THREE.DoubleSide });
  const heatMat = new THREE.MeshStandardMaterial({ color: COL.heater, metalness: 0.2, roughness: 0.6, emissive: new THREE.Color(COL.hot), emissiveIntensity: 0 });

  // geometry handles rebuilt when OD or L changes
  let G = null; // { Ls, ro, ri, rv, Le, Lc, wickInner, wickCuts[], x0 }
  const SEG = 160;

  function halfCyl(r, len, mat, colors) {
    const g = new THREE.CylinderGeometry(r, r, len, 48, colors ? SEG : 1, true, Math.PI / 2, Math.PI);
    g.rotateZ(-Math.PI / 2);
    if (colors) g.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
    return new THREE.Mesh(g, mat);
  }
  function strip(y0, y1, len, mat, colors) {
    const g = new THREE.PlaneGeometry(len, y1 - y0, colors ? SEG : 1, 1);
    g.translate(0, (y0 + y1) / 2, 0.02);
    if (colors) {
      g.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * len) / 6, (uv.getY(i) * (y1 - y0)) / 6);
    }
    return new THREE.Mesh(g, mat);
  }

  function build() {
    pipe.remove(parts);
    parts.traverse((o) => o.geometry && o.geometry.dispose());
    parts = new THREE.Group();
    pipe.add(parts);
    const g = M.geometry(state);
    const Ls = g.L * 1e3, ro = g.ro * 1e3 * RX, ri = g.ri * 1e3 * RX, rv = g.rv * 1e3 * RX, Le = g.Le * 1e3, Lc = g.Lc * 1e3;
    const x0 = -Ls / 2;
    parts.add(halfCyl(ro, Ls, cuMat));
    const wickInner = halfCyl(rv, Ls, wickMat, true);
    parts.add(wickInner);
    const wickCuts = [strip(rv, ri, Ls, wickCut, true), strip(-ri, -rv, Ls, wickCut, true)];
    parts.add(...wickCuts, strip(ri, ro, Ls, cuCut), strip(-ro, -ri, Ls, cuCut));
    // end caps (solid copper half discs, wick lining shown by the strips)
    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CircleGeometry(ro, 40, Math.PI / 2, Math.PI), cuMat);
      cap.rotation.y = sx * (Math.PI / 2);
      cap.position.x = sx * (Ls / 2 + 0.01);
      parts.add(cap);
    }
    // evaporator: heater block under the pipe, sectioned at z = 0
    const hb = new THREE.Mesh(new THREE.BoxGeometry(Le, ro * 1.6, ro * 2.6), heatMat);
    hb.position.set(x0 + Le / 2, -ro - ro * 0.8 - 0.05, -ro * 1.3);
    parts.add(hb);
    // condenser: fin stack, back half only
    const nf = Math.max(6, Math.round(Lc / 4));
    const fin = new THREE.BoxGeometry(0.5, ro * 3.6, ro * 2.2);
    fin.translate(0, 0, -ro * 1.1 - 0.05);
    const fins = new THREE.InstancedMesh(fin, finMat, nf);
    const m4 = new THREE.Matrix4();
    for (let k = 0; k < nf; k++) fins.setMatrixAt(k, m4.makeTranslation(Ls / 2 - Lc + ((k + 0.5) * Lc) / nf, 0, 0));
    parts.add(fins);
    G = { Ls, ro, ri, rv, Le, Lc, x0, wickInner, wickCuts, hb };
    // particles live in pipe coordinates
    initParticles();
    frameCamera(false);
    labelsDirty = true;
  }

  // ---------------- particles
  const NV = mobile ? 360 : 700, NL = mobile ? 260 : 480;
  const pGeo = new THREE.BufferGeometry();
  const pos = new Float32Array((NV + NL) * 3), col = new Float32Array((NV + NL) * 3);
  pGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const pMat = new THREE.PointsMaterial({ size: mobile ? 2.4 : 2.0, vertexColors: true, sizeAttenuation: true, transparent: true, opacity: 0.95, depthWrite: false });
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  pipe.add(points);
  const vcol = new THREE.Color(COL.vapour), lcol = new THREE.Color(COL.liquid);
  const pv = new Float32Array(NV * 3), pl = new Float32Array(NL * 3); // per-particle (radius, angle/side, speed jitter)
  let dryLen = 0, flowRate = 0;

  function spawnV(i, anywhere) {
    const { Ls, rv, Le, x0 } = G;
    const x = anywhere ? x0 + Math.random() * Ls : x0 + dryLen + Math.random() * Math.max(1, Le - dryLen);
    const r = rv * Math.sqrt(Math.random()) * 0.92, a = Math.PI / 2 + Math.random() * Math.PI;
    pos[i * 3] = x;
    pv[i * 3] = r;
    pv[i * 3 + 1] = a;
    pv[i * 3 + 2] = 0.7 + Math.random() * 0.6;
    pos[i * 3 + 1] = r * Math.sin(a) * -1;
    pos[i * 3 + 2] = r * Math.cos(a);
  }
  function spawnL(j, anywhere) {
    const { Ls, ri, rv, Lc, x0 } = G, i = NV + j;
    const x = anywhere ? x0 + dryLen + Math.random() * (Ls - dryLen) : x0 + Ls - Math.random() * Lc;
    const side = Math.random() < 0.5 ? 1 : -1, y = side * (rv + (ri - rv) * (0.15 + 0.7 * Math.random()));
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = 0.08;
    pl[j * 3 + 2] = 0.6 + Math.random() * 0.8;
  }
  function initParticles() {
    for (let i = 0; i < NV; i++) {
      spawnV(i, true);
      col.set([vcol.r, vcol.g, vcol.b], i * 3);
    }
    for (let j = 0; j < NL; j++) {
      spawnL(j, true);
      col.set([lcol.r, lcol.g, lcol.b], (NV + j) * 3);
    }
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;
  }
  function updateParticles(dt) {
    const { Ls, x0, Lc } = G;
    const vv = 14 + 110 * flowRate, vl = 2 + 16 * flowRate; // mm/s, illustrative
    const xc = x0 + Ls - Lc;
    for (let i = 0; i < NV; i++) {
      let x = pos[i * 3] + vv * pv[i * 3 + 2] * dt;
      if (x > xc + Math.random() * Lc * 1.4 || x > x0 + Ls - 0.5) {
        spawnV(i, false);
        continue;
      }
      pos[i * 3] = x;
    }
    for (let j = 0; j < NL; j++) {
      const i = NV + j;
      let x = pos[i * 3] - vl * pl[j * 3 + 2] * dt;
      if (x < x0 + dryLen + 0.5) {
        spawnL(j, false);
        continue;
      }
      pos[i * 3] = x;
    }
    pGeo.attributes.position.needsUpdate = true;
  }

  // ---------------- wick colouring and heater glow
  const cWet = new THREE.Color(COL.wet), cDry = new THREE.Color(COL.dry), tmp = new THREE.Color();
  function paint(r) {
    if (!G) return;
    const over = state.Q > r.qmax;
    // illustrative dry-out length: grows with the overload, starting at the evaporator end cap
    dryLen = over ? G.Le * Math.min(1, 0.25 + 0.9 * (state.Q / Math.max(r.qmax, 1e-6) - 1)) : 0;
    flowRate = Math.min(1, Math.min(state.Q, r.qmax) / 150);
    const shade = (x) => {
      const d = x - G.x0;
      if (d < dryLen) return tmp.copy(cDry);
      // liquid inventory thins towards the evaporator as the load approaches the limit
      const load = Math.min(1, state.Q / Math.max(r.qmax, 1e-6));
      const recess = d < G.Le ? load * 0.35 * (1 - d / G.Le) : 0;
      return tmp.copy(cWet).lerp(cDry, recess);
    };
    for (const m of [G.wickInner, ...G.wickCuts]) {
      const p = m.geometry.attributes.position, c = m.geometry.attributes.color;
      for (let i = 0; i < p.count; i++) {
        const c3 = shade(p.getX(i));
        c.setXYZ(i, c3.r, c3.g, c3.b);
      }
      c.needsUpdate = true;
    }
    heatMat.emissiveIntensity = over ? 0.55 : 0.05 + 0.25 * Math.min(1, state.Q / 200);
    if (pipe.userData.tilt !== state.tilt) {
      pipe.userData.tilt = state.tilt;
      pipe.rotation.z = (-state.tilt * Math.PI) / 180;
      frameCamera(true);
    }
    labelsDirty = true;
  }

  // ---------------- tags
  const tags = [
    ["evap", "Evaporator"],
    ["adia", "Adiabatic"],
    ["cond", "Condenser"],
    ["vap", "Vapour core"],
    ["wick", "Sintered wick"],
  ].map(([k, t]) => {
    const d = document.createElement("div");
    d.className = "hp-tag";
    d.textContent = t;
    tagLayer.appendChild(d);
    return [k, d];
  });
  let labelsDirty = true;
  const v3 = new THREE.Vector3();
  function placeTags() {
    if (!G) return;
    const w = stage.clientWidth, h = stage.clientHeight;
    const { Ls, ro, rv, ri, Le, Lc, x0 } = G;
    const anchors = {
      evap: [x0 + Le / 2, -ro * 2.6, -ro],
      adia: [x0 + Le + (Ls - Le - Lc) * 0.45, ro, 0],
      cond: [x0 + Ls - Lc / 2, ro * 1.8, -ro],
      vap: [x0 + Le + (Ls - Le - Lc) * 0.8, 0, -rv * 0.5],
      wick: [x0 + Le + (Ls - Le - Lc) * 0.22, -(rv + ri) / 2, 0.1],
    };
    const narrow = w < 560;
    pipe.updateMatrixWorld();
    for (const [k, d] of tags) {
      pipe.localToWorld(v3.set(...anchors[k]));
      v3.project(camera);
      const vis = v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05;
      d.style.display = vis && !(narrow && (k === "adia" || k === "vap")) ? "" : "none";
      d.style.left = `${((v3.x + 1) / 2) * w}px`;
      d.style.top = `${((1 - v3.y) / 2) * h}px`;
      d.style.setProperty("--lead", "10px");
    }
  }

  // ---------------- camera
  // fit the (tilted) pipe in view; keepDir keeps the user's orbit direction and only changes the distance
  const dir = new THREE.Vector3();
  function frameCamera(keepDir) {
    const { Ls, ro } = G;
    const aspect = stage.clientWidth / Math.max(1, stage.clientHeight) || 1.6;
    const portrait = aspect < 1.1;
    const th = (Math.abs(state.tilt) * Math.PI) / 180, tv = Math.tan((camera.fov * Math.PI) / 360);
    const half = (Ls * (portrait ? 0.92 : 1.1)) / 2 + ro * 2;
    const hw = half * Math.cos(th) + ro * 2, hh = half * Math.sin(th) + ro * 3;
    const dist = Math.max(hw / (tv * Math.min(aspect, 1.8)), hh / tv) * 1.04;
    controls.target.set(0, -ro * 0.6 * Math.cos(th), -ro * 0.4);
    if (keepDir) dir.subVectors(camera.position, controls.target).normalize();
    else if (portrait) dir.set(-0.42, 0.5, 0.68).normalize(); // three-quarter view: the pipe recedes into depth
    else dir.set(-0.08 * (Ls / dist), 0.42, 0.92).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, dist);
    controls.update();
    labelsDirty = true;
  }

  function resize() {
    labelsDirty = true;
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    wake();
  }
  new ResizeObserver(resize).observe(stage);
  let visible = true;
  new IntersectionObserver((e) => {
    visible = e[0].isIntersecting;
    wake();
  }).observe(root);
  document.addEventListener("visibilitychange", wake);
  controls.addEventListener("change", () => {
    labelsDirty = true;
    wake();
  });

  const timer = new THREE.Timer();
  let raf = 0, settle = 0;
  function wake() {
    settle = 30;
    if (!raf && visible && !document.hidden) {
      timer.reset();
      raf = requestAnimationFrame(frame);
    }
  }
  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    timer.update(now);
    let dt = timer.getDelta();
    dt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.05) : 0;
    controls.update(dt);
    const flowing = !reduced && state.Q > 0;
    if (flowing) updateParticles(dt);
    renderer.render(scene, camera);
    if (labelsDirty) {
      placeTags();
      labelsDirty = false;
    }
    if ((flowing || settle-- > 0) && !raf) raf = requestAnimationFrame(frame);
  }

  let geoKey = "";
  listeners.push((r) => {
    const k = `${state.od}|${state.L}`;
    if (k !== geoKey) {
      geoKey = k;
      build();
    }
    paint(r);
    readout.innerHTML = readoutHTML(r);
    wake();
  });
  resize();
  if (/[?&]debug\b/.test(location.search)) window.__heatpipe = { state, camera, renderer, M, emit };
  root.classList.add("hp-ready");
}

function readoutHTML(r) {
  const over = state.Q > r.qmax;
  const margin = state.Q > 0 ? r.qmax / state.Q : Infinity;
  const head = over
    ? `<b class="hp-bad">Dry-out</b> · load ${fmtW(state.Q)} exceeds the ${NAMES[r.gov].toLowerCase()} limit`
    : `<b class="hp-ok">Operating</b> · margin ${Number.isFinite(margin) ? margin.toFixed(2) + "×" : "—"}`;
  return (
    `${head}<br>Q<sub>max</sub> <b>${fmtW(r.qmax)}</b> (${NAMES[r.gov].toLowerCase()}) at ${state.T} °C` +
    `<br><span class="hp-dim">ΔP<sub>cap</sub> ${(r.cap.dPcap / 1e3).toFixed(2)} kPa · gravity ${Math.abs(r.cap.dPg) < 5 ? "0" : (r.cap.dPg > 0 ? "−" : "+") + Math.abs(r.cap.dPg / 1e3).toFixed(2) + " kPa"}` +
    ` · Re<sub>v</sub> ${r.Re.toFixed(0)} · Ma ${r.Ma.toFixed(3)}</span>`
  );
}

// ------------------------------------------------------------------ controls
function buildUI(ui) {
  const group = (label, key, opts, fmt) => {
    const g = document.createElement("div");
    g.className = "hp-field";
    g.innerHTML = `<span>${label}</span><div class="hp-group" role="group" aria-label="${label}"></div>`;
    const box = g.querySelector(".hp-group");
    for (const v of opts) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = fmt(v);
      b.addEventListener("click", () => {
        state[key] = v;
        sync();
        emit();
      });
      b.dataset.v = v;
      box.appendChild(b);
    }
    g.sync = () => box.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.v === state[key])));
    return g;
  };
  const slider = (label, key, min, max, step, fmt) => {
    const g = document.createElement("label");
    g.className = "hp-field hp-slider";
    g.innerHTML = `<span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}"><b></b>`;
    const inp = g.querySelector("input"), out = g.querySelector("b");
    inp.addEventListener("input", () => {
      state[key] = +inp.value;
      out.textContent = fmt(state[key]);
      emit();
    });
    g.sync = () => {
      inp.value = state[key];
      out.textContent = fmt(state[key]);
    };
    return g;
  };
  const fields = [
    slider("Heat load", "Q", 0, 250, 1, (v) => `${v} W`),
    slider("Vapour T", "T", 30, 150, 1, (v) => `${v} °C`),
    slider("Tilt", "tilt", -90, 90, 1, (v) => (v === 0 ? "0° horizontal" : v > 0 ? `+${v}° evap. above` : `${v}° evap. below`)),
    group("OD", "od", [5, 6, 8], (v) => `${v} mm`),
    slider("Length", "L", 100, 350, 5, (v) => `${v} mm`),
    group("Powder", "ds", [50, 100, 150, 200], (v) => `${v} µm`),
    slider("Porosity", "eps", 0.4, 0.65, 0.01, (v) => v.toFixed(2)),
  ];
  const reset = document.createElement("button");
  reset.type = "button";
  reset.className = "hp-reset";
  reset.textContent = "Reset";
  reset.addEventListener("click", () => {
    Object.assign(state, DEFAULT);
    sync();
    emit();
  });
  ui.append(...fields, reset);
  function sync() {
    for (const f of fields) f.sync();
  }
  sync();
}

// ------------------------------------------------------------------ limit map (2D canvas)
function limitMap(rootEl) {
  rootEl.innerHTML = '<div class="hp-fig"><canvas role="img" aria-label="Operating limits of the heat pipe against vapour temperature"></canvas><div class="hp-tip"></div></div><ul class="hp-key"></ul>';
  const cv = rootEl.querySelector("canvas"), tip = rootEl.querySelector(".hp-tip"), key = rootEl.querySelector(".hp-key");
  key.innerHTML =
    LIMITS.map((k) => `<li><i style="background:${LCOL[k]}"></i>${NAMES[k]}</li>`).join("") +
    '<li><i class="hp-env"></i>Q<sub>max</sub> envelope</li><li><i class="hp-op"></i>Operating point</li>';
  const ctx = cv.getContext("2d");
  const [Tlo, Thi] = [20, 160], [ylo, yhi] = [Math.log10(3), Math.log10(3e4)];
  let last = null, hoverT = null;
  function draw(r) {
    if (r) last = r;
    if (!last) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = cv.clientWidth, H = Math.round(Math.min(420, Math.max(260, W * 0.5)));
    cv.style.height = H + "px";
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ink = css("--text", "#222"), mut = css("--gray", "#888"), line = css("--light-gray", "#ccc");
    const pl = W < 520 ? 44 : 58, pr = 14, pt = 14, pb = 40;
    const X = (t) => pl + ((t - Tlo) / (Thi - Tlo)) * (W - pl - pr);
    const Y = (q) => pt + (1 - (Math.log10(Math.max(q, 10 ** ylo)) - ylo) / (yhi - ylo)) * (H - pt - pb);
    ctx.clearRect(0, 0, W, H);
    ctx.font = "11px ui-monospace, Menlo, monospace";
    ctx.strokeStyle = line;
    ctx.fillStyle = mut;
    ctx.lineWidth = 1;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let e = 1; e <= 4; e++)
      for (const m of [1, 2, 5]) {
        const q = m * 10 ** e;
        if (Math.log10(q) < ylo || Math.log10(q) > yhi) continue;
        ctx.globalAlpha = m === 1 ? 0.9 : 0.35;
        ctx.beginPath();
        ctx.moveTo(pl, Y(q));
        ctx.lineTo(W - pr, Y(q));
        ctx.stroke();
        ctx.globalAlpha = 1;
        if (m === 1 || (W > 520 && m !== 2)) ctx.fillText(fmtW(q), pl - 6, Y(q));
      }
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let t = 20; t <= 160; t += 20) {
      ctx.beginPath();
      ctx.moveTo(X(t), pt);
      ctx.lineTo(X(t), H - pb);
      ctx.globalAlpha = 0.35;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillText(`${t}`, X(t), H - pb + 6);
    }
    ctx.fillText("vapour temperature (°C)", (pl + W - pr) / 2, H - 16);
    // curves
    const Ts = [];
    for (let t = Tlo; t <= Thi; t += 1) Ts.push(t);
    const res = Ts.map((t) => M.evaluate(state, t));
    ctx.save();
    ctx.beginPath();
    ctx.rect(pl, pt, W - pl - pr, H - pt - pb);
    ctx.clip();
    // envelope fill
    ctx.beginPath();
    res.forEach((q, i) => (i ? ctx.lineTo(X(Ts[i]), Y(q.qmax)) : ctx.moveTo(X(Ts[i]), Y(q.qmax))));
    ctx.lineTo(X(Thi), H - pb);
    ctx.lineTo(X(Tlo), H - pb);
    ctx.closePath();
    ctx.fillStyle = LCOL.capillary;
    ctx.globalAlpha = 0.12;
    ctx.fill();
    ctx.globalAlpha = 1;
    for (const k of LIMITS) {
      ctx.beginPath();
      res.forEach((q, i) => (i ? ctx.lineTo(X(Ts[i]), Y(q[k])) : ctx.moveTo(X(Ts[i]), Y(q[k]))));
      ctx.strokeStyle = LCOL[k];
      ctx.lineWidth = 1.6;
      ctx.setLineDash(k === "capillary" ? [] : [5, 4]);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.beginPath();
    res.forEach((q, i) => (i ? ctx.lineTo(X(Ts[i]), Y(q.qmax)) : ctx.moveTo(X(Ts[i]), Y(q.qmax))));
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    // operating point
    const over = state.Q > last.qmax;
    ctx.strokeStyle = mut;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(X(state.T), pt);
    ctx.lineTo(X(state.T), H - pb);
    ctx.stroke();
    ctx.setLineDash([]);
    if (state.Q > 0) {
      ctx.beginPath();
      ctx.arc(X(state.T), Y(state.Q), 6, 0, 7);
      ctx.fillStyle = over ? "#d0583f" : css("--background", "#fff");
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = over ? "#d0583f" : ink;
      ctx.stroke();
    }
    if (hoverT !== null) {
      ctx.strokeStyle = ink;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(X(hoverT), pt);
      ctx.lineTo(X(hoverT), H - pb);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.strokeStyle = line;
    ctx.strokeRect(pl + 0.5, pt + 0.5, W - pl - pr - 1, H - pt - pb - 1);
    draw.X = X;
    draw.pl = pl;
    draw.pr = pr;
    draw.W = W;
  }
  function hover(e) {
    const b = cv.getBoundingClientRect();
    const x = e.clientX - b.left;
    if (!draw.X || x < draw.pl || x > draw.W - draw.pr) return leave();
    hoverT = Math.round(Tlo + ((x - draw.pl) / (draw.W - draw.pl - draw.pr)) * (Thi - Tlo));
    const r = M.evaluate(state, hoverT);
    tip.innerHTML =
      `<b>${hoverT} °C</b>` + LIMITS.map((k) => `<br><i style="background:${LCOL[k]}"></i>${NAMES[k]} ${fmtW(r[k])}`).join("") + `<br><b>Q<sub>max</sub> ${fmtW(r.qmax)}</b>`;
    tip.style.display = "block";
    tip.style.left = `${Math.min(x + 14, b.width - tip.offsetWidth - 4)}px`;
    draw();
  }
  function leave() {
    hoverT = null;
    tip.style.display = "none";
    draw();
  }
  cv.addEventListener("pointermove", hover);
  cv.addEventListener("pointerleave", leave);
  cv.addEventListener("click", (e) => {
    if (hoverT !== null) {
      state.T = Math.min(150, Math.max(30, hoverT));
      document.querySelectorAll("#heatpipe-3d .hp-field").forEach((f) => f.sync && f.sync());
      emit();
    }
    hover(e);
  });
  let w0 = 0;
  new ResizeObserver(() => {
    if (cv.clientWidth !== w0) {
      w0 = cv.clientWidth;
      draw();
    }
  }).observe(rootEl);
  new MutationObserver(() => draw()).observe(document.documentElement, { attributes: true, attributeFilter: ["data-dark"] });
  listeners.push(draw);
}

// ------------------------------------------------------------------ validation parity plot
function parityPlot(rootEl) {
  rootEl.innerHTML =
    '<div class="hp-fig"><canvas role="img" aria-label="Model Qmax against catalogue Qmax for commercial sintered heat pipes"></canvas></div>' +
    '<ul class="hp-key"><li><i class="hp-dot"></i>Boyd (thin wall)</li><li><i class="hp-sq"></i>Wakefield-Vette</li><li><i class="hp-band"></i>±30 %</li></ul>';
  const cv = rootEl.querySelector("canvas"), ctx = cv.getContext("2d");
  const V = DATA.validation, lo = Math.log10(15), hi = Math.log10(300);
  function draw() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = cv.clientWidth, H = Math.min(W, 420);
    cv.style.height = H + "px";
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ink = css("--text", "#222"), mut = css("--gray", "#888"), line = css("--light-gray", "#ccc");
    const p = 52, s = Math.min(W, H) - p - 16, ox = (W - s - p) / 2 + p;
    const X = (q) => ox + ((Math.log10(q) - lo) / (hi - lo)) * s;
    const Y = (q) => 12 + (1 - (Math.log10(q) - lo) / (hi - lo)) * s;
    ctx.clearRect(0, 0, W, H);
    ctx.font = "11px ui-monospace, Menlo, monospace";
    ctx.fillStyle = mut;
    ctx.strokeStyle = line;
    for (const q of [20, 50, 100, 200]) {
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(X(q), 12);
      ctx.lineTo(X(q), 12 + s);
      ctx.moveTo(ox, Y(q));
      ctx.lineTo(ox + s, Y(q));
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(q, X(q), 12 + s + 6);
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(q, ox - 6, Y(q));
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("catalogue Qmax (W)", ox + s / 2, 12 + s + 34);
    ctx.save();
    ctx.translate(ox - 38, 12 + s / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("model Qmax, horizontal, 70 °C (W)", 0, 0);
    ctx.restore();
    // ±30 % band and 1:1 line
    ctx.beginPath();
    ctx.moveTo(X(15), Y(15 * 1.3));
    ctx.lineTo(X(300 / 1.3), Y(300));
    ctx.lineTo(X(300), Y(300));
    ctx.lineTo(X(300), Y(300 * 0.7));
    ctx.lineTo(X(15 / 0.7), Y(15));
    ctx.lineTo(X(15), Y(15));
    ctx.closePath();
    ctx.fillStyle = mut;
    ctx.globalAlpha = 0.12;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(X(15), Y(15));
    ctx.lineTo(X(300), Y(300));
    ctx.strokeStyle = mut;
    ctx.stroke();
    for (const v of V) {
      const x = X(v.qcat), y = Y(v.qmodel), boyd = v.src.startsWith("Boyd");
      ctx.beginPath();
      if (boyd) ctx.arc(x, y, 5, 0, 7);
      else ctx.rect(x - 4.5, y - 4.5, 9, 9);
      ctx.fillStyle = boyd ? LCOL.capillary : LCOL.boiling;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    ctx.strokeStyle = line;
    ctx.strokeRect(ox + 0.5, 12.5, s - 1, s - 1);
  }
  let w0 = 0;
  new ResizeObserver(() => {
    if (cv.clientWidth !== w0) {
      w0 = cv.clientWidth;
      draw();
    }
  }).observe(rootEl);
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-dark"] });
}

// ------------------------------------------------------------------ boot
const el3d = document.getElementById("heatpipe-3d");
if (el3d) mount(el3d);
const elMap = document.getElementById("heatpipe-map");
if (elMap) limitMap(elMap);
const elVal = document.getElementById("heatpipe-validation");
if (elVal) parityPlot(elVal);
emit();
