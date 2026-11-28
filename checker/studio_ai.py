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
- wall_color, roof_color, trim_color: a colour as a hex code like "#2f4a6d" when the person names colours
  (e.g. "navy blue walls" -> wall_color "#2f4a6d", "black roof" -> roof_color "#23262a", "white trim" -> trim_color "#f4f1ea").
  Pick tasteful, real-world paint shades (sage "#9cae94", forest "#2f5d46", navy "#2f4a6d", charcoal "#3a3d40", cream "#efe6d2",
  terracotta "#b5603f", slate "#5f6b73", red "#9e3b32", yellow "#d9b44a"). Use "" for any colour they didn't mention.
Translate taste words: modern/minimal -> flat + white or charcoal + large; Scandinavian/cozy/warm -> gable + cedar;
traditional/heritage/Toronto classic -> gable + brick + classic; industrial -> flat + charcoal + ribbon; contemporary -> shed + cedar + large.
If they say nothing about style on their first request, choose a beautiful modern default that suits the project.

Our code sizes everything to fit the lot. "reply" is one or two short, warm sentences, like an architect talking to a client:
say what you designed (mention the style), then end with one short question suggesting a next step
(e.g. "Want a balcony on the suite?"). Never mention laws, by-laws, zoning, rules, limits or legality."""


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
            "wall_color": {"type": "string"}, "roof_color": {"type": "string"}, "trim_color": {"type": "string"}},
            "required": ["roof", "cladding", "windows", "wall_color", "roof_color", "trim_color"], "additionalProperties": False},
        "reply": {"type": "string"}},
        "required": ["changes", "style", "reply"], "additionalProperties": False}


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


def design_from_words(said, design, client=None):
    from .studio import check
    said = (said or "").strip()[:1500]
    if not said:
        return {"error": "Say or type what you'd like to build."}
    current = {k: design.get(k) for k in PARTS + ["style"]} if design else {}
    prompt = f"Current design: {current}\n\nWhat the person said:\n\"{said}\""
    data, info = ask_json("studio_design", SYSTEM, prompt, _schema(), max_tokens=1200, client=client)
    new, kept, dropped = apply(design, data.get("changes"), said)
    style = dict((design or {}).get("style") or {})              # the AI's style picks ("" = keep)
    import re as _re
    for k, v in (data.get("style") or {}).items():
        if v in ("gable", "flat", "shed", "cedar", "brick", "white", "charcoal", "large", "ribbon", "classic"):
            style[k] = v
        elif k.endswith("_color") and isinstance(v, str) and _re.fullmatch(r"#[0-9a-fA-F]{6}", v.strip()):
            style[k] = v.strip().lower()                       # a real hex colour only
    if (data.get("style") or {}).get("cladding") and not (data.get("style") or {}).get("wall_color"):
        style.pop("wall_color", None)                          # a new cladding choice replaces an old paint colour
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
