// ArchiDaddy Explore: a Google Earth-style Toronto map (satellite imagery + 3D buildings) with glowing pins
// for available lots. Pick a lot (click or voice) to see its details, what fits on it, rough costs and the
// listing contact, then "Design here" sends it to the 3D designer.
// Lot data is SAMPLE data for the demo (web/lots.json).
const fmt$ = (n) => n >= 1e6 ? `$${(n / 1e6).toFixed(2).replace(/0$/, "")}M` : `$${Math.round(n / 1000)}K`;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
const COST_LOW = 3800, COST_HIGH = 4800;            // rough Toronto build cost per m² (custom low-rise), for estimates only

export function initExplore({onDesignHere, speak, reply}) {
  let map = null, lots = [], markers = [], selected = null, spinning = false, ready = null, filter = null;
  const el = (id) => document.getElementById(id);

  async function ensure() {
    if (ready) return ready;
    ready = (async () => {
      lots = (await (await fetch("/web/lots.json")).json()).lots;
      map = new maplibregl.Map({
        container: "map", antialias: true, attributionControl: {compact: true},
        center: [-79.39, 43.68], zoom: 9.6, pitch: 20, bearing: 0, maxPitch: 75,
        style: {
          version: 8,
          glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
          sources: {
            sat: {type: "raster", tileSize: 256, maxzoom: 19,
                  tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
                  attribution: "Imagery © Esri, Maxar, Earthstar Geographics"},
            ofm: {type: "vector", url: "https://tiles.openfreemap.org/planet", attribution: "© OpenStreetMap contributors · OpenFreeMap"},
          },
          layers: [
            {id: "sat", type: "raster", source: "sat", paint: {"raster-saturation": -0.1, "raster-contrast": 0.08, "raster-brightness-max": 0.95}},
            {id: "bld", type: "fill-extrusion", source: "ofm", "source-layer": "building", minzoom: 13,
             paint: {"fill-extrusion-color": "#f4ecda", "fill-extrusion-opacity": 0.62,
                     "fill-extrusion-height": ["coalesce", ["get", "render_height"], 7],
                     "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0]}},
            {id: "roads", type: "line", source: "ofm", "source-layer": "transportation", minzoom: 12,
             filter: ["in", ["get", "class"], ["literal", ["primary", "secondary", "trunk", "motorway"]]],
             paint: {"line-color": "rgba(248,244,234,.35)", "line-width": 1.2}},
            {id: "places", type: "symbol", source: "ofm", "source-layer": "place", maxzoom: 14,
             filter: ["in", ["get", "class"], ["literal", ["suburb", "neighbourhood", "quarter"]]],
             layout: {"text-field": ["get", "name"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-transform": "uppercase", "text-letter-spacing": 0.12},
             paint: {"text-color": "#fffdf7", "text-halo-color": "rgba(20,40,28,.85)", "text-halo-width": 1.4}},
          ],
        },
      });
      await new Promise(r => map.on("load", r));
      for (const lot of lots) {
        const m = document.createElement("button");
        m.className = "pin"; m.title = lot.name;
        m.innerHTML = `<span class="pulse"></span><span class="dot"></span><span class="tag">${fmt$(lot.price)}</span>`;
        m.onclick = (e) => { e.stopPropagation(); select(lot.id); };
        markers.push({lot, el: m, mk: new maplibregl.Marker({element: m, anchor: "bottom"}).setLngLat([lot.lng, lot.lat]).addTo(map)});
      }
      map.on("dragstart", () => { spinning = false; });
      return map;
    })();
    return ready;
  }

  function spin() {                                          // slow orbit in overview, like Google Earth
    if (!spinning || !map) return;
    map.setBearing((map.getBearing() + 0.06) % 360);
    requestAnimationFrame(spin);
  }

  async function overview(say = true) {
    await ensure();
    selected = null; el("lotcard").style.display = "none";
    markers.forEach(m => m.el.classList.remove("sel"));
    map.flyTo({center: [-79.39, 43.69], zoom: 11.2, pitch: 58, bearing: -17, duration: 3200, essential: true});
    setTimeout(() => { spinning = true; spin(); }, 3300);
    const shown = visible();
    if (say) speak(`Here are ${shown.length} lots available in Toronto${filter ? " matching your search" : ""}. Tap one, or say a neighbourhood.`);
  }

  function visible() { return lots.filter(l => !filter || filter(l)); }
  function applyFilter(fn, label) {
    filter = fn;
    markers.forEach(m => { m.el.style.display = !fn || fn(m.lot) ? "" : "none"; });
    el("filterchip").textContent = label || "All lots";
  }

  async function select(id, say = false) {
    await ensure();
    const lot = lots.find(l => l.id === id);
    if (!lot) return;
    spinning = false; selected = lot;
    markers.forEach(m => m.el.classList.toggle("sel", m.lot.id === id));
    map.flyTo({center: [lot.lng, lot.lat], zoom: 18.2, pitch: 66, bearing: map.getBearing() + 40, duration: 3600, essential: true});
    const area = Math.round(lot.frontage * lot.depth);
    const card = el("lotcard");
    card.innerHTML = `
      <div class="eyebrow">${esc(lot.status)} · ${esc(lot.area)}</div>
      <h2>${esc(lot.name)}</h2>
      <div class="price">${fmt$(lot.price)}</div>
      <p class="muted">${esc(lot.blurb)}</p>
      <div class="facts">
        <div><span>Lot</span><b>${lot.frontage} × ${lot.depth} m</b></div>
        <div><span>Area</span><b>${area} m²</b></div>
        <div><span>Zone</span><b>${esc(lot.zone)}</b></div>
        <div><span>$ per m²</span><b>$${Math.round(lot.price / area).toLocaleString()}</b></div>
      </div>
      <div class="fit" id="fitbox"><span class="spinner"></span> Designing what fits…</div>
      <div class="contact"><div><span>Listing</span><b>${esc(lot.agent)}</b></div><a class="btn" href="tel:${esc(lot.phone)}">📞 ${esc(lot.phone)}</a></div>
      <div class="row"><button class="btn primary" id="designhere">✦ Design here</button><button class="btn" id="emptyhere">◻ Empty lot</button><button class="btn" id="nextlot">Next →</button></div>
      <div class="note">Sample listing for the demo. Real listings would come from a licensed listings partner.</div>`;
    card.style.display = "block";
    el("designhere").onclick = () => designHere();
    el("emptyhere").onclick = () => designHere(true);
    el("nextlot").onclick = () => { const v = visible(); select(v[(v.indexOf(lot) + 1) % v.length].id, true); };
    let fit = null;
    try {
      fit = await (await fetch("/api/lotcheck", {method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({lot: lotAnswers(lot)})})).json();
    } catch (e) {}
    if (selected !== lot) return;
    const gfa = fit?.stats?.gfa || 0, suite = fit?.boxes?.find(b => b.part === "suite");
    lot._fit = fit;
    el("fitbox").innerHTML = gfa ? `
      <div class="eyebrow">What fits (designed by ArchiDaddy)</div>
      <div class="fitline"><b>${Math.round(gfa)} m²</b> of homes · ${suite ? `garden suite ${Math.round((suite.x1 - suite.x0) * (suite.y1 - suite.y0) * suite.storeys)} m² ✓` : "no garden suite"}</div>
      <div class="fitline muted">Build cost ≈ ${fmt$(gfa * COST_LOW)}–${fmt$(gfa * COST_HIGH)} · Total ≈ ${fmt$(lot.price + gfa * COST_LOW)}–${fmt$(lot.price + gfa * COST_HIGH)}</div>`
      : `<div class="fitline muted">Couldn't size this lot.</div>`;
    if (say) speak(`${lot.name}, in ${lot.area}. ${lot.status}, ${fmt$(lot.price).replace("$", "").replace("M", " million")} dollars. It's ${lot.frontage} by ${lot.depth} metres${gfa ? `, and fits about ${Math.round(gfa)} square metres of home${suite ? " including a garden suite" : ""}` : ""}. Say design here to start designing.`);
  }

  function lotAnswers(lot) {
    const a = {zone: lot.zone, zone_label: lot.zone_label, ht: lot.ht ?? 10, lot_frontage: lot.frontage, lot_depth: lot.depth,
               lot_area: Math.round(lot.frontage * lot.depth * 10) / 10, building_type: "Detached house", d: 0.6, coverage_overlay: "none"};
    if (lot.st) a.st = lot.st;
    const f = /f([\d.]+)/.exec(lot.zone_label || ""), ar = /a(\d+)/.exec(lot.zone_label || "");
    if (f) a.f = +f[1]; if (ar) a.a = +ar[1];
    return a;
  }

  function designHere(empty = false) {
    if (!selected) { speak("Pick a lot first."); return; }
    const fit = selected._fit?.design;
    onDesignHere({lot: lotAnswers(selected), house: fit?.house, addition: fit?.addition, suite: fit?.suite}, selected, empty);
  }

  // ---------------------------------------------------------------- voice / text commands for the map
  const AREAS = ["leslieville", "riverdale", "danforth", "junction", "roncesvalles", "leaside", "east york", "bloor west", "wychwood",
                 "beaches", "willowdale", "cliffside", "scarborough", "mimico", "etobicoke", "north york", "high park"];
  function isMapCommand(text) {
    const t = text.toLowerCase();
    return /\b(explore|map|lots?|land|propert(y|ies)|for sale|listings?|cheapest|biggest|largest|fly|take me|zoom out|show me|available|neighbou?rhood|design here|next lot|contact|call)\b/.test(t)
        || AREAS.some(a => t.includes(a));
  }
  async function command(text) {
    const t = text.toLowerCase();
    await ensure();
    if (/design here|design (on )?this lot|build here/.test(t)) return designHere();
    if (/next lot/.test(t) && selected) { const v = visible(); return select(v[(v.indexOf(selected) + 1) % v.length].id, true); }
    if (/contact|call|phone|agent/.test(t) && selected) { speak(`The listing is with ${selected.agent}. Their number is ${selected.phone.split("").join(" ")}.`); return; }
    const money = /under \$?([\d.]+)\s*(m|million|k|thousand)?/.exec(t);
    let fn = null, label = null;
    if (money) {
      let cap = +money[1]; const u = money[2] || (cap < 20 ? "m" : "k");
      cap *= /^m/.test(u) ? 1e6 : 1e3;
      fn = (l) => l.price <= cap; label = `Under ${fmt$(cap)}`;
    }
    if (/garden suite|suite/.test(t)) { const prev = fn; fn = (l) => (!prev || prev(l)) && l.depth >= 35; label = (label ? label + " · " : "") + "Room for a garden suite"; }
    const area = AREAS.find(a => t.includes(a));
    if (area) { const prev = fn; fn = (l) => (!prev || prev(l)) && (l.area + " " + l.name).toLowerCase().includes(area.split(" ")[0]); label = (label ? label + " · " : "") + area.replace(/\b\w/g, c => c.toUpperCase()); }
    applyFilter(fn, label);
    const v = visible();
    if (!v.length) { speak("I couldn't find a lot like that. Showing all lots instead."); applyFilter(null); return overview(false); }
    if (/cheapest|lowest/.test(t)) return select(v.reduce((a, b) => a.price < b.price ? a : b).id, true);
    if (/biggest|largest|widest/.test(t)) return select(v.reduce((a, b) => a.frontage * a.depth > b.frontage * b.depth ? a : b).id, true);
    if (v.length === 1 || area) return select(v[0].id, true);
    return overview(true);
  }
  async function structured(c) {                               // from VoiceOS: {area, max_price, lot_id, view}
    const words = [c.view === "cheapest" ? "cheapest" : "", c.view === "biggest" ? "biggest" : "", c.area || "",
                   c.max_price ? `under ${c.max_price}` : "", "lots"].join(" ");
    if (c.lot_id) return select(c.lot_id, true);
    return command(words);
  }

  return {ensure, overview, select, command, structured, isMapCommand, designHere, resize: () => map?.resize()};
}
