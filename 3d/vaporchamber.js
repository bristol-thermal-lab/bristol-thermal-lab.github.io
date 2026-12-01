// Interactive vapour chamber cutaway (three.js), bundled by Vite into assets/3d/vaporchamber.js.
// Mounts into <div id="vaporchamber-3d"></div> and draws the 2D section into <div id="vaporchamber-section"></div>.
// Geometry is the v0.2 zoned design at true scale, in mm. Device axes (x along 200 mm, y across 100 mm, z up)
// map to three.js as (x - 100, z, y - 50). The flow particles are illustrative, not a simulation result.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import DATA from "./vaporchamber-data.json";

// ------------------------------------------------------------------ dimensions (mm)
const TB = 1.5; // base and lid plate thickness
const HC = 5.0; // cavity height
const TWC = 0.4; // condenser-side wick
const ZTOP = TB + HC;
const ZCW = ZTOP - TWC;
const POWDER = [50, 100, 200]; // µm

// Morandi palette
const PCOL = ["#dbe2e4", "#a3b6c0", "#5f7686"]; // 50 / 100 / 200 µm
const RAMP = ["#e2e6e4", "#c6d2d6", "#a3b6c0", "#86a0ad", "#6d8593", "#566d7c", "#3f5566"]; // 0.2 → 2.6 mm
const COL = {
  copper: "#b8876a",
  lid: "#c9a598",
  cond: "#e0cdbb",
  pillar: "#c8c2b8",
  pillarCut: "#a39d94",
  post: "#d9a275",
  chip: "#3e4146",
  section: "#c77d70",
  vapour: "#d4a08c",
  liquid: "#4f6a7b",
};

// ------------------------------------------------------------------ data (quarter grid, mirrored)
const b2u = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const tq = b2u(DATA.t);
const dq = b2u(DATA.d);
const NXQ = DATA.nxq;
const NYQ = DATA.nyq;
const DX = DATA.dx;
const NX = 2 * NXQ;
const NY = 2 * NYQ;
const qi = (i) => (i < NXQ ? i : NX - 1 - i);
const qj = (j) => (j < NYQ ? j : NY - 1 - j);
const T = (i, j) => tq[qj(j) * NXQ + qi(i)] / 10; // wick thickness, mm
const Dc = (i, j) => dq[qj(j) * NXQ + qi(i)]; // powder index, 255 = no wick
const cell = (x, y) => [Math.min(NX - 1, Math.max(0, Math.floor(x / DX))), Math.min(NY - 1, Math.max(0, Math.floor(y / DX)))];
const tAt = (x, y) => T(...cell(x, y));
const dAt = (x, y) => Dc(...cell(x, y));
const mirror = (p) => p.flatMap(([x, y]) => [[x, y], [200 - x, y], [x, 100 - y], [200 - x, 100 - y]]);
const POSTS = { all: mirror(DATA.posts_all), ring: mirror(DATA.posts_ring) };
const PIL = DATA.pillars;
const f1 = (v) => v.toFixed(1);

function rampColor(v, out) {
  const x = Math.max(0, Math.min(1, v)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(x));
  return out.set(RAMP[i]).lerp(new THREE.Color(RAMP[i + 1]), x - i);
}
const thickColor = (t, out) => rampColor((t - 0.2) / 2.4, out);
const PCOL_C = PCOL.map((h) => new THREE.Color(h));
function wickColor(mode, i, j, out) {
  return mode === "powder" ? out.copy(PCOL_C[Dc(i, j)] || PCOL_C[0]) : thickColor(T(i, j), out);
}
function cssColor(out, c) {
  return "#" + out.copy(c).getHexString();
}

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------ scene
function mount(root, secRoot) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = window.matchMedia("(max-width: 700px), (pointer: coarse)").matches;
  if (!webglAvailable()) {
    root.classList.add("vc-fallback");
    root.innerHTML = '<p class="vc-note">This 3D model needs WebGL, which is not available in this browser.</p>';
    return;
  }

  const state = {
    view: "all",
    top: true,
    cond: false,
    pil: true,
    post: true,
    tags: true,
    explode: false,
    color: "powder",
    cut: "off",
    lastDir: "A",
    posA: 49.6875,
    posB: 99.6875,
    ex: 1,
    posts: "all",
    flow: !reduced,
    zoom: true,
  };

  // ---------------- DOM
  root.innerHTML = "";
  const stage = document.createElement("div");
  stage.className = "vc-stage";
  root.appendChild(stage);
  const tagBox = document.createElement("div");
  tagBox.className = "vc-tags";
  stage.appendChild(tagBox);
  const legend = document.createElement("div");
  legend.className = "vc-legend";
  stage.appendChild(legend);
  const readout = document.createElement("div");
  readout.className = "vc-readout";
  readout.setAttribute("aria-live", "polite");
  stage.appendChild(readout);
  const HINT = "Hover over or tap the model to read the local wick thickness, powder size and vapour gap.";
  readout.textContent = HINT;
  const ui = document.createElement("div");
  ui.className = "vc-ui";
  root.appendChild(ui);

  const sw = (c, round) => `<i style="background:${c}${round ? ";border-radius:50%" : ""}"></i>`;
  function drawLegend() {
    const wick =
      state.color === "powder"
        ? `<span>${sw(PCOL[0])}50 µm</span><span>${sw(PCOL[1])}100 µm</span><span>${sw(PCOL[2])}200 µm</span>`
        : `<span class="vc-ramp">0.2<b style="background:linear-gradient(90deg,${RAMP.join(",")})"></b>2.6 mm</span>`;
    legend.innerHTML =
      `<em>Evaporator wick</em>${wick}` +
      `<span>${sw(COL.pillar)}Pillar Ø3</span><span>${sw(COL.post)}Feeding post Ø1</span><span>${sw(COL.copper)}Copper shell</span>` +
      (state.flow ? `<span>${sw(COL.vapour, 1)}Vapour</span><span>${sw(COL.liquid, 1)}Liquid return</span>` : "");
  }

  const groups = [
    {
      name: "View",
      items: [
        ["All", () => state.view === "all", () => setView("all")],
        ["Evaporator", () => state.view === "evap", () => setView("evap")],
        ["Top", () => state.view === "top", () => setView("top")],
      ],
    },
    {
      name: "Layers",
      items: [
        ["Lid", () => state.top, () => toggle("top")],
        ["Condenser wick", () => state.cond, () => toggle("cond")],
        ["Pillars", () => state.pil, () => toggle("pil")],
        ["Posts", () => state.post, () => toggle("post")],
        ["Labels", () => state.tags, () => toggle("tags")],
        ["Lift lid", () => state.explode, () => toggle("explode")],
      ],
    },
    {
      name: "Colour",
      items: [
        ["Powder size", () => state.color === "powder", () => set("color", "powder")],
        ["Thickness", () => state.color === "thick", () => set("color", "thick")],
      ],
    },
    {
      name: "Vertical",
      items: [1, 2, 4].map((k) => [`${k}×`, () => state.ex === k, () => set("ex", k)]),
    },
    {
      name: "Feeding posts",
      items: [
        [`${POSTS.all.length} optimised`, () => state.posts === "all", () => set("posts", "all")],
        [`${POSTS.ring.length} around pad`, () => state.posts === "ring", () => set("posts", "ring")],
      ],
    },
    {
      name: "Flow",
      items: [["Vapour + liquid", () => state.flow, () => toggle("flow")]],
    },
    {
      name: "Section",
      items: [
        ["Off", () => state.cut === "off", () => setCut("off")],
        ["A–A", () => state.cut === "A", () => setCut("A")],
        ["B–B", () => state.cut === "B", () => setCut("B")],
      ],
    },
  ];
  const buttons = [];
  for (const g of groups) {
    const wrap = document.createElement("div");
    wrap.className = "vc-group";
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", g.name);
    wrap.title = g.name;
    for (const it of g.items) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = it[0];
      b.addEventListener("click", () => {
        it[2]();
        refreshUI();
      });
      wrap.appendChild(b);
      buttons.push([b, it]);
    }
    ui.appendChild(wrap);
  }
  const cutWrap = document.createElement("label");
  cutWrap.className = "vc-cut";
  cutWrap.innerHTML = '<input type="range" step="0.625" aria-label="Section position"><b></b>';
  ui.appendChild(cutWrap);
  const slider = cutWrap.querySelector("input");
  const sval = cutWrap.querySelector("b");
  const secDir = () => (state.cut === "off" ? state.lastDir : state.cut);
  function syncSlider() {
    const A = secDir() === "A";
    slider.min = 10.3125;
    slider.max = A ? 89.6875 : 189.6875;
    slider.value = A ? state.posA : state.posB;
    sval.textContent = A ? `y = ${f1(state.posA)} mm` : `x = ${f1(state.posB)} mm`;
  }
  slider.addEventListener("input", () => {
    if (secDir() === "A") state.posA = +slider.value;
    else state.posB = +slider.value;
    syncSlider();
    apply();
  });
  function refreshUI() {
    for (const [b, it] of buttons) b.setAttribute("aria-pressed", it[1]() ? "true" : "false");
    drawLegend();
  }
  function toggle(k) {
    state[k] = !state[k];
    apply();
  }
  function set(k, v) {
    state[k] = v;
    if (k === "color") paintWick();
    apply();
  }
  function setCut(c) {
    const flipBefore = state.cut === "B";
    state.cut = c;
    if (c !== "off") state.lastDir = c;
    syncSlider();
    apply();
    if (flipBefore !== (c === "B")) setView(state.view);
  }

  // ---------------- renderer
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(0x000000, 0);
  renderer.localClippingEnabled = true;
  stage.prepend(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Interactive 3D cutaway of a copper–water vapour chamber with a zoned wick, support pillars and feeding posts");

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.75;
  const sun = new THREE.DirectionalLight("#fff4e6", 1.4);
  sun.position.set(-120, 240, 170);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight("#dfe6ea", "#3a3530", 0.55));

  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 3000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.screenSpacePanning = true;
  controls.minDistance = 12;
  controls.maxDistance = 700;

  const root3 = new THREE.Group();
  scene.add(root3);
  const topGroup = new THREE.Group();
  root3.add(topGroup);

  // one clipping plane shared by every material; "off" parks it far away so nothing recompiles
  const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e5);
  const mat = (o, Kind = THREE.MeshStandardMaterial) => new Kind({ clippingPlanes: [clip], ...o });
  const cu = mat({ color: COL.copper, metalness: 0.55, roughness: 0.42, side: THREE.DoubleSide });
  const lidMat = mat({ color: COL.lid, metalness: 0.3, roughness: 0.4, transparent: true, opacity: 0.16, depthWrite: false });
  const wickMat = mat({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  const condMat = mat({ color: COL.cond, roughness: 0.95, transparent: true, opacity: 0.55, depthWrite: false });
  const pilMat = mat({ color: COL.pillar, roughness: 0.85, side: THREE.DoubleSide });
  const postMat = mat({ color: COL.post, roughness: 0.7, side: THREE.DoubleSide });
  const chipMat = mat({ color: COL.chip, roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide });
  const capMat = mat({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  const edgeMat = new THREE.LineBasicMaterial({ color: COL.lid, transparent: true, opacity: 0.6, clippingPlanes: [clip] });
  const padMat = new THREE.LineBasicMaterial({ color: COL.chip, clippingPlanes: [clip] });
  const secLineMat = new THREE.LineBasicMaterial({ color: COL.section });

  const box = (w, h, d, x, y, z, m, parent = root3) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    parent.add(b);
    return b;
  };
  box(200, TB, 100, 0, TB / 2, 0, cu);
  box(10, HC, 100, -95, TB + HC / 2, 0, cu);
  box(10, HC, 100, 95, TB + HC / 2, 0, cu);
  box(180, HC, 10, 0, TB + HC / 2, -45, cu);
  box(180, HC, 10, 0, TB + HC / 2, 45, cu);
  const lid = box(200, TB, 100, 0, ZTOP + TB / 2, 0, lidMat, topGroup);
  const lidEdges = new THREE.LineSegments(new THREE.EdgesGeometry(lid.geometry), edgeMat);
  lidEdges.position.copy(lid.position);
  topGroup.add(lidEdges);
  const condParts = [
    box(180, TWC, 80, 0, ZCW + TWC / 2, 0, condMat, topGroup),
    box(TWC, HC - 0.02, 80, -90 + TWC / 2, TB + HC / 2, 0, condMat),
    box(TWC, HC - 0.02, 80, 90 - TWC / 2, TB + HC / 2, 0, condMat),
    box(180, HC - 0.02, TWC, 0, TB + HC / 2, -40 + TWC / 2, condMat),
    box(180, HC - 0.02, TWC, 0, TB + HC / 2, 40 - TWC / 2, condMat),
  ];
  const chip = box(10, 0.96, 10, 0, -0.5, 0, chipMat);
  {
    const z = TB + 1.03;
    const g = new THREE.BufferGeometry().setFromPoints(
      [[95, 45], [105, 45], [105, 55], [95, 55], [95, 45]].map(([x, y]) => new THREE.Vector3(x - 100, z, y - 50)),
    );
    root3.add(new THREE.Line(g, padMat));
  }

  // ---------------- wick terrain over the cavity cells, with a skirt down to the base plate
  const i0 = 16, i1 = NX - 17, j0 = 16, j1 = NY - 17;
  const nI = i1 - i0 + 1, nJ = j1 - j0 + 1, nV = nI * nJ;
  const ring = [];
  for (let i = i0; i <= i1; i++) ring.push([i, j0]);
  for (let j = j0 + 1; j <= j1; j++) ring.push([i1, j]);
  for (let i = i1 - 1; i >= i0; i--) ring.push([i, j1]);
  for (let j = j1 - 1; j > j0; j--) ring.push([i0, j]);
  const nAll = nV + ring.length;
  const pos = new Float32Array(nAll * 3);
  const col = new Float32Array(nAll * 3);
  const xOf = (i) => (i === i0 ? 10 : i === i1 ? 190 : (i + 0.5) * DX);
  const yOf = (j) => (j === j0 ? 10 : j === j1 ? 90 : (j + 0.5) * DX);
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) pos.set([xOf(i) - 100, TB + T(i, j), yOf(j) - 50], 3 * ((j - j0) * nI + (i - i0)));
  const idx = [];
  for (let j = 0; j < nJ - 1; j++)
    for (let i = 0; i < nI - 1; i++) {
      const a = j * nI + i, b = a + 1, c = a + nI, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  const skirt = ring.map(([i, j], s) => {
    pos.set([xOf(i) - 100, TB, yOf(j) - 50], 3 * (nV + s));
    return [(j - j0) * nI + (i - i0), nV + s];
  });
  for (let s = 0; s < skirt.length; s++) {
    const [a, b] = skirt[s], [c, d] = skirt[(s + 1) % skirt.length];
    idx.push(a, b, c, c, b, d);
  }
  const wickGeo = new THREE.BufferGeometry();
  wickGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  wickGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  wickGeo.setIndex(idx);
  wickGeo.computeVertexNormals();
  wickGeo.computeBoundingSphere();
  const wick = new THREE.Mesh(wickGeo, wickMat);
  root3.add(wick);
  const tmpC = new THREE.Color();
  function paintWick() {
    const c = wickGeo.attributes.color.array;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        wickColor(state.color, i, j, tmpC);
        const k = 3 * ((j - j0) * nI + (i - i0));
        c[k] = tmpC.r; c[k + 1] = tmpC.g; c[k + 2] = tmpC.b;
      }
    for (const [a, b] of skirt) c.copyWithin(3 * b, 3 * a, 3 * a + 3);
    wickGeo.attributes.color.needsUpdate = true;
  }
  paintWick();

  // ---------------- pillars and feeding posts: instanced cylinders from the wick top to the condenser wick
  const mtx = new THREE.Matrix4(), quat = new THREE.Quaternion(), scl = new THREE.Vector3(), p3 = new THREE.Vector3();
  function columns(list, r, m) {
    const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(r, r, 1, r > 1 ? 32 : 16), m, list.length);
    list.forEach(([x, y], k) => {
      const zb = TB + tAt(x, y), h = ZCW - zb;
      p3.set(x - 100, zb + h / 2, y - 50);
      scl.set(1, h, 1);
      mesh.setMatrixAt(k, mtx.compose(p3, quat, scl));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.userData.list = list;
    root3.add(mesh);
    return mesh;
  }
  const pilMesh = columns(PIL, 1.5, pilMat);
  const postMesh = { all: columns(POSTS.all, 0.5, postMat), ring: columns(POSTS.ring, 0.5, postMat) };

  // ---------------- section cap: the cut faces of the wick, so a cut reads as a solid section
  const capGeo = new THREE.BufferGeometry();
  const cap = new THREE.Mesh(capGeo, capMat);
  root3.add(cap);
  function buildCap() {
    cap.visible = state.cut !== "off";
    if (!cap.visible) return;
    const A = state.cut === "A", other = A ? state.posA : state.posB, L = A ? 200 : 100;
    const P = [], C = [];
    const pt = (u, z) => (A ? [u - 100, z, other - 50 - 0.03] : [other - 100 - 0.03, z, u - 50]);
    const quad = (ua, ub, za, zb, c) => {
      const a = pt(ua, za), b = pt(ub, za), c2 = pt(ub, zb), d = pt(ua, zb);
      P.push(...a, ...b, ...c2, ...a, ...c2, ...d);
      for (let k = 0; k < 6; k++) C.push(c.r, c.g, c.b);
    };
    if (other > 10 && other < (A ? 90 : 190)) {
      let run = null;
      const flush = () => {
        if (run) quad(Math.max(run[0], 10), Math.min(run[1], L - 10), TB, TB + run[2], run[3]);
        run = null;
      };
      for (let k = 0; k < (A ? NX : NY); k++) {
        const ua = k * DX, ub = ua + DX;
        const [i, j] = A ? cell(ua + DX / 2, other) : cell(other, ua + DX / 2);
        if (Dc(i, j) === 255) { flush(); continue; }
        const t = T(i, j), c = wickColor(state.color, i, j, new THREE.Color());
        if (run && run[2] === t && run[3].equals(c)) run[1] = ub;
        else { flush(); run = [ua, ub, t, c]; }
      }
      flush();
      if (state.cond) quad(10, L - 10, ZCW, ZTOP, new THREE.Color(COL.cond));
    }
    capGeo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    capGeo.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
    capGeo.computeVertexNormals();
    capGeo.computeBoundingSphere();
  }
  const secLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]), secLineMat);
  root3.add(secLine);

  // ---------------- flow particles: vapour rises off the pad and spreads under the lid,
  // liquid creeps back through the wick, fastest in the coarse 200 µm arteries (illustrative)
  const NVAP = mobile ? 140 : 260;
  const NLIQ = mobile ? 220 : 420;
  const NP = NVAP + NLIQ;
  const pPos = new Float32Array(NP * 3);
  const pCol = new Float32Array(NP * 3);
  const pAlpha = new Float32Array(NP);
  const pSize = new Float32Array(NP);
  const parts = [];
  const vapC = new THREE.Color(COL.vapour), liqC = new THREE.Color(COL.liquid);
  const rand = (a, b) => a + Math.random() * (b - a);
  function spawnVapour(p, fresh) {
    p.x = rand(94, 106); p.y = rand(44, 56); p.z = TB + 1.05;
    const a = rand(0, Math.PI * 2), r = rand(15, 85);
    p.tx = Math.min(186, Math.max(14, 100 + Math.cos(a) * r * 1.0));
    p.ty = Math.min(86, Math.max(14, 50 + Math.sin(a) * r * 0.5));
    p.age = fresh ? rand(0, 1) : 0;
    p.life = rand(1.6, 3.2);
  }
  function spawnLiquid(p, fresh) {
    for (let k = 0; k < 20; k++) {
      p.x = rand(12, 188); p.y = rand(12, 88);
      if (dAt(p.x, p.y) !== 255 && Math.hypot(p.x - 100, (p.y - 50) * 2) > 18) break;
    }
    p.age = fresh ? rand(0, 1) : 0;
    p.life = rand(3, 7);
  }
  for (let k = 0; k < NP; k++) {
    const p = { vap: k < NVAP };
    (p.vap ? spawnVapour : spawnLiquid)(p, true);
    parts.push(p);
    const c = p.vap ? vapC : liqC;
    pCol.set([c.r, c.g, c.b], 3 * k);
    pSize[k] = p.vap ? rand(0.55, 0.85) : rand(0.3, 0.45);
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
  pGeo.setAttribute("alpha", new THREE.BufferAttribute(pAlpha, 1));
  pGeo.setAttribute("size", new THREE.BufferAttribute(pSize, 1));
  pGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4, 0), 130);
  const pMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uScale: { value: 400 } },
    vertexShader: /* glsl */ `
      attribute vec3 color; attribute float alpha; attribute float size;
      uniform float uScale; varying vec3 vC; varying float vA;
      void main(){
        vC = color; vA = alpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(size * uScale / -mv.z, 1.5, 9.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vA;
      void main(){
        vec2 d = gl_PointCoord - 0.5; float r = dot(d, d);
        if (r > 0.25 || vA < 0.01) discard;
        gl_FragColor = vec4(vC, vA * smoothstep(0.25, 0.12, r));
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  root3.add(points);
  const SPEED = [2.2, 4.5, 9]; // mm/s, by powder size
  const keep = (x, y) =>
    state.cut === "off" || (state.cut === "A" ? y <= state.posA : x <= state.posB);
  function updateParticles(dt) {
    for (let k = 0; k < NP; k++) {
      const p = parts[k];
      p.age += dt / p.life;
      let x, y, z, a;
      if (p.vap) {
        if (p.age >= 1) spawnVapour(p, false);
        const s = p.age;
        const rise = Math.min(1, s / 0.25);
        const spread = Math.max(0, (s - 0.15) / 0.85);
        const e = spread * spread * (3 - 2 * spread);
        x = p.x + (p.tx - p.x) * e;
        y = p.y + (p.ty - p.y) * e;
        z = TB + 1.05 + (ZCW - 0.5 - TB - 1.05) * Math.sqrt(rise);
        a = Math.min(1, s * 8) * (1 - Math.max(0, (s - 0.8) / 0.2)) * 0.85;
      } else {
        if (p.age >= 1) spawnLiquid(p, false);
        const d = dAt(p.x, p.y);
        if (d === 255) { spawnLiquid(p, false); continue; }
        const dx = 100 - p.x, dy = (50 - p.y) * 1.6, L = Math.hypot(dx, dy) || 1;
        const v = SPEED[d] * dt;
        p.x += (dx / L) * v;
        p.y += (dy / L) * v;
        if (Math.abs(p.x - 100) < 7 && Math.abs(p.y - 50) < 7) p.age = 1;
        x = p.x; y = p.y; z = TB + tAt(p.x, p.y) + 0.12;
        a = Math.min(1, p.age * 6) * (1 - Math.max(0, (p.age - 0.85) / 0.15)) * 0.9;
      }
      if (!keep(x, y)) a = 0;
      pPos[3 * k] = x - 100;
      pPos[3 * k + 1] = z;
      pPos[3 * k + 2] = y - 50;
      pAlpha[k] = a;
    }
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.alpha.needsUpdate = true;
  }

  // ---------------- labels anchored to model points (redrawn only when the view changes)
  const thin = (() => {
    let best = [70, 25], bt = 9;
    for (let y = 14; y < 40; y += 0.625)
      for (let x = 40; x < 85; x += 0.625) {
        const t = tAt(x, y);
        if (t < bt) { bt = t; best = [x, y]; }
      }
    return best;
  })();
  const art = [40, 50];
  const TAGS = [
    { txt: "Chip 10 × 10 mm, 300 W", at: [100, 50, TB + 1.0] },
    { txt: "Evaporator pad 50 µm · 1.0 mm", at: [93.4, 43.4, TB + 1.0] },
    { txt: `Artery ${f1(tAt(...art))} mm`, at: [art[0], art[1], TB + tAt(...art)] },
    { txt: `Thin wick ${f1(tAt(...thin))} mm`, at: [thin[0], thin[1], TB + tAt(...thin)] },
    { txt: "Pillar Ø3 mm", at: [47.5, 20, ZCW - 0.3], layer: "pil" },
    { txt: "Feeding post Ø1 mm", at: [POSTS.ring[0][0], POSTS.ring[0][1], ZCW - 0.3], layer: "post" },
    { txt: "Condenser wick 0.4 mm", at: [150, 70, ZCW], layer: "cond" },
  ];
  for (const tg of TAGS) {
    tg.el = document.createElement("div");
    tg.el.className = "vc-tag";
    tg.el.textContent = tg.txt;
    tagBox.appendChild(tg.el);
  }
  const wv = new THREE.Vector3();
  function placeTags() {
    const W = stage.clientWidth, Hh = stage.clientHeight, placed = [];
    const hit = (r) => placed.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
    for (const tg of TAGS) {
      const show = state.tags && (!tg.layer || state[tg.layer]) && !(tg.layer === "cond" && state.explode);
      const [x0, y0, z0] = tg.at;
      wv.set(x0 - 100, z0, y0 - 50);
      root3.localToWorld(wv).project(camera);
      if (!show || !keep(x0, y0) || wv.z > 1 || Math.abs(wv.x) > 1.05 || Math.abs(wv.y) > 1.05) {
        tg.el.style.display = "none";
        continue;
      }
      const x = ((wv.x + 1) / 2) * W, y = ((1 - wv.y) / 2) * Hh;
      tg.el.style.display = "";
      tg.el.style.left = x + "px";
      tg.el.style.top = y + "px";
      const w = tg.el.offsetWidth, h = tg.el.offsetHeight;
      let ok = false;
      for (const lead of [8, 30, 52, 74]) {
        const r = [x - w / 2 - 3, y - lead - h - 3, x + w / 2 + 3, y - lead + 3];
        if (!hit(r) && r[1] > 0) {
          placed.push(r);
          tg.el.style.setProperty("--lead", lead + "px");
          ok = true;
          break;
        }
      }
      if (!ok) tg.el.style.display = "none";
    }
  }

  // ---------------- state → scene
  const VIEWS = {
    all: [[-170, 135, 175], [0, 3, 0]],
    evap: [[-30, 30, 42], [0, 2.5, 0]],
    top: [[0, 300, 0.01], [0, 0, 0]],
  };
  function setView(name) {
    state.view = name;
    const [p, t] = VIEWS[name];
    const flip = state.cut === "B" && name !== "top"; // look from the removed (+x) side so the cut face shows
    const narrow = stage.clientWidth / Math.max(1, stage.clientHeight) < 1 ? 1.6 : 1;
    camera.position.set((flip ? -p[0] : p[0]) * narrow, p[1] * narrow, p[2] * narrow);
    controls.target.set(...t);
    controls.update();
    wake();
  }
  function apply() {
    lid.visible = lidEdges.visible = state.top;
    condParts.forEach((c) => (c.visible = state.cond));
    pilMesh.visible = state.pil;
    postMesh.all.visible = state.post && state.posts === "all";
    postMesh.ring.visible = state.post && state.posts === "ring";
    topGroup.position.y = state.explode ? 14 : 0;
    root3.scale.y = state.ex;
    points.visible = state.flow;
    if (state.cut === "A") clip.set(new THREE.Vector3(0, 0, -1), state.posA - 50);
    else if (state.cut === "B") clip.set(new THREE.Vector3(-1, 0, 0), state.posB - 100);
    else clip.set(new THREE.Vector3(0, -1, 0), 1e5);
    secLine.visible = state.cut === "off";
    const zl = TB + 2.7;
    secLine.geometry.setFromPoints(
      secDir() === "B"
        ? [new THREE.Vector3(state.posB - 100, zl, -50), new THREE.Vector3(state.posB - 100, zl, 50)]
        : [new THREE.Vector3(-100, zl, state.posA - 50), new THREE.Vector3(100, zl, state.posA - 50)],
    );
    buildCap();
    if (!state.flow) pAlpha.fill(0);
    else updateParticles(0);
    labelsDirty = true;
    drawSection();
    wake();
  }

  // ---------------- picking (hover on desktop, tap on touch)
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const lp = new THREE.Vector3();
  let pickEv = null, pickRaf = 0;
  function pick() {
    pickRaf = 0;
    const ev = pickEv;
    if (!ev) return;
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const objs = [wick, chip];
    if (pilMesh.visible) objs.push(pilMesh);
    const pm = postMesh[state.posts];
    if (pm.visible) objs.push(pm);
    const hits = ray.intersectObjects(objs, false).filter((h) => clip.distanceToPoint(h.point) >= -1e-6);
    if (!hits.length) {
      readout.textContent = HINT;
      return;
    }
    const h = hits[0];
    if (h.object === wick) {
      root3.worldToLocal(lp.copy(h.point));
      const x = lp.x + 100, y = lp.z + 50, t = tAt(x, y), d = dAt(x, y);
      readout.innerHTML =
        `<b>Evaporator wick</b> at (${f1(x)}, ${f1(y)}) mm<br>` +
        `${f1(t)} mm thick · ${POWDER[d] ?? "–"} µm powder · porosity 0.6<br>Vapour gap above it ${f1(HC - t - TWC)} mm`;
    } else if (h.object === chip) {
      readout.innerHTML = "<b>Chip</b><br>10 × 10 mm, 300 W (300 W cm⁻²)";
    } else {
      const [x, y] = h.object.userData.list[h.instanceId];
      const big = h.object === pilMesh;
      readout.innerHTML =
        `<b>${big ? "Support pillar Ø3 mm" : "Feeding post Ø1 mm"}</b> at (${f1(x)}, ${f1(y)}) mm<br>` +
        `${f1(HC - tAt(x, y) - TWC)} mm tall, standing on ${f1(tAt(x, y))} mm of ${POWDER[dAt(x, y)]} µm wick`;
    }
  }
  const queuePick = (ev) => {
    pickEv = ev;
    if (!pickRaf) pickRaf = requestAnimationFrame(pick);
  };
  canvas.addEventListener("pointermove", (ev) => {
    if (ev.pointerType === "mouse") queuePick(ev);
  });
  canvas.addEventListener("pointerdown", queuePick);
  canvas.addEventListener("pointerleave", () => {
    pickEv = null;
    readout.textContent = HINT;
  });

  // ---------------- sizing, adaptive resolution, single render loop
  let pixelRatio = renderer.getPixelRatio();
  let frameEma = 16.7, lastNow = 0, sinceChange = 0;
  function adapt(now) {
    const interval = lastNow ? now - lastNow : 16.7;
    lastNow = now;
    if (interval > 200) return;
    frameEma = frameEma * 0.95 + interval * 0.05;
    if (++sinceChange > 90 && frameEma > 22 && pixelRatio > 1) {
      pixelRatio = Math.max(1, pixelRatio - 0.25);
      renderer.setPixelRatio(pixelRatio);
      sinceChange = 0;
      resize();
    }
  }
  const lastView = new THREE.Matrix4();
  let labelsDirty = true;
  const perf = { js: 0, pixelRatio, renders: 0 };
  function resize() {
    labelsDirty = true;
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    pMat.uniforms.uScale.value = (h * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    wake();
  }
  new ResizeObserver(resize).observe(stage);
  let visible = true;
  new IntersectionObserver((e) => {
    visible = e[0].isIntersecting;
    wake();
  }).observe(root);
  document.addEventListener("visibilitychange", wake);
  controls.addEventListener("change", wake);

  const timer = new THREE.Timer();
  let raf = 0, settle = 0;
  function wake() {
    settle = 40;
    if (!raf && visible && !document.hidden) {
      timer.reset();
      raf = requestAnimationFrame(frame);
    }
  }
  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    const t0 = performance.now();
    timer.update(now);
    let dt = timer.getDelta();
    dt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.05) : 0;
    controls.update(dt);
    const flowing = state.flow && !reduced;
    if (flowing) updateParticles(dt);
    renderer.render(scene, camera);
    perf.renders++;
    if (labelsDirty || !lastView.equals(camera.matrixWorld)) {
      placeTags();
      lastView.copy(camera.matrixWorld);
      labelsDirty = false;
    }
    adapt(now);
    perf.js = perf.js * 0.9 + (performance.now() - t0) * 0.1;
    perf.pixelRatio = pixelRatio;
    if ((flowing || settle-- > 0) && !raf) raf = requestAnimationFrame(frame);
  }

  // ---------------- 2D section drawing
  let drawSection = () => {};
  if (secRoot) drawSection = sectionDrawing(secRoot, state, secDir);

  if (/[?&]debug\b/.test(location.search)) window.__vaporchamber = { state, camera, controls, renderer, perf, apply };
  syncSlider();
  refreshUI();
  resize();
  setView("all");
  apply();
  root.classList.add("vc-ready");
}

// ------------------------------------------------------------------ 2D section (canvas), synced with the 3D cut
function sectionDrawing(secRoot, state, secDir) {
  secRoot.innerHTML =
    '<h3 class="vc-sectitle"></h3>' +
    '<div class="vc-group vc-zoom" role="group" aria-label="Section extent">' +
    '<button type="button" data-z="1">Near the chip · 1:1</button><button type="button" data-z="0">Full length · vertical ×4</button></div>' +
    '<div class="vc-fig"><canvas role="img" aria-label="Section drawing of the vapour chamber"></canvas></div><ol class="vc-key"></ol>';
  const title = secRoot.querySelector(".vc-sectitle");
  const sec = secRoot.querySelector("canvas");
  const keyList = secRoot.querySelector(".vc-key");
  const zbtn = [...secRoot.querySelectorAll("[data-z]")];
  const c = sec.getContext("2d");
  const tmp = new THREE.Color();
  const css = (n, fb) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || fb;
  for (const b of zbtn)
    b.addEventListener("click", () => {
      state.zoom = b.dataset.z === "1";
      draw();
    });

  function draw() {
    for (const b of zbtn) b.setAttribute("aria-pressed", String((b.dataset.z === "1") === state.zoom));
    const A = secDir() === "A", other = A ? state.posA : state.posB;
    title.textContent = A
      ? `Section A–A at y = ${f1(other)} mm (along the length)`
      : `Section B–B at x = ${f1(other)} mm (across the width)`;
    const L = A ? 200 : 100, mid = L / 2;
    const [u0, u1] = state.zoom ? [mid - 26, mid + 26] : [0, L];
    const W = Math.max(300, sec.clientWidth), padL = 14, padR = 14, padT = 18, padB = 30;
    const sx = (W - padL - padR) / (u1 - u0), sz = state.zoom ? sx : sx * 4;
    const H = Math.round(padT + padB + 9.2 * sz), dpr = Math.min(window.devicePixelRatio || 1, 2);
    sec.style.height = H + "px";
    sec.width = Math.round(W * dpr);
    sec.height = Math.round(H * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    const X = (u) => padL + (u - u0) * sx, Z = (z) => padT + (8.2 - z) * sz;
    const rect = (ua, ub, za, zb, fill) => {
      const a = Math.max(ua, u0), b = Math.min(ub, u1);
      if (b <= a) return;
      const xa = Math.round(X(a)), xb = Math.round(X(b)), ya = Math.round(Z(zb)), yb = Math.round(Z(za));
      c.fillStyle = fill;
      c.fillRect(xa, ya, Math.max(1, xb - xa), Math.max(1, yb - ya));
    };
    const ink = css("--text", "#3e4146"), mut = css("--gray", "#8a847c"), line = css("--light-gray", "#d2cbc1"), bg = css("--background", "#ebe7e1");
    const inCav = other > 10 && other < (A ? 90 : 190);
    const cav0 = 10, cav1 = L - 10;
    rect(u0, u1, 0, TB, COL.copper);
    rect(u0, u1, ZTOP, ZTOP + TB, COL.copper);
    if (inCav) {
      rect(0, cav0, TB, ZTOP, COL.copper);
      rect(cav1, L, TB, ZTOP, COL.copper);
    } else rect(u0, u1, TB, ZTOP, COL.copper);
    const chipHit = A ? other > 45 && other < 55 : other > 95 && other < 105;
    if (chipHit) rect(mid - 5, mid + 5, -1, 0, COL.chip);
    const callouts = [];
    if (inCav) {
      rect(cav0, cav1, ZCW, ZTOP, COL.cond);
      rect(cav0, cav0 + TWC, TB, ZTOP, COL.cond);
      rect(cav1 - TWC, cav1, TB, ZTOP, COL.cond);
      let tmax = 0, umax = mid, run = null;
      const flush = () => {
        if (run) rect(Math.max(run[0], cav0), Math.min(run[1], cav1), TB, TB + run[2], run[3]);
        run = null;
      };
      for (let k = 0; k < (A ? NX : NY); k++) {
        const ua = k * DX, ub = ua + DX;
        if (ub < cav0 || ua > cav1 || ub < u0 || ua > u1) { flush(); continue; }
        const [i, j] = A ? cell(ua + DX / 2, other) : cell(other, ua + DX / 2);
        if (Dc(i, j) === 255) { flush(); continue; }
        const t = T(i, j), clr = cssColor(tmp, wickColor(state.color, i, j, tmp));
        if (run && run[2] === t && run[3] === clr) run[1] = ub;
        else { flush(); run = [ua, ub, t, clr]; }
        if (Math.abs(ua - mid) > 8 && t > tmax) { tmax = t; umax = ua + DX / 2; }
      }
      flush();
      const cut = (list, r, clr, name) => {
        let first = null;
        for (const [x, y] of list) {
          const cu = A ? x : y, co = A ? y : x, dd = Math.abs(co - other);
          if (dd >= r) continue;
          const w = Math.sqrt(r * r - dd * dd), zb = TB + tAt(x, y);
          rect(cu - w, cu + w, zb, ZCW, clr);
          if (cu > u0 && cu < u1 && (!first || Math.abs(cu - mid) < Math.abs(first[0] - mid))) first = [cu, (zb + ZCW) / 2];
        }
        if (first) callouts.push([name, first[0], first[1]]);
      };
      if (state.pil) cut(PIL, 1.5, COL.pillarCut, "Support pillar Ø3 mm");
      if (state.post) cut(POSTS[state.posts], 0.5, COL.post, "Feeding post Ø1 mm");
      const pt = A ? [umax, other] : [other, umax];
      if (tmax > 0) callouts.push([`Evaporator wick ${f1(tAt(...pt))} mm · ${POWDER[dAt(...pt)]} µm`, umax, TB + tAt(...pt) / 2]);
      if (chipHit) callouts.push(["Evaporator pad 50 µm · 1.0 mm", mid + 2, TB + 0.5]);
      callouts.push(["Condenser wick 0.4 mm", u0 + (u1 - u0) * 0.3, ZCW + 0.2]);
      callouts.push(["Vapour space (cavity 5.0 mm)", u0 + (u1 - u0) * 0.22, TB + 3.6]);
    }
    callouts.unshift(["Lid, copper 1.5 mm", u0 + (u1 - u0) * 0.12, ZTOP + 0.75]);
    callouts.push(["Base, copper 1.5 mm", u0 + (u1 - u0) * 0.86, 0.75]);
    if (chipHit) callouts.push(["Chip, 300 W", mid - 3, -0.5]);
    if (!state.zoom && inCav) callouts.push(["Side frame, solid copper", 5, ZTOP - 1.2]);

    const rad = W < 600 ? 7.5 : 9, done = [], items = [];
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (const [name, u, z] of callouts) {
      if (u < u0 || u > u1) continue;
      let px = X(u);
      const py = Z(z);
      for (let k = 0; k < 8 && done.some(([qx, qy]) => Math.hypot(qx - px, qy - py) < 2.3 * rad); k++) px += 2.4 * rad;
      done.push([px, py]);
      c.beginPath();
      c.arc(px, py, rad, 0, 2 * Math.PI);
      c.fillStyle = ink;
      c.fill();
      c.lineWidth = 1.5;
      c.strokeStyle = bg;
      c.stroke();
      c.font = `600 ${W < 600 ? 10 : 12}px ui-monospace, Menlo, monospace`;
      c.fillStyle = bg;
      c.fillText(String(items.length + 1), px, py + 0.5);
      items.push(name);
    }
    const bar = state.zoom ? 5 : 20;
    c.strokeStyle = mut;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(X(u0) + 4, H - 12);
    c.lineTo(X(u0) + 4 + bar * sx, H - 12);
    c.stroke();
    c.font = "12px ui-monospace, Menlo, monospace";
    c.textAlign = "left";
    c.fillStyle = mut;
    c.fillText(`${bar} mm`, X(u0) + 10 + bar * sx, H - 12);
    c.textAlign = "right";
    c.fillText(state.zoom ? "vertical 1:1" : "vertical ×4", W - padR, H - 12);
    c.strokeStyle = line;
    c.lineWidth = 1;
    c.strokeRect(0.5, 0.5, W - 1, H - 1);
    keyList.innerHTML = "";
    items.forEach((s, k) => {
      const li = document.createElement("li");
      const b = document.createElement("b");
      b.textContent = k + 1;
      li.append(b, s);
      keyList.appendChild(li);
    });
  }
  let w0 = 0;
  new ResizeObserver(() => {
    const w = sec.clientWidth;
    if (w !== w0) {
      w0 = w;
      draw();
    }
  }).observe(secRoot.querySelector(".vc-fig"));
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-dark"] });
  return draw;
}

const el = document.getElementById("vaporchamber-3d");
if (el) mount(el, document.getElementById("vaporchamber-section"));
