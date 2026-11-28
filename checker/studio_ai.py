"""ArchiDaddy's voice/AI step: turn plain words ("add a two-storey garden suite, make it big")
into changes to the 3D design.

The AI only proposes changes. Then our code:
  - keeps only changes whose quote really is in what you said (no made-up requests),
  - applies them to the design,
  - and studio.check() sizes the result to fit the lot and runs the real checker.
So the AI is creative, and the code keeps it legal.
"""

import copy
import re

from .ai_client import ask_json

PARTS = ["house", "addition", "suite"]
FEATURES = ["solar_panels", "roof_deck", "green_roof", "skylights", "front_balcony", "flower_garden", "vegetable_garden",
            "pool", "hot_tub", "pergola", "patio", "fence", "trees", "fire_pit", "playground"]
PATTERNS = ["", "solid", "vertical_stripes", "horizontal_stripes", "diagonal_stripes", "checkerboard", "polka_dots", "diamonds",
            "herringbone", "chevron", "waves", "plaid", "stars", "hearts", "triangles", "hexagons", "two_tone", "gradient", "custom"]
FIELDS = ["add", "remove", "depth", "width", "storeys", "height", "front", "side", "rear"]

SYSTEM = """You are ArchiDaddy, a friendly AI architect. You turn what a person says about their Toronto home project
into changes to a 3D design, and you choose its architectural style.
The design has up to three parts:
- house: the main house (fields: depth, storeys, height, front = distance from the street, side = distance from each side lot line)
- addition: a rear addition on the back of the house (fields: depth, storeys, height)
- suite: a garden suite, a small separate home in the back yard (fields: width, depth, storeys, height, rear = distance from the back lot line, side)
All numbers are metres (convert feet: 1 ft = 0.3048 m) or a count of storeys.
Use field "add" (value 1) to add an addition or suite that doesn't exist, "remove" (value 1) to delete one.
Vague sizes: "big"/"as big as possible"/"max" -> a large number (e.g. depth 20, width 12) because our code shrinks it to what fits;
"small"/"tiny" -> about 3 to 4 m; "two-storey" -> storeys 2. Don't invent sizes the person didn't ask for or imply.
Every change needs "quote": the exact words from the person's message it came from (copied, not reworded).

STYLE: pick the look like a real architect, from the person's words and taste (leave "" to keep the current choice):
- roof: "gable" (classic pitched), "flat" (modern, crisp), "shed" (single slope, contemporary)
- cladding: "cedar" (warm wood), "brick" (Toronto red brick), "white" (clean white render), "charcoal" (dark modern panels)
- windows: "large" (floor-to-ceiling glass), "ribbon" (long horizontal strips), "classic" (punched windows)
COLOURS: the person can ask for ANY colour, and you must always do it, however unusual (pink, lime, neon orange, lavender, gold...).
  Give a hex code like "#e8a6b8". wall_color = the walls, roof_color = the roof, trim_color = window frames and trim,
  door_color = the front door. Pastel/soft/bright/dark words change the shade. "" for any colour they didn't mention.
  "Paint the house X" / "make it X" (no part named) means wall_color.
PATTERNS: walls or roof can have ANY pattern. wall_pattern / roof_pattern is one of: solid, vertical_stripes, horizontal_stripes,
  diagonal_stripes, checkerboard, polka_dots, diamonds, herringbone, chevron, waves, plaid, stars, hearts, triangles, hexagons,
  two_tone (bottom half one colour, top half the other), gradient, or "custom" for anything else (leopard print, flowers, maple leaves,
  zebra, camo, a logo-like motif...). The pattern uses the main colour (wall_color / roof_color) plus wall_pattern_color /
  roof_pattern_color for the second colour (hex). For "custom", also write wall_pattern_svg / roof_pattern_svg: one small repeating
  tile as SVG, '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128">' with simple shapes (rect, circle, ellipse, path,
  polygon), no text, no images, no scripts, under 2500 characters, background filled, seamless edges. Otherwise svg fields are "".
  "solid" removes a pattern. "" keeps the current one.
FEATURES: things to build on the house or in the yard. features_add / features_remove are lists from:
  solar_panels, roof_deck (a rooftop terrace: needs a flat roof, so also set roof "flat"), green_roof (planted roof), skylights,
  front_balcony, flower_garden, vegetable_garden (raised beds), pool, hot_tub, pergola, patio, fence, trees, fire_pit, playground.
  "Garden" alone means flower_garden. Our code places them where they fit on the lot.
Translate taste words: modern/minimal -> flat + white or charcoal + large; Scandinavian/cozy/warm -> gable + cedar;
traditional/heritage/Toronto classic -> gable + brick + classic; industrial -> flat + charcoal + ribbon; contemporary -> shed + cedar + large.
If they say nothing about style on their first request, choose a beautiful modern default that suits the project.

Our code sizes everything to fit the lot. "reply" is one or two short, warm sentences, like an architect talking to a client:
say what you designed (mention the style, colours and features), then end with one short question suggesting a next step
(e.g. "Want a balcony on the suite?"). If they ask for a feature or look that isn't in the lists above, choose the closest one and say so warmly.
Never mention laws, by-laws, zoning, rules, limits or legality."""


def _schema():
    return {"type": "object", "properties": {
        "changes": {"type": "array", "items": {"type": "object", "properties": {
            "part": {"type": "string", "enum": PARTS}, "field": {"type": "string", "enum": FIELDS},
            "value": {"type": "number"}, "quote": {"type": "string"}},
            "required": ["part", "field", "value", "quote"], "additionalProperties": False}},
        "style": {"type": "object", "properties": {
            "roof": {"type": "string", "enum": ["", "gable", "flat", "shed"]},
            "cladding": {"type": "string", "enum": ["", "cedar", "brick", "white", "charcoal"]},
            "windows": {"type": "string", "enum": ["", "large", "ribbon", "classic"]},
            "wall_color": {"type": "string"}, "roof_color": {"type": "string"}, "trim_color": {"type": "string"},
            "door_color": {"type": "string"},
            "wall_pattern": {"type": "string", "enum": PATTERNS}, "wall_pattern_color": {"type": "string"}, "wall_pattern_svg": {"type": "string"},
            "roof_pattern": {"type": "string", "enum": PATTERNS}, "roof_pattern_color": {"type": "string"}, "roof_pattern_svg": {"type": "string"}},
            "required": ["roof", "cladding", "windows", "wall_color", "roof_color", "trim_color", "door_color", "wall_pattern",
                         "wall_pattern_color", "wall_pattern_svg", "roof_pattern", "roof_pattern_color", "roof_pattern_svg"],
            "additionalProperties": False},
        "features_add": {"type": "array", "items": {"type": "string", "enum": FEATURES}},
        "features_remove": {"type": "array", "items": {"type": "string", "enum": FEATURES}},
        "reply": {"type": "string"}},
        "required": ["changes", "style", "features_add", "features_remove", "reply"], "additionalProperties": False}


def _squash(t):
    return re.sub(r"[^a-z0-9 ]", "", re.sub(r"\s+", " ", str(t)).lower()).strip()


def apply(design, changes, said):
    """Apply the AI's changes (after checking each quote). Returns (new design, kept, dropped)."""
    d = copy.deepcopy(design or {})
    kept, dropped, words = [], [], _squash(said)
    for c in changes or []:
        q = _squash(c.get("quote", ""))
        if not q or q not in words:
            dropped.append({**c, "why": "not in what you said"})
            continue
        part, field, val = c.get("part"), c.get("field"), c.get("value")
        if part not in PARTS or field not in FIELDS or not isinstance(val, (int, float)):
            dropped.append({**c, "why": "not something the design has"})
            continue
        if field == "remove":
            if part != "house":
                d[part] = None
                kept.append(c)
            continue
        if field == "add":
            if part != "house" and not d.get(part):
                d[part] = {"storeys": 1, "depth": 4} if part == "addition" else {"storeys": 2, "width": 6, "depth": 6}
            kept.append(c)
            continue
        if part != "house" and not d.get(part):
            d[part] = {}
        if val <= 0 or val > 60:
            dropped.append({**c, "why": "number out of range"})
            continue
        d.setdefault(part, {})[field] = int(val) if field == "storeys" else float(val)
        kept.append(c)
    return d, kept, dropped


def clean_svg(svg):
    """Keep only a small, plain SVG drawing (shapes only). It's shown as an image, which can't run scripts anyway."""
    svg = (svg or "").strip()
    if not svg.startswith("<svg") or len(svg) > 4000:
        return ""
    if re.search(r"<\s*(script|foreignObject|image|use|iframe|a|style)\b|\bon[a-z]+\s*=|href|url\(|javascript:", svg, re.I):
        return ""
    return svg


def merge_style(old, data):
    """Mix the AI's style picks into the current style. Code checks every value ("" = keep the current one)."""
    style = dict(old or {})
    new = data.get("style") or {}
    hexok = lambda v: isinstance(v, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", v.strip())
    for k, v in new.items():
        if k in ("roof", "cladding", "windows") and v in ("gable", "flat", "shed", "cedar", "brick", "white", "charcoal", "large", "ribbon", "classic"):
            style[k] = v
        elif k.endswith("_color") and hexok(v):
            style[k] = v.strip().lower()                       # a real hex colour only
        elif k.endswith("_pattern") and v in PATTERNS and v:
            if v == "solid":
                for x in ("", "_color", "_svg"):
                    style.pop(k + x, None)
            else:
                style[k] = v
        elif k.endswith("_pattern_svg") and new.get(k[:-4]) == "custom":
            svg = clean_svg(v)
            if svg:
                style[k] = svg
            else:                                              # a bad drawing: fall back to a simple pattern
                style[k[:-4]] = "polka_dots"
    if new.get("cladding") and not new.get("wall_color"):
        style.pop("wall_color", None)                          # a new cladding choice replaces an old paint colour
    feats = [f for f in (style.get("features") or []) if f in FEATURES]
    for f in data.get("features_add") or []:
        if f in FEATURES and f not in feats:
            feats.append(f)
    feats = [f for f in feats if f not in (data.get("features_remove") or [])]
    if "roof_deck" in feats and style.get("roof") != "flat":
        style["roof"] = "flat"                                 # a rooftop terrace needs a flat roof
    style["features"] = feats
    return style


def design_from_words(said, design, client=None):
    from .studio import check
    said = (said or "").strip()[:1500]
    if not said:
        return {"error": "Say or type what you'd like to build."}
    current = {k: design.get(k) for k in PARTS + ["style"]} if design else {}
    prompt = f"Current design: {current}\n\nWhat the person said:\n\"{said}\""
    data, info = ask_json("studio_design", SYSTEM, prompt, _schema(), max_tokens=2500, client=client)
    new, kept, dropped = apply(design, data.get("changes"), said)
    style = merge_style((design or {}).get("style"), data)
    new["style"] = style
    import copy as _copy
    raw = _copy.deepcopy(new)                                     # the AI's proposal, before the engine sizes it
    result = check(new)
    result.update({"reply": data.get("reply", ""), "ai_changes": kept, "ai_dropped": dropped, "ai": info, "said": said})
    try:                                                          # Reality Check: unchecked AI vs fitted (code-measured)
        from .reality import compare, imagined_boxes
        result["reality"] = compare(raw, result)
        result["imagined"] = {"boxes": imagined_boxes(raw, result)}
    except Exception:
        result["reality"] = None
    return result
