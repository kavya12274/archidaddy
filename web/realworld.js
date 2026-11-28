// ArchiDaddy Real world: your design placed on its actual Toronto lot, inside a Google Earth-style map
// (satellite imagery + the real 3D buildings around it). The design is drawn with Three.js as a MapLibre
// "custom layer", so it sits in the same 3D space as the neighbourhood and moves with the map camera.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { makeBuilding, makeTree, makeHedge } from "/web/architecture.js";

function canvasTexture(draw, n) {
  const c = document.createElement("canvas"); c.width = c.height = n; draw(c.getContext("2d"), n);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const grassBase = canvasTexture((g, n) => {
  g.fillStyle = "#6f8f58"; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 30000; i++) { const v = Math.random(); g.fillStyle = v < .5 ? "rgba(84,116,66,.5)" : v < .85 ? "rgba(132,164,98,.4)" : "rgba(176,180,120,.3)"; g.fillRect(Math.random() * n, Math.random() * n, 2, 3); }
  for (let y = 0; y < n; y += 32) { g.fillStyle = y % 64 ? "rgba(255,255,255,.035)" : "rgba(0,0,0,.035)"; g.fillRect(0, y, n, 32); }   // mowing stripes
}, 256);
const GRASS = (w, h) => { const t = grassBase.clone(); t.needsUpdate = true; t.repeat.set(w / 6, h / 6); return t; };
const SHADOW = new THREE.MeshBasicMaterial({transparent: true, depthWrite: false, map: canvasTexture((g, n) => {
  const grd = g.createRadialGradient(n / 2, n / 2, n * .15, n / 2, n / 2, n * .5);
  grd.addColorStop(0, "rgba(0,0,0,.42)"); grd.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = grd; g.fillRect(0, 0, n, n);
}, 128)});

export function initRealWorld() {
  let map = null, layer = null, ready = null, loc = null, last = null;
  const group = new THREE.Group();

  function style() {
    return {
      version: 8, glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
      sources: {
        sat: {type: "raster", tileSize: 256, maxzoom: 20,
              tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
              attribution: "Imagery © Esri, Maxar, Earthstar Geographics"},
        ofm: {type: "vector", url: "https://tiles.openfreemap.org/planet", attribution: "© OpenStreetMap contributors · OpenFreeMap"},
      },
      layers: [
        {id: "sat", type: "raster", source: "sat", paint: {"raster-saturation": 0.05, "raster-contrast": 0.08, "raster-resampling": "linear"}},
        {id: "bld", type: "fill-extrusion", source: "ofm", "source-layer": "building", minzoom: 14, layout: {visibility: "none"},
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
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
        try { this.scene.environment = new THREE.PMREMGenerator(this.renderer).fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = .6; } catch (e) {}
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
    // empty the plot: fresh lawn over whatever stands there now (it reads as a cleared lot in the photo)
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(FR, DP), new THREE.MeshStandardMaterial({map: GRASS(FR, DP), roughness: 1}));
    lawn.rotation.x = -Math.PI / 2; lawn.position.y = .06; group.add(lawn);
    const house = r.boxes.find(b => b.part === "house");
    if (house) {                                                   // driveway + front walk, like the neighbours'
      const dw = Math.min(3.2, Math.max(2.4, FR - (house.x1 - house.x0) - .4));
      const drive = new THREE.Mesh(new THREE.PlaneGeometry(2.8, house.y0 + 1), new THREE.MeshStandardMaterial({color: 0xc9c4b8, roughness: .9}));
      drive.rotation.x = -Math.PI / 2; drive.position.set(X(FR - 1.6), .08, Z((house.y0 + 1) / 2)); group.add(drive);
    }
    // soft ground shadows under each building, so it sits naturally on the photo
    for (const b of r.boxes) {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry((b.x1 - b.x0) + 2.4, (b.y1 - b.y0) + 2.4), SHADOW);
      sh.rotation.x = -Math.PI / 2; sh.position.set(X((b.x0 + b.x1) / 2) - .8, .09, Z((b.y0 + b.y1) / 2) + .6); group.add(sh);
    }
    const pts = [[0, 0], [FR, 0], [FR, DP], [0, DP], [0, 0]].map(([x, y]) => new THREE.Vector3(X(x), .12, Z(y)));
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({color: 0xD9A441, transparent: true, opacity: .7})));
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
    map.flyTo({center: [loc.lng, loc.lat], zoom: 19.6, pitch: 52, bearing: (loc.rot || 0) + 15, duration: 3200, essential: true});
  }
  function rotate(deg) { if (!loc) return; loc.rot = ((loc.rot || 0) + deg) % 360; hideNeighboursOnLot(); map?.triggerRepaint(); }
  function setLocation(location) { loc = {...(loc || {}), ...location}; }
  function toggleBoxes() {                                   // optional 3D shapes for the neighbours
    if (!map) return false;
    const on = map.getLayoutProperty("bld", "visibility") !== "visible";
    map.setLayoutProperty("bld", "visibility", on ? "visible" : "none"); if (on) hideNeighboursOnLot();
    return on;
  }

  return {ensure, show, update, rotate, setLocation, toggleBoxes, resize: () => map?.resize(), location: () => loc};
}
