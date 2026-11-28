// ArchiDaddy Blueprint: an orthographic drawing set made straight from the design numbers.
//   Site plan (from above), front elevation (from the street) and side elevation (from the side),
//   in classic blueprint style: white linework on blue, dimension lines, a scale bar, north arrow and title block.
// Everything is measured from the engine's boxes, so the drawing always matches the 3D model.
const NAMES = {house: "MAIN HOUSE", addition: "REAR ADDITION", suite: "GARDEN SUITE"};
const f1 = (n) => (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, "");

export function blueprintSVG(r, view = "plan") {
  if (!r || !r.envelope || r.envelope.stop || !r.boxes) return `<svg viewBox="0 0 800 500"><text x="400" y="250" fill="#fff" text-anchor="middle">Design something first.</text></svg>`;
  const FR = r.envelope.lot.frontage, DP = r.envelope.lot.depth, env = r.envelope;
  const boxes = r.boxes, style = (r.design && r.design.style) || {};
  const W = 1400, H = 900, M = 110;
  let out = [];
  const line = (x1, y1, x2, y2, cls = "ln") => out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls}"/>`);
  const rect = (x, y, w, h, cls = "ln") => out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" class="${cls}"/>`);
  const text = (x, y, t, cls = "tx", anchor = "middle", rot = 0) =>
    out.push(`<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}"${rot ? ` transform="rotate(${rot} ${x} ${y})"` : ""}>${t}</text>`);
  // a dimension line with ticks and its measurement in metres
  const dim = (x1, y1, x2, y2, label, off = 0) => {
    const vert = Math.abs(x1 - x2) < .5;
    const ox = vert ? off : 0, oy = vert ? 0 : off;
    line(x1 + ox, y1 + oy, x2 + ox, y2 + oy, "dm");
    for (const [x, y] of [[x1, y1], [x2, y2]]) {
      line(x + ox - 6, y + oy + 6, x + ox + 6, y + oy - 6, "dm");
      if (off) line(x, y, x + ox, y + oy, "ex");
    }
    vert ? text(x1 + ox - 10, (y1 + y2) / 2, `${label} m`, "dmt", "middle", -90) : text((x1 + x2) / 2, y1 + oy - 10, `${label} m`, "dmt");
  };

  if (view === "plan") {
    const s = Math.min((W - 2 * M - 260) / FR, (H - 2 * M) / DP);
    const ox = M + 120, oy = M;                                  // back of lot at the top, street at the bottom
    const px = (x) => ox + x * s, py = (y) => oy + (DP - y) * s;
    rect(px(0), py(DP), FR * s, DP * s, "lot");
    // buildable space (dashed)
    const m = env.main;
    rect(px(m.x0), py(m.y1), (m.x1 - m.x0) * s, (m.y1 - m.y0) * s, "env");
    text(px((m.x0 + m.x1) / 2), py(m.y1) - 8, "BUILDABLE SPACE", "small");
    // buildings, hatched, with their names and sizes
    for (const b of boxes) {
      rect(px(b.x0), py(b.y1), (b.x1 - b.x0) * s, (b.y1 - b.y0) * s, b.part === "suite" ? "bld2" : "bld");
      if (b.part === "house" && style.roof !== "flat") line(px((b.x0 + b.x1) / 2), py(b.y0), px((b.x0 + b.x1) / 2), py(b.y1), "ridge");   // roof ridge
      text(px((b.x0 + b.x1) / 2), py((b.y0 + b.y1) / 2) - 6, b.label || NAMES[b.part], "lbl");
      text(px((b.x0 + b.x1) / 2), py((b.y0 + b.y1) / 2) + 14, `${f1(b.x1 - b.x0)} × ${f1(b.y1 - b.y0)} m · ${b.storeys} storey${b.storeys > 1 ? "s" : ""}`, "small");
    }
    // lot dimensions + setbacks
    dim(px(0), py(0), px(FR), py(0), f1(FR), 46);
    dim(px(0), py(0), px(0), py(DP), f1(DP), -56);
    const h = boxes.find(b => b.part === "house");
    if (h) {
      dim(px(FR), py(0), px(FR), py(h.y0), f1(h.y0), 40);
      dim(px(0), py(h.y0 + 2), px(h.x0), py(h.y0 + 2), f1(h.x0), 0);
      const back = Math.max(...boxes.filter(b => b.part !== "suite").map(b => b.y1));
      dim(px(FR), py(back), px(FR), py(DP), f1(DP - back), 40);
    }
    text(px(FR / 2), py(0) + 92, "STREET", "lbl");
    line(px(-2), py(0) + 70, px(FR + 2), py(0) + 70, "st");
    // north arrow + scale bar
    const nx = W - M - 60, ny = M + 60;
    out.push(`<path d="M ${nx} ${ny - 34} L ${nx + 14} ${ny + 18} L ${nx} ${ny + 8} L ${nx - 14} ${ny + 18} Z" class="na"/>`);
    text(nx, ny - 44, "N", "lbl");
    const sb = 5 * s, sx = W - M - 60 - sb / 2, sy = ny + 70;
    rect(sx, sy, sb, 8, "sb"); text(sx + sb / 2, sy + 28, "5 m", "small");
  } else {
    // elevations: front (looking from the street) or side (looking from the left side)
    const front = view === "front";
    const span = front ? FR : DP;
    const top = Math.max(env.main.h, ...boxes.map(b => b.h)) + 2;
    const s = Math.min((W - 2 * M - 260) / (span + 6), (H - 2 * M - 120) / top);
    const ox = M + 140, gy = H - M - 90;                         // ground line
    const px = (u) => ox + (u + 3) * s, pz = (z) => gy - z * s;
    line(px(-3), gy, px(span + 3), gy, "gl");
    for (let i = 0; i < 40; i++) line(px(-3) + i * ((span + 6) * s / 40), gy, px(-3) + i * ((span + 6) * s / 40) - 10, gy + 12, "ex");
    // height limit (dashed)
    line(px(0), pz(env.main.h), px(span), pz(env.main.h), "envl");
    text(px(span) + 8, pz(env.main.h) + 4, `MAX ${f1(env.main.h)} m`, "small", "start");
    // draw buildings back-to-front so the nearest is on top
    const order = [...boxes].sort((a, b) => front ? b.y0 - a.y0 : a.x0 - b.x0);
    for (const b of order) {
      const u0 = front ? b.x0 : b.y0, u1 = front ? b.x1 : b.y1, w = u1 - u0;
      const wall = b.part === "house" && style.roof !== "flat" ? Math.max(2.6, b.h - Math.max(1.2, b.h - Math.min(b.h - 1.2, b.storeys * 3))) : b.h;
      rect(px(u0), pz(wall), w * s, wall * s, b.part === "suite" ? "bld2f" : "bldf");
      // roof profile
      if (b.part === "house" && style.roof !== "flat") {
        if (front && style.roof !== "shed") out.push(`<polyline points="${px(u0 - .5)},${pz(wall - .3)} ${px(u0 + w / 2)},${pz(b.h)} ${px(u1 + .5)},${pz(wall - .3)}" class="roof"/>`);
        else rect(px(u0 - .5), pz(b.h), (w + 1) * s, (b.h - wall) * s, "roofr");
      } else if (b.part === "suite") {
        out.push(`<polyline points="${px(u0)},${pz(b.h * .82)} ${px(u1)},${pz(b.h)}" class="roof"/>`);
      } else line(px(u0 - .4), pz(b.h), px(u1 + .4), pz(b.h), "roof");
      // floor lines + windows
      for (let f = 1; f < b.storeys; f++) line(px(u0), pz(wall / b.storeys * f), px(u1), pz(wall / b.storeys * f), "ex");
      const fh = wall / b.storeys;
      for (let f = 0; f < b.storeys; f++) {
        const n = Math.max(1, Math.floor(w / 3)), gap = w / n;
        for (let i = 0; i < n; i++) {
          const ww = Math.min(1.4, gap * .5), wx = u0 + gap * (i + .5) - ww / 2;
          const isDoor = f === 0 && i === 0 && b.part !== "addition" && front;
          rect(px(wx), pz(f * fh + (isDoor ? 2.2 : fh * .78)), ww * s, (isDoor ? 2.2 : fh * .45) * s, isDoor ? "door" : "win");
        }
      }
      dim(px(u0), pz(0), px(u1), pz(0), f1(w), 44 + (b.part === "suite" ? 30 : 0));
      dim(px(u1), pz(0), px(u1), pz(b.h), f1(b.h), 30);
      const hidden = order.slice(order.indexOf(b) + 1).some(n => (front ? n.x0 : n.y0) <= u0 + .1 && (front ? n.x1 : n.y1) >= u1 - .1 && n.h >= b.h - .1);
      if (!hidden) text(px(u0 + w / 2), pz(b.h) - 14, b.label || NAMES[b.part], "lbl");
    }
    // parts hidden behind a nearer building: dashed outline (architectural "hidden line"), labelled
    for (const b of order.slice(0, -1)) {
      const u0 = front ? b.x0 : b.y0, u1 = front ? b.x1 : b.y1;
      const near = order.slice(order.indexOf(b) + 1);
      const covered = near.some(n => (front ? n.x0 : n.y0) <= u0 + .1 && (front ? n.x1 : n.y1) >= u1 - .1 && n.h >= b.h - .1);
      if (covered) {
        rect(px(u0), pz(b.h), (u1 - u0) * s, b.h * s, "hid");
        text(px((u0 + u1) / 2), pz(b.h * .5), `${b.label || NAMES[b.part]} (BEHIND)`, "small");
      }
    }
    if (front) { line(px(0), gy + 4, px(0), gy - 8, "ln"); line(px(span), gy + 4, px(span), gy - 8, "ln"); text(px(0), gy + 26, "LOT LINE", "small"); text(px(span), gy + 26, "LOT LINE", "small"); }
  }
  // title block
  const titles = {plan: "SITE PLAN", front: "FRONT ELEVATION", side: "SIDE ELEVATION"};
  const tb = view === "plan" ? [W - M - 330, H - M - 80] : [W - M - 330, M - 50];   // elevations: top corner, clear of the ground line
  rect(tb[0], tb[1], 330, 80, "tb"); line(tb[0], tb[1] + 34, tb[0] + 330, tb[1] + 34, "ln");
  text(tb[0] + 14, tb[1] + 24, `ARCHIDADDY · ${titles[view]}`, "tbt", "start");
  text(tb[0] + 14, tb[1] + 56, `LOT ${f1(FR)} × ${f1(DP)} m · ${r.envelope.lot.label || ""}`, "small", "start");
  text(tb[0] + 14, tb[1] + 72, "CONCEPT DESIGN · NOT FOR CONSTRUCTION", "small", "start");
  const css = `<style>
    .ln{stroke:#e8f1ff;stroke-width:2;fill:none}.lot{stroke:#fff;stroke-width:3;fill:none}
    .env{stroke:#9ec7ff;stroke-width:1.6;stroke-dasharray:10 8;fill:none}.envl{stroke:#9ec7ff;stroke-width:1.6;stroke-dasharray:10 8}
    .bld{stroke:#fff;stroke-width:2.6;fill:url(#hatch)}.bld2{stroke:#fff;stroke-width:2.6;fill:url(#hatch2)}.bldf{stroke:#fff;stroke-width:2.6;fill:#163f72}.bld2f{stroke:#fff;stroke-width:2.6;fill:#1a477d}.hid{stroke:#cfe3ff;stroke-width:1.6;stroke-dasharray:7 6;fill:none}
    .ridge{stroke:#e8f1ff;stroke-width:1.4;stroke-dasharray:4 5}.roof{stroke:#fff;stroke-width:2.6;fill:none}.roofr{stroke:#fff;stroke-width:2;fill:rgba(255,255,255,.1)}
    .win{stroke:#cfe3ff;stroke-width:1.6;fill:rgba(180,215,255,.18)}.door{stroke:#fff;stroke-width:1.8;fill:rgba(255,255,255,.12)}
    .dm{stroke:#ffd27a;stroke-width:1.4}.ex{stroke:#9ec7ff;stroke-width:1}.st{stroke:#e8f1ff;stroke-width:2;stroke-dasharray:24 12}
    .gl{stroke:#fff;stroke-width:3}.na{fill:#fff}.sb{fill:#fff}.tb{stroke:#fff;stroke-width:2;fill:rgba(255,255,255,.05)}
    .tx,.lbl,.small,.dmt,.tbt{font-family:"SF Mono",Menlo,monospace;fill:#fff}.lbl{font-size:15px;font-weight:700;letter-spacing:.08em}
    .small{font-size:12px;fill:#cfe3ff;letter-spacing:.04em}.dmt{font-size:13px;fill:#ffd27a;font-weight:700}.tbt{font-size:15px;font-weight:800;letter-spacing:.1em}
  </style>
  <defs><pattern id="hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="10" stroke="rgba(255,255,255,.35)" stroke-width="1.5"/></pattern>
    <pattern id="hatch2" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="8" stroke="rgba(255,210,122,.4)" stroke-width="1.5"/></pattern>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255,255,255,.06)" stroke-width="1"/></pattern></defs>`;
  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${css}<rect width="${W}" height="${H}" fill="#123a6b"/><rect width="${W}" height="${H}" fill="url(#grid)"/>
    <rect x="30" y="30" width="${W - 60}" height="${H - 60}" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="2"/>${out.join("")}</svg>`;
}
