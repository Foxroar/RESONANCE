# Resonance Exchange

Imprint: versioned snapshot of seed, renderer, palette, visual parameters and camera state. Thread: ordered timestamped creative gestures and parameter changes, optional track-relative timing, no audio bytes. Lineage: immutable parent identifiers and attribution for derived experiences; multiple parents supported.

Modes: original replay (best effort with matching engine version and music), reinterpret with different music, evolve a copy, combine compatible genomes, and future consensual shared live sessions. No promise of pixel-identical replay across devices. Never overwrite a parent.

Initial implementation: local export/import of versioned JSON, explicit save and preview, strict schema validation, bounded numbers and event counts, reject executable content and remote asset URLs. Store only user-selected visual data; no listening history, personal identifiers, or audio by default. Optional title and creator attribution. Respect reduced motion and immediate exit on imported experiences. No automatic playback.

Later: opt-in Supabase sharing with private default, owner-scoped access policies, revocable links, public discovery only by explicit publication, reporting and moderation, attribution and license choices, deletion and export. Share track references only when chosen; recipients supply authorized audio. Licensed imagery references must carry provenance and redistribution permissions. Live sessions synchronize visual events and clock, not copyrighted audio streams.

Delivery gate: consolidate and validate existing rendering branches first. Implement portable imprint codec and local round-trip tests before cloud sharing, then thread recorder/replayer, lineage, and collaborative sessions. Avoid popularity scores, engagement pressure and compulsory accounts for local use.
