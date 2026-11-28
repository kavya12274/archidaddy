# ArchiDaddy for VoiceOS

Talk to VoiceOS to design your home project; ArchiDaddy in your browser updates live.

## Set up (once)
1. Start ArchiDaddy: in Terminal, from the ArchiDaddy folder, run `python3 app.py`, then open http://localhost:8020
2. In VoiceOS: **Settings → Agent Mode → Integrations → Install from folder**, and pick this `voiceos-archidaddy` folder.
3. Say things like:
   - "ArchiDaddy, add a two-storey garden suite for my parents, as big as possible"
   - "Make the rear addition four metres deep"
   - "Auto-fit my design"
   - "What does my design look like?"
   - "My lot is 10 metres wide and 35 deep"

After editing `server.py` or the manifest, press **Reload** on the integration in VoiceOS.

## Files
- `voiceos.integration.json`: the VoiceOS manifest (5 voice tools)
- `server.py`: a small MCP server (stdio), using only what comes with Python. It calls ArchiDaddy at http://localhost:8020.
