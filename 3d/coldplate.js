// Interactive microchannel cold plate (three.js), bundled by Vite into assets/3d/coldplate.js.
// Mounts into <div id="coldplate-3d"></div>. Units: 1 scene unit = 1 mm.
// The temperature field is an illustrative analytical model, not a simulation result.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";

// ------------------------------------------------------------------ settings
const GEOM = {
  length: 48, // plate length along the flow (x)
  width: 30, // plate width (z)
  base: 1.2, // base thickness under the channels
  finTop: 3.6, // top of the fins / underside of the cover
  lid: 0.8, // cover thickness
  wall: 1.5, // side and end wall thickness
  channelStart: -17, // x where the microchannels start and end
  channelEnd: 17,
  channels: 22, // number of microchannels
  fin: 0.55, // fin thickness between channels
  portX: 19.75, // x of the inlet / outlet ports
  portR: 2.2,
};
const T_AMBIENT = 25; // °C at T = 0
const T_SPAN = 70; // °C from T = 0 to T = 1
// Morandi thermal colour map (cool -> hot), shared with the site background
const STOPS = [
  [0.0, "#3b4a63"],
  [0.22, "#5f82a3"],
  [0.36, "#82adb4"],
  [0.5, "#9fbb9b"],
  [0.62, "#d5c78f"],
  [0.75, "#d9a275"],
  [0.88, "#c77d70"],
  [1.0, "#f3e9df"],
];
const COPPER = "#c39a83";

// ------------------------------------------------------------------ temperature model (shared by GLSL and JS)
// T in 0..1: coolant warming along the flow + a hot spot above the chip that fades with height.
// Two-phase flow boiling keeps the coolant near saturation, so the plate is cooler and far more uniform.
function temperature(x, y, z, twoPhase) {
  const sig = 8.0;
  const chip = Math.exp(-(x * x + z * z) / (2 * sig * sig));
  const h = Math.min(Math.max(y / GEOM.finTop, 0), 1);
  const rise = smoothstep(-22, 22, x);
  const single = 0.12 + 0.28 * rise + 0.62 * chip * (1 - 0.25 * h);
  const two = 0.3 + 0.05 * rise + 0.3 * chip * (1 - 0.25 * h);
  return clamp01(single + (two - single) * twoPhase);
}
function coolantTemperature(x, twoPhase) {
  const rise = smoothstep(-22, 22, x);
  return 0.1 + 0.28 * rise + (0.28 + 0.04 * rise - (0.1 + 0.28 * rise)) * twoPhase;
}
const GLSL_TEMPERATURE = /* glsl */ `
uniform float uTwoPhase;
uniform sampler2D uHeatMap;
uniform float uHeatGain;
// heat added by the cursor, stored on a grid over the plate footprint
float heatExtra(vec3 p){
  vec2 uv = vec2((p.x + ${(GEOM.length / 2).toFixed(2)}) / ${GEOM.length.toFixed(2)}, (p.z + ${(GEOM.width / 2).toFixed(2)}) / ${GEOM.width.toFixed(2)});
  return texture2D(uHeatMap, uv).r * uHeatGain;
}
float tempField(vec3 p){
  float chip = exp(-(p.x*p.x + p.z*p.z) / (2.0*8.0*8.0));
  float h = clamp(p.y / ${GEOM.finTop.toFixed(2)}, 0.0, 1.0);
  float rise = smoothstep(-22.0, 22.0, p.x);
  float single = 0.12 + 0.28*rise + 0.62*chip*(1.0 - 0.25*h);
  float two = 0.30 + 0.05*rise + 0.30*chip*(1.0 - 0.25*h);
  return clamp(mix(single, two, uTwoPhase) + heatExtra(p), 0.0, 1.0);
}
${glslColourMap()}
`;
function glslColourMap() {
  let s = "vec3 thermalMap(float t){ t = clamp(t, 0.0, 1.0); vec3 c = vec3(" + rgb(STOPS[0][1]) + ");\n";
  for (let i = 1; i < STOPS.length; i++) {
    const [a] = STOPS[i - 1];
    const [b, hex] = STOPS[i];
    s += `  c = mix(c, vec3(${rgb(hex)}), smoothstep(${a.toFixed(3)}, ${b.toFixed(3)}, t));\n`;
  }
  return s + "  return c; }";
}
// the same colour map as a 256-entry lookup table (linear RGB), so colouring the coolant allocates nothing per frame
const COLOUR_LUT = (() => {
  const lut = new Float32Array(256 * 3);
  const stops = STOPS.map(([t, hex]) => [t, new THREE.Color(hex)]);
  const c = new THREE.Color();
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    c.copy(stops[0][1]);
    for (let k = 1; k < stops.length; k++) c.lerp(stops[k][1], smoothstep(stops[k - 1][0], stops[k][0], t));
    lut[i * 3] = c.r;
    lut[i * 3 + 1] = c.g;
    lut[i * 3 + 2] = c.b;
  }
  return lut;
})();

// ------------------------------------------------------------------ helpers
function clamp01(v) {
  return Math.min(Math.max(v, 0), 1);
}
function smoothstep(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function rgb(hex) {
  // linear-space RGB, matching three's colour management
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b].map((v) => v.toFixed(4)).join(",");
}
function box(x0, x1, y0, y1, z0, z1) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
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
function mount(root) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = window.matchMedia("(max-width: 700px), (pointer: coarse)").matches;

  if (!webglAvailable()) {
    root.classList.add("cp-fallback");
    root.innerHTML =
      '<p class="cp-note">This 3D model needs WebGL, which is not available in this browser.</p>';
    return;
  }

  // ---------------- DOM: stage, labels, toolbar, readout
  root.innerHTML = "";
  const stage = document.createElement("div");
  stage.className = "cp-stage";
  root.appendChild(stage);
  const ui = document.createElement("div");
  ui.className = "cp-ui";
  root.appendChild(ui);

  const state = {
    thermal: 0, // 0 copper, 1 temperature view (animated)
    thermalTarget: 0,
    two: 0, // 0 single-phase, 1 two-phase (animated)
    twoTarget: 0,
    explode: 0,
    explodeTarget: 0,
    cover: true,
    rotate: !reduced,
  };

  const groups = [
    {
      name: "View",
      items: [
        { label: "Copper", on: () => state.thermalTarget === 0, set: () => (state.thermalTarget = 0) },
        { label: "Temperature", on: () => state.thermalTarget === 1, set: () => (state.thermalTarget = 1) },
      ],
    },
    {
      name: "Coolant",
      items: [
        { label: "Single-phase", on: () => state.twoTarget === 0, set: () => (state.twoTarget = 0) },
        { label: "Two-phase boiling", on: () => state.twoTarget === 1, set: () => (state.twoTarget = 1) },
      ],
    },
    {
      name: "Model",
      items: [
        { label: "Exploded", on: () => state.explodeTarget === 1, set: () => (state.explodeTarget = 1 - state.explodeTarget) },
        { label: "Cover", on: () => state.cover, set: () => (state.cover = !state.cover) },
        { label: "Rotate", on: () => state.rotate, set: () => (state.rotate = !state.rotate) },
      ],
    },
  ];
  const buttons = [];
  for (const g of groups) {
    const wrap = document.createElement("div");
    wrap.className = "cp-group";
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", g.name);
    for (const it of g.items) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = it.label;
      b.addEventListener("click", () => {
        it.set();
        refreshUI();
        wake();
      });
      wrap.appendChild(b);
      buttons.push([b, it]);
    }
    ui.appendChild(wrap);
  }
  const readout = document.createElement("div");
  readout.className = "cp-readout";
  readout.innerHTML =
    '<span class="cp-tmax"></span><span class="cp-dt"></span>' +
    '<span class="cp-bar"><i></i><em>' + T_AMBIENT + ' °C</em><em>' + (T_AMBIENT + T_SPAN) + " °C</em></span>" +
    '<span class="cp-note">Hover over the plate to add heat (touch and hold on phones). Illustrative model, not a simulation result</span>';
  ui.appendChild(readout);
  readout.querySelector(".cp-bar i").style.background =
    "linear-gradient(90deg," + STOPS.map(([t, c]) => c + " " + (t * 100).toFixed(0) + "%").join(",") + ")";

  function refreshUI() {
    for (const [b, it] of buttons) b.setAttribute("aria-pressed", it.on() ? "true" : "false");
  }
  refreshUI();

  // ---------------- renderer
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; // keeps the muted palette from washing out
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x000000, 0);
  stage.appendChild(renderer.domElement);
  renderer.domElement.setAttribute("aria-label", "Interactive 3D model of a microchannel cold plate");
  renderer.domElement.setAttribute("role", "img");

  const labels = new CSS2DRenderer();
  labels.domElement.className = "cp-labels";
  stage.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.9;
  const sun = new THREE.DirectionalLight("#fff4e6", 1.6);
  sun.position.set(30, 60, 25);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight("#dfe6ea", "#3a3530", 0.6));

  const camera = new THREE.PerspectiveCamera(35, 1, 1, 800);
  camera.position.set(44, 36, 52);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 28;
  controls.maxDistance = 140;
  controls.maxPolarAngle = Math.PI * 0.86;
  controls.autoRotateSpeed = 0.7;
  controls.enablePan = false;
  controls.addEventListener("change", wake);
  controls.addEventListener("start", () => {
    if (state.rotate) {
      state.rotate = false;
      refreshUI();
    }
  });

  // ---------------- cold plate body: base + walls + fins (one mesh, one material)
  const G = GEOM;
  const hx = G.length / 2;
  const hz = G.width / 2;
  const innerZ = hz - G.wall;
  const pitch = (2 * innerZ) / G.channels;
  const channelWidth = pitch - G.fin;
  const parts = [
    box(-hx, hx, 0, G.base, -hz, hz), // base
    box(-hx, hx, G.base, G.finTop, -hz, -innerZ), // side walls
    box(-hx, hx, G.base, G.finTop, innerZ, hz),
    box(-hx, -hx + G.wall, G.base, G.finTop, -innerZ, innerZ), // end walls
    box(hx - G.wall, hx, G.base, G.finTop, -innerZ, innerZ),
  ];
  for (let k = 1; k < G.channels; k++) {
    const z = -innerZ + k * pitch;
    parts.push(box(G.channelStart, G.channelEnd, G.base, G.finTop, z - G.fin / 2, z + G.fin / 2));
  }
  const bodyGeom = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());

  // ---------------- interactive heat source: a small diffusion-advection model on a grid over the plate
  const HW = 96;
  const HH = 60;
  const cellX = G.length / HW;
  const cellZ = G.width / HH;
  let heat = new Float32Array(HW * HH);
  let heatNext = new Float32Array(HW * HH);
  const heatBytes = new Uint8Array(HW * HH);
  const heatTex = new THREE.DataTexture(heatBytes, HW, HH, THREE.RedFormat, THREE.UnsignedByteType);
  heatTex.magFilter = heatTex.minFilter = THREE.LinearFilter;
  heatTex.needsUpdate = true;
  const HEAT_GAIN = 0.55; // temperature rise (0..1 scale) at full heat
  const baseSingle = new Float32Array(HW * HH);
  const baseTwo = new Float32Array(HW * HH);
  for (let j = 0; j < HH; j++)
    for (let i = 0; i < HW; i++) {
      const x = -G.length / 2 + (i + 0.5) * cellX;
      const z = -G.width / 2 + (j + 0.5) * cellZ;
      baseSingle[j * HW + i] = temperature(x, 0, z, 0);
      baseTwo[j * HW + i] = temperature(x, 0, z, 1);
    }
  let heatMax = 0;
  const field = { tmax: 0, tmin: 1 };
  function heatAt(x, z) {
    const i = Math.min(HW - 1, Math.max(0, ((x + G.length / 2) / cellX) | 0));
    const j = Math.min(HH - 1, Math.max(0, ((z + G.width / 2) / cellZ) | 0));
    return heat[j * HW + i];
  }
  function stepHeat(dt, src) {
    if (src) {
      // deposit a Gaussian spot of heat under the cursor
      const r = 2.2;
      const ci = (src.x + G.length / 2) / cellX;
      const cj = (src.z + G.width / 2) / cellZ;
      const ri = Math.ceil((2.5 * r) / cellX);
      for (let j = Math.max(0, (cj - ri) | 0); j < Math.min(HH, cj + ri + 1); j++)
        for (let i = Math.max(0, (ci - ri) | 0); i < Math.min(HW, ci + ri + 1); i++) {
          const dx = (i + 0.5 - ci) * cellX;
          const dz = (j + 0.5 - cj) * cellZ;
          const k = j * HW + i;
          heat[k] = Math.min(1, heat[k] + 1.9 * dt * Math.exp(-(dx * dx + dz * dz) / (2 * r * r)));
        }
    } else if (heatMax < 0.002) {
      return false; // nothing to simulate
    }
    const two = state.two;
    // explicit scheme: keep shift + 4 * diff below 1 so every cell stays a positive blend of its neighbours (stable)
    const shift = Math.min(0.2, ((3 + 2 * two) * dt) / cellX); // carried downstream by the coolant (cells per step)
    const diff = Math.min(0.18, (5 * dt) / (cellX * cellX)); // conduction through the copper
    const keep = Math.exp(-dt / (2.6 - 1.5 * two)); // heat removal: much faster with flow boiling
    const i0 = Math.floor((G.channelStart + G.length / 2) / cellX);
    const i1 = Math.ceil((G.channelEnd + G.length / 2) / cellX);
    let hmax = 0;
    let tmax = 0;
    let tmin = 1;
    for (let j = 0; j < HH; j++) {
      const jm = j > 0 ? j - 1 : j;
      const jp = j < HH - 1 ? j + 1 : j;
      for (let i = 0; i < HW; i++) {
        const k = j * HW + i;
        // upwind advection along +x inside the channel region
        let c = heat[k];
        if (i >= i0 && i <= i1 && i > 0) c = heat[k] + (heat[k - 1] - heat[k]) * shift;
        const im = i > 0 ? i - 1 : i;
        const ip = i < HW - 1 ? i + 1 : i;
        const lap = heat[j * HW + im] + heat[j * HW + ip] + heat[jm * HW + i] + heat[jp * HW + i] - 4 * heat[k];
        let h = (c + diff * lap) * keep;
        h = h > 0 ? (h < 1 ? h : 1) : 0; // also maps NaN to 0
        heatNext[k] = h;
        heatBytes[k] = Math.min(255, h * 255) | 0;
        if (h > hmax) hmax = h;
        const t = Math.min(1, baseSingle[k] + (baseTwo[k] - baseSingle[k]) * two + HEAT_GAIN * h);
        if (t > tmax) tmax = t;
        if (t < tmin) tmin = t;
      }
    }
    const swap = heat;
    heat = heatNext;
    heatNext = swap;
    heatMax = hmax;
    field.tmax = tmax;
    field.tmin = tmin;
    heatTex.needsUpdate = true;
    return true;
  }

  const uniforms = {
    uThermal: { value: 0 },
    uTwoPhase: { value: 0 },
    uHeatMap: { value: heatTex },
    uHeatGain: { value: HEAT_GAIN },
  };
  const copper = new THREE.MeshStandardMaterial({ color: COPPER, metalness: 0.85, roughness: 0.32 });
  copper.onBeforeCompile = (shader) => {
    shader.uniforms.uThermal = uniforms.uThermal;
    shader.uniforms.uTwoPhase = uniforms.uTwoPhase;
    shader.uniforms.uHeatMap = uniforms.uHeatMap;
    shader.uniforms.uHeatGain = uniforms.uHeatGain;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;\nuniform float uThermal;\n" + GLSL_TEMPERATURE)
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\nvec3 tCol = thermalMap(tempField(vWPos));\ndiffuseColor.rgb = mix(diffuseColor.rgb, tCol, uThermal);"
      )
      .replace(
        "#include <metalnessmap_fragment>",
        "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.05, uThermal);"
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.62, uThermal);"
      )
      .replace(
        "#include <opaque_fragment>",
        // temperature view reads like an infrared image: colour map with soft shading instead of reflections
        "float tShade = 0.62 + 0.38 * abs(normal.z);\noutgoingLight = mix(outgoingLight, tCol * tShade, uThermal);\n" +
          // in the copper view, the cursor's heat shows as a warm glow on the metal
          "float hGlow = heatExtra(vWPos);\noutgoingLight += mix(vec3(0.80, 0.36, 0.22), vec3(1.0, 0.80, 0.55), hGlow) * hGlow * 0.9 * (1.0 - uThermal);\n" +
          "#include <opaque_fragment>"
      );
  };
  copper.customProgramCacheKey = () => "cp-thermal-copper";
  const body = new THREE.Mesh(bodyGeom, copper);
  scene.add(body);
  const bodyEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(bodyGeom, 30),
    new THREE.LineBasicMaterial({ color: "#5b4a42", transparent: true, opacity: 0.25 })
  );
  scene.add(bodyEdges);

  // ---------------- cover with inlet / outlet ports (moves up in the exploded view)
  const lidGroup = new THREE.Group();
  scene.add(lidGroup);
  const glass = new THREE.MeshStandardMaterial({
    color: "#dfe7ea",
    transparent: true,
    opacity: 0.16,
    roughness: 0.08,
    metalness: 0,
    depthWrite: false,
  });
  const lidGeom = box(-hx, hx, G.finTop, G.finTop + G.lid, -hz, hz);
  const lid = new THREE.Mesh(lidGeom, glass);
  lid.renderOrder = 3;
  lidGroup.add(lid);
  const lidEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(lidGeom),
    new THREE.LineBasicMaterial({ color: "#eae3d9", transparent: true, opacity: 0.55 })
  );
  lidGroup.add(lidEdges);
  const portTop = G.finTop + G.lid + 5.5;
  function port(x, ringColour) {
    const g = new THREE.Group();
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(G.portR, G.portR, portTop - G.finTop - G.lid, 40, 1, true),
      glass
    );
    tube.position.set(x, (portTop + G.finTop + G.lid) / 2, 0);
    tube.renderOrder = 3;
    const ringMat = new THREE.MeshStandardMaterial({ color: ringColour, metalness: 0.6, roughness: 0.35 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(G.portR + 0.25, 0.35, 16, 48), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, G.finTop + G.lid + 0.35, 0);
    const lip = ring.clone();
    lip.position.y = portTop;
    g.add(tube, ring, lip);
    return g;
  }
  lidGroup.add(port(-G.portX, "#8fa3ae"), port(G.portX, "#b9958a"));

  // ---------------- heat source: chip on a substrate under the base (moves down in the exploded view)
  const chipGroup = new THREE.Group();
  scene.add(chipGroup);
  const die = new THREE.Mesh(
    box(-7, 7, -0.7, 0, -7, 7),
    new THREE.MeshStandardMaterial({ color: "#5d6268", metalness: 0.3, roughness: 0.45 })
  );
  const substrate = new THREE.Mesh(
    box(-11.5, 11.5, -1.7, -0.7, -11.5, 11.5),
    new THREE.MeshStandardMaterial({ color: "#4f5a55", metalness: 0.1, roughness: 0.7 })
  );
  chipGroup.add(die, substrate);
  const chipGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: "#d9a275", transparent: true, opacity: 0, depthWrite: false })
  );
  chipGlow.rotation.x = Math.PI / 2;
  chipGlow.position.y = -0.72;
  chipGroup.add(chipGlow);

  // soft contact shadow
  const shadowTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const x = c.getContext("2d");
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, "rgba(20,22,25,0.55)");
    g.addColorStop(1, "rgba(20,22,25,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 64),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -6;
  scene.add(shadow);

  // ---------------- coolant: liquid particles and vapour bubbles
  const perChannel = mobile ? 12 : 22;
  const count = G.channels * perChannel;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const kind = new Float32Array(count);
  const seed = [];
  for (let i = 0; i < count; i++) {
    const ch = i % G.channels;
    seed.push({
      zc: -innerZ + (ch + 0.5) * pitch,
      s: Math.random(),
      y: G.base + 0.35 + Math.random() * (G.finTop - G.base - 0.7),
      dz: (Math.random() - 0.5) * channelWidth * 0.5,
      speed: 0.055 + Math.random() * 0.025,
      boil: Math.random(), // which particles turn into bubbles, and where
      r: Math.random(),
      a: Math.random() * Math.PI * 2,
    });
  }
  const pGeom = new THREE.BufferGeometry();
  pGeom.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  pGeom.setAttribute("aColor", new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  pGeom.setAttribute("aSize", new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  pGeom.setAttribute("aKind", new THREE.BufferAttribute(kind, 1).setUsage(THREE.DynamicDrawUsage));
  pGeom.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4, 0), 40);
  const pMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uScale: { value: 400 } },
    vertexShader: /* glsl */ `
      attribute vec3 aColor; attribute float aSize; attribute float aKind;
      uniform float uScale; varying vec3 vCol; varying float vKind;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uScale / -mv.z;
        vCol = aColor; vKind = aKind;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol; varying float vKind;
      void main(){
        vec2 q = gl_PointCoord - 0.5; float d = length(q);
        if (d > 0.5) discard;
        float liquid = smoothstep(0.5, 0.18, d);
        float rim = smoothstep(0.5, 0.42, d) * (0.28 + 0.72 * smoothstep(0.26, 0.44, d));
        float spark = smoothstep(0.16, 0.0, length(q - vec2(-0.16, -0.16)));
        float a = mix(liquid * 0.85, max(rim, spark * 0.9) * 0.95, vKind);
        vec3 c = mix(vCol, mix(vCol, vec3(1.0), 0.45), vKind * spark);
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
  });
  const particles = new THREE.Points(pGeom, pMat);
  particles.renderOrder = 2;
  scene.add(particles);
  const vapour = new THREE.Color("#ece6dd");
  const plenumIn = -G.portX;
  const plenumOut = G.portX;
  const yIn = G.finTop + G.lid;

  function updateParticles(dt) {
    const two = state.two;
    const exploded = state.explode > 0.04;
    for (let i = 0; i < count; i++) {
      const p = seed[i];
      p.s += dt * p.speed;
      if (p.s > 1) p.s -= 1;
      const s = p.s;
      let x, y, z;
      let inTube = false;
      const ox = Math.cos(p.a) * p.r * (G.portR - 0.5);
      const oz = Math.sin(p.a) * p.r * (G.portR - 0.5);
      if (s < 0.07) {
        // falling into the inlet port
        const t = s / 0.07;
        x = plenumIn + ox;
        z = oz;
        y = portTop - t * (portTop - p.y);
        inTube = true;
      } else if (s < 0.16) {
        // spreading across the inlet manifold
        const t = smoothstep(0, 1, (s - 0.07) / 0.09);
        x = plenumIn + ox + (G.channelStart - plenumIn - ox) * t;
        z = oz + (p.zc + p.dz - oz) * t;
        y = p.y;
      } else if (s < 0.84) {
        // through a microchannel
        const t = (s - 0.16) / 0.68;
        x = G.channelStart + t * (G.channelEnd - G.channelStart);
        z = p.zc + p.dz;
        y = p.y;
      } else if (s < 0.93) {
        // collecting in the outlet manifold
        const t = smoothstep(0, 1, (s - 0.84) / 0.09);
        x = G.channelEnd + (plenumOut + ox - G.channelEnd) * t;
        z = p.zc + p.dz + (oz - p.zc - p.dz) * t;
        y = p.y;
      } else {
        // rising out of the outlet port
        const t = (s - 0.93) / 0.07;
        x = plenumOut + ox;
        z = oz;
        y = p.y + t * (portTop - p.y);
        inTube = true;
      }
      // in two-phase mode, part of the liquid nucleates downstream of the hot spot and grows
      const onset = -9 + p.boil * 14;
      const boiling = two > p.boil * 0.9 + 0.05 && p.boil < 0.62 && x > onset;
      const growth = boiling ? Math.min((x - onset) / 12, 1) : 0;
      pos[i * 3] = x;
      pos[i * 3 + 1] = y + (inTube && exploded ? 1e4 : 0);
      pos[i * 3 + 2] = z;
      if (boiling) {
        col[i * 3] = vapour.r;
        col[i * 3 + 1] = vapour.g;
        col[i * 3 + 2] = vapour.b;
        size[i] = (0.32 + 0.42 * growth) * (x > G.channelEnd ? 1.15 : 1);
        kind[i] = 1;
      } else {
        const k = Math.min(255, Math.max(0, ((coolantTemperature(x, two) + 0.05 + 0.45 * heatAt(x, z)) * 255) | 0)) * 3;
        col[i * 3] = COLOUR_LUT[k];
        col[i * 3 + 1] = COLOUR_LUT[k + 1];
        col[i * 3 + 2] = COLOUR_LUT[k + 2];
        size[i] = 0.42;
        kind[i] = 0;
      }
    }
    pGeom.attributes.position.needsUpdate = true;
    pGeom.attributes.aColor.needsUpdate = true;
    pGeom.attributes.aSize.needsUpdate = true;
    pGeom.attributes.aKind.needsUpdate = true;
  }

  // ---------------- cursor heat source
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pointer = { inside: false, down: false, mouse: true };
  const canvas = renderer.domElement;
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    pointer.inside = true;
    pointer.mouse = e.pointerType === "mouse";
    wake();
  });
  canvas.addEventListener("pointerdown", (e) => {
    pointer.down = true;
    pointer.mouse = e.pointerType === "mouse";
    wake();
  });
  canvas.addEventListener("pointerleave", () => (pointer.inside = false));
  window.addEventListener("pointerup", () => (pointer.down = false));
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(1.0, 1.45, 40),
    new THREE.MeshBasicMaterial({ color: "#d9a275", transparent: true, opacity: 0.9, depthWrite: false })
  );
  marker.visible = false;
  marker.renderOrder = 4;
  scene.add(marker);
  const hitPoint = new THREE.Vector3();
  const hitAim = new THREE.Vector3();
  const hits = [];
  function cursorSource() {
    marker.visible = false;
    if (!pointer.inside || (!pointer.mouse && !pointer.down)) {
      canvas.style.cursor = "";
      return null;
    }
    raycaster.setFromCamera(ndc, camera);
    hits.length = 0;
    body.raycast(raycaster, hits);
    if (!hits.length) {
      canvas.style.cursor = "";
      return null;
    }
    let best = hits[0];
    for (const h of hits) if (h.distance < best.distance) best = h;
    hitPoint.copy(best.point);
    if (best.face) {
      marker.position.copy(hitPoint).addScaledVector(best.face.normal, 0.06);
      hitAim.copy(marker.position).add(best.face.normal);
      marker.lookAt(hitAim);
      marker.visible = true;
    }
    canvas.style.cursor = "crosshair";
    return hitPoint;
  }

  // ---------------- labels
  function label(text, x, y, z, parent, cls) {
    const el = document.createElement("div");
    el.className = "cp-label" + (cls ? " " + cls : "");
    el.textContent = text;
    const o = new CSS2DObject(el);
    o.position.set(x, y, z);
    (parent || scene).add(o);
    return o;
  }
  label("Coolant in", -G.portX, portTop + 2.2, 0, lidGroup, "cp-in");
  label("Coolant out", G.portX, portTop + 2.2, 0, lidGroup, "cp-out");
  label(G.channels + " microchannels · " + channelWidth.toFixed(2) + " mm", 0, G.finTop + 0.4, -hz - 3, null);
  label("Heat source (chip)", 0, -2.4, 13.5, chipGroup);
  label("Copper base", hx - 4, 0.6, hz + 2.5, null, "cp-muted");

  // ---------------- readout
  const tmaxEl = readout.querySelector(".cp-tmax");
  const dtEl = readout.querySelector(".cp-dt");
  let lastReadout = "";
  let readoutTwo = -1;
  function updateReadout(heatChanged) {
    if (!heatChanged && state.two === readoutTwo) return;
    readoutTwo = state.two;
    let tmax = 0;
    let tmin = 1;
    if (heatMax >= 0.002) {
      tmax = field.tmax;
      tmin = field.tmin;
    } else {
      for (let k = 0; k < HW * HH; k++) {
        const t = baseSingle[k] + (baseTwo[k] - baseSingle[k]) * state.two;
        if (t > tmax) tmax = t;
        if (t < tmin) tmin = t;
      }
    }
    const txt =
      "T<sub>max</sub> " + Math.round(T_AMBIENT + T_SPAN * tmax) + " °C|ΔT across base " + Math.round(T_SPAN * (tmax - tmin)) + " K";
    if (txt !== lastReadout) {
      lastReadout = txt;
      const [a, b] = txt.split("|");
      tmaxEl.innerHTML = a;
      dtEl.textContent = b;
    }
  }

  // ---------------- sizing, visibility and the render loop
  // adaptive resolution: if frames are consistently slow, render fewer pixels (never below 1 px per CSS px)
  let pixelRatio = renderer.getPixelRatio();
  let frameEma = 16.7;
  let lastNow = 0;
  let sinceChange = 0;
  function adapt(now) {
    const interval = lastNow ? now - lastNow : 16.7;
    lastNow = now;
    if (interval > 200) return; // paused or in the background: not a measure of speed
    frameEma = frameEma * 0.95 + interval * 0.05;
    if (++sinceChange > 90 && frameEma > 22 && pixelRatio > 1) {
      pixelRatio = Math.max(1, pixelRatio - 0.25);
      renderer.setPixelRatio(pixelRatio);
      sinceChange = 0;
      resize();
    }
  }
  const lastView = new THREE.Matrix4();
  let lastExplode = -1;
  let labelsDirty = true;
  const perf = { js: 0, pixelRatio };

  function resize() {
    labelsDirty = true;
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    labels.setSize(w, h);
    camera.aspect = w / h;
    // keep the whole plate in view on narrow screens
    camera.fov = w / h < 1 ? 50 : 35;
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

  const timer = new THREE.Timer();
  let raf = 0;
  let settle = 0; // frames to keep rendering after interaction (damping, transitions)
  function wake() {
    settle = 90;
    if (!raf && visible && !document.hidden) {
      timer.reset();
      raf = requestAnimationFrame(frame);
    }
  }
  function approach(cur, target, dt, rate) {
    if (!Number.isFinite(cur)) return target;
    const k = 1 - Math.exp(-rate * dt);
    const v = cur + (target - cur) * k;
    return Math.abs(target - v) < 0.002 ? target : v;
  }
  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    const workStart = performance.now();
    timer.update(now);
    // the first frame after a wake can report a tiny negative or invalid step: clamp it
    let dt = timer.getDelta();
    dt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.05) : 0;
    state.thermal = approach(state.thermal, state.thermalTarget, dt, 4);
    state.two = approach(state.two, state.twoTarget, dt, 2.2);
    state.explode = approach(state.explode, state.explodeTarget, dt, 3.5);
    uniforms.uThermal.value = state.thermal;
    uniforms.uTwoPhase.value = state.two;
    lidGroup.position.y = state.explode * 9;
    chipGroup.position.y = -state.explode * 7;
    shadow.position.y = -6 - state.explode * 7;
    lid.visible = lidEdges.visible = state.cover;
    lidGroup.children.forEach((c) => {
      if (c.isGroup) c.children[0].visible = state.cover;
    });
    chipGlow.material.opacity = 0.35 * state.explode * (1 - 0.4 * state.two);
    bodyEdges.material.opacity = 0.25 * (1 - state.thermal);
    if (root.classList.contains("cp-thermal") !== (state.thermalTarget === 1))
      root.classList.toggle("cp-thermal", state.thermalTarget === 1);
    controls.autoRotate = state.rotate;
    controls.update(dt);
    const heatChanged = stepHeat(dt, cursorSource());
    updateParticles(reduced ? 0 : dt);
    updateReadout(heatChanged);
    renderer.render(scene, camera);
    if (labelsDirty || state.explode !== lastExplode || !lastView.equals(camera.matrixWorld)) {
      labels.render(scene, camera);
      lastView.copy(camera.matrixWorld);
      lastExplode = state.explode;
      labelsDirty = false;
    }
    adapt(now);
    perf.js = perf.js * 0.9 + (performance.now() - workStart) * 0.1;
    perf.pixelRatio = pixelRatio;
    // keep animating while the coolant flows; with reduced motion, only until things settle
    const animating = !reduced || state.rotate || settle-- > 0 || heatMax >= 0.002;
    // a 'change' event from the controls during this frame may already have scheduled the next one
    if (animating && !raf) raf = requestAnimationFrame(frame);
  }
  if (/[?&]debug\b/.test(location.search)) window.__coldplate = { state, uniforms, camera, controls, renderer, perf };
  resize();
  wake();
  root.classList.add("cp-ready");
}

const el = document.getElementById("coldplate-3d");
if (el) mount(el);
