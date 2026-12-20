# RESONANCE
Music is not merely something we hear. It is somewhere we can go.

## Run

Serve the repository with `python3 -m http.server 8000`. Start with an invitation, enter a creative intention, or begin with the ambient world. Audio, video with supported audio, and personal images can be imported locally. Creative Studio contains rendering, audio, participation and imprint controls.

## Development

The Vercel build copies `index.html`, `style.css`, `engine.js`, and `arrival.webp` into `dist/`. GitHub Actions checks syntax, packages the same files, and runs Chromium and WebKit browser smoke tests. The tests generate their own local audio and image fixtures, verify in-journey randomization without replacing the playing track, and check Chromium spectral response and sustained world evolution. Physical iPad testing is still required.

```sh
mkdir -p dist && cp index.html style.css engine.js arrival.webp dist/
python -m pip install playwright==1.62.0
python -m playwright install --with-deps chromium webkit
python tests/browser_smoke.py --browser chromium
python tests/browser_smoke.py --browser webkit
```

## Prototype scope

The original Canvas 2D studies and optional WebGL environments respond to locally analyzed audio. Dimensional worlds provide selectable palettes, adaptive resolution, procedural evolution, touch steering and manual Conductor effects. Creative intentions use local keyword matching. Imprints capture visual settings and intention text in a versioned JSON file. The application keeps audio and personal images on the device.

Linux WebKit testing complements physical iPhone and iPad testing. On-device media formats, audio interruptions, thermal performance and battery use still require validation. Threads, Lineages, hosted Exchange and synchronized Collective Resonance remain future milestones.

## Foundational philosophy
Geometry gives form to the intangible.
Vibration gives movement to form.
Music gives movement meaning.
Consciousness experiences the journey.

Inspired by abstract musical landscapes and the mutual listening and improvisation of Tribe of Light. Preserve a non-cartoon, nonliteral aesthetic. No claims of scientifically measured consciousness or spiritual effects.

## Roadmap
1. Validate local playback and responsive visuals on iPhone and iPad.
2. Add temporal musical analysis, transitions, GPU rendering and navigable dimensions.
3. Develop all eight modes, including microphone-based Live Creation and networked Collective Resonance.
4. Add optional personal feedback and saved journeys with privacy controls.
5. Inspect Synergy/Sacred Guidance and Cymatica source before implementing geometry interchange; explore WORLDS integration.
6. Test accessibility, reduced motion, performance and public deployment.

Keep RESONANCE independently branded and portable. Lux Convergence is a friend's optional hosting platform, not the project owner's website. No license has been selected; keep the repository private until ownership and licensing decisions are made.
