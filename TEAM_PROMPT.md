You're joining our hackathon team. Read this so you understand the whole project, then help us build and pitch it.

## The idea: ArchiDaddy, an AI architect for Toronto homes
ArchiDaddy lets anyone design a low-rise home project in 3D just by talking. You say something like "add a two-storey garden suite for my parents, as big as it can be," and it designs it on your lot in a live 3D view. You can then keep shaping it by voice, with sliders, or with an "Auto-fit" button.

**Who it's for:** architects, architecture students and realtors first (quick concept designs and "what fits on this lot?" answers), then homeowners.

**Why it beats asking ChatGPT or Claude directly:** a general AI guesses. ArchiDaddy has Toronto's real building rules built into its design engine (174 rules from the zoning by-law, the Ontario Building Code and other approvals, all verified by hand). Every size it draws is computed from those rules, so the designs actually fit the lot. The rules work quietly behind the scenes.

**Important framing:** ArchiDaddy is a **design tool**, not a permit checker or a legal tool. In the app and the pitch, don't talk about laws, by-laws, zoning or legality. Talk about designing, fitting your lot, and saving time and money. The rules are the secret sauce, not the headline.

**Core principle (our technical edge):** the AI is creative, the code keeps it accurate. The AI only turns your words into proposed design changes. Then the design engine (normal code, not AI) sizes every part to fit the lot and checks it. The AI never decides what's allowed. Any AI suggestion that isn't backed by the user's actual words gets thrown out.

## How it works (the flow)
1. **You talk:** use the browser mic, or VoiceOS (a voice assistant app). You can also type.
2. **The AI** (Claude Haiku, about $0.0002 per request) turns your words into design changes: add a garden suite, make the addition 6 m deep, two storeys, "as big as possible".
3. **The design engine** fits everything inside the lot's buildable space (side yards, back yard, height, building depth, distance between buildings, floor space).
4. **The 3D view** animates to the new design. Floating tags show what was resized ("↺ depth 20 → 4 m"), and parts that still don't fit turn terracotta.
5. **Auto-fit** shrinks only the parts that don't fit, step by step, using the engine, and keeps everything else as big as possible.
6. **The side panel** shows floor area, lot coverage, back-yard depth, footprint, storeys, plus "Adjusted to fit" notes.

## Features built so far
- A 3D studio (Three.js) showing:
  - the lot, the street and ghost neighbour houses
  - a see-through "buildable space" box
  - the main house with a pitched roof, a rear addition and a garden suite
  - floor lines for each storey
  - a sun slider that casts real June 21 shadows for Toronto
  - a camera fly-in when it loads
- Voice input with a glowing orb (press space to talk), plus a text box.
- An AI designer that understands plain words and vague requests ("as big as possible", "small", feet or metres).
- Auto-fit.
- Address lookup: a Toronto address fills in the real lot details from the City's map.
- Sliders for each part. Dragging past what fits snaps back to the largest size that works.
- **VoiceOS integration:** VoiceOS can control ArchiDaddy by voice, and the 3D design in the browser updates live, with a "🎙 VOICEOS" bubble showing what you said. Five voice tools: design my home, auto-fit, set the lot, describe my design, start over.
- Look: forest green, ivory and sand. Calm, premium and architectural, with frosted panels.

## Tech
- **Backend:** Python, standard library only plus the `anthropic` package (`app.py`, port 8020). The design engine is `checker/studio.py`, the words-to-design AI step is `checker/studio_ai.py`, and the Toronto rules data is in `data/toronto/` (reused from our earlier project, Permit Pre-Check).
- **Frontend:** `web/index.html` and `web/app.js`, built with Three.js from a CDN (no build step).
- **VoiceOS:** the `voiceos/` folder holds a manifest (`voiceos.integration.json`) and a small MCP server in Python (`server.py`, stdio) that calls the app.
- **Run it:** `python3 app.py`, then open http://localhost:8020. The AI key goes in `.env`, and nobody shares it or pastes it into a chat.

## Limits right now (be honest about these)
- It covers Toronto's main residential zones (R and RD) first. Lots are treated as rectangles (width × depth).
- It makes concept designs: a qualified designer still reviews before anyone builds.
- Parts are a main house, a rear addition and a garden suite (more can be added).

## Hackathon judging (what we need to nail)
Technical complexity, impact and usefulness (saves money and time), innovation and creativity, design and user experience, and the pitch.

## How you can help
Ask me what I'm working on. Good areas to help with are: the pitch script and demo flow, making the 3D view even more impressive, new parts (laneway suite, deck, multiplex), and testing the voice demo end to end.
