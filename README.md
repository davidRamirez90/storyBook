# Folio — Multimodal Photo Book Curator

A Scandinavian-minimalist web MVP for curating large photo collections into editorial photo books using a 3-layer multimodal classification strategy.

## Architecture
- **Layer 1 (Universal Visual & Layout Schema):** Shot scale, gutter safety (`subject_position`, `vertical_focal_zone`), lighting temperature, moment energy, hard culling flags (`is_unintentionally_blurry`, `has_eyes_closed_or_awkward`), and composition score.
- **Layer 2 (Dynamic Story-Thread Schema):** Presets (Wedding Day, Random Week / Everyday Moments) plus Pass 0 LLM schema generation for any custom story thread.
- **Layout Solver:** Mandatory chapter budgeting with square-root dampening, gutter-safe 2-page spread selection, visual rhythm pacing, and interactive spread + flatplan + full-screen reader views.
- **Classification Engines:** Live Gemini Decisions API (`POST /v1beta/decisions` with `gemini-decision-1`), Gemini Vision Fallback, and an instant offline Simulator.

## Local Development
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
```
