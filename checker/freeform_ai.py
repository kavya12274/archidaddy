"""Freeform AI: a visionary architect that turns words into a building made of "masses".
The AI is free to be creative (twists, tapers, cantilevers, curves, podiums, materials);
then freeform.fit() sizes everything to the site. The AI never decides what fits.
"""
import copy
import re

from .ai_client import ask_json

KEYWORDS = re.compile(r"\b(sky ?scraper|tower|high[- ]?rise|condo|office (building|tower)|museum|gallery|library|hotel|landmark|pavilion|"
                      r"stadium|arena|apartment building|mixed[- ]use|twist|spiral|futuristic|iconic|cultural centre|center|headquarters|"
                      r"storeys? tall|\d{2,3} (storeys|stories|floors))\b", re.I)


def wants_freeform(said, mode):
    """Towers, landmarks and unusual buildings go to the freeform architect; homes stay with the home designer.
    Once you're designing a tower, follow-ups ("make it taller", "add a sky garden") stay with it."""
    home_words = re.search(r"\b(house|home|garden suite|rear addition|basement|deck|laneway|bungalow)\b", said or "", re.I)
    if home_words:
        return False
    return bool(KEYWORDS.search(said or "")) or mode == "freeform"


SYSTEM = """You are ArchiDaddy, a visionary architect. Design ANY building the person imagines (skyscrapers, towers, museums,
pavilions, mixed-use blocks) as a set of "masses": stacked volumes that together make one striking, buildable building.
Think like a celebrated contemporary architect: bold silhouettes, twisting or tapering towers, cantilevers, sculpted podiums,
expressive facades. Make it unique, not a plain box, unless they ask for plain.

Site: a rectangle, x across (0 = left lot line), y back from the street (0 = front lot line), in metres.
Each mass:
- name: short (e.g. "Podium", "Main tower", "Sky lounge")
- role: "podium" (street-level base), "tower" (sits on top of the podium, slender), or "feature" (a separate low element)
- shape: box | cylinder | ellipse | triangle | hexagon
- w, d: footprint width and depth (m). x, y: footprint centre (m).
- floors (count) and floor_h (m, 3 to 5; ground-level lobbies can be taller).
- rotate: footprint rotation in degrees. twist: total twist from bottom to top in degrees (0 = straight; 45 to 120 = dramatic).
  A twist only shows on box, triangle, hexagon or a non-round ellipse (w different from d), so use one of those for twisting towers.
- taper: 0 to 0.6 (how much the top shrinks). shift: -0.3 to 0.3 (lean / cantilever as a fraction of width over the height).
- facade: glass | concrete | wood | terracotta | metal | stone. pattern: grid | fins | balconies | ribbon | plain.
- color: a hex tint for the facade (e.g. "#7fb0c8" blue glass, "#c9a46a" bronze, "#e8e2d6" white) or "".
Tall towers usually sit on a podium. Be generous with what the person asks for (if they say "huge" or "100 storeys", propose it):
our code fits it to the site afterwards. Keep to 1 to 6 masses.
"reply": one or two warm sentences describing the design like an architect presenting it, ending with a short question
suggesting a next idea. Never mention laws, by-laws, zoning, rules, limits or legality."""


def _schema():
    mass = {"type": "object", "properties": {
        "name": {"type": "string"}, "role": {"type": "string", "enum": ["podium", "tower", "feature"]},
        "shape": {"type": "string", "enum": ["box", "cylinder", "ellipse", "triangle", "hexagon"]},
        "w": {"type": "number"}, "d": {"type": "number"}, "x": {"type": "number"}, "y": {"type": "number"},
        "floors": {"type": "integer"}, "floor_h": {"type": "number"}, "rotate": {"type": "number"}, "twist": {"type": "number"},
        "taper": {"type": "number"}, "shift": {"type": "number"},
        "facade": {"type": "string", "enum": ["glass", "concrete", "wood", "terracotta", "metal", "stone"]},
        "pattern": {"type": "string", "enum": ["grid", "fins", "balconies", "ribbon", "plain"]}, "color": {"type": "string"}},
        "required": ["name", "role", "shape", "w", "d", "x", "y", "floors", "floor_h", "rotate", "twist", "taper", "shift", "facade", "pattern", "color"],
        "additionalProperties": False}
    return {"type": "object", "properties": {"masses": {"type": "array", "items": mass}, "reply": {"type": "string"}},
            "required": ["masses", "reply"], "additionalProperties": False}


def freeform_from_words(said, design, client=None):
    from .freeform import check, reality, DEFAULT_SITE
    said = (said or "").strip()[:1500]
    site = {**DEFAULT_SITE, **((design or {}).get("site") or {})}
    current = (design or {}).get("masses") or []
    prompt = (f"Site: {site['frontage']:g} m wide x {site['depth']:g} m deep, on a {site['street_width']:g} m wide street.\n"
              f"Current building (change it if they ask for changes, or start fresh for a new idea): {current}\n\n"
              f"What the person said:\n\"{said}\"")
    data, info = ask_json("freeform_design", SYSTEM, prompt, _schema(), max_tokens=2500, client=client)
    raw = {"site": site, "masses": data.get("masses") or []}
    result = check(copy.deepcopy(raw))
    result.update({"reply": data.get("reply", ""), "ai": info, "said": said})
    try:
        result["reality"] = reality(raw, result)
    except Exception:
        result["reality"] = None
    return result
