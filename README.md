# ArchiDaddy

Your AI architect for Toronto homes. Say (or type) what you want to build — a rear addition, a garden suite — and ArchiDaddy designs it in 3D, sized to fit your lot.

## Run it
```
pip3 install -r requirements.txt     # once, for the AI
python3 app.py                       # opens http://localhost:8020
```
Put your Anthropic API key in `.env` (copy `.env.example`). Never share it.

## How it works
- **You talk** (browser voice or VoiceOS) → **the AI** turns your words into design changes (`checker/studio_ai.py`).
- **The design engine** sizes every part to fit the lot and checks it (`checker/studio.py`, using Toronto's rules data in `data/toronto`).
- **Auto-fit** shrinks only what doesn't fit, keeping everything else as big as possible.
- The 3D view is Three.js (`web/app.js`).

## VoiceOS
See `voiceos/README.md`: install the `voiceos` folder in VoiceOS, and the 3D design updates live as you talk.
