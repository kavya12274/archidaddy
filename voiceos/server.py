"""ArchiDaddy for VoiceOS: a tiny MCP server (stdio, newline-delimited JSON-RPC), using only what comes with Python.

VoiceOS runs this file. Each voice tool calls the ArchiDaddy app running on this computer (python3 app.py,
http://localhost:8020). The app keeps one shared design, so ArchiDaddy in the browser updates live as you talk.
"""
import json
import os
import sys
import urllib.request

BASE = os.environ.get("ARCHIDADDY_URL", "http://localhost:8020")
HERE = os.path.dirname(os.path.abspath(__file__))
MANIFEST = json.load(open(os.path.join(HERE, "voiceos.integration.json"), encoding="utf-8"))
TOOLS = [{k: t[k] for k in ("name", "description", "inputSchema") if k in t} | ({"title": t["title"]} if "title" in t else {})
         for t in MANIFEST["tools"]]
NAMES = {"house": "main house", "addition": "rear addition", "suite": "garden suite"}


def call(path, body=None):
    data = None if body is None else json.dumps({**body, "client": "voiceos"}).encode()
    req = urllib.request.Request(BASE + path, data=data, headers={"Content-Type": "application/json"}, method="POST" if data else "GET")
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode())


def current():
    st = call("/api/state")
    return (st.get("result") or {}).get("design") or {}


def m(x):
    return f"{round(x, 1):g} m"


def summary(r):
    """One or two spoken-friendly sentences about the design."""
    if r.get("error"):
        return r["error"]
    if r.get("stop"):
        return r["stop"]
    if r.get("kind") == "freeform":                       # towers and unique buildings
        st = r.get("stats") or {}
        parts = [f"{m['name'].lower()} with {m['floors']} floors" for m in (r.get("design") or {}).get("masses", [])]
        s = "Your building has " + ", ".join(parts) + f". It rises {round(st.get('height', 0))} metres with about {round(st.get('gfa', 0)):,} square metres of floor space."
        adj = {(c["part"], c["what"]): c for c in r.get("changes") or [] if c["what"] not in ("removed", "position")}
        if adj:
            s += " I adjusted " + " and ".join(f"the {p.lower()} {w}" for (p, w) in list(adj)[:3]) + " so it fits the site."
        return s
    parts = []
    for b in r.get("boxes", []):
        st = "two-storey " if b["storeys"] == 2 else ("three-storey " if b["storeys"] == 3 else "one-storey ")
        parts.append(f"a {st}{NAMES[b['part']]} {m(b['x1'] - b['x0'])} by {m(b['y1'] - b['y0'])}")
    fails = (r.get("counts") or {}).get("FAIL", 0)
    s = "Your design has " + ", ".join(parts) + "."
    adj = {}
    for c in r.get("changes") or []:          # keep the last change for each part + measurement
        if c["what"] != "removed":
            adj[(c["part"], c["what"])] = c
    if adj:
        s += " I sized " + " and ".join(f"the {NAMES.get(p, p)} {w} to {m(c['allowed'])}" for (p, w), c in list(adj.items())[:3]) + " so it fits your lot."
    for st in r.get("solved") or []:
        s += f" Auto-fit changed the {NAMES[st['part']]}: {st['change']}."
    s += (f" {fails} thing{'s still need' if fails != 1 else ' still needs'} adjusting. Say auto-fit to fix {'them' if fails != 1 else 'it'}."
          if fails else " Everything fits your lot.")
    stats = r.get("stats") or {}
    if stats.get("gfa"):
        s += f" Total floor area about {round(stats['gfa'])} square metres."
    return s


def ping(event, text=""):
    """Tell the web app what VoiceOS is doing (so it can show 'VoiceOS heard ...' right away)."""
    try:
        call("/api/voiceos", {"event": event, "text": text})
    except Exception:
        pass


def run_tool(name, args):
    ping("heard", args.get("request") or " ".join(str(v) for v in args.values() if v) or name.replace("_", " "))
    if name == "design_home":
        r = call("/api/ai/design", {"said": args.get("request", ""), "design": current()})
        text = (r.get("reply") or "") + " " + summary(r)
    elif name == "explore_lots":
        view = args.get("view") or "all"
        lots = json.load(urllib.request.urlopen(BASE + "/web/lots.json", timeout=20))["lots"]
        pick = [l for l in lots if (not args.get("area") or args["area"].lower().split()[0] in (l["area"] + " " + l["name"]).lower())
                and (not args.get("max_price") or l["price"] <= args["max_price"])]
        said = " ".join(x for x in ["design here" if view == "design_here" else "", "contact" if view == "contact" else "",
                                    view if view in ("cheapest", "biggest") else "", args.get("area") or "",
                                    f"under {int(args['max_price'])}" if args.get("max_price") else "", "lots"] if x)
        call("/api/map", {"area": args.get("area"), "max_price": args.get("max_price"), "view": view, "said": said})
        if view in ("design_here", "contact"):
            text = "Done, it's on the map." if view == "design_here" else "The agent's details are on the lot card."
        elif not pick:
            text = "I couldn't find a lot like that, so I'm showing all of them."
        else:
            if view == "cheapest":
                pick = [min(pick, key=lambda l: l["price"])]
            elif view == "biggest":
                pick = [max(pick, key=lambda l: l["frontage"] * l["depth"])]
            top = pick[0]
            text = (f"I found {len(pick)} lot{'s' if len(pick) != 1 else ''}. " if len(pick) > 1 else "") + \
                   f"{top['name']} in {top['area']}: {top['frontage']} by {top['depth']} metres, ${top['price']:,}, listed with {top['agent']}." + \
                   " It's on your map now. Say 'design here' to design on it."
    elif name == "reality_check":
        req = (args.get("request") or "").strip()
        if req:                                           # design it first, then compare
            call("/api/ai/design", {"said": req, "design": current()})
        r = call("/api/reality", {"show": True}).get("reality")
        if not r:
            text = "Ask me for a design first, for example: add a garden suite as big as possible. Then I'll show the reality check."
        else:
            o = r["overshoot"]
            out = [f"{o[k]} metres {w}" for k, w in (("front", "toward the house"), ("rear", "past the back of the lot"),
                   ("left", "on the left"), ("right", "on the right"), ("height", "too tall")) if o.get(k)]
            checked = r.get("checked") or {}
            text = (f"Reality check on the {r['name'].lower()}. An unchecked AI would draw {r['unchecked']['area_m2']} square metres, "
                    + ("sticking out " + ", ".join(out) + ". " if out else "which happens to fit. ")
                    + f"ArchiDaddy's version is {checked.get('area_m2', 0)} square metres and fits your lot. "
                    "A general AI draws what sounds nice. ArchiDaddy draws what fits.")
    elif name == "show_view":
        mode, sheet = args.get("view") or "blueprint", args.get("sheet") or "plan"
        call("/api/view", {"mode": mode, "sheet": sheet})
        text = {"blueprint": f"Here's the {'site plan' if sheet == 'plan' else sheet + ' elevation'}, drawn to scale.",
                "design": "Back to the 3D studio."}.get(mode, "Done.")
    elif name == "auto_fit_design":
        r = call("/api/autofit", {"design": current()})
        text = summary(r)
    elif name == "set_lot":
        d = current()
        lot = dict(d.get("lot") or {})
        note = ""
        if args.get("address"):
            look = call("/api/lookup", {"address": args["address"]})
            lot.update(look.get("values") or {})
            note = (look.get("summary") or "") + " "
        if args.get("frontage_m"):
            lot["lot_frontage"] = args["frontage_m"]
        if args.get("depth_m"):
            lot["lot_depth"] = args["depth_m"]
        if lot.get("lot_frontage") and lot.get("lot_depth"):
            lot["lot_area"] = round(lot["lot_frontage"] * lot["lot_depth"], 1)
        r = call("/api/design", {"design": {**d, "lot": lot}})
        text = note + summary(r)
    elif name == "describe_design":
        st = call("/api/state")
        text = summary(st["result"]) if st.get("result") else "Open the ArchiDaddy studio first: localhost:8020."
    elif name == "start_over":
        d = current()
        r = call("/api/design", {"design": {"lot": d.get("lot") or {}, "house": d.get("house") or {}, "addition": None, "suite": None}})
        text = "Started over with just the main house. " + summary(r)
    else:
        raise ValueError(f"Unknown tool {name}")
    return text.strip()


def send(msg):
    sys.stdout.write(json.dumps(msg) + "\n")
    sys.stdout.flush()


def handle(msg):
    """Answer one JSON-RPC message. Returns the reply (a dict), or None for a notification."""
    mid, method, params = msg.get("id"), msg.get("method"), msg.get("params") or {}
    if mid is None:
        return None
    try:
        if method == "initialize":
            ping("connected")
            result = {"protocolVersion": params.get("protocolVersion", "2025-06-18"), "capabilities": {"tools": {}},
                      "serverInfo": {"name": "archidaddy", "version": MANIFEST["version"]},
                      "instructions": "ArchiDaddy designs Toronto home projects in 3D. Use design_home for anything the user wants to build or change."}
        elif method == "tools/list":
            result = {"tools": TOOLS}
        elif method == "tools/call":
            try:
                text = run_tool(params.get("name"), params.get("arguments") or {})
                result = {"content": [{"type": "text", "text": text}]}
            except Exception as e:
                hint = " Is ArchiDaddy running (python3 app.py)?" if "refused" in str(e).lower() or "urlopen" in str(e).lower() else ""
                result = {"content": [{"type": "text", "text": f"ArchiDaddy couldn't do that: {e}.{hint}"}], "isError": True}
        elif method == "ping":
            result = {}
        else:
            return {"jsonrpc": "2.0", "id": mid, "error": {"code": -32601, "message": f"Method not found: {method}"}}
        return {"jsonrpc": "2.0", "id": mid, "result": result}
    except Exception as e:
        return {"jsonrpc": "2.0", "id": mid, "error": {"code": -32603, "message": str(e)}}


def main():
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except ValueError:
            continue
        try:                                     # log what VoiceOS asks for (data/mcp.log)
            import time
            with open(os.path.join(HERE, "..", "data", "mcp.log"), "a", encoding="utf-8") as f:
                f.write(f"{time.strftime('%H:%M:%S')} stdio {msg.get('method')} {json.dumps(msg.get('params', {}))[:300]}\n")
        except Exception:
            pass
        reply = handle(msg)
        if reply is not None:
            send(reply)


if __name__ == "__main__":
    main()
