// ArchiDaddy cost & value estimate, worked out by code from the design (areas, storeys, materials), never by the AI.
// Rates are rough 2026 Toronto figures for custom low-rise homes, for early planning only; real quotes vary.

const CLADDING = {brick: ["Brick veneer", 185], cedar: ["Cedar siding", 150], white: ["Stucco / render", 115], charcoal: ["Fibre-cement panels", 165], paint: ["Painted lap siding", 95]};
const ROOFING = {shingles: ["Asphalt shingles", 62], metal: ["Standing-seam metal", 125], flat: ["Flat roof membrane", 140]};
const SELL_PER_M2 = [9000, 11500];          // new, finished Toronto house area (about $835–$1,070 per sq ft)
const SUITE_PER_M2 = [5500, 7500];          // value a garden suite / addition space adds

const EXTRAS = {solar_panels: ["Solar panels", 26000, .6], roof_deck: ["Roof terrace", 48000, 1.1], green_roof: ["Green roof", 0, .5], skylights: ["Skylights", 7000, .8],
  front_balcony: ["Balcony", 16000, .9], flower_garden: ["Flower garden", 5000, .7], vegetable_garden: ["Vegetable garden", 3500, .3], pool: ["Pool", 85000, .5],
  hot_tub: ["Hot tub", 16000, .4], pergola: ["Pergola", 12000, .6], patio: ["Patio", 15000, .8], fence: ["Fence", 11000, .7], trees: ["Trees", 3000, .9],
  fire_pit: ["Fire pit", 4500, .5], playground: ["Swing set", 3500, .1]};    // [name, cost, share of the cost it adds to the sale price]
const money = (n) => n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n / 1000).toLocaleString()}K`;
export const fmtMoney = money;

export function estimate(r, lotPrice) {
  if (!r || !r.boxes || !r.boxes.length) return null;
  const st = (r.design && r.design.style) || {};
  let gfa = 0, foot = 0, wall = 0, roof = 0, mainGfa = 0, extraGfa = 0;
  for (const b of r.boxes) {
    const w = b.x1 - b.x0, d = b.y1 - b.y0, a = w * d;
    gfa += a * b.storeys; foot += a;
    const wallH = Math.min(b.h, b.storeys * 3.1);
    wall += 2 * (w + d) * wallH * 0.82;                     // walls minus about 18% windows
    roof += a * (b.part === "house" && st.roof !== "flat" ? 1.18 : 1.05);
    if (b.part === "house") mainGfa += a * b.storeys; else extraGfa += a * b.storeys;
  }
  const clad = st.wall_color ? CLADDING.paint : CLADDING[st.cladding] || CLADDING.cedar;
  const roofing = st.roof === "flat" ? ROOFING.flat : (st.roof === "shed" || (st.roof_color && st.windows !== "classic")) ? ROOFING.metal : ROOFING.shingles;
  const windows = Math.max(6, Math.round(gfa / 11));
  const items = [
    ["Foundation & concrete", foot * 420],
    ["Framing: lumber & sheathing", gfa * 340],
    [`Exterior: ${clad[0]}`, wall * clad[1]],
    [`Roof: ${roofing[0]}`, roof * roofing[1]],
    [`Windows & doors (${windows} windows)`, windows * 1650 + 2 * 2800],
    ["Insulation & drywall", gfa * 165],
    ["Interior: floors, kitchen, baths", gfa * 940],
    ["Plumbing, electrical, heating", gfa * 640],
  ];
  let extraValue = 0;
  for (const f of st.features || []) {
    const x = EXTRAS[f]; if (!x) continue;
    const cost = f === "green_roof" ? foot * 260 : x[1];
    items.push([`Extra: ${x[0]}`, cost]); extraValue += cost * x[2];
  }
  items.forEach((it, i) => items[i] = [it[0], Math.round(it[1] / 100) * 100]);
  const materials = items.reduce((s, [, v]) => s + v, 0);
  const labour = materials * 0.85, fees = (materials + labour) * 0.08;
  const build = (materials + labour + fees) * 1.10;          // plus 10% contingency
  const low = build * 0.88, high = build * 1.15;
  const sell = [mainGfa * SELL_PER_M2[0] + extraGfa * SUITE_PER_M2[0] + extraValue, mainGfa * SELL_PER_M2[1] + extraGfa * SUITE_PER_M2[1] + extraValue];
  const out = {gfa: Math.round(gfa), items, materials, labour: Math.round(labour), fees: Math.round(fees), contingency: Math.round(build - (materials + labour + fees)),
               build: Math.round(build), range: [Math.round(low), Math.round(high)], perM2: Math.round(build / gfa), sell: sell.map(Math.round)};
  if (lotPrice) {
    out.lotPrice = lotPrice;
    out.total = [lotPrice + low, lotPrice + high].map(Math.round);
    out.profit = [sell[0] - (lotPrice + high), sell[1] - (lotPrice + low)].map(Math.round);
  }
  return out;
}

export function costCard(e) {
  if (!e) return "";
  return `<details class="costs" open><summary><span class="eyebrow">Cost & value estimate</span><b>${money(e.range[0])}–${money(e.range[1])}</b><span class="note">to build</span></summary>
    <div class="cgrid">
      <div><span>Materials</span><b>${money(e.materials)}</b></div>
      <div><span>Labour & contractor</span><b>${money(e.labour)}</b></div>
      <div><span>Design & city fees</span><b>${money(e.fees)}</b></div>
      <div><span>Contingency (10%)</span><b>${money(e.contingency)}</b></div>
    </div>
    <div class="clist">${e.items.map(([k, v]) => `<div><span>${k}</span><b>${money(v)}</b></div>`).join("")}</div>
    <div class="sell"><span>Could sell for</span><b>${money(e.sell[0])}–${money(e.sell[1])}</b></div>
    ${e.lotPrice ? `<div class="sell"><span>Lot + build</span><b>${money(e.total[0])}–${money(e.total[1])}</b></div>
      <div class="sell ${e.profit[1] > 0 ? "up" : "down"}"><span>Possible profit</span><b>${money(Math.max(e.profit[0], -9e9))} to ${money(e.profit[1])}</b></div>` : ""}
    <div class="note">About $${e.perM2.toLocaleString()} per m² for ${e.gfa} m². Rough 2026 Toronto estimate for planning, not a quote.</div>
  </details>`;
}
