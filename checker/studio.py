"""ArchiDaddy: design a home project in 3D that follows Toronto's rules as you build it.

Three steps, and the AI is never one of them:
  1. envelope(lot)    -> the legal space you can build in (setbacks, height, depth, suite zone),
                         worked out from the same Rules Table limits the checker uses.
  2. fit(design)      -> pushes any design (from your voice, the AI or your mouse) inside that space.
                         Every time a number is changed, it says which rule did it and why.
  3. check(design)    -> turns the 3D design into form answers and runs the real checker (engine.run),
                         so every part shows PASS / FAIL / NEED MORE INFO with its by-law section.

Coordinates, in metres: x goes across the lot (0 = left lot line), y goes back from the street
(0 = front lot line), z is height. The lot is treated as a rectangle (frontage x depth).

A design:
  {"lot":      {...lot answers: zone, ht, st, d, f, a, coverage_overlay, lot_frontage, lot_depth, building_type...},
   "house":    {"front": 6, "side": 1.2, "depth": 12, "storeys": 2, "height": 9},
   "addition": {"depth": 4, "storeys": 1, "height": 4} or None,
   "suite":    {"width": 6, "depth": 7, "storeys": 2, "height": 6, "rear": 1.5, "side": 1.5} or None}
"""

import copy

from . import engine  # noqa: F401  (loads the rule modules in the right order)
from .core import Context, FAIL, PASS, NEED, FLAG, fmt
from .zoning import RD_LIKE, side_rule_for_frontage

DEFAULT_LOT = {   # a typical Toronto RD lot (the rear-addition example), used until you look up an address
    "zone": "RD", "zone_label": "RD (f12.0; a370; d0.6)", "f": 12, "a": 370, "d": 0.6, "u": "none", "ht": 10, "st": 2,
    "coverage_overlay": "none", "lot_frontage": 12, "lot_depth": 36, "lot_area": 432, "building_type": "Detached house",
    "grey_property": False, "in_hcd": False, "trca": False, "ravine": False, "heritage_designated": False,
    "corner_lot": False, "through_lot": False, "lane": False, "major_street": False,
}
DEFAULT_DESIGN = {"house": {"front": 6, "side": 1.2, "depth": 12, "storeys": 2, "height": 9},
                  "addition": None, "suite": None}

# Answers the 3D model can't know (eaves, air conditioner, landscaping...). Filled with ordinary values so the
# results focus on the shape you drew; they're listed in the results as "assumed".
ASSUMED = {"adds_structure": True, "roof_type": "Pitched", "entrance_height": 0.9, "has_dormers": False,
           "side_wall_openings": True, "has_stairs_in_setback": False, "has_bay_window": False, "has_eaves": True,
           "eaves_projection": 0.4, "eaves_to_lot_line": 0.8, "has_ac": False, "front_landscape_pct": 60, "front_soft_pct": 80,
           "built_before_1953": False, "flightpath": False, "near_highway": False, "former_commercial": False,
           "trees_near_work": False, "structural_work": True, "basement_work": False, "hvac_plumbing": True,
           "demolition": False, "has_secondary_suite": False, "existing_units": 1, "electrical_work": True}


def _r(x, n=2):
    return round(x + 1e-9, n)


def _rule(ctx, rid):
    r = ctx.rules.get(rid) or {}
    return {"rule": rid, "section": r.get("section", ""), "text": r.get("rule", "")}


# ---------------------------------------------------------------- 1. the legal space
def envelope(lot, city="toronto"):
    lot = {**DEFAULT_LOT, **(lot or {})}
    ctx = Context(lot, city)
    zone, fr, depth = ctx.zone, ctx.num("lot_frontage"), ctx.num("lot_depth")
    area = ctx.num("lot_area") or (fr * depth if fr and depth else None)
    out = {"lot": {"frontage": fr, "depth": depth, "area": area, "zone": zone, "label": lot.get("zone_label") or zone}}
    if ctx.yes("grey_property"):
        out["stop"] = "This lot is grey on the zoning map (old by-law), so these rules don't apply. Contact Toronto Building."
        return out
    if zone not in ("R",) + RD_LIKE or not fr or not depth:
        out["stop"] = f"Zone '{zone or '?'}' isn't covered yet. Studio knows the R and RD home zones."
        return out
    p, ht = zone, ctx.get("ht")
    if p == "R":
        max_h = ctx.limit("R-02") if ht in (None, "none") else ht
        front, rear, side = ctx.limit("R-08"), ctx.limit("R-09"), ctx.limit("R-10")
        side_rule, front_rule, rear_rule, h_rule = "R-10", "R-08", "R-09", "R-02"
        depth_max, depth_rule = ctx.limit("R-05"), "R-05"
        d = ctx.get("d"); fsi = ctx.limit("R-06") if d in (None, "none") else d
        fsi_rule = "R-06"
        wall = max(ctx.limit("R-03"), max_h - 2.5)
    else:
        max_h = ctx.limit(f"{p}-02") if ht in (None, "none") else ht
        front, front_rule = ctx.limit(f"{p}-15"), f"{p}-15"
        rear, rear_rule = max(ctx.limit(f"{p}-16"), 0.25 * depth), f"{p}-16"
        side_rule = side_rule_for_frontage(p, fr)
        side = ctx.limit(side_rule)
        h_rule = f"{p}-02"
        depth_max, depth_rule = (ctx.limit(f"{p}-12"), f"{p}-12") if fr <= 18 else (None, None)
        if fr <= 18 and ctx.limit(f"{p}-09") < depth_max:          # building length is the tighter limit
            depth_max, depth_rule = ctx.limit(f"{p}-09"), f"{p}-09"
        d = ctx.get("d"); fsi = d if isinstance(d, (int, float)) else None
        fsi_rule = f"{p}-03"
        wall = max(ctx.limit(f"{p}-04"), max_h - 2.5)
    st = ctx.get("st")
    max_storeys = int(st) if isinstance(st, (int, float)) else (3 if max_h >= 10 else 2)
    back = depth - rear
    if depth_max is not None:
        back = min(back, front + depth_max)
    out["main"] = {"x0": _r(side), "x1": _r(fr - side), "y0": _r(front), "y1": _r(back), "h": max_h, "wall": _r(wall),
                   "storeys": max_storeys, "fsi": fsi, "gfa_max": _r(fsi * area) if (fsi and area) else None,
                   "rules": {"side": _rule(ctx, side_rule), "front": _rule(ctx, front_rule), "rear": _rule(ctx, rear_rule),
                             "height": _rule(ctx, h_rule), "depth": _rule(ctx, depth_rule) if depth_rule else None,
                             "fsi": _rule(ctx, fsi_rule)},
                   "why_back": "depth" if (depth_max is not None and front + depth_max < depth - rear) else "rear"}
    gs_side = min(max(ctx.limit("GS-05"), 0.10 * fr), 3.0)
    out["suite"] = {"x0": _r(gs_side), "x1": _r(fr - gs_side), "y1": _r(depth - ctx.limit("GS-03")),
                    "sep2": ctx.limit("GS-10"), "sep1": ctx.limit("GS-09"), "h2": ctx.limit("GS-12"), "h1": ctx.limit("GS-11"),
                    "gfa2": ctx.limit("GS-15"), "gfa1": ctx.limit("GS-16"),
                    "rules": {"side": _rule(ctx, "GS-05"), "rear": _rule(ctx, "GS-03"), "sep2": _rule(ctx, "GS-10"),
                              "sep1": _rule(ctx, "GS-09"), "h2": _rule(ctx, "GS-12"), "h1": _rule(ctx, "GS-11"),
                              "gfa2": _rule(ctx, "GS-15"), "gfa1": _rule(ctx, "GS-16")}}
    return out


# ---------------------------------------------------------------- 2. fit a design inside the legal space
def fit(design, city="toronto"):
    d = copy.deepcopy(design or {})
    lot = {**DEFAULT_LOT, **(d.get("lot") or {})}
    env = envelope(lot, city)
    d["lot"] = lot
    changes = []
    if env.get("stop"):
        return d, env, changes
    m, s = env["main"], env["suite"]
    fr, depth = env["lot"]["frontage"], env["lot"]["depth"]

    def note(part, what, asked, allowed, rule, why):
        changes.append({"part": part, "what": what, "asked": _r(asked), "allowed": _r(allowed),
                        "rule": rule["rule"], "section": rule["section"], "why": why})

    h = d.setdefault("house", dict(DEFAULT_DESIGN["house"]))
    for k, v in DEFAULT_DESIGN["house"].items():
        h.setdefault(k, v)
    # the house sits between the side setbacks and behind the front setback
    if h["front"] < m["y0"]:
        note("house", "front setback", h["front"], m["y0"], m["rules"]["front"], "keeps the right front yard")
        h["front"] = m["y0"]
    if h["side"] < m["x0"]:
        note("house", "side setback", h["side"], m["x0"], m["rules"]["side"], "keeps space along the sides")
        h["side"] = m["x0"]
    if h["height"] > m["h"]:
        note("house", "height", h["height"], m["h"], m["rules"]["height"], "the tallest this lot allows")
        h["height"] = m["h"]
    if h["storeys"] > m["storeys"]:
        note("house", "storeys", h["storeys"], m["storeys"], m["rules"]["height"], "the most storeys this lot allows")
        h["storeys"] = m["storeys"]
    room = m["y1"] - h["front"]
    if h["depth"] > room:
        rule = m["rules"]["depth"] if m["why_back"] == "depth" else m["rules"]["rear"]
        note("house", "depth", h["depth"], room, rule, "the deepest the house can go on this lot")
        h["depth"] = room
    a = d.get("addition")
    if a:
        a.setdefault("storeys", 1); a.setdefault("height", 3.6 if a["storeys"] == 1 else 6.5); a.setdefault("depth", 4)
        room = m["y1"] - (h["front"] + h["depth"])
        if a["depth"] > room:
            rule = m["rules"]["depth"] if m["why_back"] == "depth" else m["rules"]["rear"]
            note("addition", "depth", a["depth"], max(0, room), rule,
                 "the deepest the house can go on this lot" if m["why_back"] == "depth" else "keeps a big enough back yard")
            a["depth"] = max(0, room)
        if a["height"] > min(h["height"], m["h"]):
            note("addition", "height", a["height"], min(h["height"], m["h"]), m["rules"]["height"], "can't be taller than the house")
            a["height"] = min(h["height"], m["h"])
        if a["depth"] < 0.5:
            d["addition"] = None
    su = d.get("suite")
    if su:
        su.setdefault("storeys", 2); su.setdefault("width", 6); su.setdefault("depth", 7)
        su.setdefault("rear", s["y1"] and depth - s["y1"]); su.setdefault("side", s["x0"])
        two = su["storeys"] >= 2
        hmax, sep, gfa_max = (s["h2"], s["sep2"], s["gfa2"]) if two else (s["h1"], s["sep1"], s["gfa1"])
        hr, sr, gr = (s["rules"]["h2"], s["rules"]["sep2"], s["rules"]["gfa2"]) if two else (s["rules"]["h1"], s["rules"]["sep1"], s["rules"]["gfa1"])
        su.setdefault("height", hmax)
        if su["height"] > hmax:
            note("suite", "height", su["height"], hmax, hr, f"the tallest a {'two' if two else 'one'}-storey garden suite can be")
            su["height"] = hmax
        if su["rear"] < depth - s["y1"]:
            note("suite", "rear setback", su["rear"], depth - s["y1"], s["rules"]["rear"], "keeps space at the back of the lot")
            su["rear"] = depth - s["y1"]
        if su["side"] < s["x0"]:
            note("suite", "side setback", su["side"], s["x0"], s["rules"]["side"], "keeps space along the sides")
            su["side"] = s["x0"]
        wmax = fr - 2 * su["side"]
        if su["width"] > wmax:
            note("suite", "width", su["width"], wmax, s["rules"]["side"], "it has to fit between the side setbacks")
            su["width"] = wmax
        house_back = h["front"] + h["depth"] + ((d.get("addition") or {}).get("depth") or 0)
        dmax = (depth - su["rear"]) - (house_back + sep)
        if su["depth"] > dmax:
            note("suite", "depth", su["depth"], max(0, dmax), sr, f"it must stay {fmt(sep)} m from the house")
            su["depth"] = max(0, dmax)
        if su["width"] * su["depth"] * su["storeys"] > gfa_max and su["width"] > 0:
            allowed = int(gfa_max / (su["width"] * su["storeys"]) * 100) / 100     # round down, so it really fits
            note("suite", "depth", su["depth"], allowed, gr, f"the most floor space a garden suite can have ({fmt(gfa_max)} m²)")
            su["depth"] = allowed
        if su["depth"] < 3 or su["width"] < 3:
            changes.append({"part": "suite", "what": "removed", "asked": 0, "allowed": 0, "rule": sr["rule"], "section": sr["section"],
                            "why": "not enough room behind the house for a garden suite"})
            d["suite"] = None
    for part in ("house", "addition", "suite"):
        if d.get(part):
            d[part] = {k: (_r(v) if isinstance(v, float) else v) for k, v in d[part].items()}
    return d, env, changes


# ---------------------------------------------------------------- 3. run the real checker on the 3D design
def geometry(d, env):
    """Boxes to draw: [{part, x0, x1, y0, y1, h}]."""
    fr, depth = env["lot"]["frontage"], env["lot"]["depth"]
    h, boxes = d["house"], []
    y = h["front"]
    boxes.append({"part": "house", "x0": h["side"], "x1": fr - h["side"], "y0": y, "y1": y + h["depth"], "h": h["height"], "storeys": h["storeys"]})
    y += h["depth"]
    if d.get("addition"):
        a = d["addition"]
        boxes.append({"part": "addition", "x0": h["side"], "x1": fr - h["side"], "y0": y, "y1": y + a["depth"], "h": a["height"], "storeys": a["storeys"]})
        y += a["depth"]
    if d.get("suite"):
        s = d["suite"]
        x0 = max(s["side"], (fr - s["width"]) / 2)
        boxes.append({"part": "suite", "x0": _r(x0), "x1": _r(x0 + s["width"]), "y0": _r(depth - s["rear"] - s["depth"]),
                      "y1": _r(depth - s["rear"]), "h": s["height"], "storeys": s["storeys"]})
    return boxes


def check(design, city="toronto"):
    d, env, changes = fit(design, city)
    out = {"design": d, "envelope": env, "changes": changes, "results": [], "counts": {}}
    if env.get("stop"):
        out["stop"] = env["stop"]
        return out
    from .engine import run
    lot, fr, depth, area = d["lot"], env["lot"]["frontage"], env["lot"]["depth"], env["lot"]["area"]
    boxes = geometry(d, env)
    out["boxes"] = boxes
    main = [b for b in boxes if b["part"] in ("house", "addition")]
    main_back = max(b["y1"] for b in main)
    main_foot = sum((b["x1"] - b["x0"]) * (b["y1"] - b["y0"]) for b in main)
    main_gfa = sum((b["x1"] - b["x0"]) * (b["y1"] - b["y0"]) * b["storeys"] for b in main)
    suite = next((b for b in boxes if b["part"] == "suite"), None)
    suite_foot = (suite["x1"] - suite["x0"]) * (suite["y1"] - suite["y0"]) if suite else 0
    h = d["house"]
    base = {**ASSUMED, **lot, "lot_area": area, "house_storeys": h["storeys"], "house_gfa": _r(main_gfa)}
    runs = []
    main_inputs = {**base, "project_type": "Rear addition (1 or 2 storey)", "height": max(b["h"] for b in main),
                   "main_wall_height": _r(min(max(b["h"] for b in main), env["main"]["wall"])), "storeys": max(b["storeys"] for b in main),
                   "front_setback": h["front"], "rear_setback": _r(depth - main_back), "side_setback": h["side"], "side_setback_other": h["side"],
                   "building_length": _r(main_back - h["front"]), "building_depth": _r(main_back - h["front"]),
                   "lot_coverage": _r(main_foot / area * 100), "fsi": _r(main_gfa / area), "proposed_units": 1,
                   "work_area": _r(((d.get("addition") or {}).get("depth") or 0) * (fr - 2 * h["side"]))}
    rear_yard = fr * (depth - main_back)
    main_inputs["rear_soft_pct"] = _r(max(0, (rear_yard - suite_foot - 6) / rear_yard * 100) if rear_yard > 0 else 0, 0)
    runs.append(("Main house", run(main_inputs, city)))
    if suite:
        s = d["suite"]
        soft = max(0, (rear_yard - suite_foot - 6) / rear_yard * 100) if rear_yard > 0 else 0   # minus about 6 m² of path
        suite_inputs = {**base, "project_type": "Garden suite", "rear_setback": _r(depth - main_back), "gs_height": s["height"],
                        "gs_storeys": s["storeys"], "gs_to_house": _r(suite["y0"] - main_back), "gs_rear_setback": s["rear"],
                        "gs_side_setback": _r(suite["x0"]), "gs_side_openings": True, "gs_gfa": _r(suite_foot * s["storeys"]),
                        "gs_rear_windows_high": False, "other_suite_building": False, "residential_buildings": 1, "proposed_units": 2,
                        "suite_roof_item": "Nothing", "gs_deck_area": 0, "bike_spaces": 2,
                        "rear_soft_full_width_pct": _r(soft, 0), "all_buildings_coverage": _r((main_foot + suite_foot) / area * 100, 0),
                        "ancillary_coverage_all": _r(suite_foot / area * 100, 0)}
        runs.append(("Garden suite", run(suite_inputs, city)))
    seen, results = set(), []
    for label, rep in runs:
        if rep.get("stopped"):
            out["stop"] = rep.get("overall") or "Checks stopped."
        for r in rep["results"]:
            if r["rule_id"] in seen or r["status"] == FLAG and r["rule_id"].startswith("P-"):
                continue
            seen.add(r["rule_id"])
            results.append({"rule_id": r["rule_id"], "status": r["status"], "message": r["message"], "section": r["section"],
                            "limit": r["limit"], "value": r["value"], "unit": r["unit"], "part": label,
                            "category": r.get("category"), "fix": r.get("fix"), "safety": r.get("safety")})
    order = {FAIL: 0, NEED: 1, FLAG: 2, PASS: 3}
    results.sort(key=lambda r: (order.get(r["status"], 4), r["rule_id"]))
    out["results"] = results
    out["counts"] = {st: sum(1 for r in results if r["status"] == st) for st in (FAIL, NEED, FLAG, PASS)}
    out["stats"] = {"footprint": _r(main_foot + suite_foot, 1), "gfa": _r(main_gfa + suite_foot * ((d.get("suite") or {}).get("storeys") or 0), 1),
                    "coverage": _r((main_foot + suite_foot) / area * 100, 1), "fsi": _r(main_gfa / area, 2),
                    "rear_yard": _r(depth - main_back, 2)}
    costs = runs[-1][1].get("costs") or {}
    out["costs"] = costs
    return out


# ---------------------------------------------------------------- 4. "Make it legal": shrink until every zoning rule passes
def solve(design, city="toronto", step=0.25, max_steps=400):
    """Keeps the design as big as possible: each round runs the real checker, and only the part that a
    failing rule is about gets 0.25 m smaller. Building Code and other approvals aren't shape problems,
    so they're left for a designer. Returns the final check plus what was shrunk and why."""
    d = copy.deepcopy(design or {})
    why = {}
    r = check(d, city)
    before = {p: dict(r["design"][p]) for p in ("house", "addition", "suite") if r["design"].get(p)}   # after the first legal fit
    for _ in range(max_steps):
        fails = [x for x in r["results"] if x["status"] == FAIL and not x["rule_id"].startswith(("BC-", "AP-", "P-"))]
        if not fails or r.get("stop"):
            break
        f = fails[0]
        d = r["design"]
        if f["part"] == "Garden suite" and d.get("suite"):
            s = d["suite"]
            key = "depth" if s["depth"] >= s["width"] or s["width"] <= 3.5 else "width"
            if s[key] - step < 3:
                key = "storeys" if s["storeys"] > 1 else key
            if key == "storeys":
                s["storeys"] = 1; s["height"] = min(s.get("height", 4), 4)
            else:
                s[key] = round(s[key] - step, 2)
            why.setdefault("suite", set()).add(f["rule_id"])
        elif d.get("addition") and d["addition"]["depth"] > 0.75:
            d["addition"]["depth"] = round(d["addition"]["depth"] - step, 2)
            why.setdefault("addition", set()).add(f["rule_id"])
        elif d["house"]["depth"] > 6:
            d["house"]["depth"] = round(d["house"]["depth"] - step, 2)
            why.setdefault("house", set()).add(f["rule_id"])
        else:
            break
        r = check(d, city)
    steps = []
    for p, rules in why.items():
        a, b = before.get(p, {}), (r["design"].get(p) or {})
        parts = [f"{k} {fmt(a.get(k))} → {fmt(b.get(k))} m" if k != "storeys" else f"storeys {a.get(k)} → {b.get(k)}"
                 for k in ("width", "depth", "storeys") if a.get(k) is not None and b.get(k) != a.get(k)]
        rr = sorted(rules)
        steps.append({"part": p, "change": ", ".join(parts) or "removed", "rules": rr,
                      "sections": [(Context(r["design"]["lot"], city).rules.get(x) or {}).get("section", "") for x in rr]})
    r["solved"] = steps
    return r
