// ArchiDaddy freeform renderer: towers, landmarks and unusual forms, built floor by floor from the fitted "masses".
// Each floor is the mass's outline (box, cylinder, ellipse, triangle, hexagon), scaled by taper, rotated by twist and
// shifted by lean, with a facade (glass, concrete, wood, terracotta, metal, stone) and a pattern (grid, fins, balconies, ribbon).
import * as THREE from "three";

function tex(draw, w, h) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// facade textures: one tile = 1.5 m wide x one floor tall (UVs are in metres)
const FACADES = {
  grid: tex((g, w, h) => { g.fillStyle = "#cfe0ea"; g.fillRect(0, 0, w, h); const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, "rgba(255,255,255,.35)"); grd.addColorStop(1, "rgba(40,70,90,.25)"); g.fillStyle = grd; g.fillRect(0, 0, w, h); g.fillStyle = "#3a4a52"; g.fillRect(0, 0, 4, h); g.fillRect(0, h - 10, w, 10); }, 64, 128),
  fins: tex((g, w, h) => { g.fillStyle = "#c8dbe6"; g.fillRect(0, 0, w, h); g.fillStyle = "#e9e4da"; g.fillRect(0, 0, 14, h); g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(14, 0, 3, h); g.fillRect(0, h - 6, w, 6); }, 64, 128),
  ribbon: tex((g, w, h) => { g.fillStyle = "#cddfe9"; g.fillRect(0, 0, w, h); g.fillStyle = "#e7e2d7"; g.fillRect(0, h * .66, w, h * .34); g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(0, h * .66, w, 3); }, 64, 128),
  punched: tex((g, w, h) => { g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h); g.fillStyle = "#33444d"; g.fillRect(w * .2, h * .22, w * .6, h * .55); g.fillStyle = "rgba(255,255,255,.25)"; g.fillRect(w * .2, h * .22, w * .6, h * .12); }, 64, 128),
  plain: tex((g, w, h) => { g.fillStyle = "#d3e3ec"; g.fillRect(0, 0, w, h); }, 8, 8),
};
const BASE = {glass: "#9cc3d8", concrete: "#cfccc5", wood: "#b88356", terracotta: "#c26a48", metal: "#a9aeb3", stone: "#dcd3c2"};
const mats = new Map();
function facadeMat(m, floorH) {
  const glassy = m.facade === "glass" || m.facade === "metal";
  const pat = glassy ? (m.pattern === "balconies" ? "grid" : m.pattern || "grid") : "punched";
  const key = `${m.facade}|${pat}|${m.color}|${floorH}`;
  if (mats.has(key)) return mats.get(key);
  const t = (FACADES[pat] || FACADES.grid).clone(); t.needsUpdate = true; t.repeat.set(1 / 1.5, 1 / floorH);
  const color = new THREE.Color(m.color || BASE[m.facade] || "#9cc3d8");
  const mat = glassy ? new THREE.MeshPhysicalMaterial({map: t, color, metalness: m.facade === "metal" ? .7 : .35, roughness: .12, clearcoat: .8, envMapIntensity: 1.4})
                     : new THREE.MeshStandardMaterial({map: t, color, roughness: .85});
  mats.set(key, mat); return mat;
}
const SLAB = new THREE.MeshStandardMaterial({color: 0xeeeae2, roughness: .8});
const ROOF = new THREE.MeshStandardMaterial({color: 0x5f6468, roughness: .7, metalness: .2});

function outline(shape, w, d) {
  const s = new THREE.Shape(), hw = w / 2, hd = d / 2;
  if (shape === "cylinder" || shape === "ellipse") { s.absellipse(0, 0, hw, hd, 0, Math.PI * 2, false, 0); return s; }
  const pts = shape === "triangle" ? [[0, hd], [hw, -hd], [-hw, -hd]]
            : shape === "hexagon" ? [...Array(6)].map((_, i) => [hw * Math.cos(i * Math.PI / 3), hd * Math.sin(i * Math.PI / 3)])
            : [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
  s.moveTo(...pts[0]); pts.slice(1).forEach(p => s.lineTo(...p)); s.closePath(); return s;
}
const UV = THREE.ExtrudeGeometry.WorldUVGenerator;

// One mass -> a group of floors. X(), Z() map lot metres (x across, y back from street) to the scene.
export function makeMass(m, X, Z) {
  const g = new THREE.Group();
  const n = m.floors, fh = m.floor_h, cx = X(m.x), cz = Z(m.y);
  const step = n > 40 ? 2 : 1;                                 // very tall towers: two floors per piece (fewer pieces, same look)
  for (let i = 0; i < n; i += step) {
    const k = Math.min(step, n - i), t = (i + k / 2) / n;
    const sc = 1 - m.taper * t, rot = THREE.MathUtils.degToRad(m.rotate + m.twist * t);
    const dx = m.shift * m.w * t;
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(outline(m.shape, m.w * sc, m.d * sc), {depth: k * fh - .22, bevelEnabled: false, UVGenerator: UV}), facadeMat(m, fh));
    body.rotation.x = -Math.PI / 2; body.rotation.z = rot;
    body.position.set(cx + dx, m.base + i * fh + .22, cz); body.castShadow = true; body.receiveShadow = true; g.add(body);
    const ext = m.pattern === "balconies" ? 1.4 : .3;          // floor slab edge (balconies stick out further)
    const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(outline(m.shape, m.w * sc + ext, m.d * sc + ext), {depth: .22, bevelEnabled: false}), SLAB);
    slab.rotation.x = -Math.PI / 2; slab.rotation.z = rot; slab.position.set(cx + dx, m.base + i * fh, cz); slab.castShadow = true; g.add(slab);
  }
  // roof cap
  const sc = 1 - m.taper, rot = THREE.MathUtils.degToRad(m.rotate + m.twist);
  const cap = new THREE.Mesh(new THREE.ExtrudeGeometry(outline(m.shape, m.w * sc + .3, m.d * sc + .3), {depth: .5, bevelEnabled: false}), ROOF);
  cap.rotation.x = -Math.PI / 2; cap.rotation.z = rot; cap.position.set(cx + m.shift * m.w, m.base + n * fh, cz); g.add(cap);
  return g;
}

export function makeFreeform(design, X, Z) {
  const g = new THREE.Group();
  for (const m of design.masses || []) g.add(makeMass(m, X, Z));
  return g;
}

// A downtown block around the site: varied towers and mid-rises (fixed, so it doesn't flicker)
export function makeCity(FR, DP, X, Z) {
  const g = new THREE.Group();
  const glass = (c) => new THREE.MeshPhysicalMaterial({map: FACADES.grid, color: new THREE.Color(c), metalness: .3, roughness: .2, envMapIntensity: 1.1});
  const cols = ["#b9c9d2", "#c7c2b8", "#a9bccb", "#d6d0c4", "#9fb3c0", "#c2b9aa"];
  let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const add = (x, z, w, d, h) => {
    const t = FACADES.grid.clone(); t.needsUpdate = true; t.repeat.set(1 / 1.5, 1 / 3.5);
    const mat = glass(cols[Math.floor(rnd() * cols.length)]); mat.map = t;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, h / 2, z); b.castShadow = true; b.receiveShadow = true; g.add(b);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + .4, .6, d + .4), ROOF); cap.position.set(x, h + .3, z); g.add(cap);
  };
  const gap = 22;
  for (const side of [-1, 1]) for (let j = 0; j < 2; j++) add(X(side < 0 ? -gap - j * 34 : FR + gap + j * 34) + side * 0, Z(DP / 2 - 6 + j * 4), 26, 30, 25 + rnd() * 70);
  for (let i = -2; i <= 2; i++) add(X(FR / 2 + i * 34), Z(DP + gap + 6), 26, 26, 40 + rnd() * 120);
  for (let i = -2; i <= 2; i++) add(X(FR / 2 + i * 34), Z(-38), 26, 22, 8 + rnd() * 10);   // across the street: low, so the view stays open
  return g;
}
