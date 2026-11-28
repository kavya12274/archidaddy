// ArchiDaddy's architect: turns each sized part (a box from the design engine) into a designed building.
//   house    -> modern gabled home: stucco ground floor, vertical cedar above, deep roof overhangs,
//               tall framed windows, recessed glass entry
//   addition -> flat-roofed glass pavilion with a thin cantilevered roof and sliding glass wall to the garden
//   suite    -> mono-pitch (shed-roof) studio in cedar slats, wrap-around corner glazing, small balcony upstairs
// Everything is sized from the real box, so the drawing always matches the numbers.
import * as THREE from "three";

// ---------------------------------------------------------------- materials (made once)
function canvasTex(draw, w = 512, h = 512, repeat = [1, 1]) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const cedar = canvasTex((g, w, h) => {
  g.fillStyle = "#b07a4a"; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) {
    const s = 0.85 + Math.random() * 0.3;
    g.fillStyle = `rgb(${Math.round(176 * s)},${Math.round(122 * s)},${Math.round(74 * s)})`; g.fillRect(x, 0, 13, h);
    g.fillStyle = "rgba(60,35,15,.55)"; g.fillRect(x + 13, 0, 3, h);
    for (let k = 0; k < 6; k++) { g.fillStyle = "rgba(90,55,25,.18)"; g.fillRect(x + Math.random() * 12, Math.random() * h, 1, 40 + Math.random() * 80); }
  }
});
const stucco = canvasTex((g, w, h) => {
  g.fillStyle = "#f2ece0"; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { const v = 225 + Math.random() * 25; g.fillStyle = `rgba(${v},${v - 6},${v - 16},.35)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
});
const seam = canvasTex((g, w, h) => {
  g.fillStyle = "#2b3a31"; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 32) { g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(x, 0, 3, h); g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(x + 3, 0, 2, h); }
});
const deck = canvasTex((g, w, h) => {
  g.fillStyle = "#9a7350"; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 20) { g.fillStyle = "rgba(50,30,15,.45)"; g.fillRect(0, y + 17, w, 3); }
});
const brick = canvasTex((g, w, h) => {
  g.fillStyle = "#d8cfc0"; g.fillRect(0, 0, w, h);                          // mortar
  const bh = 16, bw = 48;
  for (let y = 0, row = 0; y < h; y += bh, row++) for (let x = (row % 2) * -bw / 2; x < w; x += bw) {
    const s = .82 + Math.random() * .3;
    g.fillStyle = `rgb(${Math.round(150 * s)},${Math.round(68 * s)},${Math.round(52 * s)})`; g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
  }
});
const charcoal = canvasTex((g, w, h) => {
  g.fillStyle = "#2f3432"; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 64) { g.fillStyle = "rgba(255,255,255,.06)"; g.fillRect(x, 0, 2, h); }
  for (let y = 0; y < h; y += 128) { g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(0, y, w, 2); }
});
const lap = canvasTex((g, w, h) => {                                             // painted lap siding (takes any colour)
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 24) { const grd = g.createLinearGradient(0, y, 0, y + 24); grd.addColorStop(0, "#ffffff"); grd.addColorStop(.82, "#ececec"); grd.addColorStop(1, "#bdbdbd"); g.fillStyle = grd; g.fillRect(0, y, w, 24); }
});
const shingle = canvasTex((g, w, h) => {                                         // asphalt shingles (takes any colour)
  g.fillStyle = "#d9d9d9"; g.fillRect(0, 0, w, h);
  for (let y = 0, row = 0; y < h; y += 22, row++) for (let x = (row % 2) * -16; x < w; x += 32) {
    const v = 175 + Math.random() * 55; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 1, y, 30, 20);
    g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(x, y + 18, 32, 4);
  }
});
const seamLight = canvasTex((g, w, h) => {
  g.fillStyle = "#e8e8e8"; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 32) { g.fillStyle = "rgba(255,255,255,.6)"; g.fillRect(x, 0, 3, h); g.fillStyle = "rgba(0,0,0,.28)"; g.fillRect(x + 3, 0, 2, h); }
});
const grassTex = canvasTex((g, w, h) => {
  g.fillStyle = "#5d8a45"; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 7000; i++) { const v = Math.random(); g.fillStyle = v > .5 ? "rgba(120,170,80,.5)" : "rgba(40,80,35,.5)"; g.fillRect(Math.random() * w, Math.random() * h, 2, 3); }
  for (let i = 0; i < 120; i++) { g.fillStyle = ["#e0559a", "#f2c94c", "#fff"][i % 3]; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }   // sedum flowers
}, 512, 512, [3, 3]);
const paversTex = canvasTex((g, w, h) => {
  g.fillStyle = "#9b958a"; g.fillRect(0, 0, w, h);
  for (let y = 0, r = 0; y < h; y += 64, r++) for (let x = (r % 2) * -64; x < w; x += 128) { const v = 196 + Math.random() * 30; g.fillStyle = `rgb(${v},${v - 6},${v - 14})`; g.fillRect(x + 3, y + 3, 122, 58); }
});
const hash = (str) => { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return h; };
const lum = (hex) => { const n = parseInt((hex || "#888888").slice(1), 16); return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; };
export const contrast = (hex) => lum(hex) > .55 ? "#2f5d46" : "#f4f1ea";
// Any pattern the AI asks for, drawn as a seamless tile. c1 = main colour, c2 = second colour.
function patternTexture(kind, c1, c2, svg) {
  const S = 256, c = document.createElement("canvas"); c.width = S; c.height = S;
  const r = S / (4 * Math.sqrt(3));
  if (kind === "hexagons") c.height = Math.round(6 * r);
  const g = c.getContext("2d"), H = c.height;
  g.fillStyle = c1; g.fillRect(0, 0, S, H); g.fillStyle = c2; g.strokeStyle = c2;
  const star = (cx, cy, R) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? R * .45 : R; g.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a)); } g.closePath(); g.fill(); };
  const heart = (cx, cy, R) => { g.beginPath(); g.moveTo(cx, cy + R * .9); g.bezierCurveTo(cx - R * 1.6, cy - R * .2, cx - R * .6, cy - R * 1.3, cx, cy - R * .4); g.bezierCurveTo(cx + R * .6, cy - R * 1.3, cx + R * 1.6, cy - R * .2, cx, cy + R * .9); g.fill(); };
  const each = (step, f, stagger = false) => { for (let y = -step; y <= H + step; y += step) for (let x = -step; x <= S + step; x += step) f(x + (stagger && Math.round(y / step) % 2 ? step / 2 : 0), y); };
  switch (kind) {
    case "vertical_stripes": for (let x = 0; x < S; x += 64) g.fillRect(x, 0, 32, H); break;
    case "horizontal_stripes": for (let y = 0; y < H; y += 64) g.fillRect(0, y, S, 32); break;
    case "diagonal_stripes": g.lineWidth = 22; for (let i = -S; i < 2 * S; i += 64) { g.beginPath(); g.moveTo(i, H); g.lineTo(i + H, 0); g.stroke(); } break;
    case "checkerboard": for (let y = 0; y < H; y += 64) for (let x = 0; x < S; x += 64) if ((x + y) / 64 % 2 === 0) g.fillRect(x, y, 64, 64); break;
    case "polka_dots": each(64, (x, y) => { g.beginPath(); g.arc(x + 32, y + 32, 13, 0, 7); g.fill(); }, true); break;
    case "diamonds": each(64, (x, y) => { g.beginPath(); g.moveTo(x + 32, y + 4); g.lineTo(x + 60, y + 32); g.lineTo(x + 32, y + 60); g.lineTo(x + 4, y + 32); g.closePath(); g.fill(); }); break;
    case "herringbone": g.lineWidth = 3; for (let y = -64; y < H + 64; y += 32) for (let x = 0; x < S; x += 64) {
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 32, y + 32); g.lineTo(x + 32, y + 48); g.lineTo(x, y + 16); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(x + 64, y + 16); g.lineTo(x + 32, y + 48); g.lineTo(x + 32, y + 32); g.lineTo(x + 64, y); g.closePath(); g.globalAlpha = .6; g.fill(); g.globalAlpha = 1; } break;
    case "chevron": g.lineWidth = 18; g.lineJoin = "miter"; for (let y = -32; y < H + 32; y += 64) { g.beginPath(); for (let x = -32, k = 0; x <= S + 32; x += 32, k++) g.lineTo(x, y + (k % 2 ? 0 : 32)); g.stroke(); } break;
    case "waves": g.lineWidth = 14; for (let y = 0; y < H + 64; y += 64) { g.beginPath(); for (let x = 0; x <= S; x += 4) g.lineTo(x, y + 14 * Math.sin(x / S * 4 * Math.PI)); g.stroke(); } break;
    case "plaid": g.globalAlpha = .45; for (const p of [0, 128]) { g.fillRect(p + 20, 0, 48, H); g.fillRect(0, p + 20, S, 48); } g.globalAlpha = .8; g.lineWidth = 3;
      for (const p of [100, 228]) { g.beginPath(); g.moveTo(p, 0); g.lineTo(p, H); g.moveTo(0, p); g.lineTo(S, p); g.stroke(); } g.globalAlpha = 1; break;
    case "stars": each(128, (x, y) => star(x + 64, y + 64, 26), true); break;
    case "hearts": each(128, (x, y) => heart(x + 64, y + 64, 24), true); break;
    case "triangles": for (let y = 0, k = 0; y < H; y += 64, k++) for (let x = -64; x < S + 64; x += 64) { const o = k % 2 ? 32 : 0; g.beginPath(); g.moveTo(x + o, y + 64); g.lineTo(x + o + 32, y); g.lineTo(x + o + 64, y + 64); g.closePath(); g.fill(); } break;
    case "hexagons": { g.lineWidth = 6; const wv = Math.sqrt(3) * r;
      for (let row = -1; row <= 4; row++) for (let col = -1; col <= 5; col++) { const cx = col * wv + (row % 2 ? wv / 2 : 0), cy = row * 1.5 * r; g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); } g.closePath(); g.stroke(); } break; }
    case "two_tone": g.fillRect(0, 0, S, H / 2); break;                         // top half the second colour
    case "gradient": { const gr = g.createLinearGradient(0, H, 0, 0); gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.fillRect(0, 0, S, H); break; }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (kind === "custom" && svg) {                                               // the AI's own drawing (shown as an image: no scripts)
    const img = new Image();
    img.onload = () => { g.clearRect(0, 0, S, H); g.drawImage(img, 0, 0, S, H); t.needsUpdate = true; window.dispatchEvent(new Event("archidaddy-textures")); };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  return t;
}

// ---------------------------------------------------------------- real photo-scanned materials (Poly Haven, CC0)
// Loaded from the web; until they arrive (or if offline) the drawn textures above are used instead.
const PH = "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/";
const PBR_SETS = {
  brick: ["red_brick_03/red_brick_03_diff_1k.jpg", "red_brick_03/red_brick_03_nor_gl_1k.jpg", "red_brick_03/red_brick_03_rough_1k.jpg", 1.4],
  wood: ["brown_planks_05/brown_planks_05_diff_1k.jpg", "brown_planks_05/brown_planks_05_nor_gl_1k.jpg", "brown_planks_05/brown_planks_05_rough_1k.jpg", 1.8],
  roof: ["grey_roof_01/grey_roof_01_diff_1k.jpg", "grey_roof_01/grey_roof_01_nor_gl_1k.jpg", "grey_roof_01/grey_roof_01_rough_1k.jpg", 2.2],
};
export const PBR = {};
{
  const loader = new THREE.TextureLoader(); loader.setCrossOrigin("anonymous");
  for (const [name, [d, n, r, size]] of Object.entries(PBR_SETS)) {
    const set = {size}, done = () => { if (set.map && set.normalMap && set.roughnessMap) { PBR[name] = set; cache.clear(); window.dispatchEvent(new Event("archidaddy-textures")); } };
    const load = (file, key, srgb) => loader.load(PH + file, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; set[key] = t; done(); }, undefined, () => {});
    load(d, "map", true); load(n, "normalMap", false); load(r, "roughnessMap", false);
  }
}
function pbrMaterial(name, w, h, tint) {                                         // a real material, tiled to the wall's size
  const set = PBR[name]; if (!set) return null;
  const rx = Math.max(.5, w / set.size), ry = Math.max(.5, h / set.size);
  const rep = (t) => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(rx, ry); return c; };
  return new THREE.MeshStandardMaterial({map: rep(set.map), normalMap: rep(set.normalMap), roughnessMap: rep(set.roughnessMap),
    normalScale: new THREE.Vector2(1.2, 1.2), color: tint ? new THREE.Color(tint) : 0xffffff, roughness: 1});
}
const cache = new Map();
function cached(key, make) { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); }
const r1 = (v) => Math.max(.5, Math.round(v * 2) / 2);        // round texture repeats so materials can be reused
const M = {
  stucco: () => cached("stucco", () => new THREE.MeshStandardMaterial({map: stucco, roughness: .92})),
  cedar: (rx, ry) => cached(`cedar${r1(rx)}x${r1(ry)}${PBR.wood ? "p" : ""}`, () => pbrMaterial("wood", rx * 2.2, ry * 2.2, "#d9a675") || (() => { const t = cedar.clone(); t.needsUpdate = true; t.repeat.set(r1(rx), r1(ry)); return new THREE.MeshStandardMaterial({map: t, roughness: .78}); })()),
  roof: (rx = 1, ry = 1) => cached(`roof${r1(rx)}x${r1(ry)}`, () => { const t = seam.clone(); t.needsUpdate = true; t.repeat.set(r1(rx), r1(ry)); return new THREE.MeshStandardMaterial({map: t, roughness: .5, metalness: .35}); }),
  glass: new THREE.MeshPhysicalMaterial({color: 0x23353a, roughness: .05, metalness: .6, transmission: 0, reflectivity: .9, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.6}),
  glassWarm: new THREE.MeshStandardMaterial({color: 0xffd9a0, emissive: 0xffb760, emissiveIntensity: .35, roughness: .3}),
  frame: new THREE.MeshStandardMaterial({color: 0x1d2420, roughness: .45, metalness: .5}),
  slab: new THREE.MeshStandardMaterial({color: 0xe9e3d6, roughness: .8}),
  concrete: new THREE.MeshStandardMaterial({color: 0xcfc8ba, roughness: .95}),
  deck: () => cached("deck", () => new THREE.MeshStandardMaterial({map: deck, roughness: .85})),
  rail: new THREE.MeshStandardMaterial({color: 0x1d2420, roughness: .4, metalness: .6}),
  brick: (rx, ry) => cached(`brick${r1(rx)}x${r1(ry)}${PBR.brick ? "p" : ""}`, () => pbrMaterial("brick", rx * 1.6, ry * 1.6) || (() => { const t = brick.clone(); t.needsUpdate = true; t.repeat.set(r1(rx), r1(ry)); return new THREE.MeshStandardMaterial({map: t, roughness: .9}); })()),
  charcoal: (rx, ry) => cached(`char${r1(rx)}x${r1(ry)}`, () => { const t = charcoal.clone(); t.needsUpdate = true; t.repeat.set(r1(rx), r1(ry)); return new THREE.MeshStandardMaterial({map: t, roughness: .55, metalness: .25}); }),
  white: () => cached("white", () => new THREE.MeshStandardMaterial({color: 0xf7f4ee, roughness: .85})),
  paint: (hex, rx, ry) => cached(`paint${hex}${r1(rx)}x${r1(ry)}`, () => { const t = lap.clone(); t.needsUpdate = true; t.repeat.set(1, r1(ry)); return new THREE.MeshStandardMaterial({map: t, color: new THREE.Color(hex), roughness: .75}); }),
  shingles: (hex, rx, ry) => cached(`sh${hex}${r1(rx)}x${r1(ry)}${PBR.roof ? "p" : ""}`, () => (hex && hex !== "#4a4d50" ? null : pbrMaterial("roof", rx * 1.4, ry * 1.4)) || (() => { const t = shingle.clone(); t.needsUpdate = true; t.repeat.set(r1(rx), r1(ry)); return new THREE.MeshStandardMaterial({map: t, color: new THREE.Color(hex), roughness: .95}); })()),
  metal: (hex, rx, ry) => cached(`mt${hex}${r1(rx)}x${r1(ry)}`, () => { const t = seamLight.clone(); t.needsUpdate = true; t.repeat.set(r1(rx), r1(ry)); return new THREE.MeshStandardMaterial({map: t, color: new THREE.Color(hex), roughness: .45, metalness: .35}); }),
  trim: (hex) => cached(`trim${hex}`, () => new THREE.MeshStandardMaterial({color: new THREE.Color(hex), roughness: .5, metalness: hex === "#1d2420" ? .5 : .1})),
  leaf: [0x4f7a46, 0x5f8b4f, 0x3f6b3a, 0x6c955a].map(c => new THREE.MeshStandardMaterial({color: c, roughness: .9, flatShading: true})),
  trunk: new THREE.MeshStandardMaterial({color: 0x6b4c33, roughness: .9}),
  grass: () => cached("grass", () => new THREE.MeshStandardMaterial({map: grassTex, roughness: 1})),
  pavers: (rx, ry) => cached(`pav${r1(rx)}x${r1(ry)}`, () => { const t = paversTex.clone(); t.needsUpdate = true; t.repeat.set(r1(rx), r1(ry)); return new THREE.MeshStandardMaterial({map: t, roughness: .9}); }),
  water: new THREE.MeshPhysicalMaterial({color: 0x3fb0d6, roughness: .04, metalness: .1, clearcoat: 1, transparent: true, opacity: .92, emissive: 0x0d4a63, emissiveIntensity: .25}),
  solar: new THREE.MeshPhysicalMaterial({color: 0x1b2a4a, roughness: .15, metalness: .7, clearcoat: 1, clearcoatRoughness: .1}),
  wood: new THREE.MeshStandardMaterial({color: 0x8a6240, roughness: .8}),
  soil: new THREE.MeshStandardMaterial({color: 0x4a3526, roughness: 1}),
  stone: new THREE.MeshStandardMaterial({color: 0x8d8a83, roughness: .95}),
  flame: new THREE.MeshStandardMaterial({color: 0xffa040, emissive: 0xff6a00, emissiveIntensity: 1.4}),
  fabric: new THREE.MeshStandardMaterial({color: 0xf1ead8, roughness: .9}),
  flowers: [0xe0559a, 0xf2c94c, 0xffffff, 0xb36ad9, 0xe8553f, 0xff9ec4].map(c => new THREE.MeshStandardMaterial({color: c, roughness: .8})),
  pattern: (kind, c1, c2, svg, rx, ry) => cached(`pat${kind}${c1}${c2}${svg ? hash(svg) : ""}${r1(rx)}x${r1(ry)}`, () => {
    const t = patternTexture(kind, c1, c2, svg); const whole = kind === "two_tone" || kind === "gradient";
    t.repeat.set(whole ? 1 : r1(rx), whole ? 1 : r1(ry)); return new THREE.MeshStandardMaterial({map: t, roughness: .75});
  }),
  bad: new THREE.MeshStandardMaterial({color: 0xB5603F, roughness: .7, transparent: true, opacity: .35, depthWrite: false}),
};

let TRIM = null;                                                                 // window/door frame material for the building being made
const CLAD_BASE = {cedar: "#b07a4a", brick: "#9e3b32", white: "#f7f4ee", charcoal: "#2f3432"};
function roofMat(style, rx, ry, classic) {                                       // the AI's roof colour / pattern; shingles on classic homes
  style = style || {};
  if ((style.features || []).includes("green_roof")) return M.grass();
  const hex = style.roof_color;
  if (style.roof_pattern && style.roof_pattern !== "solid") {
    const c1 = hex || "#4a4d50";
    return M.pattern(style.roof_pattern, c1, style.roof_pattern_color || contrast(c1), style.roof_pattern_svg, rx, ry);
  }
  if (classic) return M.shingles(hex || "#4a4d50", rx * 1.6, ry * 1.6);
  return hex ? M.metal(hex, rx, ry) : M.roof(rx, ry);
}
function clad(style, w, h) {                                                     // the AI's cladding choice, colour or pattern
  style = style || {};
  if (style.wall_pattern && style.wall_pattern !== "solid") {
    const c1 = style.wall_color || CLAD_BASE[style.cladding] || "#f2ece0";
    return M.pattern(style.wall_pattern, c1, style.wall_pattern_color || contrast(c1), style.wall_pattern_svg, w / 2.5, h / 2.5);
  }
  if (style.wall_color) return M.paint(style.wall_color, w / 2, h / 1.2);         // painted siding in the chosen colour
  const c = style.cladding || "cedar";
  if (c === "brick") return M.brick(w / 1.6, h / 1.6);
  if (c === "charcoal") return M.charcoal(w / 2.5, h / 2.5);
  if (c === "white") return M.white();
  return M.cedar(w / 2.2, h / 2.2);
}
function mesh(geo, mat, x, y, z, shadow = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = true; return m;
}
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// A framed window or glass door, set into a wall. `axis` = "z" (front/back wall) or "x" (side wall).
let GRID = false;
function windowUnit(w, h, axis, warm = false) {
  const grid = GRID;
  const g = new THREE.Group(), t = 0.08, depth = 0.18;
  const glass = mesh(axis === "z" ? B(w, h, 0.04) : B(0.04, h, w), warm ? M.glassWarm : M.glass, 0, 0, 0, false);
  g.add(glass);
  const bars = [[0, h / 2, w + t, t], [0, -h / 2, w + t, t], [-w / 2, 0, t, h], [w / 2, 0, t, h]];
  if (w > 1.6) bars.push([0, 0, t * .7, h]);                                     // a mullion on wide windows
  if (grid && h < 2.3) { bars.push([0, 0, t * .5, h]); bars.push([0, 0, w, t * .5]); }   // classic muntin grid
  for (const [px, py, bw, bh] of bars) g.add(mesh(axis === "z" ? B(bw, bh, depth) : B(depth, bh, bw), TRIM || M.frame, axis === "z" ? px : 0, py, axis === "z" ? 0 : px, false));
  if (h < 2.3) {                                                                  // a stone sill under real windows (not doors)
    g.add(mesh(axis === "z" ? B(w + .25, .07, .26) : B(.26, .07, w + .25), M.slab, 0, -h / 2 - .05, axis === "z" ? .08 : 0, false));
  }
  return g;
}

// ---------------------------------------------------------------- the three kinds of building
// b: {x0,x1,y0,y1,h,storeys}; X(), Z() map lot metres to scene; front of a building faces the street (+Z).
export function makeBuilding(kind, b, X, Z, opts = {}) {
  const g = new THREE.Group();
  const w = b.x1 - b.x0, d = b.y1 - b.y0, cx = X(b.x0) + w / 2, cz = Z(b.y0) - d / 2;
  g.position.set(cx, 0, cz);
  const front = d / 2, back = -d / 2;                                             // local z of the walls
  const st = opts.style || {};
  TRIM = st.trim_color ? M.trim(st.trim_color) : (st.windows === "classic" ? M.trim("#f4f1ea") : M.frame);
  GRID = st.windows === "classic";
  if (kind === "house") house(g, w, d, b, front, back, opts);
  else if (kind === "addition") addition(g, w, d, b, front, back, opts);
  else suite(g, w, d, b, front, back, opts);
  if (opts.bad) {                                                                 // doesn't fit yet: a soft terracotta glow
    const glow = new THREE.Mesh(B(w + .3, b.h + .3, d + .3), M.bad); glow.position.y = b.h / 2; g.add(glow);
  }
  return g;
}

function house(g, w, d, b, front, back, opts) {
  const style = opts.style || {}, roofKind = style.roof || "gable", win = style.windows || "large";
  const st = b.storeys, flat = roofKind === "flat";
  const fh = Math.min(3.1, Math.max(2.7, (b.h - (flat ? .6 : 1.5)) / st));
  const wallH = flat ? Math.min(b.h - .4, fh * st + .3) : Math.min(b.h - 1.2, fh * st);
  const roofH = Math.max(flat ? .4 : 1.2, b.h - wallH);
  const cl = style.cladding || "cedar";
  // ground floor: brick stays brick; otherwise light render. Upper floors: the chosen cladding.
  const painted = style.wall_color || (style.wall_pattern && style.wall_pattern !== "solid");
  const two = style.wall_pattern === "two_tone", c1 = style.wall_color || CLAD_BASE[cl] || "#f2ece0";
  let groundMat = painted ? clad(style, w, fh) : (cl === "brick" ? M.brick(w / 1.6, fh / 1.6) : (cl === "white" ? M.white() : M.stucco()));
  let upperMat = clad(style, w, wallH - fh);
  if (two) { groundMat = M.paint(c1, w / 2, fh / 1.2); upperMat = M.paint(style.wall_pattern_color || contrast(c1), w / 2, (wallH - fh) / 1.2); }
  g.add(mesh(B(w, fh, d), groundMat, 0, fh / 2, 0));
  if (wallH - fh > .2) g.add(mesh(B(w - .02, wallH - fh, d - .02), upperMat, 0, fh + (wallH - fh) / 2, 0));
  for (let f = 1; f < st; f++) g.add(mesh(B(w + .12, .16, d + .12), M.slab, 0, fh * f, 0));
  if (roofKind === "gable") {
    const over = .55, half = w / 2 + over, slope = Math.atan2(roofH, w / 2), len = Math.hypot(half, roofH * (half / (w / 2)));
    for (const side of [-1, 1]) {
      const p = mesh(B(len, .18, d + over * 2), roofMat(style, len / 1.2, (d + over * 2) / 3, win === "classic" || cl === "brick"), side * half / 2, wallH + roofH / 2 + .05, 0);
      p.rotation.z = -side * slope; g.add(p);
    }
    const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, roofH)]);
    for (const zz of [front - .01, back + .01]) {
      const gm = new THREE.Mesh(new THREE.ShapeGeometry(tri), two ? upperMat : clad(style, w, roofH)); gm.position.set(0, wallH, zz);
      if (zz < 0) gm.rotation.y = Math.PI; gm.castShadow = true; g.add(gm);
    }
  } else if (roofKind === "shed") {                                               // one long slope, high at the street
    const rise = roofH, ang = Math.atan2(rise, d), len = Math.hypot(d + 1, rise);
    const shape = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(d / 2, rise), new THREE.Vector2(-d / 2, 0)]);
    const wedge = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {depth: w, bevelEnabled: false}), clad(style, d, rise));
    wedge.rotation.y = Math.PI / 2; wedge.position.set(-w / 2, wallH, 0); wedge.castShadow = true; g.add(wedge);
    const roof = mesh(B(w + .7, .18, len), roofMat(style, 1, len / 1.2, false), 0, wallH + rise / 2 + .1, 0); roof.rotation.x = ang; g.add(roof);
  } else {                                                                        // flat: thin slab, deep overhang, parapet line
    g.add(mesh(B(w + 1.0, .26, d + 1.0), M.slab, 0, wallH + .13, 0));
    g.add(mesh(B(w + 1.0, .08, d + 1.0), M.frame, 0, wallH + .3, 0));
    if (style.roof_color || style.roof_pattern || (style.features || []).includes("green_roof"))
      g.add(mesh(B(w + .9, .05, d + .9), roofMat(style, (w + 1) / 2, (d + 1) / 2, false), 0, wallH + .36, 0));
  }
  // windows, in the AI's chosen style
  if (style.door_color) {                                                        // a solid front door in the chosen colour
    const dm = M.trim(style.door_color);
    g.add(mesh(B(1.15, 2.35, .1), TRIM || M.frame, -w * .22, 1.18, front + .03, false));
    g.add(mesh(B(.95, 2.2, .12), dm, -w * .22, 1.12, front + .05, false));
    for (const yy of [.55, 1.55]) g.add(mesh(B(.7, .7, .03), dm, -w * .22, yy, front + .12, false));
    g.add(mesh(new THREE.SphereGeometry(.05, 8, 8), M.rail, -w * .22 + .36, 1.1, front + .14, false));
  } else { const door = windowUnit(1.6, 2.4, "z", true); door.position.set(-w * .22, 1.2, front + .02); g.add(door); }
  if (win === "classic") {
    for (let f = 0; f < st; f++) for (const px of (f === 0 ? [w * .22] : [-w * .25, 0, w * .25])) {
      const wu = windowUnit(1.1, 1.5, "z", f === 1 && px === 0); wu.position.set(px, fh * f + 1.55, front + .02); g.add(wu);
    }
  } else if (win === "ribbon") {
    const r0 = windowUnit(Math.min(2.6, w * .32), .9, "z"); r0.position.set(w * .22, 1.9, front + .02); g.add(r0);
    for (let f = 1; f < st; f++) { const r = windowUnit(w * .82, .9, "z", f === 1); r.position.set(0, fh * f + 1.7, front + .03); g.add(r); }
  } else {
    const wf = windowUnit(Math.min(2.6, w * .32), 2.3, "z"); wf.position.set(w * .22, 1.2, front + .02); g.add(wf);
    for (let f = 1; f < st; f++) { const rib = windowUnit(Math.min(w * .75, 6.5), 2.2, "z", f === 1); rib.position.set(0, fh * f + 1.25, front + .03); g.add(rib); }
  }
  const bw = windowUnit(Math.min(w * .65, 5.5), 2.3, "z"); bw.position.set(0, 1.3, back - .02); g.add(bw);
  for (const sx of [-1, 1]) for (let f = 0; f < st; f++) {
    const sw = windowUnit(win === "ribbon" ? 2.4 : 1.2, win === "ribbon" ? .8 : 1.4, "x"); sw.position.set(sx * (w / 2 + .02), fh * f + 1.6, d * .15); g.add(sw);
  }
  g.add(mesh(B(2.2, .18, .9), M.concrete, -w * .22, .09, front + .45));
  // --- details that make it read as a real house
  g.add(mesh(B(w + .1, .45, d + .1), M.concrete, 0, .22, 0));                   // foundation band
  if (roofKind === "gable") {
    g.add(mesh(B(.22, .22, d + 1.1), M.frame, 0, wallH + roofH + .12, 0));       // ridge cap
    for (const side of [-1, 1]) g.add(mesh(B(.14, .16, d + 1.1), M.frame, side * (w / 2 + .5), wallH - .02, 0));   // gutters
    g.add(mesh(B(.75, roofH + 1.4, .75), groundMat, w * .3, wallH + roofH * .55, -d * .18));                       // chimney
    g.add(mesh(B(.9, .12, .9), M.frame, w * .3, wallH + roofH * 1.2 + .1, -d * .18));
  }
  for (const side of [-1, 1]) g.add(mesh(B(.08, wallH, .08), M.frame, side * (w / 2 + .04), wallH / 2, front - .1));   // downspouts
  // covered front porch with two posts and a little roof
  const pw = Math.min(3.2, w * .45), px = -w * .22;
  g.add(mesh(B(pw, .2, 1.8), M.deck(), px, .3, front + .9));
  for (const sx of [-1, 1]) g.add(mesh(B(.16, 2.55, .16), TRIM === M.frame ? M.white() : TRIM, px + sx * (pw / 2 - .15), 1.5, front + 1.65));
  g.add(mesh(B(pw + .3, .16, 2.0), roofMat(style, 1, 1, false), px, 2.86, front + .9));
  // porch railing between the posts
  g.add(mesh(B(pw - .3, .07, .07), TRIM, px, 1.05, front + 1.65));
  for (let i = 1; i < 6; i++) g.add(mesh(B(.04, .7, .04), TRIM, px - (pw - .3) / 2 + i * (pw - .3) / 6, .72, front + 1.65));
  // a dormer on the front slope of a gable roof (a real-house detail)
  if (roofKind === "gable" && w >= 6.5 && roofH > 2) {
    const dw = 1.8, dh = 1.5, dz = front - Math.min(2.2, d * .25);
    g.add(mesh(B(dw, dh, 1.6), clad(style, dw, dh), w * .2, wallH + roofH * .38, dz + .2));
    const dwin = windowUnit(1.1, .95, "z"); dwin.position.set(w * .2, wallH + roofH * .4, dz + 1.02); g.add(dwin);
    for (const side of [-1, 1]) {
      const dr = mesh(B(1.3, .1, 1.9), roofMat(style, 1, 1, win === "classic" || cl === "brick"), w * .2 + side * .48, wallH + roofH * .38 + dh / 2 + .28, dz + .2);
      dr.rotation.z = -side * .6; g.add(dr);
    }
  }
  // driveway beside the house, from the street to the front wall
  const yard = Math.max(0, (b.y0 || 6) - .2);
  if (yard > 1) g.add(mesh(B(2.8, .05, yard), M.concrete, w / 2 - 1.6, .025, front + yard / 2));
  // garden: a front path and two shrubs
  g.add(mesh(B(1.1, .04, 4.5), M.concrete, px, .02, front + 3.6));
  for (const sx of [-1, 1]) g.add(mesh(new THREE.IcosahedronGeometry(.55, 0), M.leaf[(sx + 2) % 4], w * .2 + sx * .9, .45, front + .6));
  roofFeatures(g, w, d, st, fh, wallH, roofH, roofKind, front, style);
}

// ---------------------------------------------------------------- add-ons the person asked for (placed by code)
function panelGrid(parent, len, dep, y = .12, pw = 1.65, pd = 1.0) {              // solar panels laid on a surface (local x = len, z = dep)
  const cols = Math.max(0, Math.floor((len - .5) / (pw + .06))), rows = Math.max(0, Math.floor((dep - .5) / (pd + .06)));
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = -cols * (pw + .06) / 2 + (i + .5) * (pw + .06), z = -rows * (pd + .06) / 2 + (j + .5) * (pd + .06);
    parent.add(mesh(B(pw, .05, pd), M.solar, x, y, z, false));
    parent.add(mesh(B(pw + .04, .03, pd + .04), M.rail, x, y - .03, z, false));
  }
}
function glassRail(g, w, d, y, cx = 0, cz = 0) {                                 // a glass guard around a terrace
  for (const [px, pz, lx, lz] of [[0, d / 2, w, .04], [0, -d / 2, w, .04], [w / 2, 0, .04, d], [-w / 2, 0, .04, d]]) {
    g.add(mesh(B(lx, .95, lz), M.glass, cx + px, y + .5, cz + pz, false));
    g.add(mesh(B(Math.max(lx, .06), .05, Math.max(lz, .06)), M.rail, cx + px, y + 1.0, cz + pz, false));
  }
}
function lounger(g, x, y, z) {
  g.add(mesh(B(.7, .12, 1.8), M.fabric, x, y + .35, z)); g.add(mesh(B(.7, .55, .1), M.fabric, x, y + .6, z - .85));
  for (const sx of [-1, 1]) g.add(mesh(B(.05, .3, 1.7), M.rail, x + sx * .32, y + .17, z));
}
function roofFeatures(g, w, d, st, fh, wallH, roofH, roofKind, front, style) {
  const F = new Set(style.features || []);
  if (!F.size) return;
  if (roofKind === "flat") {
    const top = wallH + .4;
    let free = [-d / 2 + .6, d / 2 - .6];                                         // what's left of the roof, front to back
    if (F.has("roof_deck")) {
      const dw = w - 1.2, dd = Math.min(d * .55, 7), dz = d / 2 - .6 - dd / 2;     // terrace on the street half
      g.add(mesh(B(dw, .1, dd), M.deck(), 0, top + .05, dz));
      glassRail(g, dw, dd, top + .1, 0, dz);
      lounger(g, -dw / 4, top + .1, dz); lounger(g, dw / 4 - .4, top + .1, dz + .2);
      g.add(mesh(new THREE.CylinderGeometry(.03, .03, 2.2, 6), M.rail, dw / 4 + .6, top + 1.2, dz - dd / 4));          // umbrella
      g.add(mesh(new THREE.ConeGeometry(1.3, .45, 8), M.fabric, dw / 4 + .6, top + 2.2, dz - dd / 4));
      for (const sx of [-1, 1]) { g.add(mesh(B(.6, .5, .6), M.concrete, sx * (dw / 2 - .5), top + .35, dz - dd / 2 + .5)); g.add(mesh(new THREE.IcosahedronGeometry(.4, 0), M.leaf[1], sx * (dw / 2 - .5), top + .85, dz - dd / 2 + .5)); }
      g.add(mesh(B(1.4, .9, 1.6), M.frame, -w / 2 + 1.3, top + .45, dz - dd / 2 - 1.1));                                // roof hatch
      free = [-d / 2 + .6, dz - dd / 2 - .3];
    }
    if (F.has("solar_panels")) {
      const len = free[1] - free[0];
      if (len > 1.2) { const s = new THREE.Group(); s.position.set(0, top, (free[0] + free[1]) / 2); s.rotation.x = -.18; panelGrid(s, w - 1.4, len - .4, .3); g.add(s); }
    }
    if (F.has("skylights")) for (const sx of [-1, 1]) g.add(mesh(B(1.0, .25, 1.4), M.glass, sx * w * .22, top + .12, free[0] + 1.2));
  } else if (roofKind === "gable") {
    const over = .55, half = w / 2 + over, slope = Math.atan2(roofH, w / 2), len = Math.hypot(half, roofH * (half / (w / 2)));
    if (F.has("solar_panels")) {                                                  // the left slope (the chimney and dormer are on the right)
      const s = new THREE.Group(); s.position.set(-half / 2, wallH + roofH / 2 + .05, 0); s.rotation.z = slope; panelGrid(s, len - .8, d - .2, .14); g.add(s);
    }
    if (F.has("skylights")) for (const z of [-d * .38, d * .05]) {
      const s = new THREE.Group(); s.position.set(half / 2, wallH + roofH / 2 + .05, z); s.rotation.z = -slope; s.add(mesh(B(.9, .12, 1.2), M.glass, -len * .1, .12, 0, false)); g.add(s);
    }
  } else {                                                                        // shed roof: panels on the long slope
    const rise = roofH, ang = Math.atan2(rise, d), l = Math.hypot(d + 1, rise);
    if (F.has("solar_panels")) { const s = new THREE.Group(); s.position.set(0, wallH + rise / 2 + .1, 0); s.rotation.x = ang; panelGrid(s, w - .4, l - .8, .14); g.add(s); }
    if (F.has("skylights")) { const s = new THREE.Group(); s.position.set(0, wallH + rise / 2 + .1, 0); s.rotation.x = ang; s.add(mesh(B(1, .12, 1.3), M.glass, -w * .3, .14, -l * .3, false)); g.add(s); }
  }
  if (F.has("front_balcony") && st >= 2) {                                        // a glass balcony off the upper floor
    const bw = Math.min(w * .5, 4), bx = w * .12, bz = front + .75;
    g.add(mesh(B(bw, .16, 1.5), M.slab, bx, fh, bz));
    for (const [px, pz, lx, lz] of [[0, .73, bw, .03], [bw / 2, 0, .03, 1.5], [-bw / 2, 0, .03, 1.5]]) {
      g.add(mesh(B(lx, .9, lz), M.glass, bx + px, fh + .55, bz + pz, false)); g.add(mesh(B(Math.max(lx, .05), .05, Math.max(lz, .05)), M.rail, bx + px, fh + 1.02, bz + pz, false));
    }
    const dr = windowUnit(1.6, 2.2, "z", true); dr.position.set(bx, fh + 1.2, front + .04); g.add(dr);
  }
}

// Yard add-ons, packed by code into the free back yard (never on top of a building). Returns what didn't fit.
// Lot coords: x across (0..FR), y back from the street (0..DP). boxes = the fitted buildings.
export function makeYard(features, boxes, FR, DP, X, Z) {
  const F = new Set(features || []), g = new THREE.Group(), skipped = [];
  if (!F.size) return {group: g, skipped};
  const at = (o, x0, y0, w, d) => { o.position.set(X(x0) + w / 2, 0, Z(y0) - d / 2); g.add(o); return o; };
  const house = boxes.find(b => b.part === "house"), add = boxes.find(b => b.part === "addition"), suite = boxes.find(b => b.part === "suite");
  let y0 = Math.max(...boxes.filter(b => b.part !== "suite").map(b => b.y1), 6) + (add ? 2.5 : .5);
  const y1 = suite ? suite.y0 - 1.2 : DP - .8, x0 = 1.1, x1 = FR - 1.1;
  let x = x0, y = y0, rowD = 0;
  const place = (w, d) => {
    if (w > x1 - x0) return null;
    if (x + w > x1) { y += rowD + .6; x = x0; rowD = 0; }
    if (y + d > y1) return null;
    const p = {x: x, y: y, w, d}; x += w + .6; rowD = Math.max(rowD, d); return p;
  };
  const tryPlace = (sizes) => { for (const [w, d] of sizes) { const sx = x, sy = y, sr = rowD; const p = place(w, d); if (p) return p; x = sx; y = sy; rowD = sr; } return null; };
  const item = (name, sizes, build) => { if (!F.has(name)) return; const p = tryPlace(sizes); if (!p) { skipped.push(name); return; } const o = new THREE.Group(); build(o, p.w, p.d); at(o, p.x, p.y, p.w, p.d); };
  let patio = null;
  if (F.has("patio") || F.has("pergola")) {
    const p = tryPlace([[Math.min(6, x1 - x0), 3.6], [Math.min(4, x1 - x0), 3]]);
    if (!p) { if (F.has("patio")) skipped.push("patio"); if (F.has("pergola")) skipped.push("pergola"); }
    else {
      patio = new THREE.Group(); const {w, d} = p;
      patio.add(mesh(B(w, .08, d), M.pavers(w / 2, d / 2), 0, .04, 0));
      patio.add(mesh(B(1.8, .05, 1), M.wood, 0, .75, 0)); for (const [ax, az] of [[-1.1, 0], [1.1, 0], [0, -.9], [0, .9]]) patio.add(mesh(B(.45, .45, .45), M.wood, ax, .23, az));
      if (F.has("pergola")) {
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) patio.add(mesh(B(.15, 2.6, .15), M.wood, sx * (w / 2 - .2), 1.3, sz * (d / 2 - .2)));
        for (const sz of [-1, 1]) patio.add(mesh(B(w, .2, .1), M.wood, 0, 2.6, sz * (d / 2 - .2)));
        for (let i = 0; i <= Math.floor(w / .45); i++) patio.add(mesh(B(.06, .14, d + .3), M.wood, -w / 2 + i * .45, 2.77, 0));
        for (let i = 0; i < 6; i++) patio.add(mesh(new THREE.IcosahedronGeometry(.3, 0), M.leaf[i % 4], -w / 2 + .2 + Math.random() * (w - .4), 2.95, (Math.random() - .5) * d));   // climbing vines
      }
      at(patio, p.x, p.y, w, d);
    }
  }
  item("pool", [[4, 8], [3.5, 6.5], [3, 5], [2.6, 4]], (o, w, d) => {
    o.add(mesh(B(w, .12, d), M.pavers(w / 1.5, d / 1.5), 0, .06, 0));
    o.add(mesh(B(w - .7, .06, d - .7), M.water, 0, .1, 0, false));
    o.add(mesh(B(w - .7, .04, .3), M.slab, 0, .14, -d / 2 + .5));
  });
  item("hot_tub", [[2.4, 2.4]], (o) => {
    o.add(mesh(new THREE.CylinderGeometry(1.1, 1.1, .9, 8), M.wood, 0, .45, 0));
    o.add(mesh(new THREE.CylinderGeometry(.95, .95, .05, 24), M.water, 0, .88, 0, false));
  });
  item("fire_pit", [[3.2, 3.2]], (o) => {
    o.add(mesh(new THREE.CylinderGeometry(1.6, 1.6, .04, 24), M.pavers(1, 1), 0, .02, 0));
    o.add(mesh(new THREE.CylinderGeometry(.55, .6, .4, 12), M.stone, 0, .2, 0));
    o.add(mesh(new THREE.ConeGeometry(.3, .6, 6), M.flame, 0, .6, 0, false));
    for (let i = 0; i < 3; i++) { const a = i * 2.1, bn = mesh(B(1.1, .45, .4), M.wood, Math.cos(a) * 1.25, .23, Math.sin(a) * 1.25); bn.rotation.y = -a + Math.PI / 2; o.add(bn); }
  });
  item("vegetable_garden", [[3.4, 3], [2.6, 2.6]], (o, w, d) => {
    for (const sz of [-1, 1]) {
      o.add(mesh(B(w, .35, d * .38), M.wood, 0, .18, sz * d * .25)); o.add(mesh(B(w - .15, .04, d * .38 - .15), M.soil, 0, .36, sz * d * .25));
      for (let i = 0; i < Math.floor(w / .45); i++) o.add(mesh(new THREE.IcosahedronGeometry(.17, 0), M.leaf[(i + (sz > 0 ? 1 : 0)) % 4], -w / 2 + .3 + i * .45, .48, sz * d * .25));
    }
  });
  item("playground", [[3.6, 3], [3, 2.6]], (o, w) => {
    for (const sx of [-1, 1]) for (const sz of [-.5, .5]) { const leg = mesh(B(.1, 2.4, .1), M.wood, sx * (w / 2 - .2), 1.1, sz); leg.rotation.x = sz * .35; o.add(leg); }
    o.add(mesh(B(w - .3, .12, .12), M.wood, 0, 2.2, 0));
    for (const sx of [-.6, .6]) { o.add(mesh(B(.5, .05, .25), M.flowers[sx < 0 ? 4 : 1], sx, .5, 0)); for (const r of [-.22, .22]) o.add(mesh(B(.02, 1.7, .02), M.rail, sx + r, 1.35, 0, false)); }
  });
  if (F.has("trees")) { for (const [tx, ty, s] of [[FR * .5, y1 - 1.5, 1], [x1 - .6, y0 + 1.5, .8], [x0 + .5, (y0 + y1) / 2, .85]]) if (ty > y0 - .5 && ty < DP - .5) g.add(makeTree(X(tx), Z(ty), s, Math.round(tx) % 4)); }
  if (F.has("flower_garden")) {                                                  // beds along the side lot lines and across the front yard
    const bed = (bx, by, w, d) => { const o = new THREE.Group(); o.add(mesh(B(w, .12, d), M.soil, 0, .06, 0));
      for (let i = 0; i < Math.max(4, Math.round(w * d * 5)); i++) o.add(mesh(new THREE.IcosahedronGeometry(.11 + Math.random() * .06, 0), i % 3 ? M.flowers[i % M.flowers.length] : M.leaf[i % 4], (Math.random() - .5) * (w - .15), .2, (Math.random() - .5) * (d - .15)));
      at(o, bx, by, w, d); };
    for (const bx of [.25, FR - 1.05]) bed(bx, y0, .8, Math.max(1, y1 - y0));
    if (house) bed(house.x0 + .2, Math.max(.6, house.y0 - 1.6), Math.min(2.4, (house.x1 - house.x0) * .3), .9);
  }
  if (F.has("fence")) {                                                           // a wood privacy fence on the side and back lines
    const runs = [[.1, y0 - .5, .1, DP - .1], [FR - .1, y0 - .5, FR - .1, DP - .1], [.1, DP - .1, FR - .1, DP - .1]];
    for (const [ax, ay, bx, by] of runs) {
      const len = Math.hypot(bx - ax, by - ay), f = mesh(B(len, 1.8, .06), M.wood, (X(ax) + X(bx)) / 2, .9, (Z(ay) + Z(by)) / 2);
      f.rotation.y = -Math.atan2(Z(by) - Z(ay), X(bx) - X(ax)); g.add(f);
      for (let i = 0; i <= len / 2.4; i++) { const t = i * 2.4 / len; g.add(mesh(B(.12, 1.95, .12), M.wood, X(ax) + (X(bx) - X(ax)) * t, .97, Z(ay) + (Z(by) - Z(ay)) * t)); }
    }
  }
  return {group: g, skipped};
}

function addition(g, w, d, b, front, back, opts) {
  const h = b.h, st = b.storeys;
  if (st >= 2) {                                                                  // two storeys: cedar box over glass
    g.add(mesh(B(w * .98, h / 2, d), clad(opts.style, w, h / 2), 0, h * .75, 0));
  }
  // slim corner posts + back glass wall (sliding doors to the garden)
  const gh = st >= 2 ? h / 2 : h - .35;
  for (const px of [-w / 2 + .12, w / 2 - .12]) g.add(mesh(B(.22, gh, .22), M.frame, px, gh / 2, back + .12));
  const panels = Math.max(2, Math.round(w / 2.4)), pw = (w - .3) / panels;
  for (let i = 0; i < panels; i++) { const p = windowUnit(pw - .08, gh - .2, "z", i % 2 === 0); p.position.set(-w / 2 + .15 + pw * (i + .5), gh / 2, back + .05); g.add(p); }
  for (const sx of [-1, 1]) { const s = windowUnit(Math.max(1, d - .6), gh - .3, "x"); s.position.set(sx * (w / 2 - .02), gh / 2, 0); g.add(s); }
  // thin flat roof that cantilevers out over the garden
  g.add(mesh(B(w + .5, .22, d + 1.3), M.slab, 0, h - .11, -.55));
  g.add(mesh(B(w + .5, .06, d + 1.3), (opts.style || {}).roof_color || (opts.style || {}).roof_pattern || ((opts.style || {}).features || []).includes("green_roof") ? roofMat(opts.style, (w + .5) / 2, (d + 1.3) / 2, false) : M.frame, 0, h + .02, -.55));
  // a deck off the back
  g.add(mesh(B(w * .8, .14, 2.2), M.deck(), 0, .07, back - 1.1));
}

function suite(g, w, d, b, front, back, opts) {
  const h = b.h, st = b.storeys, low = Math.max(2.6, h - 1.4);
  // body: cedar box with a mono-pitch roof (high at the back, sloping down to the house side)
  const shape = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(d / 2, low), new THREE.Vector2(-d / 2, h)]);
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {depth: w, bevelEnabled: false}), clad(opts.style, d, h));
  body.rotation.y = Math.PI / 2; body.position.set(-w / 2, 0, 0); body.castShadow = true; body.receiveShadow = true; g.add(body);
  // roof plane
  const rl = Math.hypot(d + .6, h - low), ang = Math.atan2(h - low, d);
  const roof = mesh(B(w + .5, .16, rl), roofMat(opts.style, (w + .5) / 1.2, rl / 1.2, false), 0, (h + low) / 2 + .08, 0); roof.rotation.x = -ang; g.add(roof);
  // wrap-around corner glazing facing the house (front) and one side
  const fh = st >= 2 ? low / 2 : low;
  const gw = windowUnit(Math.min(w * .55, 3.6), fh - .4, "z", true); gw.position.set(w * .18, fh / 2, front + .03); g.add(gw);
  const sg = windowUnit(Math.min(d * .5, 3), fh - .4, "x"); sg.position.set(w / 2 + .03, fh / 2, d * .2); g.add(sg);
  if (st >= 2) {
    const up = windowUnit(Math.min(w * .5, 3), 1.6, "z"); up.position.set(-w * .15, fh + 1.2, front + .03); g.add(up);
    // little balcony facing the garden
    g.add(mesh(B(Math.min(w * .6, 3.4), .14, 1.2), M.slab, -w * .1, fh, front + .6));
    for (const sx of [-1, 1]) g.add(mesh(B(.05, 1, 1.2), M.rail, -w * .1 + sx * Math.min(w * .3, 1.7), fh + .5, front + .6));
    g.add(mesh(B(Math.min(w * .6, 3.4), .05, .05), M.rail, -w * .1, fh + 1, front + 1.18));
    const gl = mesh(B(Math.min(w * .6, 3.4), .9, .03), M.glass, -w * .1, fh + .52, front + 1.18); g.add(gl);
  }
  // door + stepping-stone path toward the house
  const door = windowUnit(1, 2.2, "z", true); door.position.set(-w * .3, 1.1, front + .03); g.add(door);
  for (let i = 0; i < 4; i++) g.add(mesh(B(.9, .06, .6), M.concrete, -w * .3 + (i % 2) * .2, .03, front + 1 + i * 1.1));
}

// ---------------------------------------------------------------- landscaping
export function makeTree(x, z, s = 1, i = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  g.add(mesh(new THREE.CylinderGeometry(.12 * s, .18 * s, 2.2 * s, 6), M.trunk, 0, 1.1 * s, 0));
  const leaf = M.leaf[i % M.leaf.length];
  g.add(mesh(new THREE.IcosahedronGeometry(1.6 * s, 0), leaf, 0, 3.1 * s, 0));
  g.add(mesh(new THREE.IcosahedronGeometry(1.1 * s, 0), leaf, .7 * s, 3.9 * s, .3 * s));
  g.add(mesh(new THREE.IcosahedronGeometry(1.0 * s, 0), leaf, -.6 * s, 3.6 * s, -.4 * s));
  return g;
}
export function makeHedge(x0, z0, x1, z1) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const m = mesh(B(len, .9, .6), M.leaf[2], (x0 + x1) / 2, .45, (z0 + z1) / 2);
  m.rotation.y = -Math.atan2(z1 - z0, x1 - x0); return m;
}
