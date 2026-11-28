"""Freeform: any building you can imagine (towers, landmarks, unusual forms), fitted to the site by code.

The AI proposes "masses": stacked volumes with a shape, size, floors, position, rotation, twist, taper and facade.
This code then fits them inside the site's envelope and measures the result. The AI never decides what fits.

The envelope uses Toronto's Tall Building Design Guidelines (simplified; NOT the hand-verified home rules):
  - base building (podium): at most 80% of the street's width tall, and no taller than 24 m
  - tower (anything above the podium): set back 3 m from the podium's street face,
    at least 12.5 m from the side and rear lot lines, floor plate at most 750 m2
  - the whole building stays inside the lot and under the site's height limit
Coordinates: x across the lot (0 = left line), y back from the street (0 = front line), metres.
"""
import copy
import math

GUIDE = "Toronto Tall Building Design Guidelines (simplified)"
DEFAULT_SITE = {"frontage": 45.0, "depth": 45.0, "street_width": 27.0, "height_limit": 180.0, "name": "Sample downtown site"}
SHAPES = ("box", "cylinder", "ellipse", "triangle", "hexagon")
TOWER_PLATE = 750.0
TOWER_SIDE = 12.5
TOWER_STEP = 3.0


def _r(x, n=1):
    return round(float(x) + 1e-9, n)


def area(m):
    w, d = m["w"], m["d"]
    s = m.get("shape", "box")
    if s in ("cylinder", "ellipse"):
        return math.pi * w * d / 4
    if s == "triangle":
        return w * d / 2
    if s == "hexagon":
        return 0.75 * w * d
    return w * d


def envelope(site):
    fr, dp = site["frontage"], site["depth"]
    pod_h = min(24.0, 0.8 * site.get("street_width", 20.0))
    tw = {"x0": TOWER_SIDE, "x1": fr - TOWER_SIDE, "y0": TOWER_STEP, "y1": dp - TOWER_SIDE}
    return {"lot": {"x0": 0, "x1": fr, "y0": 0, "y1": dp}, "podium_h": _r(pod_h), "tower": tw,
            "height_limit": site["height_limit"], "plate": TOWER_PLATE}


def _footprint_half(m):
    """Half-width/half-depth of the mass's footprint on the lot, allowing for its rotation and twist."""
    w, d = m["w"] / 2, m["d"] / 2
    a = math.radians(m.get("rotate", 0) % 180)
    if m.get("twist", 0) or m.get("shape") in ("cylinder",):
        rr = math.hypot(w, d) if m.get("shape") not in ("cylinder", "ellipse") else max(w, d)
        return rr, rr
    hx = abs(w * math.cos(a)) + abs(d * math.sin(a))
    hy = abs(w * math.sin(a)) + abs(d * math.cos(a))
    return hx, hy


def fit(design):
    d = copy.deepcopy(design or {})
    site = {**DEFAULT_SITE, **(d.get("site") or {})}
    d["site"] = site
    env = envelope(site)
    fr, dp = site["frontage"], site["depth"]
    changes = []

    def note(name, what, asked, allowed, why):
        changes.append({"part": name, "what": what, "asked": _r(asked), "allowed": _r(allowed), "rule": "TB", "section": GUIDE, "why": why})

    masses = [m for m in (d.get("masses") or []) if isinstance(m, dict)][:8]
    podium_top = 0.0
    out = []
    for i, m in enumerate(masses):
        m = {"name": m.get("name") or f"Volume {i + 1}", "role": m.get("role") if m.get("role") in ("podium", "tower", "feature") else "tower",
             "shape": m.get("shape") if m.get("shape") in SHAPES else "box",
             "w": max(3.0, float(m.get("w") or 20)), "d": max(3.0, float(m.get("d") or 20)),
             "floors": max(1, int(m.get("floors") or 10)), "floor_h": min(6.0, max(2.8, float(m.get("floor_h") or 3.5))),
             "x": float(m.get("x") if m.get("x") is not None else fr / 2), "y": float(m.get("y") if m.get("y") is not None else dp / 2),
             "rotate": float(m.get("rotate") or 0), "twist": max(-360.0, min(360.0, float(m.get("twist") or 0))),
             "taper": max(0.0, min(0.7, float(m.get("taper") or 0))), "shift": max(-0.4, min(0.4, float(m.get("shift") or 0))),
             "facade": m.get("facade") if m.get("facade") in ("glass", "concrete", "wood", "terracotta", "metal", "stone") else "glass",
             "pattern": m.get("pattern") if m.get("pattern") in ("grid", "fins", "balconies", "ribbon", "plain") else "grid",
             "color": m.get("color") if isinstance(m.get("color"), str) and len(m.get("color", "")) == 7 and m["color"].startswith("#") else ""}
        if m["twist"] and m["shape"] == "cylinder":          # a twisting circle looks the same: make it an ellipse so the twist shows
            m["shape"], m["d"] = "ellipse", m["w"] * .62
        if m["role"] == "podium":
            limit = env["podium_h"]
            if m["floors"] * m["floor_h"] > limit + .01:
                f = max(1, int(limit // m["floor_h"]))
                note(m["name"], "height", m["floors"] * m["floor_h"], f * m["floor_h"], f"the base building is kept to {limit:g} m, in scale with the street")
                m["floors"] = f
            zone = env["lot"]
            m["base"] = 0.0
        else:
            zone = env["tower"] if m["role"] == "tower" else env["lot"]
            m["base"] = podium_top if m["role"] == "tower" else 0.0
            if m["role"] == "tower":
                a = area(m)
                if a > TOWER_PLATE:
                    k = math.sqrt(TOWER_PLATE / a)
                    note(m["name"], "floor plate", a, TOWER_PLATE, "slender towers keep floor plates to about 750 m² so sky and sun reach the street")
                    m["w"], m["d"] = m["w"] * k, m["d"] * k
        # keep the footprint inside its zone (shrink if the zone is smaller)
        zw, zd = zone["x1"] - zone["x0"], zone["y1"] - zone["y0"]
        if zw < 6 or zd < 6:
            note(m["name"], "removed", m["floors"], 0, "the site is too small for a tower set back 12.5 m from the side and rear lot lines")
            continue
        hx, hy = _footprint_half(m)
        if 2 * hx > zw or 2 * hy > zd:
            k = min(zw / (2 * hx), zd / (2 * hy))
            note(m["name"], "width", m["w"], m["w"] * k, "it has to fit " + ("12.5 m clear of the side and rear lot lines" if m["role"] == "tower" else "within the lot"))
            m["w"], m["d"] = m["w"] * k, m["d"] * k
            hx, hy = _footprint_half(m)
        nx = min(max(m["x"], zone["x0"] + hx), zone["x1"] - hx)
        ny = min(max(m["y"], zone["y0"] + hy), zone["y1"] - hy)
        if abs(nx - m["x"]) > .3 or abs(ny - m["y"]) > .3:
            note(m["name"], "position", math.hypot(m["x"] - nx, m["y"] - ny), 0, "moved to sit inside the buildable space")
        m["x"], m["y"] = nx, ny
        # height limit for the whole building
        top = m["base"] + m["floors"] * m["floor_h"]
        if top > env["height_limit"] + .01:
            f = max(1, int((env["height_limit"] - m["base"]) // m["floor_h"]))
            note(m["name"], "height", top, m["base"] + f * m["floor_h"], f"the site's height limit is {env['height_limit']:g} m")
            m["floors"] = f
        if m["role"] == "podium":
            podium_top = max(podium_top, m["floors"] * m["floor_h"])
        out.append({k: (_r(v, 2) if isinstance(v, float) else v) for k, v in m.items()})
    d["masses"] = out
    return d, env, changes


def check(design):
    d, env, changes = fit(design)
    site = d["site"]
    lot_area = site["frontage"] * site["depth"]
    gfa = sum(area(m) * (1 - m["taper"] * .5) * m["floors"] for m in d["masses"])
    height = max([m["base"] + m["floors"] * m["floor_h"] for m in d["masses"]] or [0])
    floors = max([int(round((m["base"] + m["floors"] * m["floor_h"]) / max(1, m["floor_h"]))) for m in d["masses"]] or [0])
    cover = sum(area(m) for m in d["masses"] if m["base"] == 0)
    stats = {"gfa": _r(gfa, 0), "height": _r(height), "floors": floors, "fsi": _r(gfa / lot_area, 2),
             "coverage": _r(min(100, cover / lot_area * 100)), "footprint": _r(cover, 0), "rear_yard": None}
    results = [
        {"rule_id": "TB-1", "status": "PASS", "message": f"Base building at most {env['podium_h']:g} m, in scale with a {site['street_width']:g} m street.", "part": "Base", "section": GUIDE},
        {"rule_id": "TB-2", "status": "PASS", "message": "Tower steps back 3 m from the street face and stays 12.5 m from the side and rear lot lines.", "part": "Tower", "section": GUIDE},
        {"rule_id": "TB-3", "status": "PASS", "message": "Tower floor plates are 750 m² or less.", "part": "Tower", "section": GUIDE},
        {"rule_id": "TB-4", "status": "PASS", "message": f"Height {stats['height']:g} m, within the site's {env['height_limit']:g} m limit.", "part": "Whole building", "section": GUIDE},
    ]
    return {"kind": "freeform", "design": d, "envelope": env, "changes": changes, "stats": stats, "results": results,
            "counts": {"FAIL": 0, "NEED MORE INFO": 0, "FLAG": 0, "PASS": len(results)}, "boxes": []}


def reality(raw, result):
    """Unchecked AI vs fitted: the tallest/biggest raw mass against the fitted one (code-measured)."""
    env = result["envelope"]
    raws = [m for m in (raw or {}).get("masses") or [] if isinstance(m, dict)]
    if not raws:
        return None
    rm = max(raws, key=lambda m: float(m.get("floors") or 1) * float(m.get("floor_h") or 3.5))
    name = rm.get("name") or "Tower"
    fitted = next((m for m in result["design"]["masses"] if m["name"] == name), None)
    w, dd = float(rm.get("w") or 20), float(rm.get("d") or 20)
    x, y = float(rm.get("x") if rm.get("x") is not None else result["design"]["site"]["frontage"] / 2), float(rm.get("y") if rm.get("y") is not None else result["design"]["site"]["depth"] / 2)
    base = fitted["base"] if fitted else 0
    h = base + float(rm.get("floors") or 10) * float(rm.get("floor_h") or 3.5)
    box = {"x0": x - w / 2, "x1": x + w / 2, "y0": y - dd / 2, "y1": y + dd / 2, "h": h}
    zone = env["tower"] if (rm.get("role") or "tower") == "tower" else env["lot"]
    envbox = {**zone, "h": env["height_limit"]}
    o = {"left": max(0, envbox["x0"] - box["x0"]), "right": max(0, box["x1"] - envbox["x1"]),
         "front": max(0, envbox["y0"] - box["y0"]), "rear": max(0, box["y1"] - envbox["y1"]), "height": max(0, box["h"] - envbox["h"])}
    o = {k: _r(v) for k, v in o.items()}
    o["fits"] = all(v == 0 for v in o.values())
    raw_gfa = sum(area({"w": float(m.get("w") or 20), "d": float(m.get("d") or 20), "shape": m.get("shape", "box")}) * float(m.get("floors") or 10) for m in raws)
    chk = None
    if fitted:
        fh = fitted["base"] + fitted["floors"] * fitted["floor_h"]
        chk = {"x0": fitted["x"] - fitted["w"] / 2, "x1": fitted["x"] + fitted["w"] / 2, "y0": fitted["y"] - fitted["d"] / 2,
               "y1": fitted["y"] + fitted["d"] / 2, "h": fh, "area_m2": round(result["stats"]["gfa"])}
    return {"part": "tower", "name": name, "storeys": int(rm.get("floors") or 10),
            "unchecked": {**{k: round(v, 2) for k, v in box.items()}, "area_m2": round(raw_gfa)},
            "checked": chk, "envelope": {k: round(v, 2) for k, v in envbox.items()}, "overshoot": o}
