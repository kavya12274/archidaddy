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
const cache = new Map();
function cached(key, make) { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); }
const r1 = (v) => Math.max(.5, Math.round(v * 2) / 2);        // round texture repeats so materials can be reused
const M = {
  stucco: () => cached("stucco", () => new THREE.MeshStandardMaterial({map: stucco, roughness: .92})),
  cedar: (rx, ry) => cached(`cedar${r1(rx)}x${r1(ry)}`, () => { const t = cedar.clone(); t.needsUpdate = true; t.repeat.set(r1(rx), r1(ry)); return new THREE.MeshStandardMaterial({map: t, roughness: .78}); }),
  roof: (rx = 1, ry = 1) => cached(`roof${r1(rx)}x${r1(ry)}`, () => { const t = seam.clone(); t.needsUpdate = true; t.repeat.set(r1(rx), r1(ry)); return new THREE.MeshStandardMaterial({map: t, roughness: .5, metalness: .35}); }),
  glass: new THREE.MeshPhysicalMaterial({color: 0x23353a, roughness: .05, metalness: .6, transmission: 0, reflectivity: .9, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.6}),
  glassWarm: new THREE.MeshStandardMaterial({color: 0xffd9a0, emissive: 0xffb760, emissiveIntensity: .35, roughness: .3}),
  frame: new THREE.MeshStandardMaterial({color: 0x1d2420, roughness: .45, metalness: .5}),
  slab: new THREE.MeshStandardMaterial({color: 0xe9e3d6, roughness: .8}),
  concrete: new THREE.MeshStandardMaterial({color: 0xcfc8ba, roughness: .95}),
  deck: () => cached("deck", () => new THREE.MeshStandardMaterial({map: deck, roughness: .85})),
  rail: new THREE.MeshStandardMaterial({color: 0x1d2420, roughness: .4, metalness: .6}),
  brick: (rx, ry) => cached(`brick${r1(rx)}x${r1(ry)}`, () => { const t = brick.clone(); t.needsUpdate = true; t.repeat.set(r1(rx), r1(ry)); return new THREE.MeshStandardMaterial({map: t, roughness: .9}); }),
  charcoal: (rx, ry) => cached(`char${r1(rx)}x${r1(ry)}`, () => { const t = charcoal.clone(); t.needsUpdate = true; t.repeat.set(r1(rx), r1(ry)); return new THREE.MeshStandardMaterial({map: t, roughness: .55, metalness: .25}); }),
  white: () => cached("white", () => new THREE.MeshStandardMaterial({color: 0xf7f4ee, roughness: .85})),
  leaf: [0x4f7a46, 0x5f8b4f, 0x3f6b3a, 0x6c955a].map(c => new THREE.MeshStandardMaterial({color: c, roughness: .9, flatShading: true})),
  trunk: new THREE.MeshStandardMaterial({color: 0x6b4c33, roughness: .9}),
  bad: new THREE.MeshStandardMaterial({color: 0xB5603F, roughness: .7, transparent: true, opacity: .35, depthWrite: false}),
};

function clad(style, w, h) {                                                     // the AI's cladding choice
  const c = (style && style.cladding) || "cedar";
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
function windowUnit(w, h, axis, warm = false) {
  const g = new THREE.Group(), t = 0.08, depth = 0.18;
  const glass = mesh(axis === "z" ? B(w, h, 0.04) : B(0.04, h, w), warm ? M.glassWarm : M.glass, 0, 0, 0, false);
  g.add(glass);
  const bars = [[0, h / 2, w + t, t], [0, -h / 2, w + t, t], [-w / 2, 0, t, h], [w / 2, 0, t, h]];
  if (w > 1.6) bars.push([0, 0, t * .7, h]);                                     // a mullion on wide windows
  for (const [px, py, bw, bh] of bars) g.add(mesh(axis === "z" ? B(bw, bh, depth) : B(depth, bh, bw), M.frame, axis === "z" ? px : 0, py, axis === "z" ? 0 : px, false));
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
  const groundMat = cl === "brick" ? M.brick(w / 1.6, fh / 1.6) : (cl === "white" ? M.white() : M.stucco());
  g.add(mesh(B(w, fh, d), groundMat, 0, fh / 2, 0));
  if (wallH - fh > .2) g.add(mesh(B(w - .02, wallH - fh, d - .02), clad(style, w, wallH - fh), 0, fh + (wallH - fh) / 2, 0));
  for (let f = 1; f < st; f++) g.add(mesh(B(w + .12, .16, d + .12), M.slab, 0, fh * f, 0));
  if (roofKind === "gable") {
    const over = .55, half = w / 2 + over, slope = Math.atan2(roofH, w / 2), len = Math.hypot(half, roofH * (half / (w / 2)));
    for (const side of [-1, 1]) {
      const p = mesh(B(len, .18, d + over * 2), M.roof(len / 1.2, 1), side * half / 2, wallH + roofH / 2 + .05, 0);
      p.rotation.z = -side * slope; g.add(p);
    }
    const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, roofH)]);
    for (const zz of [front - .01, back + .01]) {
      const gm = new THREE.Mesh(new THREE.ShapeGeometry(tri), clad(style, w, roofH)); gm.position.set(0, wallH, zz);
      if (zz < 0) gm.rotation.y = Math.PI; gm.castShadow = true; g.add(gm);
    }
  } else if (roofKind === "shed") {                                               // one long slope, high at the street
    const rise = roofH, ang = Math.atan2(rise, d), len = Math.hypot(d + 1, rise);
    const shape = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(d / 2, rise), new THREE.Vector2(-d / 2, 0)]);
    const wedge = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {depth: w, bevelEnabled: false}), clad(style, d, rise));
    wedge.rotation.y = Math.PI / 2; wedge.position.set(-w / 2, wallH, 0); wedge.castShadow = true; g.add(wedge);
    const roof = mesh(B(w + .7, .18, len), M.roof(1, len / 1.2), 0, wallH + rise / 2 + .1, 0); roof.rotation.x = ang; g.add(roof);
  } else {                                                                        // flat: thin slab, deep overhang, parapet line
    g.add(mesh(B(w + 1.0, .26, d + 1.0), M.slab, 0, wallH + .13, 0));
    g.add(mesh(B(w + 1.0, .08, d + 1.0), M.frame, 0, wallH + .3, 0));
  }
  // windows, in the AI's chosen style
  const door = windowUnit(1.6, 2.4, "z", true); door.position.set(-w * .22, 1.2, front + .02); g.add(door);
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
  for (const sx of [-1, 1]) g.add(mesh(B(.16, 2.55, .16), M.white(), px + sx * (pw / 2 - .15), 1.5, front + 1.65));
  g.add(mesh(B(pw + .3, .16, 2.0), M.roof(1, 1), px, 2.86, front + .9));
  // garden: a front path and two shrubs
  g.add(mesh(B(1.1, .04, 4.5), M.concrete, px, .02, front + 3.6));
  for (const sx of [-1, 1]) g.add(mesh(new THREE.IcosahedronGeometry(.55, 0), M.leaf[(sx + 2) % 4], w * .2 + sx * .9, .45, front + .6));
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
  g.add(mesh(B(w + .5, .06, d + 1.3), M.frame, 0, h + .02, -.55));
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
  const roof = mesh(B(w + .5, .16, rl), M.roof(1, rl / 1.2), 0, (h + low) / 2 + .08, 0); roof.rotation.x = -ang; g.add(roof);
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
