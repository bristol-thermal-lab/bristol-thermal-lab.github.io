// Interactive HT-PEM fuel cell (three.js), bundled by Vite into assets/3d/fuelcell.js.
// Mounts into <div id="fuelcell-3d"></div>. Units: 1 scene unit ≈ 0.1 mm across the MEA (layers not to scale).
// The cell voltage comes from the calibrated cell model in 3d/fuelcell-model.js; the acid profile is illustrative.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";
import { solve as solveCell } from "./fuelcell-model.js";

// ------------------------------------------------------------------ layout (x = through-plane, y = along the channels, z = across)
const X = {
  mem: 1.6, // membrane half thickness
  cl: 2.6, // outer face of the catalyst layers
  gdl: 6.6, // outer face of the gas diffusion layers
  rib: 9.6, // back of the flow channels
  plate: 12.6, // outer face of the bipolar plates
};
const H = 10; // half height (along the channels)
const D = 12; // half depth
const CHANNELS = [-8, -4, 0, 4, 8]; // channel centres in z
const CH_HALF = 1.2; // channel half width
const T_CELL = 160; // °C, typical HT-PEMFC operating temperature
const I_MIN = 0.05;
const I_MAX = 0.8;

// Morandi palette
const SPECIES = {
  h2: "#c9d6dc", // hydrogen
  o2: "#9fbb9b", // oxygen
  proton: "#9c5b52", // H+ (darker clay, to stand out against the amber membrane)
  water: "#ece6dd", // water vapour
  electron: "#d5c78f", // e-
  acid: "#b98a6e", // phosphoric acid droplets
};
const ACID_STOPS = [
  [0.0, "#d8d0c2"],
  [0.35, "#d5c78f"],
  [0.6, "#d9a275"],
  [0.8, "#b5786a"],
  [1.0, "#7d5a6b"],
];

// ------------------------------------------------------------------ models
// cell voltage from the calibrated along-channel model (coupled to the thermal network), cached per 0.01 A cm-2
const vCache = new Map();
function cellVoltage(i) {
  const key = Math.round(i * 100);
  if (!vCache.has(key)) vCache.set(key, solveCell({}, key / 100, { ny: 20, nx: 4, iters: 4 }).V);
  return vCache.get(key);
}
// illustrative: how strongly acid migrates towards the anode, weak at low load, much stronger above ~0.4 A cm-2
function migration(i) {
  return smoothstep(0.15, 0.65, i);
}
// acid content (0..1) across the MEA at through-plane position x (object space)
const GLSL_ACID = /* glsl */ `
uniform float uMig;
uniform float uAcidView;
float acidField(float x){
  float ax = abs(x);
  if (ax <= ${X.mem.toFixed(2)}) return clamp(0.55 - 0.32 * uMig * x / ${X.mem.toFixed(2)}, 0.0, 1.0);
  if (ax <= ${X.cl.toFixed(2)}) return x < 0.0 ? 0.45 + 0.4 * uMig : 0.42 - 0.27 * uMig;
  if (x < 0.0 && ax <= ${X.gdl.toFixed(2)}) {
    float d = ax - ${X.cl.toFixed(2)};
    return 0.85 * pow(uMig, 1.5) * exp(-d * d / (2.0 * 1.3 * 1.3));
  }
  return 0.0;
}
${glslMap("acidMap", ACID_STOPS)}
`;

// ------------------------------------------------------------------ helpers
function clamp01(v) {
  return Math.min(Math.max(v, 0), 1);
}
function smoothstep(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function rgb(hex) {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b].map((v) => v.toFixed(4)).join(",");
}
function glslMap(name, stops) {
  let s = `vec3 ${name}(float t){ t = clamp(t, 0.0, 1.0); vec3 c = vec3(${rgb(stops[0][1])});\n`;
  for (let i = 1; i < stops.length; i++) {
    s += `  c = mix(c, vec3(${rgb(stops[i][1])}), smoothstep(${stops[i - 1][0].toFixed(3)}, ${stops[i][0].toFixed(3)}, t));\n`;
  }
  return s + "  return c; }";
}
function linear(hex) {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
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
const rand = (a, b) => a + Math.random() * (b - a);

// ------------------------------------------------------------------ scene
function mount(root) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = window.matchMedia("(max-width: 700px), (pointer: coarse)").matches;

  if (!webglAvailable()) {
    root.classList.add("fc-fallback");
    root.innerHTML = '<p class="fc-note">This 3D model needs WebGL, which is not available in this browser.</p>';
    return;
  }

  // ---------------- DOM: stage, toolbar, readout
  root.innerHTML = "";
  const stage = document.createElement("div");
  stage.className = "fc-stage";
  root.appendChild(stage);
  const ui = document.createElement("div");
  ui.className = "fc-ui";
  root.appendChild(ui);

  const state = {
    current: 0.2, // A cm-2
    mig: migration(0.2), // animated towards migration(current)
    acid: 0, // acid view, animated
    acidTarget: 0,
    explode: 0,
    explodeTarget: 0,
    section: true,
    rotate: !reduced,
  };

  const groups = [
    {
      name: "View",
      items: [
        { label: "Section", on: () => state.section, set: () => (state.section = true) },
        { label: "Full cell", on: () => !state.section, set: () => (state.section = false) },
      ],
    },
    {
      name: "Overlay",
      items: [
        {
          label: "Acid distribution",
          on: () => state.acidTarget === 1,
          set: () => (state.acidTarget = 1 - state.acidTarget),
        },
      ],
    },
    {
      name: "Model",
      items: [
        { label: "Exploded", on: () => state.explodeTarget === 1, set: () => (state.explodeTarget = 1 - state.explodeTarget) },
        { label: "Rotate", on: () => state.rotate, set: () => (state.rotate = !state.rotate) },
      ],
    },
  ];
  const buttons = [];
  for (const g of groups) {
    const wrap = document.createElement("div");
    wrap.className = "fc-group";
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

  // load slider
  const load = document.createElement("label");
  load.className = "fc-load";
  load.innerHTML =
    '<span>Current density</span><input type="range" min="' + I_MIN + '" max="' + I_MAX + '" step="0.01" value="' + state.current + '"><b></b>';
  ui.appendChild(load);
  const slider = load.querySelector("input");
  const sliderValue = load.querySelector("b");
  slider.setAttribute("aria-label", "Current density in amperes per square centimetre");
  slider.addEventListener("input", () => {
    state.current = parseFloat(slider.value);
    updateReadout();
    wake();
  });

  const readout = document.createElement("div");
  readout.className = "fc-readout";
  const legend = [
    ["h2", "H₂"],
    ["o2", "O₂"],
    ["proton", "H⁺"],
    ["water", "H₂O (vapour)"],
    ["electron", "e⁻"],
  ];
  readout.innerHTML =
    '<span class="fc-v"></span><span class="fc-p"></span><span class="fc-t">' + T_CELL + " °C</span>" +
    '<span class="fc-legend">' +
    legend.map(([k, n]) => '<i style="--c:' + SPECIES[k] + '"></i>' + n).join("") +
    "</span>" +
    '<span class="fc-bar"><em>H₃PO₄ low</em><i></i><em>high</em></span>' +
    '<span class="fc-note">Voltage from the cell model below · acid view illustrative</span>';
  ui.appendChild(readout);
  readout.querySelector(".fc-bar i").style.background =
    "linear-gradient(90deg," + ACID_STOPS.map(([t, c]) => c + " " + (t * 100).toFixed(0) + "%").join(",") + ")";
  const vEl = readout.querySelector(".fc-v");
  const pEl = readout.querySelector(".fc-p");
  function updateReadout() {
    const i = state.current;
    const v = cellVoltage(i);
    sliderValue.textContent = i.toFixed(2) + " A cm⁻²";
    vEl.textContent = v.toFixed(2) + " V";
    pEl.textContent = (v * i).toFixed(2) + " W cm⁻²";
  }
  updateReadout();

  function refreshUI() {
    for (const [b, it] of buttons) b.setAttribute("aria-pressed", it.on() ? "true" : "false");
    root.classList.toggle("fc-acid", state.acidTarget === 1);
  }
  refreshUI();

  // ---------------- renderer
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(0x000000, 0);
  stage.appendChild(renderer.domElement);
  renderer.domElement.setAttribute("role", "img");
  renderer.domElement.setAttribute("aria-label", "Interactive 3D model of a high-temperature PEM fuel cell");

  const labels = new CSS2DRenderer();
  labels.domElement.className = "fc-labels";
  stage.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.8;
  const sun = new THREE.DirectionalLight("#fff4e6", 1.5);
  sun.position.set(30, 50, 40);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight("#dfe6ea", "#3a3530", 0.6));

  const camera = new THREE.PerspectiveCamera(35, 1, 1, 800);
  camera.position.set(37, 26, 49);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 4.5, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 28;
  controls.maxDistance = 140;
  controls.enablePan = false;
  controls.autoRotateSpeed = 0.6;
  controls.addEventListener("change", wake);
  controls.addEventListener("start", () => {
    if (state.rotate) {
      state.rotate = false;
      refreshUI();
    }
  });

  // ---------------- MEA layers (each in a back half z<0 and a front half z>0, so the cell can be cut open)
  const uniforms = { uMig: { value: state.mig }, uAcidView: { value: 0 } };
  function layerMaterial(colour, opts, acid) {
    const m = new THREE.MeshStandardMaterial({ color: colour, ...opts });
    if (acid) {
      m.onBeforeCompile = (shader) => {
        shader.uniforms.uMig = uniforms.uMig;
        shader.uniforms.uAcidView = uniforms.uAcidView;
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying float vObjX;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvObjX = transformed.x;");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nvarying float vObjX;\n" + GLSL_ACID)
          .replace(
            "#include <color_fragment>",
            "#include <color_fragment>\nfloat aField = acidField(vObjX);\n" +
              "diffuseColor.rgb = mix(diffuseColor.rgb, acidMap(aField), uAcidView * smoothstep(0.03, 0.12, aField));"
          )
          .replace(
            "#include <roughnessmap_fragment>",
            "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.35, uAcidView * smoothstep(0.03, 0.12, aField));"
          );
      };
      m.customProgramCacheKey = () => "fc-acid-" + colour;
    }
    return m;
  }
  const MAT = {
    plate: layerMaterial("#5f646a", { metalness: 0.25, roughness: 0.55 }, false),
    gdl: layerMaterial("#4a4e53", { metalness: 0.05, roughness: 0.95 }, true),
    cl: layerMaterial("#2f3236", { metalness: 0.1, roughness: 0.8 }, true),
    mem: layerMaterial("#b59a72", { metalness: 0.0, roughness: 0.45 }, true),
  };

  const frontParts = [];
  function halves(build) {
    const back = build(-D, 0);
    const front = build(0, D);
    return [back, front];
  }
  function layer(name, x0, x1, material) {
    const g = new THREE.Group();
    const [b, f] = halves((z0, z1) => new THREE.Mesh(box(x0, x1, -H, H, z0, z1), material));
    g.add(b, f);
    frontParts.push(f);
    g.name = name;
    return g;
  }
  function plate(sign) {
    const g = new THREE.Group();
    const xa = sign * X.rib;
    const xb = sign * X.plate;
    const xc = sign * X.gdl;
    const ribIntervals = [];
    let z = -D;
    for (const c of CHANNELS) {
      ribIntervals.push([z, c - CH_HALF]);
      z = c + CH_HALF;
    }
    ribIntervals.push([z, D]);
    const build = (z0, z1) => {
      const parts = [box(Math.min(xa, xb), Math.max(xa, xb), -H, H, z0, z1)];
      for (const [r0, r1] of ribIntervals) {
        const a = Math.max(r0, z0);
        const b = Math.min(r1, z1);
        if (b > a) parts.push(box(Math.min(xa, xc), Math.max(xa, xc), -H, H, a, b));
      }
      const geo = mergeGeometries(parts);
      parts.forEach((p) => p.dispose());
      return new THREE.Mesh(geo, MAT.plate);
    };
    const [b, f] = halves(build);
    g.add(b, f);
    frontParts.push(f);
    return g;
  }

  const L = {
    anodePlate: plate(-1),
    cathodePlate: plate(1),
    anodeGdl: layer("anode GDL", -X.gdl, -X.cl, MAT.gdl),
    cathodeGdl: layer("cathode GDL", X.cl, X.gdl, MAT.gdl),
    anodeCl: layer("anode CL", -X.cl, -X.mem, MAT.cl),
    cathodeCl: layer("cathode CL", X.mem, X.cl, MAT.cl),
    membrane: layer("membrane", -X.mem, X.mem, MAT.mem),
  };
  // how far each layer moves in the exploded view
  const EXPLODE = {
    anodePlate: -10,
    cathodePlate: 10,
    anodeGdl: -5.5,
    cathodeGdl: 5.5,
    anodeCl: -2.4,
    cathodeCl: 2.4,
    membrane: 0,
  };
  for (const k in L) scene.add(L[k]);

  // ---------------- external circuit with a load
  const wirePath = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-11, H, -6),
      new THREE.Vector3(-11, 14.5, -6),
      new THREE.Vector3(-8, 17.5, -6),
      new THREE.Vector3(0, 18.2, -6),
      new THREE.Vector3(8, 17.5, -6),
      new THREE.Vector3(11, 14.5, -6),
      new THREE.Vector3(11, H, -6),
    ],
    false,
    "centripetal"
  );
  const circuit = new THREE.Group();
  scene.add(circuit);
  const wire = new THREE.Mesh(
    new THREE.TubeGeometry(wirePath, 96, 0.28, 10, false),
    new THREE.MeshStandardMaterial({ color: "#8a847c", metalness: 0.6, roughness: 0.4 })
  );
  circuit.add(wire);
  const loadBox = new THREE.Mesh(
    new THREE.BoxGeometry(5, 2.2, 2.2),
    new THREE.MeshStandardMaterial({ color: "#4f5a55", metalness: 0.2, roughness: 0.6 })
  );
  loadBox.position.set(0, 18.2, -6);
  circuit.add(loadBox);
  const lampMat = new THREE.MeshStandardMaterial({ color: "#f3e9df", emissive: "#e8cba0", emissiveIntensity: 0.5 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.1, 24, 16), lampMat);
  lamp.position.set(0, 20.2, -6);
  circuit.add(lamp);
  // sampled wire path, so electrons move without allocating
  const WIRE_N = 200;
  const wirePts = new Float32Array((WIRE_N + 1) * 3);
  {
    const v = new THREE.Vector3();
    for (let i = 0; i <= WIRE_N; i++) {
      wirePath.getPointAt(i / WIRE_N, v);
      wirePts.set([v.x, v.y, v.z], i * 3);
    }
  }

  // ---------------- particles: one buffer for every species
  const CNT = {
    anode: mobile ? 80 : 150, // H2 -> H+ -> H2O chains
    cathode: mobile ? 60 : 110, // O2
    electron: mobile ? 22 : 40,
    acid: mobile ? 24 : 44,
  };
  const total = CNT.anode + CNT.cathode + CNT.electron + CNT.acid;
  const pos = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  const size = new Float32Array(total);
  const kind = new Float32Array(total);
  const C = {};
  for (const k in SPECIES) C[k] = linear(SPECIES[k]);
  const setCol = (i, c) => {
    col[i * 3] = c[0];
    col[i * 3 + 1] = c[1];
    col[i * 3 + 2] = c[2];
  };

  const ZMIN = -1.0; // particles sit just behind (or on) the cut face, so the section shows the transport
  const ZMAX = 0.25;
  const anode = [];
  const cathode = [];
  const electrons = [];
  const droplets = [];
  function spawnAnode(p, anywhere) {
    p.stage = 0; // 0 channel, 1 diffusing through the GDL, 2 proton in the membrane, 3 water to the cathode channel, 4 water in the channel
    p.x = rand(-X.rib + 0.25, -X.gdl - 0.25);
    p.y = anywhere ? rand(-H, H) : H + rand(0, 2);
    p.z = rand(ZMIN, ZMAX);
    p.consume = Math.random();
    p.yc = rand(-H + 1.5, H - 1.5);
    p.tx = rand(X.gdl + 0.25, X.rib - 0.25);
    p.w = Math.random() * 6.28;
    return p;
  }
  function spawnCathode(p, anywhere) {
    p.stage = 0; // 0 channel, 1 diffusing to the catalyst layer, 2 consumed (shrinking)
    p.x = rand(X.gdl + 0.25, X.rib - 0.25);
    p.y = anywhere ? rand(-H, H) : -H - rand(0, 2);
    p.z = rand(ZMIN, ZMAX);
    p.consume = Math.random();
    p.yc = rand(-H + 1.5, H - 1.5);
    p.fade = 1;
    p.w = Math.random() * 6.28;
    return p;
  }
  for (let i = 0; i < CNT.anode; i++) anode.push(spawnAnode({}, true));
  for (let i = 0; i < CNT.cathode; i++) cathode.push(spawnCathode({}, true));
  for (let i = 0; i < CNT.electron; i++) electrons.push({ s: i / CNT.electron });
  for (let i = 0; i < CNT.acid; i++)
    droplets.push({
      x: -X.cl - Math.abs(rand(0, 1) * rand(0, 1)) * 3.6,
      y: rand(-H + 0.6, H - 0.6),
      z: rand(ZMIN, ZMAX),
      r: Math.random(),
      w: Math.random() * 6.28,
    });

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
        float dot_ = smoothstep(0.5, 0.2, d);
        float rim = smoothstep(0.5, 0.42, d) * (0.3 + 0.7 * smoothstep(0.24, 0.44, d));
        float a = mix(dot_ * 0.92, rim * 0.95, vKind);
        gl_FragColor = vec4(vCol, a);
        #include <colorspace_fragment>
      }`,
  });
  const particles = new THREE.Points(pGeom, pMat);
  particles.renderOrder = 2;
  scene.add(particles);

  const CH_SPEED = 7; // mm-equivalent per second along the channels
  function updateParticles(dt) {
    const i0 = state.current;
    const load = (i0 - I_MIN) / (I_MAX - I_MIN); // 0..1
    const consumeH2 = 0.25 + 0.6 * load; // share of hydrogen that reacts (lower stoichiometry at high load)
    const consumeO2 = 0.15 + 0.45 * load;
    const transport = 0.6 + 1.6 * load; // faster reaction and proton transport at high load
    const hide = state.explode > 0.04 ? 0 : 1;
    let n = 0;

    for (const p of anode) {
      p.w += dt * 3;
      if (p.stage === 0) {
        p.y -= CH_SPEED * dt;
        if (p.consume < consumeH2 && p.y <= p.yc) p.stage = 1;
        else if (p.y < -H - 1) spawnAnode(p, false);
      } else if (p.stage === 1) {
        p.x += 2.6 * transport * dt;
        p.y += Math.sin(p.w * 1.7) * 0.9 * dt;
        if (p.x >= -X.mem - 0.4) p.stage = 2;
      } else if (p.stage === 2) {
        p.x += 1.5 * transport * dt;
        if (p.x >= X.mem + 0.5) p.stage = 3;
      } else if (p.stage === 3) {
        p.x += 2.2 * transport * dt;
        p.y += Math.sin(p.w * 1.3) * 0.9 * dt;
        if (p.x >= p.tx) p.stage = 4;
      } else {
        p.y += CH_SPEED * dt;
        if (p.y > H + 1) spawnAnode(p, false);
      }
      pos[n * 3] = p.x;
      pos[n * 3 + 1] = p.y;
      pos[n * 3 + 2] = p.z;
      if (p.stage <= 1) {
        setCol(n, C.h2);
        size[n] = 0.62 * hide;
        kind[n] = 0;
      } else if (p.stage === 2) {
        setCol(n, C.proton);
        size[n] = 0.68 * hide;
        kind[n] = 0;
      } else {
        setCol(n, C.water);
        size[n] = 0.7 * hide;
        kind[n] = 1;
      }
      n++;
    }

    for (const p of cathode) {
      p.w += dt * 3;
      if (p.stage === 0) {
        p.y += CH_SPEED * 0.85 * dt;
        if (p.consume < consumeO2 && p.y >= p.yc) p.stage = 1;
        else if (p.y > H + 1) spawnCathode(p, false);
      } else if (p.stage === 1) {
        p.x -= 2.4 * transport * dt;
        p.y += Math.sin(p.w * 1.5) * 0.9 * dt;
        if (p.x <= X.mem + 0.5) p.stage = 2;
      } else {
        p.fade -= dt * 2.5;
        if (p.fade <= 0) spawnCathode(p, false);
      }
      pos[n * 3] = p.x;
      pos[n * 3 + 1] = p.y;
      pos[n * 3 + 2] = p.z;
      setCol(n, C.o2);
      size[n] = 0.66 * (p.stage === 2 ? Math.max(p.fade, 0) : 1) * hide;
      kind[n] = 0;
      n++;
    }

    const eSpeed = 0.05 + 0.32 * load;
    for (const e of electrons) {
      e.s += eSpeed * dt;
      if (e.s > 1) e.s -= 1;
      const f = e.s * WIRE_N;
      const k = Math.min(WIRE_N - 1, f | 0);
      const t = f - k;
      for (let j = 0; j < 3; j++) pos[n * 3 + j] = wirePts[k * 3 + j] * (1 - t) + wirePts[(k + 1) * 3 + j] * t;
      setCol(n, C.electron);
      size[n] = 0.55 * hide;
      kind[n] = 0;
      n++;
    }

    // phosphoric acid droplets flooding the anode GDL at high load (acid view only)
    const show = state.acid * hide;
    const amount = Math.pow(state.mig, 1.5);
    for (const d of droplets) {
      d.w += dt;
      pos[n * 3] = d.x + Math.sin(d.w) * 0.05;
      pos[n * 3 + 1] = d.y;
      pos[n * 3 + 2] = d.z;
      setCol(n, C.acid);
      size[n] = d.r < amount ? (0.35 + 0.5 * amount) * show : 0;
      kind[n] = 0;
      n++;
    }

    pGeom.attributes.position.needsUpdate = true;
    pGeom.attributes.aColor.needsUpdate = true;
    pGeom.attributes.aSize.needsUpdate = true;
    pGeom.attributes.aKind.needsUpdate = true;
  }

  // start from a steady flow, so the whole H2 -> H+ -> H2O chain is visible straight away
  for (let k = 0; k < 300; k++) updateParticles(1 / 30);

  // ---------------- labels
  function label(text, x, y, z, parent, cls) {
    const el = document.createElement("div");
    el.className = "fc-label" + (cls ? " " + cls : "");
    el.textContent = text;
    const o = new CSS2DObject(el);
    o.position.set(x, y, z);
    (parent || scene).add(o);
    return o;
  }
  label("Anode · H₂", -12, H + 1.6, 0, L.anodePlate, "fc-anode");
  label("Cathode · air", 12, H + 1.6, 0, L.cathodePlate, "fc-cathode");
  label("PBI membrane + H₃PO₄", 0, H + 6.5, 0, L.membrane);
  label("Gas diffusion layer", -4.6, -H - 1.6, 0, L.anodeGdl, "fc-muted");
  label("Pt/C catalyst layer", 2.1, -H - 3.4, 0, L.cathodeCl, "fc-muted");
  label("Load", 0, 23, -6, circuit);

  // ---------------- sizing, adaptive resolution, single render loop
  let pixelRatio = renderer.getPixelRatio();
  let frameEma = 16.7;
  let lastNow = 0;
  let sinceChange = 0;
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
  let lastExplode = -1;
  let labelsDirty = true;
  const perf = { js: 0, pixelRatio, renders: 0 };

  function resize() {
    labelsDirty = true;
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    labels.setSize(w, h);
    camera.aspect = w / h;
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
  let settle = 0;
  function wake() {
    settle = 90;
    if (!raf && visible && !document.hidden) {
      timer.reset();
      raf = requestAnimationFrame(frame);
    }
  }
  function approach(cur, target, dt, rate) {
    if (!Number.isFinite(cur)) return target;
    const v = cur + (target - cur) * (1 - Math.exp(-rate * dt));
    return Math.abs(target - v) < 0.002 ? target : v;
  }
  let sectionShown = null;
  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    const workStart = performance.now();
    timer.update(now);
    let dt = timer.getDelta();
    dt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.05) : 0;

    state.acid = approach(state.acid, state.acidTarget, dt, 4);
    state.mig = approach(state.mig, migration(state.current), dt, 1.5);
    state.explode = approach(state.explode, state.explodeTarget, dt, 3.5);
    uniforms.uAcidView.value = state.acid;
    uniforms.uMig.value = state.mig;
    for (const k in L) L[k].position.x = EXPLODE[k] * state.explode;
    circuit.visible = state.explode < 0.04;
    if (sectionShown !== state.section) {
      for (const f of frontParts) f.visible = !state.section;
      sectionShown = state.section;
    }
    const v = cellVoltage(state.current);
    lampMat.emissiveIntensity = 0.3 + 3.2 * v * state.current;

    controls.autoRotate = state.rotate;
    controls.update(dt);
    updateParticles(reduced ? 0 : dt);
    renderer.render(scene, camera);
    perf.renders++;
    if (labelsDirty || state.explode !== lastExplode || !lastView.equals(camera.matrixWorld)) {
      labels.render(scene, camera);
      lastView.copy(camera.matrixWorld);
      lastExplode = state.explode;
      labelsDirty = false;
    }
    adapt(now);
    perf.js = perf.js * 0.9 + (performance.now() - workStart) * 0.1;
    perf.pixelRatio = pixelRatio;

    const animating = !reduced || state.rotate || settle-- > 0;
    // a 'change' event from the controls during this frame may already have scheduled the next one
    if (animating && !raf) raf = requestAnimationFrame(frame);
  }
  if (/[?&]debug\b/.test(location.search)) window.__fuelcell = { state, uniforms, camera, controls, renderer, perf };
  resize();
  wake();
  root.classList.add("fc-ready");
}

const el = document.getElementById("fuelcell-3d");
if (el) mount(el);
