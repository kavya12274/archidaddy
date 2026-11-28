// ArchiDaddy: your AI architect. Design a Toronto home project in 3D. The rules are drawn as a glowing "legal envelope",
// and every change (slider, voice or AI) goes to /api/design, which sizes the design to fit the lot
// and runs the real rules engine. The AI never decides what's legal.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { makeBuilding, makeTree, makeHedge, makeYard } from "/web/architecture.js";
import { initExplore } from "/web/explore.js";
import { blueprintSVG } from "/web/blueprint.js";
import { estimate, costCard } from "/web/costs.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
const fmt = (n, d = 1) => (n === null || n === undefined) ? "–" : (+n).toFixed(d).replace(/\.0+$/, "");
const COLORS = {house: 0xf1e9d6, addition: 0x9bb89a, suite: 0xd9b98a};   // ivory stone, sage, sand
const NAMES = {house: "Main house", addition: "Rear addition", suite: "Garden suite"};
const SLIDERS = {
  house: [["depth", "Depth", 6, 26, .5, "m"], ["storeys", "Storeys", 1, 3, 1, ""], ["height", "Height", 4, 13, .1, "m"], ["front", "From the street", 3, 12, .1, "m"], ["side", "From the sides", .5, 3, .1, "m"]],
  addition: [["depth", "Depth", 1, 14, .25, "m"], ["storeys", "Storeys", 1, 2, 1, ""], ["height", "Height", 3, 10, .1, "m"]],
  suite: [["width", "Width", 3, 14, .25, "m"], ["depth", "Depth", 3, 14, .25, "m"], ["storeys", "Storeys", 1, 2, 1, ""], ["height", "Height", 3, 8, .1, "m"]],
};

const GHOST = 0xE4572E;
const state = {empty: false, imagined: null, showImagined: false, reality: null, showReality: false, design: {lot: {}, house: {front: 6, side: 1.2, depth: 12, storeys: 2, height: 9}, addition: null, suite: null},
               result: null, selected: "house", lastChanges: [], pulse: 0};
try { const saved = JSON.parse(localStorage.getItem("archidaddyDesign") || "null"); if (saved && saved.house) state.design = saved; } catch (e) {}

// ---------------------------------------------------------------- 3D setup
const host = $("#scene");
const renderer = new THREE.WebGLRenderer({antialias: true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
host.appendChild(renderer.domElement);
const labels = new CSS2DRenderer();
labels.setSize(innerWidth, innerHeight);
Object.assign(labels.domElement.style, {position: "fixed", inset: "0", pointerEvents: "none"});
host.appendChild(labels.domElement);

const scene = new THREE.Scene();
// sky: a soft gradient from blue overhead to a warm, hazy horizon
{
  const c = document.createElement("canvas"); c.width = 4; c.height = 512;
  const g = c.getContext("2d"), grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, "#9fc3dc"); grd.addColorStop(.55, "#d9e6ea"); grd.addColorStop(1, "#f3ecdc");
  g.fillStyle = grd; g.fillRect(0, 0, 4, 512);
  const sky = new THREE.CanvasTexture(c); sky.colorSpace = THREE.SRGBColorSpace;
  scene.background = sky;
}
scene.fog = new THREE.Fog(0xe8ece4, 90, 230);
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 600);
camera.position.set(60, 70, 90);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.47; controls.minDistance = 12; controls.maxDistance = 140;
controls.target.set(0, 2, 0); window.ARCHI_VIEW = {camera, controls};                 // for demos and testing

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
// soft contact shadows where walls meet the ground and roofs meet walls (like an architectural render)
let ao = null;
try {
  ao = new GTAOPass(scene, camera, innerWidth, innerHeight);
  ao.updateGtaoMaterial({radius: 1.2, distanceExponent: 1.5, thickness: 1.0, scale: 1.0, samples: 12});
  ao.blendIntensity = 0.85;
  composer.addPass(ao);
} catch (e) { ao = null; }                        // older graphics: skip it, everything else still works
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.12, 0.4, 0.95);
composer.addPass(bloom);
composer.addPass(new OutputPass());

scene.add(new THREE.HemisphereLight(0xfffaf0, 0x8f7f5c, 0.75));
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;   // reflections on glass
scene.environmentIntensity = 0.55;
// real outdoor sky light (a photographed sky, CC0 from Poly Haven): natural reflections and light; skipped if offline
new RGBELoader().load("https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloofendal_48d_partly_cloudy_puresky_1k.hdr", (hdr) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.75;
}, undefined, () => {});
// when the real materials arrive, redraw with them (and rebuild the neighbourhood)
addEventListener("archidaddy-textures", () => { hoodKey = ""; draw(); });
const sun = new THREE.DirectionalLight(0xfff3dd, 2.9);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.radius = 3; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, {left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200});
scene.add(sun, sun.target);

// ground, street and neighbours (context)
function texture(draw, size, repeat) {
  const c = document.createElement("canvas"); c.width = c.height = size; draw(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const grassTex = texture((g, n) => {                       // mown grass with natural colour variation
  g.fillStyle = "#7f9f68"; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 26000; i++) { const v = Math.random(); g.fillStyle = v < .5 ? "rgba(96,128,78,.45)" : v < .85 ? "rgba(150,176,112,.35)" : "rgba(196,190,130,.25)"; g.fillRect(Math.random() * n, Math.random() * n, 2, 3); }
}, 256, 80);
const asphaltTex = texture((g, n) => {
  g.fillStyle = "#5d6062"; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 20000; i++) { const v = 70 + Math.random() * 50; g.fillStyle = `rgba(${v},${v},${v + 4},.5)`; g.fillRect(Math.random() * n, Math.random() * n, 2, 2); }
}, 256, 1);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({map: grassTex, roughness: 1}));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const grid = new THREE.GridHelper(400, 200, 0xcdb98e, 0xd8c7a1); grid.position.y = 0.01; grid.visible = false; scene.add(grid);
const world = new THREE.Group(); scene.add(world);
const hood = new THREE.Group(); scene.add(hood); let hoodKey = "";

function mat(color, opts = {}) { return new THREE.MeshStandardMaterial({color, roughness: .55, metalness: .1, ...opts}); }
function edgeLines(geo, color, opacity = 1) {
  return new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({color, transparent: opacity < 1, opacity}));
}
function label(text, cls = "") { const d = document.createElement("div"); d.className = "lbl " + cls; d.textContent = text; return new CSS2DObject(d); }
function clear(g) { while (g.children.length) { const c = g.children.pop(); c.traverse(o => { if (o.element) o.element.remove(); o.geometry?.dispose?.(); }); } }

// lot coords (x across, y back from street) -> three (X right, Z toward the street)
let FR = 12, DP = 36;
const X = (x) => x - FR / 2, Z = (y) => DP / 2 - y;

function box(x0, x1, y0, y1, h, color, opts = {}) {
  const w = x1 - x0, d = y1 - y0;
  const geo = new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, opts.material || mat(color, opts));
  m.position.set(X(x0) + w / 2, h / 2, Z(y0) - d / 2);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function shownBoxes() {                    // boxes in mid-animation (grow/shrink smoothly to the new legal size)
  const r = state.result, a = state.anim;
  if (!a) return r.boxes;
  const e = 1 - Math.pow(1 - Math.min(1, a.t), 3);
  return r.boxes.map(b => {
    const f = a.from.find(x => x.part === b.part);
    if (!f) return {...b, h: b.h * e};
    const L = (k) => f[k] + (b[k] - f[k]) * e;
    return {...b, x0: L("x0"), x1: L("x1"), y0: L("y0"), y1: L("y1"), h: L("h")};
  });
}
function draw() {
  const r = state.result;
  clear(world);
  if (!r || !r.envelope || r.envelope.stop) return;
  const env = r.envelope;
  FR = env.lot.frontage; DP = env.lot.depth;
  if (hoodKey !== `${FR}x${DP}`) {                       // the street and neighbourhood: built once per lot size
    hoodKey = `${FR}x${DP}`; clear(hood);
  // street with curbs and sidewalks
  const sz = DP / 2 + 8.5;
  const asphalt = asphaltTex.clone(); asphalt.needsUpdate = true; asphalt.repeat.set(30, 1.5);
  const street = new THREE.Mesh(new THREE.PlaneGeometry(220, 9), new THREE.MeshStandardMaterial({map: asphalt, roughness: .95}));
  street.rotation.x = -Math.PI / 2; street.position.set(0, .02, sz); street.receiveShadow = true; hood.add(street);
  for (let i = -9; i <= 9; i++) { const dash = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .16), new THREE.MeshBasicMaterial({color: 0xe8d77a})); dash.rotation.x = -Math.PI / 2; dash.position.set(i * 6, .03, sz); hood.add(dash); }
  for (const side of [-1, 1]) {
    const walk = new THREE.Mesh(new THREE.BoxGeometry(220, .14, 1.8), mat(0xd6d1c6, {roughness: .9}));
    walk.position.set(0, .07, sz + side * 5.4); walk.receiveShadow = true; hood.add(walk);
    const curb = new THREE.Mesh(new THREE.BoxGeometry(220, .18, .2), mat(0xbab4a8)); curb.position.set(0, .09, sz + side * 4.5); hood.add(curb);
  }
  // the neighbourhood: real detailed houses next door and across the street (fixed looks, so it doesn't flicker)
  const NB = [{roof: "gable", cladding: "brick", windows: "classic"}, {roof: "gable", wall_color: "#e8e1d2", windows: "classic", trim_color: "#f4f1ea"},
              {roof: "flat", cladding: "white", windows: "large"}, {roof: "gable", cladding: "cedar", windows: "large"},
              {roof: "gable", wall_color: "#9cae94", windows: "classic", trim_color: "#f4f1ea"}, {roof: "shed", cladding: "charcoal", windows: "ribbon"}];
  const nbW = Math.max(6, FR - 2.6), nb = (x0, y0, depth, h, st, k, flip) => {
    const b = {part: "house", x0, x1: x0 + nbW, y0, y1: y0 + depth, h, storeys: st};
    const g = makeBuilding("house", b, X, Z, {style: NB[k % NB.length]});
    if (flip) { g.rotation.y = Math.PI; }
    hood.add(g);
  };
  nb(-FR + 1.3, 6.5, 12, 9, 2, 0); nb(FR + 1.3, 5.5, 13, 9.5, 2, 1);
  nb(-2 * FR + 1.3, 6, 11, 8.5, 2, 2); nb(2 * FR + 1.3, 6.5, 12, 9, 2, 3);
  for (const [i, k] of [[-1, 4], [0, 5], [1, 0]]) {         // across the street, facing this way
    const b = {part: "house", x0: i * FR + 1.3, x1: i * FR + 1.3 + nbW, y0: -30, y1: -18, h: 9, storeys: 2};
    const g = makeBuilding("house", b, X, Z, {style: NB[k]}); g.rotation.y = Math.PI;
    g.position.set(X(b.x0) + nbW / 2, 0, Z(-24)); hood.add(g);
  }
  for (let i = -3; i <= 3; i++) hood.add(makeTree(i * 9 + 3, sz + 6.6, .9 + (i % 2) * .15, i + 3));   // street trees
  }
  // the lot (glowing outline) and grass
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(FR, DP), mat(0x7fa274, {roughness: 1}));
  lawn.rotation.x = -Math.PI / 2; lawn.position.y = .04; lawn.receiveShadow = true; world.add(lawn);
  const pts = [[0, 0], [FR, 0], [FR, DP], [0, DP], [0, 0]].map(([x, y]) => new THREE.Vector3(X(x), .08, Z(y)));
  world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({color: 0x2F5D46})));


  // the legal envelope: where the main house is allowed to be (glowing, see-through)
  const m = env.main;
  const hit = state.pulse > 0;
  const envColor = hit ? 0xD9A441 : 0x2F5D46;
  const shell = box(m.x0, m.x1, m.y0, m.y1, m.h, envColor, {material: new THREE.MeshBasicMaterial({color: envColor, transparent: true, opacity: hit ? .1 : .035, depthWrite: false})});
  shell.castShadow = false; shell.receiveShadow = false; world.add(shell);
  const se = edgeLines(shell.geometry, envColor, .95); se.position.copy(shell.position); world.add(se);
  const fp = new THREE.Mesh(new THREE.PlaneGeometry(m.x1 - m.x0, m.y1 - m.y0), new THREE.MeshBasicMaterial({color: 0x2d6a47, transparent: true, opacity: .08}));
  fp.rotation.x = -Math.PI / 2; fp.position.set(X(m.x0) + (m.x1 - m.x0) / 2, .06, Z(m.y0) - (m.y1 - m.y0) / 2); world.add(fp);
  const rr = m.rules;
  const lh = label(`max height ${fmt(m.h)} m`, "dim"); lh.position.set(X(m.x1), m.h + .4, Z(m.y0)); world.add(lh);
  const backRule = m.why_back === "depth" && rr.depth ? rr.depth : rr.rear;




  // garden suite zone (only shown when there's a suite)
  if (r.design.suite) {
    const s = env.suite, hs = r.design.suite.storeys >= 2 ? s.h2 : s.h1;
    const zone = box(s.x0, s.x1, (r.boxes.find(b => b.part === "suite")?.y0 ?? s.y1 - 6), s.y1, hs, 0xb8995f,
                     {material: new THREE.MeshBasicMaterial({color: 0xb8995f, transparent: true, opacity: .08, depthWrite: false})});
    zone.castShadow = false; world.add(zone);
    const ze = edgeLines(zone.geometry, 0x9a7a3c, .8); ze.position.copy(zone.position); world.add(ze);
  }

  // the design itself
  const failing = new Set(r.results.filter(x => x.status === "FAIL").map(x => x.part));
  const imag = state.showImagined && state.imagined && state.imagined.boxes;
  if (state.empty) {                                       // an empty lot: just the land and where you can build
    const t = label("EMPTY LOT · the outlined box is where you can build", "dim"); t.position.set(0, 1.2, 0); world.add(t);
    world.add(makeTree(X(1.2), Z(-1.5), 1.1, 0), makeTree(X(FR - 1.2), Z(-1.5), .95, 1), makeTree(X(1.6), Z(DP - 3), .9, 2), makeTree(X(FR - 2), Z(DP - 5), .8, 3));
    return;
  }
  for (const b of (imag ? state.imagined.boxes : shownBoxes())) {
    const bad = !imag && (b.part === "suite" ? failing.has("Garden suite") : failing.has("Main house"));
    world.add(makeBuilding(b.part, b, X, Z, {bad, selected: state.selected === b.part, style: r.design.style || {}}));
    const tag = label(`${NAMES[b.part]} · ${fmt(b.x1 - b.x0)}×${fmt(b.y1 - b.y0)} m · ${fmt(b.h)} m`, bad ? "hit" : "");
    tag.position.set(X(b.x0) + (b.x1 - b.x0) / 2, b.h + 1.6, Z(b.y0) - (b.y1 - b.y0) / 2); world.add(tag);
  }
  // landscaping: street trees, back-yard trees and a hedge along the side lines
  if (!state.anim) {
    const back = Math.max(...r.boxes.map(b => b.y1)), suiteB = r.boxes.find(b => b.part === "suite");
    world.add(makeTree(X(1.2), Z(-1.5), 1.1, 0), makeTree(X(FR - 1.2), Z(-1.5), 0.95, 1));
    const yardBusy = ((r.design.style || {}).features || []).some(f => ["pool", "hot_tub", "patio", "pergola", "fire_pit", "vegetable_garden", "playground", "trees"].includes(f));
    if (!yardBusy && (!suiteB || suiteB.x0 > 2.2)) world.add(makeTree(X(1.4), Z(Math.min(DP - 2, back + (DP - back) * .55)), .9, 2));
    if (!yardBusy && DP - back > 9) world.add(makeTree(X(FR - 1.6), Z(back + 3.5), .75, 3));
    const feats = (r.design.style || {}).features || [];
    if (!feats.includes("fence")) world.add(makeHedge(X(.3), Z(back + .5), X(.3), Z(DP - .4)), makeHedge(X(FR - .3), Z(back + .5), X(FR - .3), Z(DP - .4)));
    const yard = makeYard(feats, imag ? state.imagined.boxes : r.boxes, FR, DP, X, Z);   // pool, garden, patio... placed by code where they fit
    world.add(yard.group);
    const was = (state.yardSkipped || []).join();
    state.yardSkipped = yard.skipped;
    if (was !== yard.skipped.join()) parts();
  }
  // Reality Check: the unchecked AI's proposal as a dashed orange-red ghost, solid where it pokes outside
  const rc = state.reality;
  if (state.showReality && rc && rc.unchecked) {
    const u = rc.unchecked, e = rc.envelope, grp = new THREE.Group();
    const geo = new THREE.BoxGeometry(u.x1 - u.x0, u.h, u.y1 - u.y0);
    const pos = new THREE.Vector3(X(u.x0) + (u.x1 - u.x0) / 2, u.h / 2, Z(u.y0) - (u.y1 - u.y0) / 2);
    const body = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({color: GHOST, transparent: true, opacity: .15, depthWrite: false}));
    body.position.copy(pos); grp.add(body);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineDashedMaterial({color: GHOST, dashSize: .6, gapSize: .4}));
    edges.computeLineDistances(); edges.position.copy(pos); grp.add(edges);
    const solid = new THREE.MeshStandardMaterial({color: GHOST, transparent: true, opacity: .7, depthWrite: false});
    const slab = (x0, x1, h0, h1, y0, y1) => {            // lot coords: x across, y back from street
      if (x1 - x0 < .05 || h1 - h0 < .05 || y1 - y0 < .05) return;
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, h1 - h0, y1 - y0), solid);
      m.position.set(X(x0) + (x1 - x0) / 2, (h0 + h1) / 2, Z(y0) - (y1 - y0) / 2); grp.add(m);
    };
    slab(u.x0, Math.min(u.x1, e.x0), 0, u.h, u.y0, u.y1);        // left
    slab(Math.max(u.x0, e.x1), u.x1, 0, u.h, u.y0, u.y1);        // right
    slab(u.x0, u.x1, 0, u.h, u.y0, Math.min(u.y1, e.y0));        // toward the house / street
    slab(u.x0, u.x1, 0, u.h, Math.max(u.y0, e.y1), u.y1);        // past the back
    slab(u.x0, u.x1, e.h, u.h, u.y0, u.y1);                      // too tall
    world.add(grp);
    const t = label(`✗ Unchecked AI · ${u.area_m2} m²`, "ghost"); t.position.set(pos.x, u.h + 1.2, pos.z); world.add(t);
  }
  // where the law pushed back: a bright tag on the limit
  for (const c of (state.showImagined ? [] : state.lastChanges.slice(0, 3))) {
    const b = r.boxes.find(x => x.part === c.part) || r.boxes[0];
    const t = label(`↺ ${c.what} ${fmt(c.asked)} → ${fmt(c.allowed)} m${c.why ? " · " + c.why : ""}`, "hit");
    t.position.set(X(b.x1) + 1.5, Math.max(2, b.h * .6), Z(b.y1)); world.add(t);
  }
}

// ---------------------------------------------------------------- the sun (Toronto, June 21)
function setSun(hour) {
  const lat = 43.65 * Math.PI / 180, dec = 23.44 * Math.PI / 180, H = (hour - 13.3) * 15 * Math.PI / 180;   // ~1:20 pm solar noon in EDT
  const el = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H));
  let az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat));   // from south, + = west
  const r = 90;
  // the street side (+Z) faces south
  sun.position.set(-Math.sin(az) * Math.cos(el) * r, Math.max(2, Math.sin(el) * r), Math.cos(az) * Math.cos(el) * r);   // east = +X, west = -X
  sun.intensity = el > 0 ? 0.9 + 2.4 * Math.sin(el) : 0.2;
  const hh = Math.floor(hour), mm = Math.round((hour - hh) * 60);
  $("#sunt").textContent = `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, "0")} ${hh < 12 ? "am" : "pm"}`;
}
$("#sunh").addEventListener("input", e => setSun(+e.target.value));
setSun(15);

// ---------------------------------------------------------------- talking to the rules
let timer = null, inflight = 0;
const CLIENT = "web-" + Math.random().toString(36).slice(2, 9);
let seenVersion = 0, lastVos = null, lastReality = null, lastView = null;
async function api(path, body) {
  if (body && typeof body === "object") body = {...body, client: CLIENT};
  const r = await fetch(path, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)});
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j;
}
function schedule(ms = 120) { clearTimeout(timer); timer = setTimeout(runCheck, ms); }
async function runCheck() {
  const id = ++inflight;
  try {
    const r = await api("/api/design", {design: state.design});
    if (id !== inflight) return;
    take(r);
  } catch (e) { $("#verdict").textContent = "Couldn't reach the design engine: " + e.message; }
}
function take(r) {
  if (r.reality !== undefined) state.reality = r.reality;     // only AI designs carry a Reality Check
  if (r.imagined !== undefined) {                          // an AI design: show it exactly as asked first, if anything had to change
    state.imagined = r.imagined; state.showImagined = !!r.imagined && (r.changes || []).length > 0;
  } else state.showImagined = false;                       // sliders / auto-fit work on the fitted design
  if (state.result?.boxes && r.boxes) state.anim = {from: state.result.boxes, t: 0};
  state.result = r;
  state.lastChanges = r.changes || [];
  if (state.lastChanges.length) state.pulse = 1.4;
  if (r.design) { state.design = r.design; try { localStorage.setItem("archidaddyDesign", JSON.stringify(state.design)); } catch (e) {} }
  draw(); panel(); parts(); realityPanel(); imagBanner();
  if (document.body.classList.contains("blueprint")) drawBlueprint();
}

function panel() {
  const r = state.result;
  if (!r) return;
  if (r.stop) { $("#verdict").textContent = r.stop; $("#tiles").innerHTML = ""; $("#list").innerHTML = ""; return; }
  if (state.empty) {
    const m = r.envelope?.main, lot = r.envelope?.lot;
    $("#verdict").innerHTML = `<span style="color:#2F5D46">Empty lot: ready for a new home</span>`;
    $("#stats").innerHTML = lot && m ? [["Lot", `${fmt(lot.frontage)} × ${fmt(lot.depth)} m`], ["Lot area", `${fmt(lot.area, 0)} m²`],
      ["Buildable width", `${fmt(m.x1 - m.x0)} m`], ["Buildable depth", `${fmt(m.y1 - m.y0)} m`], ["Max height", `${fmt(m.h)} m`], ["Max storeys", m.storeys]]
      .map(([k, v]) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`).join("") : "";
    $("#costs").innerHTML = ""; $("#solve").style.display = "none"; $("#imag").style.display = "none"; $("#rc-btn").style.display = "none";
    $("#list").innerHTML = `<div class="push" style="border-color:#2F5D46;background:#e5f0e4"><b style="color:#2F5D46">Start from scratch:</b> describe your new home, for example <i>“design a modern two-storey house with a flat roof, go”</i>, or press <b>+ Design a house</b>.</div>`;
    return;
  }
  $("#rc-btn").style.display = "";
  const c = r.counts || {};
  const fails = c.FAIL || 0;
  $("#verdict").innerHTML = fails ? `<span style="color:#b5483a">${fails} thing${fails > 1 ? "s" : ""} to adjust</span>`
    : `<span style="color:#2d7a4f">Ready: everything fits your lot</span>`;
  $("#tiles").innerHTML = [["FAIL", "to fix"], ["NEED MORE INFO", "need info"], ["FLAG", "follow up"], ["PASS", "followed"]]
    .map(([k, w]) => `<div class="tile ${k.split(" ")[0]}"><b>${c[k] || 0}</b><span>${w}</span></div>`).join("");
  const s = r.stats || {};
  $("#stats").innerHTML = [["Floor area", `${fmt(s.gfa, 0)} m²`], ["Lot coverage", `${fmt(s.coverage)}%`], ["FSI", fmt(s.fsi, 2)],
    ["Back yard", `${fmt(s.rear_yard)} m`], ["Footprint", `${fmt(s.footprint, 0)} m²`], ["Storeys", Math.max(...(r.boxes || [{storeys: 0}]).map(b => b.storeys))]]
    .map(([k, v]) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`).join("");
  $("#costs").innerHTML = costCard(estimate(r, state.lotPrice));      // materials, build cost and sale value (code-calculated)
  $("#solve").style.display = fails ? "block" : "none";
  const solved = (r.solved || []).map(st => `<div class="push" style="border-color:#2d7a4f;background:#e5f0e4"><b style="color:#2d7a4f">Auto-fit:</b>
      ${esc(NAMES[st.part])} ${esc(st.change)}</div>`).join("");
  const push = solved + state.lastChanges.map(ch => `<div class="push"><b>Adjusted to fit:</b> ${esc(NAMES[ch.part] || ch.part)} ${esc(ch.what)}
      ${ch.what === "removed" ? "" : `${fmt(ch.asked)} → <b>${fmt(ch.allowed)} m</b>`}<br><span class="mono" style="font-size:11px;color:#6b705f">${esc(ch.why)}</span></div>`).join("");
  // Only design-language messages reach the screen (no legal / code wording, no rule codes)
  const BANNED = /\b(legal|illegal|by-?laws?|zoning|zoned|permits?|permitted|committee|variance|province|ontario|authority|ESA|exempt)\b|\b[A-Z]{1,3}-\d{2}\b/i;
  const clean = (list, bad) => list.flatMap(x => !BANNED.test(x.message) ? [x]
    : bad ? [{...x, message: `${x.part === "Garden suite" ? "The garden suite" : "The main house"} doesn't fit your lot yet. Try ✦ Auto-fit.`}] : []);
  const rows = (list) => list.map(x => `<div class="r"><span class="chip ${x.status.split(" ")[0]}">${x.status === "NEED MORE INFO" ? "INFO" : x.status}</span>
      <div>${esc(x.message)}<small>${esc(x.part)}</small></div></div>`).join("");
  const res = r.results || [];
  const bad = clean(res.filter(x => x.status === "FAIL"), true), need = [], pass = clean(res.filter(x => x.status === "PASS"), false);
  $("#list").innerHTML = push + (bad.length ? `<div class="sect">To adjust</div>${rows(bad)}` : "")
    + `<div class="sect">Fits (${pass.length})</div>${rows(pass)}`;
}

const FEATURE_NAMES = {solar_panels: "Solar panels", roof_deck: "Roof terrace", green_roof: "Green roof", skylights: "Skylights", front_balcony: "Balcony",
  flower_garden: "Flower garden", vegetable_garden: "Vegetable garden", pool: "Pool", hot_tub: "Hot tub", pergola: "Pergola", patio: "Patio", fence: "Fence",
  trees: "Trees", fire_pit: "Fire pit", playground: "Swing set"};
function parts() {
  if (state.empty) {
    $("#partlist").innerHTML = `<div class="part sel"><div class="top"><span class="swatch" style="background:#86a873"></span><b>Empty lot</b></div>
      <p class="note" style="margin:6px 0 0">No building yet. Talk or type to design one, or start with a house.</p></div>`;
    $("#add-addition").style.display = "none"; $("#add-suite").style.display = "none"; $("#add-house").style.display = ""; $("#empty-lot").style.display = "none";
    return;
  }
  $("#add-house").style.display = "none"; $("#empty-lot").style.display = "";
  const d = state.design, cut = new Set(state.lastChanges.map(c => c.part + "." + c.what.split(" ")[0]));
  const html = ["house", "addition", "suite"].filter(p => d[p]).map(p => `
    <div class="part ${state.selected === p ? "sel" : ""}" data-part="${p}">
      <div class="top"><span class="swatch" style="background:#${COLORS[p].toString(16).padStart(6, "0")}"></span><b>${NAMES[p]}</b>
        ${p !== "house" ? `<button class="x" data-remove="${p}" title="Remove">×</button>` : ""}</div>
      ${SLIDERS[p].map(([k, lab, mn, mx, st, u]) => `<div class="slider"><div class="lab"><span>${lab}</span>
        <span class="v ${cut.has(p + "." + k) ? "cut" : ""}">${fmt(d[p][k], st < 1 ? 2 : 0)}${u ? " " + u : ""}</span></div>
        <input type="range" min="${mn}" max="${mx}" step="${st}" value="${d[p][k] ?? mn}" data-k="${k}" data-p="${p}"></div>`).join("")}
    </div>`).join("");
  const feats = (d.style || {}).features || [], skip = new Set(state.yardSkipped || []);
  const fhtml = feats.length ? `<div class="part"><div class="top"><span class="swatch" style="background:#86a873"></span><b>Features</b></div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">${feats.map(f => `<span class="chip ${skip.has(f) ? "FAIL" : "PASS"}" style="display:inline-flex;gap:6px;align-items:center">${esc(FEATURE_NAMES[f] || f)}${skip.has(f) ? " · no room" : ""}
        <button class="x" data-feature="${f}" title="Remove" style="position:static;width:auto;height:auto;padding:0 2px">×</button></span>`).join("")}</div></div>` : "";
  $("#partlist").innerHTML = html + fhtml;
  $("#add-addition").style.display = d.addition ? "none" : "";
  $("#add-suite").style.display = d.suite ? "none" : "";
}
$("#partlist").addEventListener("click", e => {
  const fx = e.target.closest("[data-feature]");
  if (fx) { const st = state.design.style || {}; st.features = (st.features || []).filter(f => f !== fx.dataset.feature); state.design.style = st; schedule(0); return; }
  const rm = e.target.closest("[data-remove]");
  if (rm) { state.design[rm.dataset.remove] = null; state.selected = "house"; schedule(0); return; }
  const p = e.target.closest(".part");
  if (p && !e.target.matches("input")) { state.selected = p.dataset.part; parts(); draw(); }
});
$("#partlist").addEventListener("input", e => {
  if (!e.target.matches("input[type=range]")) return;
  const {p, k} = e.target.dataset, v = +e.target.value;
  state.design[p][k] = v;
  e.target.parentElement.querySelector(".v").textContent = fmt(v, +e.target.step < 1 ? 2 : 0) + (k === "storeys" ? "" : " m");
  schedule(90);
});
$("#add-house").onclick = () => { setEmpty(false); state.selected = "house"; schedule(0); };
$("#empty-lot").onclick = () => setEmpty(true);
$("#add-addition").onclick = () => { state.design.addition = {depth: 4, storeys: 1, height: 3.6}; state.selected = "addition"; schedule(0); };
$("#add-suite").onclick = () => { state.design.suite = {width: 6, depth: 6, storeys: 2, height: 6}; state.selected = "suite"; schedule(0); };

// lot size + address
function lotUI() {
  const lot = {...(state.result?.design?.lot || state.design.lot)};
  $("#fr").value = lot.lot_frontage ?? 12; $("#dp").value = lot.lot_depth ?? 36;
  const tags = [lot.zone_label || lot.zone, lot.ht && lot.ht !== "none" ? `HT ${lot.ht} m` : null, lot.st && lot.st !== "none" ? `ST ${lot.st}` : null,
                lot.in_hcd ? "Heritage district" : null, lot.trca ? "TRCA area" : null].filter(Boolean);
  $("#lotline").innerHTML = tags.map((t, i) => `<span class="tag ${i > 2 ? "warn" : ""}">${esc(t)}</span>`).join("");
}
for (const id of ["fr", "dp"]) $("#" + id).addEventListener("change", () => {
  const fr = +$("#fr").value, dp = +$("#dp").value;
  state.design.lot = {...state.design.lot, lot_frontage: fr, lot_depth: dp, lot_area: Math.round(fr * dp * 10) / 10};
  schedule(0);
});
$("#lookup").onclick = async () => {
  const address = $("#address").value.trim();
  if (!address) return;
  $("#lookup").textContent = "…";
  try {
    const r = await api("/api/lookup", {address});
    state.design.lot = {...state.design.lot, ...(r.values || {})};
    reply(`<div class="who">YOUR LOT</div>${esc(r.summary || "")}<br><span class="note">${(r.messages || []).map(esc).join(" · ")}</span>`);
    await runCheck(); lotUI(); flyTo();
  } catch (e) { reply(esc(e.message)); }
  $("#lookup").textContent = "Look up";
};

// ---------------------------------------------------------------- voice + AI
// ArchiDaddy talks back (the browser's built-in voice)
let voiceAudio = null;
async function speak(text) {                              // ElevenLabs American male voice, with the browser voice as backup
  if (!text) return;
  try { speechSynthesis.cancel(); } catch (e) {}
  if (voiceAudio) { voiceAudio.pause(); voiceAudio = null; }
  try {
    const r = await fetch("/api/tts", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({text: String(text).slice(0, 400)})});
    if (r.ok) {
      const url = URL.createObjectURL(await r.blob());
      const a = new Audio(url); voiceAudio = a;
      a.onended = () => URL.revokeObjectURL(url);
      await a.play(); return;
    }
  } catch (e) {}
  browserSpeak(text);
}
function browserSpeak(text) {
  try {
    if (!window.speechSynthesis || !text) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text).replace(/\s+/g, " ").slice(0, 400));
    const vs = speechSynthesis.getVoices();                 // a normal male voice
    const v = ["Reed (English (United States))", "Reed (English (US))", "Aaron", "Evan (Enhanced)", "Tom (Enhanced)", "Google US English", "Daniel"]
                .map(n => vs.find(x => x.name === n)).find(Boolean)
           || vs.find(x => /^en/.test(x.lang) && /reed|aaron|evan|tom|daniel|male/i.test(x.name))
           || vs.find(x => /^en/.test(x.lang));
    if (v) u.voice = v;
    u.rate = 1.15; u.pitch = 1;
    speechSynthesis.speak(u);
  } catch (e) {}
}
function reply(html) { const el = $("#reply"); el.innerHTML = html; el.style.display = "block"; clearTimeout(el._t); el._t = setTimeout(() => el.style.display = "none", 14000); }
function setEmpty(on) {
  state.empty = on;
  if (on) { state.design.addition = null; state.design.suite = null; state.showImagined = false; }
  try { localStorage.setItem("archidaddyEmpty", on ? "1" : ""); } catch (e) {}
  parts(); panel(); draw(); realityPanel();
}
async function design(said) {
  said = (said || "").trim();
  if (!said) return;
  if (/\b(empty|clear|blank|vacant)\b.*\b(lot|plot|land|site)\b|\bstart (from )?scratch\b/i.test(said) && !/\b(design|build|add)\b/i.test(said)) {
    $("#say").value = ""; setEmpty(true); reply(`<div class="who">EMPTY LOT</div>Here's the empty lot. Tell me what to build.`); speak("Here's the empty lot. Tell me what to build."); return;
  }
  if (state.empty) { state.empty = false; try { localStorage.setItem("archidaddyEmpty", ""); } catch (e) {} }   // asking for a design fills the empty lot
  const bpm = /\b(blueprint|floor ?plan|site plan|plan view|elevation|orthographic|technical drawing)\b/i.exec(said);
  if (bpm && !/\b(add|make|build|remove|bigger|smaller|storey)\b/i.test(said)) {
    bpView = /front/i.test(said) ? "front" : /side/i.test(said) ? "side" : "plan";
    document.querySelectorAll("[data-bp]").forEach(x => x.classList.toggle("on", x.dataset.bp === bpView));
    setMode("blueprint"); $("#say").value = "";
    reply(`<div class="who">📐 BLUEPRINT</div>Here's the ${bpView === "plan" ? "site plan" : bpView + " elevation"}, drawn to scale from your design.`);
    speak(`Here's the ${bpView === "plan" ? "site plan" : bpView + " elevation"}.`);
    return;
  }
  if (explore.isMapCommand(said)) {                     // "show me lots in Leslieville", "cheapest lot", "design here"
    setMode("explore");
    reply(`<div class="who">EXPLORE TORONTO</div><div class="said">“${esc(said)}”</div>`);
    $("#say").value = "";
    return explore.command(said);
  }
  $("#orb").classList.add("busy");
  reply(`<div class="who">DESIGNING…</div><div class="said">“${esc(said)}”</div>`);
  try {
    const r = await api("/api/ai/design", {said, design: state.design});
    const changes = r.changes || [];
    take(r);
    const cost = r.ai?.cost_usd != null ? ` · this cost $${r.ai.cost_usd.toFixed(4)}` : "";
    reply(`<div class="who">AI DESIGNER${cost}</div><div class="said">“${esc(said)}”</div>${esc(r.reply || "Done.")}
      ${changes.length ? `<div style="margin-top:8px;color:#a8741d">↺ I adjusted ${changes.length} thing${changes.length > 1 ? "s" : ""}: ${changes.map(c => `${esc(NAMES[c.part] || c.part)} ${esc(c.what)} ${c.what === "removed" ? "" : `→ ${fmt(c.allowed)} m`}`).join("; ")}</div>` : ""}
      ${(r.ai_dropped || []).length ? `<div class="note" style="margin-top:6px">Ignored ${(r.ai_dropped || []).length} AI suggestion(s) that weren't in what you said.</div>` : ""}`);
    $("#say").value = "";
    speak((r.reply || "Done.") + (changes.length ? ` I adjusted ${changes.length} thing${changes.length > 1 ? "s" : ""} so it fits your lot.` : ""));
  } catch (e) { reply(`<div class="who">AI DESIGNER</div>${esc(e.message)}`); }
  $("#orb").classList.remove("busy");
}
$("#go").onclick = () => design($("#say").value);
$("#solve").onclick = async () => {
  $("#solve").textContent = "Fitting your design…";
  try {
    const r = await api("/api/autofit", {design: state.design});
    take(r);
    reply(`<div class="who" style="color:#2d7a4f">AUTO-FIT</div>Kept it as big as your lot allows: ${(r.solved || []).map(st => `${esc(NAMES[st.part])} ${esc(st.change)}`).join("; ") || "nothing needed to change"}.`);
  } catch (e) { reply(esc(e.message)); }
  $("#solve").textContent = "✦ Auto-fit my design";
};
$("#say").addEventListener("keydown", e => { if (e.key === "Enter") design($("#say").value); });
// VoiceOS dictation types straight into this box: end with "go" (or "send it") and it sends by itself
let goTimer = null;
$("#say").addEventListener("input", () => {
  clearTimeout(goTimer);
  goTimer = setTimeout(() => {
    const v = $("#say").value.trim();
    const m = /^(.*?)[\s,.!]*\b(go|send it|send|do it)[\s.!]*$/i.exec(v);
    if (m && m[1].trim().length > 2) { $("#say").value = m[1].trim(); design(m[1].trim()); }
  }, 350);
});
// keep the box ready for dictation: focus it whenever you're not typing elsewhere
function focusSay() { const a = document.activeElement; if (!a || a === document.body || a.tagName === "CANVAS") $("#say").focus({preventScroll: true}); }
addEventListener("click", () => setTimeout(focusSay, 50));
setTimeout(focusSay, 2500);

// Voice: one small adapter, so a different speech service (e.g. Voice OS) can plug in without touching the rest.
// A provider is {name, start(onPartial, onFinal, onEnd), stop()}. Set window.ArchiVoice to use another one.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const browserVoice = SR && {
  name: "browser", rec: null,
  start(onPartial, onFinal, onEnd) {
    const rec = this.rec = new SR(); rec.lang = "en-CA"; rec.interimResults = true; rec.continuous = false;
    let finalText = "";
    rec.onresult = (e) => { let t = ""; for (const r of e.results) { t += r[0].transcript; if (r.isFinal) finalText = t; } onPartial(t); };
    rec.onend = () => onEnd(finalText);
    rec.onerror = () => onEnd("");
    rec.start();
  },
  stop() { this.rec?.stop(); },
};
const VOICE = window.ArchiVoice || browserVoice;
$("#vsrc").textContent = "voice: VoiceOS";
let listening = false;
function talk() {
  if (!VOICE) { reply("Voice isn't available in this browser. Type your idea instead (Chrome and Safari support voice)."); $("#say").focus(); return; }
  if (listening) { VOICE.stop(); return; }
  listening = true; $("#orb").classList.add("on"); $("#say").value = ""; $("#say").placeholder = "Listening…";
  VOICE.start(t => { $("#say").value = t; }, null, (finalText) => {
    listening = false; $("#orb").classList.remove("on");
    $("#say").placeholder = "Tell me your idea…";
    const text = (finalText || $("#say").value).trim();
    if (text) design(text);
  });
}
$("#orb").onclick = () => {
  reply(`<div class="who">🎙 TALK WITH VOICEOS</div><b>Hold fn</b> and say your idea, ending with <b>“go”</b>. VoiceOS types it here and it sends by itself.<br>Or hold <b>Control + Option</b> for VoiceOS Agent Mode and say <b>“ArchiDaddy, …”</b>. Either way the design updates here live.`);
  $("#say").focus();
};


// ---------------------------------------------------------------- Design / Explore Toronto
let quietUntil = 0;                                     // while VoiceOS is answering, the page stays quiet
const explore = initExplore({
  speak: (t) => { if (Date.now() > quietUntil) speak(t); }, reply,
  onDesignHere: (d, lot, empty) => {
    state.lotPrice = lot.price || null;                   // so the cost card can show profit
    state.design = {lot: {...d.lot}, house: d.house || state.design.house, addition: empty ? null : d.addition || null, suite: empty ? null : d.suite || null};
    state.empty = !!empty;
    try { localStorage.setItem("archidaddyEmpty", empty ? "1" : ""); } catch (e) {}
    setMode("design");
    if (empty) { reply(`<div class="who">${esc(lot.name.toUpperCase())} · EMPTY LOT</div>Here's the empty ${lot.frontage} × ${lot.depth} m lot. Tell me what to build.`); speak(`Here's the empty lot. Tell me what you'd like to build.`); }
    else { reply(`<div class="who">DESIGNING ON ${esc(lot.name.toUpperCase())}</div>I've designed the biggest home that fits this ${lot.frontage} × ${lot.depth} m lot. Tell me what to change.`); speak(`Here's a design for ${lot.name}. Tell me what you'd like to change.`); }
    schedule(0); setTimeout(() => { lotUI(); flyTo(); }, 300);
  },
});
function setMode(mode) {
  document.body.classList.toggle("explore", mode === "explore");
  document.body.classList.toggle("blueprint", mode === "blueprint");
  if (mode === "blueprint") drawBlueprint();
  document.querySelectorAll(".modes button").forEach(b => b.classList.toggle("on", b.dataset.mode === mode));
  if (mode === "explore") explore.ensure().then(() => { explore.resize(); if (!document.body.dataset.explored) { document.body.dataset.explored = 1; explore.overview(true); } });
}
document.querySelectorAll(".modes button").forEach(b => b.onclick = () => setMode(b.dataset.mode));
// ---------------------------------------------------------------- Blueprint (orthographic drawings)
let bpView = "plan";
function drawBlueprint() { $("#bp-svg").innerHTML = blueprintSVG(state.empty && state.result ? {...state.result, boxes: []} : state.result, bpView); }
document.querySelectorAll("[data-bp]").forEach(b => b.onclick = () => {
  bpView = b.dataset.bp; document.querySelectorAll("[data-bp]").forEach(x => x.classList.toggle("on", x === b)); drawBlueprint();
});
$("#bp-dl").onclick = () => {
  const blob = new Blob([blueprintSVG(state.result, bpView)], {type: "image/svg+xml"});
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `archidaddy-${bpView}.svg`; a.click();
};

// ---------------------------------------------------------------- camera + loop
let fly = null;
function flyTo() {                                        // before the lot has loaded DP isn't known yet: use a typical 36 m lot
  const dp = Number.isFinite(DP) && DP > 0 ? DP : 36;
  if (![camera.position.x, camera.position.y, camera.position.z].every(Number.isFinite)) camera.position.set(60, 70, 90);
  fly = {t: 0, from: camera.position.clone(), to: new THREE.Vector3(dp * 1.15, dp * 1.05, dp * 1.5)};
}
addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); labels.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); ao?.setSize(innerWidth, innerHeight);
});
const clock = new THREE.Clock();
function loop() {
  const dt = clock.getDelta();
  if (fly) { fly.t = Math.min(1, fly.t + dt / 2.6); const e = 1 - Math.pow(1 - fly.t, 3); camera.position.lerpVectors(fly.from, fly.to, e); if (fly.t >= 1) fly = null; }
  if (state.pulse > 0) { state.pulse -= dt; if (state.pulse <= 0) draw(); }
  if (state.anim) { state.anim.t += dt / .55; if (state.anim.t >= 1) state.anim = null; draw(); }
  controls.update();
  if (!Number.isFinite(camera.position.x + camera.position.y + camera.position.z)) { camera.position.set(60, 70, 90); controls.target.set(0, 2, 0); controls.update(); }   // never get stuck on a broken camera
  composer.render();
  labels.render(scene, camera);
  requestAnimationFrame(loop);
}
loop();
// VoiceOS (or another window) changed the design: show it here, live
setInterval(async () => {
  try {
    const st = await (await fetch("/api/state")).json();
    if (st.reality) state.reality = st.reality;           // the last Reality Check (kept on the server)
    let handled = false;                                  // a view / reality request this round (not a design)
    const vw = st.view;                                   // VoiceOS asked for a different view
    if (lastView === null) lastView = vw ? vw.n : 0;      // first look: remember where we are, don't replay old requests
    else if (vw && vw.n !== lastView) {
      { if (vw.mode === "blueprint") { bpView = vw.sheet || "plan"; document.querySelectorAll("[data-bp]").forEach(x => x.classList.toggle("on", x.dataset.bp === bpView)); } setMode(vw.mode); }
      lastView = vw.n; handled = true;
      $("#vos").classList.remove("live"); $("#vos span").textContent = "VoiceOS · connected"; $("#orb").classList.remove("busy");
      reply(`<div class="who">🎙 VOICEOS</div>${vw.mode === "blueprint" ? "Here's the drawing, to scale." : "Back to the 3D studio."}`);
    }
    const ru = st.reality_ui;
    if (lastReality === null) lastReality = ru ? ru.n : 0;
    else if (ru && ru.n !== lastReality) { toggleReality(ru.show); lastReality = ru.n; handled = true; $("#vos").classList.remove("live"); $("#orb").classList.remove("busy"); }
    const v = st.voiceos;
    if (v) {
      const badge = $("#vos");
      badge.classList.add("on");
      if (v.n !== lastVos && v.event === "heard" && seenVersion && !handled) {
        badge.classList.add("live"); badge.querySelector("span").textContent = "VoiceOS · working…";
        reply(`<div class="who">🎙 VOICEOS HEARD</div><div class="said">“${esc(v.text)}”</div><span class="spinner"></span> Designing…`);
        $("#orb").classList.add("busy");
      } else if (v.n !== lastVos || !badge.classList.contains("live")) badge.querySelector("span").textContent = "VoiceOS · connected";
      lastVos = v.n;
    }
    if (st.version > seenVersion) {
      const first = seenVersion === 0;
      seenVersion = st.version;
      if (!first && st.map && st.map.version === st.version) {      // VoiceOS asked the map to do something
        setMode("explore");
        $("#vos").classList.remove("live"); $("#vos span").textContent = "VoiceOS · connected"; $("#orb").classList.remove("busy");
        if (st.said) reply(`<div class="who">🎙 VOICEOS · EXPLORE</div><div class="said">“${esc(st.said)}”</div>`);
        quietUntil = Date.now() + 10000;
        explore.structured(st.map);
      } else if (!first && st.result && st.client !== CLIENT) {
        take(st.result);
        $("#vos").classList.remove("live"); $("#vos span").textContent = "VoiceOS · connected"; $("#orb").classList.remove("busy");
        if (st.said) reply(`<div class="who">🎙 VOICEOS</div><div class="said">“${esc(st.said)}”</div>${esc(st.reply || "Updated your design.")}`);   // VoiceOS speaks this itself
      }
    }
  } catch (e) {}
}, 900);
// ---------------------------------------------------------------- As imagined / Fitted to your site
function imagBanner() {
  const el = $("#imag"), r = state.result;
  if (!state.imagined || !r || !(r.changes || []).length) { el.style.display = "none"; return; }
  el.style.display = "flex";
  const why = (r.changes || []).slice(0, 3)
    .map(c => `${esc(c.part === "suite" ? "garden suite" : c.part === "addition" ? "addition" : "house")} ${esc(c.what)}`).join(", ");
  el.innerHTML = state.showImagined
    ? `<div><b>✨ As imagined</b><span>Exactly what you asked for. It doesn't fit your lot yet: ${why}.</span></div><button class="btn primary" id="imag-fit">✦ Fit it to my lot</button>`
    : `<div><b>✓ Fitted to your lot</b><span>Same idea, sized so it fits.</span></div><button class="btn" id="imag-show">👁 Show as imagined</button>`;
  $("#imag-fit")?.addEventListener("click", () => setImagined(false));
  $("#imag-show")?.addEventListener("click", () => setImagined(true));
}
function setImagined(on) { state.showImagined = on; imagBanner(); draw(); }

// ---------------------------------------------------------------- Reality Check (toggle: button or R)
function realityPanel() {
  const rc = state.reality, el = $("#reality");
  $("#rc-btn").classList.toggle("on", state.showReality);
  if (!state.showReality) { el.style.display = "none"; return; }
  el.style.display = "block";
  if (!rc) { el.innerHTML = `<div class="eyebrow">Reality check</div><p class="note" style="font-size:13px">Ask for a design first (for example “add a garden suite as big as possible”), then turn this on to compare.</p>`; return; }
  const o = rc.overshoot, out = [["rear", "past the back"], ["front", "toward the house"], ["left", "left side"], ["right", "right side"], ["height", "too tall"]]
    .filter(([k]) => o[k] > 0).map(([k, w]) => `${o[k]} m ${w}`);
  el.innerHTML = `<div class="eyebrow">Reality check · measured by code</div>
    <table><tr><th></th><th class="bad">Unchecked AI</th><th class="good">ArchiDaddy</th></tr>
      <tr><td>${esc(rc.name)}</td><td>${rc.unchecked.area_m2} m²</td><td>${rc.checked ? rc.checked.area_m2 + " m²" : "–"}</td></tr>
      <tr><td>Outside your buildable space</td><td>${out.length ? out.join(",<br>") : "none"}</td><td>none</td></tr>
      <tr><td>Fits your lot</td><td class="bad big">${o.fits ? "✓" : "✗"}</td><td class="good big">✓</td></tr></table>
    <div class="line">A general AI draws what sounds nice. ArchiDaddy draws what fits.</div>`;
}
function toggleReality(on) { state.showReality = on ?? !state.showReality; realityPanel(); draw(); }
$("#rc-btn").onclick = () => toggleReality();
addEventListener("keydown", e => { if ((e.key === "r" || e.key === "R") && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) toggleReality(); });

// ---------------------------------------------------------------- How to use
const HOWTO_KEY = "archidaddyHowtoHidden";
function showHowto() { $("#howto").classList.add("show"); }
function hideHowto() {
  $("#howto").classList.remove("show");
  try { if ($("#howto-hide").checked) localStorage.setItem(HOWTO_KEY, "1"); else localStorage.removeItem(HOWTO_KEY); } catch (e) {}
}
$("#help").onclick = showHowto;
$("#howto-go").onclick = () => { hideHowto(); setMode("design"); };
$("#howto-explore").onclick = () => { hideHowto(); setMode("explore"); };
$("#howto").addEventListener("click", e => { if (e.target.id === "howto") hideHowto(); });
addEventListener("keydown", e => { if (e.key === "Escape" && $("#howto").classList.contains("show")) hideHowto(); });
document.querySelectorAll("#howto .chip").forEach(c => c.onclick = () => { hideHowto(); $("#say").value = c.dataset.say; design(c.dataset.say); });
try { $("#howto-hide").checked = localStorage.getItem(HOWTO_KEY) === "1"; } catch (e) {}

try { state.empty = localStorage.getItem("archidaddyEmpty") === "1"; } catch (e) {}
(async () => {
  await runCheck(); lotUI();
  let hidden = false; try { hidden = localStorage.getItem(HOWTO_KEY) === "1"; } catch (e) {}
  if (!hidden) setTimeout(showHowto, 1500);
  setTimeout(() => { $("#intro").classList.add("gone"); flyTo(); }, 900);
})();
