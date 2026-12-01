// 2.5D GPU package (SoC + four HBM stacks on a silicon interposer) under a zoned-wick vapour chamber with a stepped base.
// Bundled by Vite into assets/3d/aivc.js; mounts into <div id="aivc-3d"> and draws the section into <div id="aivc-section">.
// The package follows the lab's 2.5D interactive model; the vapour chamber is built from aivc-data.json, written by
// tools/ai_vc_design.py (wick thickness and powder on a 0.5 mm grid, pillars, feeding posts and the performance numbers).
// Lateral scale: 1 unit = 5 mm. Heights are exaggerated (vapour chamber: 0.45 unit per mm), as in the original package model.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import DATA from "./aivc-data.json";

const S = 0.2; // lateral: units per mm
const V = 0.45; // vapour chamber vertical: units per mm
const N = DATA.n;
const dec = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const TQ = dec(DATA.t), DQ = dec(DATA.d); // index ix + N * iy
const POWDER = [50, 100, 200];
const ZCOL = ["#dbe2e4", "#a3b6c0", "#5f7686"];
const css = (n, fb) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || fb;

// package heights (model units), from the 2.5D model; HBM dies thinned so the HBM top sits 0.5 mm (0.225 unit) above the SoC
const Y_DIE = 3.1, SOC_H = 0.35, HBM_DIE = 0.11, HBM_PITCH = 0.155;
const HBM_TOP = Y_DIE + HBM_DIE + 3 * HBM_PITCH; // 3.675
const TIM = 0.03;
const Y0 = HBM_TOP + TIM; // underside of the vapour-chamber base over the HBM
const STEPU = DATA.step * V; // 0.225
const BASE = DATA.t_base * V, LID = DATA.t_lid * V, CAV = DATA.h_cav * V, CW = DATA.t_cw * V;
const HALF = (DATA.L_vc / 2) * S, CHALF = (DATA.L_cav / 2) * S, PK = DATA.pocket * S;

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch {
    return false;
  }
}
function cellAt(xmm, ymm) {
  const ix = Math.floor((xmm + DATA.L_cav / 2) / DATA.dx), iy = Math.floor((ymm + DATA.L_cav / 2) / DATA.dx);
  if (ix < 0 || iy < 0 || ix >= N || iy >= N) return null;
  const k = ix + N * iy;
  return { t: TQ[k] * DATA.tscale, d: POWDER[DQ[k]], zone: DQ[k], pocket: Math.abs(xmm) <= DATA.pocket && Math.abs(ymm) <= DATA.pocket };
}
const dieUnder = (xmm, ymm) => DATA.dies.find((d) => Math.abs(xmm - d.x) <= d.hx && Math.abs(ymm - d.y) <= d.hy);

const INFO = {
  soc: ["SoC compute die", "A reticle-class logic die (23 × 23 mm here, 700 W) flip-chipped on the interposer with micro-bumps. In this design its top sits 0.5 mm below the HBM, so the vapour chamber drops into a pocket to meet it through a 50 µm TIM."],
  hbm: ["HBM stack", "Stacked DRAM dies joined by TSVs and micro-bumps (four drawn; real stacks have 8–16). Each stack dissipates 30 W here. The stacks are taller than the SoC, so the vapour-chamber base over them is the raised level of the step."],
  interposer: ["Silicon interposer", "A silicon die with fine-pitch redistribution layers that wire the SoC to the HBM, and through-silicon vias (TSVs) down to the C4 bumps."],
  substrate: ["Package substrate", "Organic build-up substrate that fans the I/O out from the C4 bumps to the BGA balls on the board."],
  base: ["Stepped evaporator base", "1 mm copper. Over the SoC the base and the cavity floor step down 0.5 mm into a 26 × 26 mm pocket, so a single vapour chamber touches the SoC and the taller HBM stacks with the same thin TIM. The wick runs continuously down the step wall."],
  wick: ["Zoned evaporator wick", "Sintered copper at porosity 0.6. Fine 50 µm powder over and around the dies, where capillary pressure is needed; coarse 200 µm powder elsewhere, where permeability matters more. Thickness was optimised at constant powder mass: thick arteries run from the pillars to the SoC."],
  pillar: ["Support pillar", "Ø3 mm sintered column on a 12 mm grid, kept clear of the dies. It holds the lid against the vacuum and drains condensate straight into the wick arteries."],
  post: ["Feeding post", "Ø1 mm sintered post placed by optimising the post area fraction and then error-diffusing it onto a 1.25 mm grid. Posts bring condensate down beside the SoC, kept 1.5 mm clear of the pads so vapour can vent."],
  lid: ["Lid and condenser wick", "1 mm copper lid lined with a 0.4 mm, 50 µm wick, on a cold plate (h = 10 000 W m⁻² K⁻¹, 35 °C coolant)."],
};

function mount(root) {
  const mobile = window.matchMedia("(max-width: 700px), (pointer: coarse)").matches;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.textContent = "";
  root.innerHTML =
    '<div class="av-stage"><div class="av-tags"></div>' +
    '<div class="av-legend">' + ZCOL.filter((_, i) => i !== 1).map((c, i) => `<span><i style="background:${c}"></i>${[50, 200][i]} µm powder</span>`).join("") +
    '<span><i style="background:#b8876a"></i>copper</span><span><i style="background:#d4a08c"></i>vapour</span><em>heights exaggerated</em></div>' +
    '<div class="av-readout" aria-live="polite"></div></div><div class="av-ui"></div>';
  const stage = root.querySelector(".av-stage"), tagLayer = root.querySelector(".av-tags"), readout = root.querySelector(".av-readout");
  const P = DATA.perf.all, B = DATA.baseline;
  const summary =
    `<b>820 W</b> · SoC 700 W + 4 × HBM 30 W<br>Capillary limit <b>${(P.q_cap / 1e3).toFixed(1)} kW</b> (×${P.margin.toFixed(1)}), uniform wick ${(B.q_cap / 1e3).toFixed(1)} kW (×${B.margin.toFixed(1)})` +
    `<br><span class="av-dim">T<sub>v</sub> ${P.T_v.toFixed(0)} °C · SoC top ${P.T_soc_c.toFixed(0)} °C · HBM top ${P.T_hbm_c.toFixed(0)} °C</span>`;
  readout.innerHTML = summary;

  const ui = root.querySelector(".av-ui");
  ui.innerHTML =
    '<label class="av-field av-slider"><span>Explode</span><input type="range" id="av-explode" min="0" max="100" value="30"><b>30%</b></label>' +
    '<label class="av-field av-slider"><span>Section</span><input type="range" id="av-clip" min="0" max="100" value="0"><b>off</b></label>' +
    '<div class="av-field"><span>Posts</span><div class="av-group" role="group" aria-label="Feeding posts"><button type="button" data-p="all" aria-pressed="true">' + DATA.perf.all.n + ' optimised</button><button type="button" data-p="ring" aria-pressed="false">' + DATA.perf.ring.n + ' near dies</button><button type="button" data-p="none" aria-pressed="false">none</button></div></div>' +
    '<div class="av-field av-checks"><label><input type="checkbox" id="av-lid"> lid</label><label><input type="checkbox" id="av-vc" checked> vapour chamber</label><label><input type="checkbox" id="av-labels" checked> labels</label><label><input type="checkbox" id="av-flow" checked> flow</label></div>';

  if (!webglAvailable()) {
    stage.classList.add("av-nogl");
    stage.insertAdjacentHTML("afterbegin", '<p class="av-note">The 3D view needs WebGL, which this browser does not provide. The section drawing below still works.</p>');
    root.classList.add("av-ready");
    return { setSection() {} };
  }

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.localClippingEnabled = true;
  renderer.setClearColor(0x000000, 0);
  stage.prepend(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Interactive 3D model of a 2.5D GPU package with SoC and HBM stacks under a vapour chamber with a stepped base");

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.75;
  const sun = new THREE.DirectionalLight("#fff4e6", 1.4);
  sun.position.set(14, 24, 12);
  scene.add(sun);
  const rim = new THREE.DirectionalLight("#9fb6c8", 0.5);
  rim.position.set(-16, 10, -14);
  scene.add(rim);
  scene.add(new THREE.HemisphereLight("#e5ecef", "#3a3530", 0.45));

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.1;
  controls.maxPolarAngle = Math.PI * 0.58;
  controls.minDistance = 6;
  controls.maxDistance = 90;

  const clip = new THREE.Plane(new THREE.Vector3(0, 0, -1), 999);
  const clips = [clip];
  const std = (o) => new THREE.MeshStandardMaterial({ clippingPlanes: clips, clipShadows: true, side: THREE.DoubleSide, ...o });
  const MAT = {
    pcb: std({ color: "#3f5e4a", roughness: 0.85, metalness: 0.05 }),
    trace: std({ color: "#557a5f", roughness: 0.6 }),
    solder: std({ color: "#cfd3d6", metalness: 0.85, roughness: 0.35 }),
    sub: std({ color: "#4d6b55", roughness: 0.7 }),
    cu: std({ color: "#b8876a", metalness: 0.9, roughness: 0.35 }),
    c4: std({ color: "#c9a95c", metalness: 0.9, roughness: 0.32 }),
    interposer: new THREE.MeshPhysicalMaterial({ color: "#6c8391", transparent: true, opacity: 0.38, roughness: 0.2, metalness: 0.1, side: THREE.DoubleSide, clippingPlanes: clips, depthWrite: false }),
    tsv: std({ color: "#c98a5e", metalness: 0.9, roughness: 0.3 }),
    ubump: std({ color: "#d9be7a", metalness: 0.9, roughness: 0.3 }),
    socSide: std({ color: "#9aa3ab", metalness: 0.7, roughness: 0.4 }),
    hbmSide: std({ color: "#b4bcc3", metalness: 0.55, roughness: 0.45 }),
    tim: std({ color: "#8d9499", roughness: 0.9 }),
    vc: std({ color: "#b8876a", metalness: 0.75, roughness: 0.38 }),
    vcCut: std({ color: "#c99877", metalness: 0.35, roughness: 0.5 }),
    lid: new THREE.MeshStandardMaterial({ color: "#b8876a", metalness: 0.75, roughness: 0.38, transparent: true, opacity: 0.55, side: THREE.DoubleSide, clippingPlanes: clips, depthWrite: false }),
    cw: std({ color: "#dbe2e4", roughness: 0.9 }),
    sinter: std({ color: "#dbe2e4", roughness: 0.85 }),
    wick: std({ vertexColors: true, roughness: 0.88, metalness: 0.05 }),
  };
  function circuitTexture(bg, wire, pad, seed) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = bg;
    g.fillRect(0, 0, 256, 256);
    let s = seed;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 60; i++) {
      let x = r() * 256, y = r() * 256;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        const len = 7 + r() * 23;
        if (r() < 0.5) x += (r() < 0.5 ? -1 : 1) * len;
        else y += (r() < 0.5 ? -1 : 1) * len;
        g.lineTo(x, y);
      }
      g.strokeStyle = wire;
      g.globalAlpha = 0.35 + r() * 0.5;
      g.lineWidth = 0.6 + r();
      g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = pad;
      g.beginPath();
      g.arc(x, y, 1.4, 0, 7);
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const socTop = std({ map: circuitTexture("#2b3036", "#6d8597", "#c9a95c", 11), metalness: 0.5, roughness: 0.42 });
  const hbmTop = std({ map: circuitTexture("#33292d", "#9a6f78", "#c9a95c", 29), metalness: 0.4, roughness: 0.5 });

  // ---------------- layers (explode view, as in the package model)
  const layers = [];
  const makeLayer = (idx, baseY) => {
    const group = new THREE.Group();
    group.position.y = baseY;
    scene.add(group);
    const rec = { group, idx, baseY };
    layers.push(rec);
    return rec;
  };
  const pickables = [];
  const tags = [];
  const tag = (group, text, x, y, z, key) => {
    const d = document.createElement("div");
    d.className = "av-tag";
    d.textContent = text;
    tagLayer.appendChild(d);
    tags.push({ d, group, p: new THREE.Vector3(x, y, z), key });
  };
  const inst = (geo, mat, pts) => {
    const m = new THREE.InstancedMesh(geo, mat, pts.length);
    const M4 = new THREE.Matrix4();
    pts.forEach((p, i) => m.setMatrixAt(i, M4.makeTranslation(p[0], p[1], p[2])));
    return m;
  };
  const grid = (n, pitch, y) => {
    const a = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) a.push([(i - (n - 1) / 2) * pitch, y, (j - (n - 1) / 2) * pitch]);
    return a;
  };

  const L0 = makeLayer(0, -0.5);
  {
    const pcb = new THREE.Mesh(new THREE.BoxGeometry(26, 1, 26), MAT.pcb);
    pcb.position.y = 0.5;
    L0.group.add(pcb);
    const tr = new THREE.Mesh(new THREE.BoxGeometry(24.6, 0.03, 24.6), MAT.trace);
    tr.position.y = 1.01;
    L0.group.add(tr);
    tag(L0.group, "PCB", 0, 0.6, 13.4);
  }
  const L1 = makeLayer(1, 0.5);
  L1.group.add(inst(new THREE.SphereGeometry(0.42, mobile ? 10 : 14, mobile ? 8 : 10), MAT.solder, grid(14, 1.5, 0.42)));
  const L2 = makeLayer(2, 1.3);
  {
    const sub = new THREE.Mesh(new THREE.BoxGeometry(20, 0.9, 20), MAT.sub);
    sub.position.y = 0.45;
    sub.userData.key = "substrate";
    L2.group.add(sub);
    pickables.push(sub);
    for (const y of [0.028, 0.875]) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(19.4, 0.05, 19.4), MAT.cu);
      c.position.y = y;
      L2.group.add(c);
    }
    tag(L2.group, "Package substrate", 0, 0.45, 10.4, "substrate");
  }
  const L3 = makeLayer(3, 2.23);
  L3.group.add(inst(new THREE.CylinderGeometry(0.13, 0.13, 0.22, 10), MAT.c4, grid(12, 1.1, 0.11)));
  tag(L3.group, "C4 bumps", 6.6, 0.14, 6.6);
  const L4 = makeLayer(4, 2.45);
  const HBMX = DATA.dies.slice(1).map((d) => d.x * S);
  const flows = [];
  const flowGroup = new THREE.Group();
  {
    const ip = new THREE.Mesh(new THREE.BoxGeometry(14, 0.5, 14), MAT.interposer);
    ip.position.y = 0.25;
    ip.userData.key = "interposer";
    L4.group.add(ip);
    pickables.push(ip);
    L4.group.add(inst(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 10), MAT.tsv, grid(9, 1.3, 0.25)));
    tag(L4.group, "Si interposer · TSV", -6.9, 0.28, 6.9, "interposer");
    L4.group.add(flowGroup);
    HBMX.forEach((hx, i) => {
      const curve = new THREE.LineCurve3(new THREE.Vector3(0, 0.56, 0), new THREE.Vector3(hx, 0.56, 0));
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([curve.v1, curve.v2]), new THREE.LineBasicMaterial({ color: "#8fa5a3", transparent: true, opacity: 0.35 }));
      flowGroup.add(line);
      for (let j = 0; j < 3; j++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshBasicMaterial({ color: "#bfe3e0" }));
        s.userData = { curve, off: j / 3 + i * 0.17, speed: 0.22 + i * 0.02 };
        flowGroup.add(s);
        flows.push(s);
      }
    });
  }
  const L5 = makeLayer(5, 2.95);
  {
    const pos = [];
    for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) pos.push([(i - 4) * 0.45, 0.075, (j - 4) * 0.45]);
    for (const hx of HBMX) for (let i = 0; i < 4; i++) for (let j = 0; j < 12; j++) pos.push([hx + (i - 1.5) * 0.28, 0.075, (j - 5.5) * 0.28]);
    L5.group.add(inst(new THREE.CylinderGeometry(0.06, 0.06, 0.15, 8), MAT.ubump, pos));
  }
  const L6 = makeLayer(6, Y_DIE);
  const hbmStacks = [];
  {
    const soc = new THREE.Mesh(new THREE.BoxGeometry(4.6, SOC_H, 4.6), [MAT.socSide, MAT.socSide, socTop, MAT.socSide, MAT.socSide, MAT.socSide]);
    soc.position.y = SOC_H / 2;
    soc.userData.key = "soc";
    L6.group.add(soc);
    pickables.push(soc);
    const timS = new THREE.Mesh(new THREE.BoxGeometry(4.6, TIM, 4.6), MAT.tim);
    timS.position.y = SOC_H + TIM / 2;
    L6.group.add(timS);
    tag(L6.group, "SoC · 700 W", 2.4, SOC_H + 0.1, 2.6, "soc");
    HBMX.forEach((hx) => {
      const st = new THREE.Group();
      st.position.x = hx;
      L6.group.add(st);
      const dies = [];
      for (let d = 0; d < 4; d++) {
        const die = new THREE.Mesh(new THREE.BoxGeometry(1.1, HBM_DIE, 3.4), [MAT.hbmSide, MAT.hbmSide, hbmTop, MAT.hbmSide, MAT.hbmSide, MAT.hbmSide]);
        die.userData.key = "hbm";
        st.add(die);
        dies.push(die);
        pickables.push(die);
      }
      const tim = new THREE.Mesh(new THREE.BoxGeometry(1.1, TIM, 3.4), MAT.tim);
      st.add(tim);
      hbmStacks.push({ dies, tim });
    });
    tag(L6.group, "HBM stacks · 4 × 30 W", -5.6, 0.75, 2.4, "hbm");
  }

  // ---------------- vapour chamber (L7: base, wick, pillars, posts, frame; L8: lid)
  const L7 = makeLayer(7, Y0);
  const L8 = makeLayer(8, Y0 + BASE + CAV);
  const floorAt = (xu, zu) => (Math.abs(xu) <= PK && Math.abs(zu) <= PK ? BASE - STEPU : BASE); // cavity floor, local to L7
  {
    // base with the pocket: ring plate at the HBM level + pocket plate one step lower
    const shape = new THREE.Shape();
    shape.moveTo(-HALF, -HALF);
    shape.lineTo(HALF, -HALF);
    shape.lineTo(HALF, HALF);
    shape.lineTo(-HALF, HALF);
    shape.lineTo(-HALF, -HALF);
    const hole = new THREE.Path();
    hole.moveTo(-PK, -PK);
    hole.lineTo(-PK, PK);
    hole.lineTo(PK, PK);
    hole.lineTo(PK, -PK);
    hole.lineTo(-PK, -PK);
    shape.holes.push(hole);
    const ring = new THREE.ExtrudeGeometry(shape, { depth: BASE, bevelEnabled: false });
    ring.rotateX(-Math.PI / 2);
    const ringM = new THREE.Mesh(ring, MAT.vc);
    ringM.userData.key = "base";
    L7.group.add(ringM);
    pickables.push(ringM);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(2 * PK, BASE, 2 * PK), MAT.vc);
    pocket.position.y = BASE / 2 - STEPU;
    pocket.userData.key = "base";
    L7.group.add(pocket);
    pickables.push(pocket);
    // side frame
    const fw = HALF - CHALF;
    for (const [sx, sz, w, d] of [[0, CHALF + fw / 2, 2 * HALF, fw], [0, -CHALF - fw / 2, 2 * HALF, fw], [CHALF + fw / 2, 0, fw, 2 * CHALF], [-CHALF - fw / 2, 0, fw, 2 * CHALF]]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(w, CAV, d), MAT.vc);
      f.position.set(sx, BASE + CAV / 2, sz);
      f.userData.key = "base";
      L7.group.add(f);
      pickables.push(f);
    }
    tag(L7.group, "Stepped base", -HALF + 0.6, BASE * 0.5, HALF, "base");

    // wick height field: one vertex per cell corner, heights from the neighbouring cells
    const n1 = N + 1, du = DATA.dx * S;
    const pos = new Float32Array(n1 * n1 * 3), col = new Float32Array(n1 * n1 * 3);
    const c3 = new THREE.Color(), cz = ZCOL.map((c) => new THREE.Color(c));
    for (let j = 0; j < n1; j++)
      for (let i = 0; i < n1; i++) {
        const xu = -CHALF + i * du, zu = -CHALF + j * du;
        let t = 0, zone = 0, w = 0;
        for (const [a, b] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) {
          if (a < 0 || b < 0 || a >= N || b >= N) continue;
          t += TQ[a + N * b] * DATA.tscale;
          zone = Math.max(zone, DQ[a + N * b]);
          w++;
        }
        t /= w;
        const inP = Math.abs(xu) <= PK + 1e-6 && Math.abs(zu) <= PK + 1e-6;
        const fl = inP ? BASE - STEPU : BASE;
        const k = (i + n1 * j) * 3;
        pos[k] = xu;
        pos[k + 1] = fl + t * V;
        pos[k + 2] = zu;
        c3.copy(cz[zone]).multiplyScalar(0.82 + 0.18 * Math.min(1, t / 2.6));
        col.set([c3.r, c3.g, c3.b], k);
      }
    const idx = [];
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const a = i + n1 * j, b = a + 1, c = a + n1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const wick = new THREE.Mesh(g, MAT.wick);
    wick.userData.key = "wick";
    L7.group.add(wick);
    pickables.push(wick);
    tag(L7.group, "Zoned wick", 1.4 * PK, BASE + 0.4, -0.9 * PK, "wick");

    // pillars: from local wick top to the condenser wick
    const cwBottom = BASE + CAV - CW;
    const pillarGeo = new THREE.CylinderGeometry(1.5 * S, 1.5 * S, 1, 20);
    const pil = new THREE.InstancedMesh(pillarGeo, MAT.sinter, DATA.pillars.length);
    const M4 = new THREE.Matrix4();
    DATA.pillars.forEach(([x, y], i) => {
      const c = cellAt(x, y), bot = floorAt(x * S, y * S) + c.t * V, h = cwBottom - bot;
      pil.setMatrixAt(i, M4.compose(new THREE.Vector3(x * S, bot + h / 2, y * S), new THREE.Quaternion(), new THREE.Vector3(1, h, 1)));
    });
    pil.userData.key = "pillar";
    L7.group.add(pil);
    pickables.push(pil);
    const p0 = DATA.pillars[DATA.pillars.length - 1];
    tag(L7.group, "Support pillars", p0[0] * S, cwBottom, p0[1] * S, "pillar");

    const postGeo = new THREE.CylinderGeometry(0.5 * S, 0.5 * S, 1, 10);
    const postSets = {};
    for (const key of ["all", "ring"]) {
      const list = DATA["posts_" + key];
      const m = new THREE.InstancedMesh(postGeo, MAT.sinter, list.length);
      list.forEach(([x, y], i) => {
        const c = cellAt(x, y), bot = floorAt(x * S, y * S) + c.t * V, h = cwBottom - bot;
        m.setMatrixAt(i, M4.compose(new THREE.Vector3(x * S, bot + h / 2, y * S), new THREE.Quaternion(), new THREE.Vector3(1, h, 1)));
      });
      m.userData.key = "post";
      m.visible = key === "all";
      L7.group.add(m);
      pickables.push(m);
      postSets[key] = m;
    }
    tag(L7.group, "Feeding posts", 0, cwBottom, PK + 0.9, "post");
    L7.postSets = postSets;

    // lid + condenser wick (L8, local origin at the lid underside)
    const lid = new THREE.Mesh(new THREE.BoxGeometry(2 * HALF, LID, 2 * HALF), MAT.lid);
    lid.position.y = LID / 2;
    lid.userData.key = "lid";
    L8.group.add(lid);
    const cw = new THREE.Mesh(new THREE.BoxGeometry(2 * CHALF, CW, 2 * CHALF), MAT.cw);
    cw.position.y = -CW / 2;
    cw.userData.key = "lid";
    L8.group.add(cw);
    L8.pick = [lid, cw];
    tag(L8.group, "Lid · cold plate above", HALF - 1, LID, -HALF + 0.4, "lid");
  }

  // ---------------- vapour particles: rise from the dies (weighted by power) and spread under the lid
  const NP = reduced ? 0 : mobile ? 260 : 520;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(NP * 3), pVel = new Float32Array(NP * 3), pAge = new Float32Array(NP);
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: "#d4a08c", size: mobile ? 0.11 : 0.09, transparent: true, opacity: 0.9, depthWrite: false, clippingPlanes: clips }));
  pts.frustumCulled = false;
  L7.group.add(pts);
  const cumP = [];
  DATA.dies.reduce((a, d) => (cumP.push(a + d.P), a + d.P), 0);
  function spawn(i) {
    const r = Math.random() * cumP[cumP.length - 1];
    const d = DATA.dies[cumP.findIndex((c) => r <= c)];
    const x = (d.x + (Math.random() * 2 - 1) * d.hx) * S, z = (d.y + (Math.random() * 2 - 1) * d.hy) * S;
    const c = cellAt(x / S, z / S);
    pPos[i * 3] = x;
    pPos[i * 3 + 1] = floorAt(x, z) + (c ? c.t : 0.6) * V + 0.02;
    pPos[i * 3 + 2] = z;
    const a = Math.atan2(z, x || 1e-3) + (Math.random() - 0.5) * 1.2;
    const sp = 0.8 + Math.random() * 1.4;
    pVel[i * 3] = Math.cos(a) * sp;
    pVel[i * 3 + 1] = 0.6 + Math.random() * 0.5;
    pVel[i * 3 + 2] = Math.sin(a) * sp;
    pAge[i] = 0;
  }
  for (let i = 0; i < NP; i++) {
    spawn(i);
    pAge[i] = Math.random() * 3;
  }
  const ceil = BASE + CAV - CW - 0.04;
  function stepParticles(dt) {
    for (let i = 0; i < NP; i++) {
      pAge[i] += dt;
      let y = pPos[i * 3 + 1] + pVel[i * 3 + 1] * dt;
      const atTop = y >= ceil;
      if (atTop) y = ceil;
      const f = atTop ? 1 : 0.15;
      pPos[i * 3] += pVel[i * 3] * dt * f;
      pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt * f;
      pPos[i * 3 + 1] = y;
      if (pAge[i] > 2.6 + Math.random() || Math.abs(pPos[i * 3]) > CHALF || Math.abs(pPos[i * 3 + 2]) > CHALF) spawn(i);
    }
    pGeo.attributes.position.needsUpdate = true;
  }

  // ---------------- layout
  let explodeT = 0.3;
  function layout() {
    for (const L of layers) L.group.position.y = L.baseY + L.idx * explodeT * 2.3 + (L.idx === 8 ? explodeT * 2.0 : 0);
    hbmStacks.forEach((st) => {
      st.dies.forEach((die, j) => (die.position.y = HBM_DIE / 2 + j * (HBM_PITCH + explodeT * 0.85)));
      st.tim.position.y = HBM_DIE + 3 * (HBM_PITCH + explodeT * 0.85) + TIM / 2;
    });
    labelsDirty = true;
    wake();
  }

  // ---------------- camera
  function frame() {
    const aspect = stage.clientWidth / Math.max(1, stage.clientHeight) || 1.5;
    const dist = aspect < 1 ? 72 : 50;
    camera.position.set(dist * 0.5, dist * 0.6, dist * 0.68);
    controls.target.set(0, 4.5 + explodeT * 6, 0);
    controls.update();
  }

  // ---------------- tags
  let labelsDirty = true, showLabels = true;
  const v3 = new THREE.Vector3();
  function placeTags() {
    const w = stage.clientWidth, h = stage.clientHeight, narrow = w < 560;
    for (const t of tags) {
      const visGroup = t.group.visible && (t.key !== "lid" || L8.group.visible);
      v3.copy(t.p);
      t.group.localToWorld(v3);
      const hidden = !showLabels || !visGroup || (narrow && ["C4 bumps", "PCB", "Si interposer · TSV", "Stepped base", "Feeding posts"].includes(t.d.textContent));
      v3.project(camera);
      const on = !hidden && v3.z < 1 && Math.abs(v3.x) < 1.02 && Math.abs(v3.y) < 1.02;
      t.d.style.display = on ? "" : "none";
      if (on) {
        t.d.style.left = `${((v3.x + 1) / 2) * w}px`;
        t.d.style.top = `${((1 - v3.y) / 2) * h}px`;
      }
    }
  }

  // ---------------- picking, hover
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let downX = 0, downY = 0, selected = null;
  const hl = new THREE.Color("#2a4d5c");
  function pickAt(e) {
    const b = canvas.getBoundingClientRect();
    ptr.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const objs = pickables.filter((o) => o.visible && o.parent.visible).concat(L8.group.visible ? L8.pick : []);
    const hits = ray.intersectObjects(objs, false).filter((h) => clip.constant > 900 || h.point.z <= clip.constant + 1e-6);
    return hits[0];
  }
  function clearSel() {
    if (!selected) return;
    for (const m of Array.isArray(selected.material) ? selected.material : [selected.material]) if (m.emissive) m.emissive.setRGB(0, 0, 0);
    selected = null;
  }
  canvas.addEventListener("pointerdown", (e) => {
    downX = e.clientX;
    downY = e.clientY;
  });
  canvas.addEventListener("pointerup", (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    clearSel();
    const h = pickAt(e);
    if (!h) {
      readout.innerHTML = summary;
      wake();
      return;
    }
    const o = h.object, key = o.userData.key;
    if (!["wick", "base", "pillar", "post", "lid"].includes(key)) {
      selected = o;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.emissive) m.emissive.copy(hl);
    }
    readout.innerHTML = `<b>${INFO[key][0]}</b><br><span class="av-txt">${INFO[key][1]}</span>` + (key === "wick" ? "<br>" + wickText(h) : "");
    wake();
  });
  function wickText(h) {
    const lp = L7.group.worldToLocal(h.point.clone());
    const xm = lp.x / S, ym = lp.z / S, c = cellAt(xm, ym);
    if (!c) return "";
    const die = dieUnder(xm, ym);
    return `<span class="av-dim">here: ${c.d} µm powder, ${c.t.toFixed(2)} mm thick${c.pocket ? ", in the SoC pocket" : ""}${die ? ", above " + die.name : ""}</span>`;
  }

  // ---------------- UI
  const exIn = ui.querySelector("#av-explode"), exOut = exIn.nextElementSibling;
  exIn.addEventListener("input", () => {
    explodeT = exIn.value / 100;
    exOut.textContent = exIn.value + "%";
    layout();
  });
  const clIn = ui.querySelector("#av-clip"), clOut = clIn.nextElementSibling;
  let onSection = () => {};
  clIn.addEventListener("input", () => {
    const v = +clIn.value;
    clOut.textContent = v === 0 ? "off" : `${((1 - v / 100) * 2 - 1) * (DATA.L_cav / 2) > 0 ? "+" : ""}${(((1 - v / 100) * 2 - 1) * (DATA.L_cav / 2)).toFixed(0)} mm`;
    clip.constant = v === 0 ? 999 : ((1 - v / 100) * 2 - 1) * CHALF;
    onSection(v === 0 ? 0 : clip.constant / S);
    labelsDirty = true;
    wake();
  });
  ui.querySelectorAll(".av-group button").forEach((b) =>
    b.addEventListener("click", () => {
      ui.querySelectorAll(".av-group button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      L7.postSets.all.visible = b.dataset.p === "all";
      L7.postSets.ring.visible = b.dataset.p === "ring";
      onPosts(b.dataset.p);
      wake();
    }),
  );
  let onPosts = () => {};
  const lidIn = ui.querySelector("#av-lid");
  L8.group.visible = false;
  lidIn.addEventListener("change", () => {
    L8.group.visible = lidIn.checked;
    labelsDirty = true;
    wake();
  });
  ui.querySelector("#av-vc").addEventListener("change", (e) => {
    L7.group.visible = e.target.checked;
    L8.group.visible = e.target.checked && lidIn.checked;
    labelsDirty = true;
    wake();
  });
  ui.querySelector("#av-labels").addEventListener("change", (e) => {
    showLabels = e.target.checked;
    labelsDirty = true;
    wake();
  });
  let flowOn = true;
  ui.querySelector("#av-flow").addEventListener("change", (e) => {
    flowOn = e.target.checked;
    flowGroup.visible = pts.visible = flowOn;
    wake();
  });

  // ---------------- render loop (sleeps when idle or off-screen)
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    labelsDirty = true;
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
  let raf = 0, settle = 0, t0 = 0;
  function wake() {
    settle = 30;
    if (!raf && visible && !document.hidden) {
      timer.reset();
      raf = requestAnimationFrame(loop);
    }
  }
  function loop(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    timer.update(now);
    let dt = timer.getDelta();
    dt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.05) : 0;
    controls.update(dt);
    const anim = flowOn && !reduced;
    if (anim) {
      t0 += dt;
      for (const s of flows) {
        const u = (t0 * s.userData.speed + s.userData.off) % 1;
        s.position.copy(s.userData.curve.getPoint(u));
      }
      if (L7.group.visible) stepParticles(dt);
    }
    renderer.render(scene, camera);
    if (labelsDirty) {
      placeTags();
      labelsDirty = false;
    }
    if ((anim || settle-- > 0) && !raf) raf = requestAnimationFrame(loop);
  }
  layout();
  frame();
  resize();
  if (/[?&]debug\b/.test(location.search)) window.__aivc = { camera, controls, scene, L7, L8 };
  root.classList.add("av-ready");
  return {
    set onSection(f) {
      onSection = f;
    },
    set onPosts(f) {
      onPosts = f;
    },
  };
}

// ------------------------------------------------------------------ 2D section and plan drawing
function sectionDrawing(el, api) {
  el.innerHTML =
    '<div class="av-fig"><canvas role="img" aria-label="Section through the vapour chamber, dies and stepped base"></canvas></div>' +
    '<div class="av-fig av-plan"><canvas role="img" aria-label="Plan view of the wick zones, thickness, pillars and feeding posts"></canvas></div>';
  const [cs, cp] = el.querySelectorAll("canvas");
  let ySec = 0, posts = "all";
  function drawSection() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = cs.clientWidth, H = Math.round(Math.min(340, Math.max(220, W * 0.34)));
    cs.style.height = H + "px";
    cs.width = W * dpr;
    cs.height = H * dpr;
    const g = cs.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const ink = css("--text", "#222"), mut = css("--gray", "#888");
    // vertical exaggeration 4x so the 0.5 mm step and the wick read clearly
    const pad = 16;
    const sx = (W - 2 * pad) / DATA.L_vc;
    const top = DATA.t_base + DATA.h_cav + DATA.t_lid + DATA.step + 0.1; // mm above the SoC top
    const bot = -0.8;
    const sy = (H - 30) / (top - bot), ex = Math.round(sy / sx);
    const X = (xm) => pad + (xm + DATA.L_vc / 2) * sx;
    const Y = (zm) => 22 + (top - zm) * sy; // zm: height above the SoC top (mm)
    const zBase = DATA.step + 0.05; // VC underside over HBM (TIM 0.05)
    const fill = (c, x0, x1, z0, z1) => {
      g.fillStyle = c;
      g.fillRect(X(x0), Y(z1), X(x1) - X(x0), Y(z0) - Y(z1));
    };
    const cu = "#b8876a";
    // dies
    for (const d of DATA.dies) {
      if (Math.abs(ySec - d.y) > d.hy) continue;
      const hTop = d.name === "SoC" ? 0 : DATA.step;
      fill(d.name === "SoC" ? "#6d7881" : "#9aa3ab", d.x - d.hx, d.x + d.hx, bot, hTop);
      fill("#8d9499", d.x - d.hx, d.x + d.hx, hTop, hTop + 0.05);
      g.fillStyle = "#fff";
      g.font = "10px ui-monospace, Menlo, monospace";
      g.textAlign = "center";
      g.fillText(d.name === "SoC" ? "SoC" : "HBM", X(d.x), Y((bot + hTop) / 2) + 3);
    }
    // base (stepped)
    const pk = Math.abs(ySec) <= DATA.pocket ? DATA.pocket : -1;
    const L = DATA.L_vc / 2, C = DATA.L_cav / 2;
    for (let xm = -L; xm < L; xm += DATA.dx) {
      const inP = Math.abs(xm + DATA.dx / 2) <= pk;
      const z0 = zBase - (inP ? DATA.step : 0);
      fill(cu, xm, xm + DATA.dx + 0.02, z0, z0 + DATA.t_base);
    }
    // frame + lid + condenser wick
    const zCav = zBase + DATA.t_base;
    fill(cu, -L, -C, zBase, zCav + DATA.h_cav);
    fill(cu, C, L, zBase, zCav + DATA.h_cav);
    fill(cu, -L, L, zCav + DATA.h_cav, zCav + DATA.h_cav + DATA.t_lid);
    fill(ZCOL[0], -C, C, zCav + DATA.h_cav - DATA.t_cw, zCav + DATA.h_cav);
    // wick along the section line
    const iy = Math.min(N - 1, Math.max(0, Math.floor((ySec + C) / DATA.dx)));
    for (let ix = 0; ix < N; ix++) {
      const xm = -C + ix * DATA.dx, k = ix + N * iy;
      const inP = Math.abs(xm + DATA.dx / 2) <= pk;
      const z0 = zCav - (inP ? DATA.step : 0);
      fill(ZCOL[DQ[k]], xm, xm + DATA.dx + 0.02, z0, z0 + TQ[k] * DATA.tscale);
    }
    // pillars and posts cut by the line
    const cut = (list, dia, col) => {
      for (const [x, y] of list) {
        const dy = Math.abs(y - ySec);
        if (dy >= dia / 2) continue;
        const half = Math.sqrt((dia / 2) ** 2 - dy * dy);
        const c = cellAt(x, y);
        const z0 = zCav - (c.pocket ? DATA.step : 0) + c.t;
        fill(col, x - half, x + half, z0, zCav + DATA.h_cav - DATA.t_cw);
      }
    };
    cut(DATA.pillars, 3, "#c4cdd0");
    if (posts !== "none") cut(DATA["posts_" + posts], 1, "#c4cdd0");
    g.fillStyle = mut;
    g.font = "11px ui-monospace, Menlo, monospace";
    g.textAlign = "left";
    g.fillText(`Section at y = ${ySec.toFixed(0)} mm · vertical scale ×${ex}`, pad, 12);
    g.textAlign = "center";
    g.fillText("vapour space", X(0), Y(zCav + DATA.h_cav * 0.6));
    if (pk > 0) {
      g.strokeStyle = ink;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(X(DATA.pocket), Y(zBase - DATA.step - 0.25));
      g.lineTo(X(DATA.pocket), Y(zBase - 1.3));
      g.stroke();
      g.textAlign = "left";
      g.fillStyle = ink;
      g.fillText("0.5 mm step", X(DATA.pocket) + 4, Y(zBase - 1.15));
    }
  }
  function drawPlan() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = cp.clientWidth, H = W;
    cp.style.height = H + "px";
    cp.width = W * dpr;
    cp.height = H * dpr;
    const g = cp.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const s = (W - 20) / DATA.L_vc, o = 10;
    const X = (xm) => o + (xm + DATA.L_vc / 2) * s, Y = (ym) => o + (DATA.L_vc / 2 - ym) * s;
    g.fillStyle = "#b8876a";
    g.fillRect(X(-DATA.L_vc / 2), Y(DATA.L_vc / 2), DATA.L_vc * s, DATA.L_vc * s);
    const C = DATA.L_cav / 2, cz = ZCOL.map((c) => new THREE.Color(c));
    const img = g.createImageData(N, N);
    for (let iy = 0; iy < N; iy++)
      for (let ix = 0; ix < N; ix++) {
        const k = ix + N * iy, t = TQ[k] * DATA.tscale, c = cz[DQ[k]].clone().lerp(new THREE.Color(DQ[k] ? '#a3b6c0' : '#eef2f3'), 0.55).multiplyScalar(1.1 - 0.5 * Math.min(1, (t - 0.6) / 2.0));
        const p = (ix + N * (N - 1 - iy)) * 4;
        img.data[p] = Math.min(255, c.r * 255);
        img.data[p + 1] = Math.min(255, c.g * 255);
        img.data[p + 2] = Math.min(255, c.b * 255);
        img.data[p + 3] = 255;
      }
    const tmp = document.createElement("canvas");
    tmp.width = tmp.height = N;
    tmp.getContext("2d").putImageData(img, 0, 0);
    g.imageSmoothingEnabled = false;
    g.drawImage(tmp, X(-C), Y(C), DATA.L_cav * s, DATA.L_cav * s);
    g.strokeStyle = "rgba(40,40,40,.65)";
    g.setLineDash([4, 3]);
    for (const d of DATA.dies) g.strokeRect(X(d.x - d.hx), Y(d.y + d.hy), 2 * d.hx * s, 2 * d.hy * s);
    g.setLineDash([]);
    g.strokeStyle = "#7a5a46";
    g.lineWidth = 1.5;
    g.strokeRect(X(-DATA.pocket), Y(DATA.pocket), 2 * DATA.pocket * s, 2 * DATA.pocket * s);
    g.lineWidth = 1;
    g.fillStyle = "#f2f2ee";
    g.strokeStyle = "#555";
    for (const [x, y] of DATA.pillars) {
      g.beginPath();
      g.arc(X(x), Y(y), 1.5 * s, 0, 7);
      g.fill();
      g.stroke();
    }
    if (posts !== "none")
      for (const [x, y] of DATA["posts_" + posts]) {
        g.beginPath();
        g.arc(X(x), Y(y), Math.max(1.2, 0.5 * s), 0, 7);
        g.fill();
      }
    g.strokeStyle = "#d0583f";
    g.setLineDash([6, 4]);
    g.beginPath();
    g.moveTo(X(-C), Y(ySec));
    g.lineTo(X(C), Y(ySec));
    g.stroke();
    g.setLineDash([]);
  }
  function draw() {
    drawSection();
    drawPlan();
  }
  api.onSection = (y) => {
    ySec = y;
    draw();
  };
  api.onPosts = (p) => {
    posts = p;
    draw();
  };
  let w0 = 0;
  new ResizeObserver(() => {
    if (el.clientWidth !== w0) {
      w0 = el.clientWidth;
      draw();
    }
  }).observe(el);
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-dark"] });
}

const root = document.getElementById("aivc-3d");
const api = root ? mount(root) : {};
const sec = document.getElementById("aivc-section");
if (sec) sectionDrawing(sec, api);
