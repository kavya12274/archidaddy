"""Reality Check: what an unchecked AI would draw, next to what ArchiDaddy fitted.

The "unchecked" box is the AI's raw proposal for a part (e.g. a garden suite 12 m wide x 20 m deep),
placed the way a general AI would place it, with nothing sizing it to the lot. Then plain code measures
how far it pokes outside the lot's buildable space. Every number here is computed, never written by the AI.
The design engine (studio.py) is not changed: this only reads its results.
Coordinates: x across the lot (0 = left line), y back from the street (0 = front line), h = height. Metres.
"""


def _r(x):
    return round(float(x), 1)


def overshoot(box, env):
    o = {"left": max(0, env["x0"] - box["x0"]), "right": max(0, box["x1"] - env["x1"]),
         "front": max(0, env["y0"] - box["y0"]), "rear": max(0, box["y1"] - env["y1"]),
         "height": max(0, box["h"] - env["h"])}
    o = {k: _r(v) for k, v in o.items()}
    o["fits"] = all(v == 0 for v in o.values())
    return o


def compare(raw, result):
    """raw: the design as the AI proposed it (before fitting). result: studio.check() output."""
    env = result.get("envelope") or {}
    if env.get("stop") or not result.get("boxes"):
        return None
    fr, depth = env["lot"]["frontage"], env["lot"]["depth"]
    boxes = {b["part"]: b for b in result["boxes"]}
    house = boxes.get("house")
    main_back = max(b["y1"] for b in result["boxes"] if b["part"] in ("house", "addition"))
    out = []
    s = (raw or {}).get("suite")
    if s:
        w, d, st = float(s.get("width") or 6), float(s.get("depth") or 6), int(s.get("storeys") or 2)
        h = float(s.get("height") or (7.5 if st >= 2 else 4.0))
        rear = float(s.get("rear") if s.get("rear") is not None else 0.6)
        x0 = (fr - w) / 2
        box = {"x0": x0, "x1": x0 + w, "y1": depth - rear, "y0": depth - rear - d, "h": h}
        se = env["suite"]
        house_end = (boxes["addition"]["y1"] if "addition" in boxes else house["y1"]) if house else main_back
        envbox = {"x0": se["x0"], "x1": se["x1"], "y0": house_end + (se["sep2"] if st >= 2 else se["sep1"]),
                  "y1": se["y1"], "h": se["h2"] if st >= 2 else se["h1"]}
        out.append(("suite", "Garden suite", box, envbox, st, boxes.get("suite")))
    a = (raw or {}).get("addition")
    if a and house:
        d, st = float(a.get("depth") or 4), int(a.get("storeys") or 1)
        h = float(a.get("height") or (3.6 if st == 1 else 6.5))
        box = {"x0": house["x0"], "x1": house["x1"], "y0": house["y1"], "y1": house["y1"] + d, "h": h}
        m = env["main"]
        envbox = {"x0": m["x0"], "x1": m["x1"], "y0": m["y0"], "y1": m["y1"], "h": m["h"]}
        out.append(("addition", "Rear addition", box, envbox, st, boxes.get("addition")))
    best = None
    for part, name, box, envbox, st, fitted in out:
        o = overshoot(box, envbox)
        total = sum(v for k, v in o.items() if k != "fits")
        if best is None or total > best[0]:
            area_u = (box["x1"] - box["x0"]) * (box["y1"] - box["y0"]) * st
            area_c = ((fitted["x1"] - fitted["x0"]) * (fitted["y1"] - fitted["y0"]) * fitted["storeys"]) if fitted else 0
            best = (total, {"part": part, "name": name, "storeys": st,
                            "unchecked": {**{k: round(v, 2) for k, v in box.items()}, "area_m2": round(area_u)},
                            "checked": ({**{k: fitted[k] for k in ("x0", "x1", "y0", "y1", "h")}, "area_m2": round(area_c)} if fitted else None),
                            "envelope": {k: round(v, 2) for k, v in envbox.items()}, "overshoot": o})
    return best[1] if best else None


def imagined_boxes(raw, result):
    """The design exactly as asked (before anything was sized to fit), as boxes to draw. Nothing is clamped."""
    env = result.get("envelope") or {}
    if env.get("stop") or not env.get("lot"):
        return []
    fr, depth = env["lot"]["frontage"], env["lot"]["depth"]
    fitted_house = (result.get("design") or {}).get("house") or {}
    h = {**{"front": 6, "side": 1.2, "depth": 12, "storeys": 2, "height": 9}, **fitted_house, **((raw or {}).get("house") or {})}
    boxes = [{"part": "house", "x0": h["side"], "x1": fr - h["side"], "y0": h["front"], "y1": h["front"] + h["depth"], "h": h["height"], "storeys": int(h["storeys"])}]
    y = h["front"] + h["depth"]
    a = (raw or {}).get("addition")
    if a:
        st = int(a.get("storeys") or 1)
        d = float(a.get("depth") or 4)
        boxes.append({"part": "addition", "x0": h["side"], "x1": fr - h["side"], "y0": y, "y1": y + d, "h": float(a.get("height") or (3.6 if st == 1 else 6.5)), "storeys": st})
    s = (raw or {}).get("suite")
    if s:
        st = int(s.get("storeys") or 2)
        w, d = float(s.get("width") or 6), float(s.get("depth") or 6)
        rear = float(s.get("rear") if s.get("rear") is not None else 0.6)
        x0 = (fr - w) / 2
        boxes.append({"part": "suite", "x0": round(x0, 2), "x1": round(x0 + w, 2), "y0": round(depth - rear - d, 2), "y1": round(depth - rear, 2),
                      "h": float(s.get("height") or (7.5 if st >= 2 else 4.0)), "storeys": st})
    return boxes
