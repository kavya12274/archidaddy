// ArchiDaddy Real world: your design placed on its actual Toronto lot, inside a Google Earth-style map
// (satellite imagery + the real 3D buildings around it). The design is drawn with Three.js as a MapLibre
// "custom layer", so it sits in the same 3D space as the neighbourhood and moves with the map camera.
import * as THREE from "three";
import { makeBuilding, makeTree, makeHedge } from "/web/architecture.js";

export function initRealWorld() {
  let map = null, layer = null, ready = null, loc = null, last = null;
  const group = new THREE.Group();

  function style() {
    return {
      version: 8, glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
      sources: {
        sat: {type: "raster", tileSize: 256, maxzoom: 19,
              tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
              attribution: "Imagery © Esri, Maxar, Earthstar Geographics"},
        ofm: {type: "vector", url: "https://tiles.openfreemap.org/planet", attribution: "© OpenStreetMap contributors · OpenFreeMap"},
      },
      layers: [
        {id: "sat", type: "raster", source: "sat", paint: {"raster-saturation": -0.05, "raster-contrast": 0.06}},
        {id: "bld", type: "fill-extrusion", source: "ofm", "source-layer": "building", minzoom: 14,
         paint: {"fill-extrusion-color": ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 7], 4, "#e9e1cf", 12, "#ddd3bd", 30, "#cfc6b4"], "fill-extrusion-opacity": 0.62,
                 "fill-extrusion-height": ["coalesce", ["get", "render_height"], 7],
                 "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
                 "fill-extrusion-vertical-gradient": true}},
        {id: "streets", type: "symbol", source: "ofm", "source-layer": "transportation_name", minzoom: 15,
         layout: {"text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 12, "symbol-placement": "line"},
         paint: {"text-color": "#fffdf7", "text-halo-color": "rgba(20,40,28,.9)", "text-halo-width": 1.5}},
      ],
    };
  }

  function makeLayer() {
    return {
      id: "archidaddy-design", type: "custom", renderingMode: "3d",
      onAdd(m, gl) {
        this.camera = new THREE.Camera();
        this.scene = new THREE.Scene();
        this.scene.add(new THREE.HemisphereLight(0xfffaf0, 0x9a8a68, 2.3));
        const sun = new THREE.DirectionalLight(0xfff3dd, 3.2); sun.position.set(-30, 60, 40); this.scene.add(sun);
        this.scene.add(group);
        this.renderer = new THREE.WebGLRenderer({canvas: m.getCanvas(), context: gl, antialias: true});
        this.renderer.autoClear = false;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      },
      render(gl, args) {
        if (!loc) return;
        const matrix = args.defaultProjectionData ? args.defaultProjectionData.mainMatrix : args;   // MapLibre 4/5
        const mc = maplibregl.MercatorCoordinate.fromLngLat([loc.lng, loc.lat], 0);
        const s = mc.meterInMercatorCoordinateUnits();
        const l = new THREE.Matrix4().makeTranslation(mc.x, mc.y, mc.z)
          .scale(new THREE.Vector3(s, -s, s))
          .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
          .multiply(new THREE.Matrix4().makeRotationY((loc.rot || 0) * Math.PI / 180));
        this.camera.projectionMatrix = new THREE.Matrix4().fromArray(matrix).multiply(l);
        this.renderer.resetState();
        this.renderer.render(this.scene, this.camera);
      },
    };
  }

  async function ensure() {
    if (ready) return ready;
    ready = (async () => {
      map = new maplibregl.Map({container: "rw", style: style(), center: [-79.36, 43.67], zoom: 16, pitch: 60, bearing: 20,
                                maxPitch: 78, antialias: true, attributionControl: {compact: true}});
      await new Promise(r => map.on("load", r));
      layer = makeLayer();
      map.addLayer(layer);
      return map;
    })();
    return ready;
  }

  // Rebuild the design for the map (same buildings as the studio, in metres, centred on the lot)
  function update(r) {
    last = r;
    while (group.children.length) group.remove(group.children[0]);
    if (!r || !r.envelope || r.envelope.stop || !r.boxes) return;
    const FR = r.envelope.lot.frontage, DP = r.envelope.lot.depth;
    const X = (x) => x - FR / 2, Z = (y) => DP / 2 - y;
    // the lot: a soft lawn with a crisp outline, so you can see your property among the neighbours
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(FR, DP), new THREE.MeshStandardMaterial({color: 0x86a873, roughness: 1, transparent: true, opacity: .92}));
    lawn.rotation.x = -Math.PI / 2; lawn.position.y = .05; group.add(lawn);
    const pts = [[0, 0], [FR, 0], [FR, DP], [0, DP], [0, 0]].map(([x, y]) => new THREE.Vector3(X(x), .12, Z(y)));
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({color: 0xD9A441})));
    const failing = new Set((r.results || []).filter(x => x.status === "FAIL").map(x => x.part));
    for (const b of r.boxes) {
      const bad = b.part === "suite" ? failing.has("Garden suite") : failing.has("Main house");
      group.add(makeBuilding(b.part, b, X, Z, {bad, style: (r.design && r.design.style) || {}}));
    }
    const back = Math.max(...r.boxes.map(b => b.y1));
    group.add(makeTree(X(1.2), Z(-1.2), 1.1, 0), makeTree(X(FR - 1.2), Z(-1.2), .95, 1));
    group.add(makeHedge(X(.3), Z(back + .5), X(.3), Z(DP - .4)), makeHedge(X(FR - .3), Z(back + .5), X(FR - .3), Z(DP - .4)));
    if (map) map.triggerRepaint();
  }

  function hideNeighboursOnLot() {                         // hide existing 3D buildings that stand on your lot
    if (!map || !loc || !last?.envelope?.lot) return;
    const FR = last.envelope.lot.frontage, DP = last.envelope.lot.depth;
    const mPerDegLat = 111320, mPerDegLng = 111320 * Math.cos(loc.lat * Math.PI / 180), a = (loc.rot || 0) * Math.PI / 180;
    const corner = (x, y) => {                              // lot metres (x right, y toward the back) -> lng/lat
      const ex = x * Math.cos(a) + y * Math.sin(a), ny = -x * Math.sin(a) + y * Math.cos(a);
      return [loc.lng + ex / mPerDegLng, loc.lat + ny / mPerDegLat];
    };
    const ring = [[-FR / 2, -DP / 2], [FR / 2, -DP / 2], [FR / 2, DP / 2], [-FR / 2, DP / 2], [-FR / 2, -DP / 2]].map(([x, y]) => corner(x, y));
    // Hide the 3D buildings that stand on your lot (like a teardown), found by what's drawn over the lot's corners.
    const clear = () => {
      try {
        map.setFilter("bld", null);
        const px = ring.slice(0, 4).map(c => map.project(c));
        const xs = px.map(p => p.x), ys = px.map(p => p.y);
        const hits = map.queryRenderedFeatures([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], {layers: ["bld"]});
        const inside = (lng, lat) => {                      // point-in-lot test, in lot metres
          const dx = (lng - loc.lng) * mPerDegLng, dy = (lat - loc.lat) * mPerDegLat;
          const x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a);
          return Math.abs(x) <= FR / 2 + 1 && Math.abs(y) <= DP / 2 + 1;
        };
        const ids = [...new Set(hits.filter(f => {
          const g = f.geometry, pts = g.type === "Polygon" ? g.coordinates[0] : g.type === "MultiPolygon" ? g.coordinates[0][0] : [];
          if (!pts.length) return false;
          const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
          return inside(cx, cy);
        }).map(f => f.id).filter(id => id !== undefined && id !== null))];
        if (ids.length) map.setFilter("bld", ["!", ["in", ["id"], ["literal", ids]]]);
      } catch (e) {}
    };
    map.once("idle", clear);
  }

  async function show(location, result) {
    await ensure();
    map.resize();
    if (location) loc = {...(loc || {}), ...location};
    if (!loc) loc = {lat: 43.674091, lng: -79.353524, rot: -17};     // Hogarth Ave, Riverdale (a typical home street)
    if (loc.rot === undefined) loc.rot = -17;               // Toronto's street grid is turned about 17°
    update(result || last);
    map.once("moveend", hideNeighboursOnLot);
    map.flyTo({center: [loc.lng, loc.lat], zoom: 19.7, pitch: 66, bearing: (loc.rot || 0) + 25, duration: 3200, essential: true});
  }
  function rotate(deg) { if (!loc) return; loc.rot = ((loc.rot || 0) + deg) % 360; hideNeighboursOnLot(); map?.triggerRepaint(); }
  function setLocation(location) { loc = {...(loc || {}), ...location}; }

  return {ensure, show, update, rotate, setLocation, resize: () => map?.resize(), location: () => loc};
}
