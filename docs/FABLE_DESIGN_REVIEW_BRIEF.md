# Fable Art Direction, 3D Craft & UX Review Brief — Folio Storybook Atelier

> **Goal:** Perform a high-craft visual, 3D asset, lighting, material, motion, and UI/UX critique of the interactive 6-zone 3D bookbinding tabletop experience (`Folio`), apply **high-impact quick wins and 3D asset/material/lighting upgrades directly**, and return a concise, actionable report for any larger structural changes.
> **Credit Efficiency Rule:** Do not spend turns broadly searching the repo — every relevant file, reference, and golden path is mapped below.

---

## 1. Visual North Star & Reference Assets
Compare the live rendered app directly against the two concept boards in this repo:
* **Master Tabletop & Props Reference:** `docs/references/reference-1.jpeg`
* **6-Zone Camera & Storyboard Reference:** `docs/references/reference-2.jpeg`

### Design Pillars
* **Aesthetic:** Warm, tactile, sunlit European bookbinding atelier (golden-hour/morning window light from top-left, honey-oak planks, archival cotton paper, woven bookcloth, brushed brass, matte ceramics/glass).
* **Language:** Keep all user-facing UI copy in **German**.
* **Primary Target Viewport:** **iPad Mini horizontal (`1133×744`, ~3:2 aspect)** and **Desktop (`1440×900`, 16:10)**. At least **65–75% of the 3D tabletop** must remain unobstructed by the translucent frosted-glass bottom-left UI card.

---

## 2. Exact File Map (No Exploration Needed)

| Area | File | What It Controls |
| :--- | :--- | :--- |
| **Camera Rig & Config** | `src/scene/sceneConfig.js` | 6 camera zone coordinates (`position`, `target`, `fov`, `bokehScale`), tabletop island layout, 7 `BOOK_BINDINGS`, 3 `FOIL_FINISHES`. |
| **Stage, Lighting & DOF** | `src/scene/BookbindingStage.jsx` | `<Canvas>`, directional window light, hemisphere bounce, procedural `<Environment>`, quintic `smootherstep` camera spline, `<DepthOfField>` & `<Vignette>`. |
| **Procedural Materials** | `src/scene/textures/proceduralTextures.js` | `2048px` oak tabletop albedo/roughness/bump, woven linen cloth bump, `2048px` cutting mat grid, brass ruler markings, page-edge striations. |
| **Dynamic Page Spreads** | `src/scene/textures/pageTexture.js` | Offscreen Canvas2D rendering for Zone 1 dedication, Zone 2 drop-cap story & chapter index, and Stage A/B live photo-layout spreads. |
| **Dynamic Cover & Foil** | `src/scene/textures/coverTexture.js` | Front cover + spine albedo & metallic foil masks (`Goldprägung`, `Silberprägung`, `Blindprägung`). |
| **Photo Atlas** | `src/scene/textures/photoAtlas.js` | `2048×2048` 64-slot dynamic photo atlas (`PhotoAtlasManager`) with single-slot updates. |
| **Open Book Rig** | `src/scene/props/OpenBookRig.jsx` | Curved open pages, animated 3D page-turn leaf, brass fountain pen. |
| **Photo Stack & Triage** | `src/scene/props/PhotoTriageInstanced.jsx` | Single-draw-call `InstancedMesh`: Zone 3 calm glide-in upload stack → Zone 4 overhead 5×4 triage grid with culled dimming & rolling 200+ photo waves. |
| **Bound Book & Swatches** | `src/scene/props/BoundBookHero.jsx` | Morphing hardcover (`4:5`, `1:1`, `3:4`), hinged front cover for seamless 3D open-to-fullscreen, clickable 3D pinked linen swatches, rolled cloth bolts, ribbon bookmark. |
| **Atelier Workbench Props** | `src/scene/props/AtelierProps.jsx` | `3.8m × 2.1m` oak table, drawers & bronze pulls, sunlit window & curtains, cutting mat, sculpted scissors, turned wooden spools, glass inkwell, brass ruler & clips, divided wooden tray, cast-iron bookbinding press, brass stamp, bone folder, brass hammer, brass dish. |
| **Foreground UI Card** | `src/components/BuilderStepCard.jsx` | Translucent frosted-glass 6-step German card, upload progress bar, linear curation flow, cloth/foil/layout selectors. |
| **App State & Curation** | `src/App.jsx` | State machine, Web Worker upload pool (`src/workers/imageResizeWorker.js`), AI/simulator curation, full-screen spread reader. *(Avoid large rewrites here; report recommendations instead.)* |

---

## 3. Golden Paths & Test Conditions

Start the dev server (`npm run dev`) and inspect at **both** `1133×744` (iPad Mini landscape) and `1440×900` (desktop):

1. **GP-1 — Zone 1 (`01 Widmung`) & Live Typing:**
   * Verify open book framing, spine gutter shading, cutting mat clarity, surrounding props, and card clearance.
   * Type a custom title and dedication; confirm smooth live typography update on the 3D right page and subtle fountain-pen micro-motion.
2. **GP-2 — Zone 2 (`02 Geschichte`) & Page Turn:**
   * Click **„Weiter: Geschichte & Kapitel“**.
   * Verify organic slow-in / ramp / slow-out camera glide, clean 3D page turn, and both left (drop-cap prose) and right (chapter index) pages fully unobstructed beside the card.
3. **GP-3 — Zone 3 (`03 Fotos`) & Sample/Upload Glide-In:**
   * Advance to Step 3 and click **„Beispiele“** (or upload a batch of photos).
   * Verify the photo stack sits centered in the open tabletop, prints glide in smoothly without bouncing/flashing, and the stack rests calmly once loading finishes.
4. **GP-4 — Zone 4 (`04 Auswahl`) & Live 3D Spread Composing:**
   * Click **„Weiter: Fotos kuratieren“** → verify 5×4 triage grid has clean oak clearance from all tools (no overlap).
   * Click **„Auswahl starten“** → verify rolling photo triage waves, transition to the 3D open book showcasing live composed photo spreads with page turns, and smooth return to Zone 4 (no glitch jump to the closed book).
   * Drag **„Auswahl-Strenge“** slider and verify culled frames softly dim/fade into the oak table while kept hero frames stay elevated.
5. **GP-5 — Zone 5 (`05 Einband`) & Live Material/Foil/Format Switching:**
   * Click **„Weiter: Einband & Prägung“**.
   * Verify BOTH the full bound hardcover book AND the 3D pinked swatches/cloth bolts are cleanly framed.
   * Switch between **Terrakotta-Leinen (4:5)**, **Zinnober-Fenster (1:1)**, and **Espresso-Index (3:4)**, and toggle **Gold / Silber / Blindprägung** (both in the UI and by clicking 3D swatches on the table). Confirm unmistakable aspect-ratio morphing and realistic foil sheen vs. matte blind deboss.
6. **GP-6 — Zone 6 (`06 Buch`) & Seamless 3D Book Opening:**
   * Click **„Buch fertigstellen“** → verify uncluttered sunlit oak corner framing and clearance from the right vertical nav rail.
   * Click the 3D bound book (or **„Buch im Vollbild öffnen“**) → verify the actual 3D book lifts and hinges its front cover open cleanly into the full-screen reader, and closes smoothly back onto the table on `Esc`.

---

## 4. Critique Rubric & Scope Split

### Evaluate Across 6 Dimensions
1. **Lighting, Atmosphere & Shadows:** Warm window key vs. bounce contrast, shadow softness/grounding (ambient occlusion / contact shadows under books, swatches, and tools), specular highlights on brass & foil.
2. **3D Asset Craft & Silhouettes:** Identify any remaining "procedural/toy-like" props (e.g., book press, binder clips, hammer, organizer tray, curtains, book spine/pages, scissors) and elevate their silhouettes, bevels, and proportions toward `reference-1.jpeg`.
3. **Materials & Procedural Textures:** Oak wood realism, woven linen tactile depth, cotton paper warmth, foil metallic crispness, glass inkwell refraction.
4. **Camera Choreography & Composition:** Balance, rule-of-thirds clearance against the bottom-left card and right nav rail across all 6 zones, organic pacing.
5. **Foreground UI & Visual Hierarchy:** Frosted-glass legibility over light/dark table areas, right nav rail contrast (e.g., when floating over the book or dark tools), typography, micro-spacing, German copy polish.
6. **Performance Guardrails:** Keep 60fps on iPad Mini (no heavy unoptimized meshes or 4K external downloads; preserve `InstancedMesh` + single photo atlas + `npm run build` & `npm test` passing).

### What to Fix Directly vs. Report Back
* **FIX DIRECTLY (High-ROI Quick Wins & Asset Upgrades):**
  * Geometry/silhouette upgrades inside `AtelierProps.jsx`, `BoundBookHero.jsx`, `OpenBookRig.jsx`
  * Lighting, shadow grounding, contact shadows, tone-mapping, and subtle DOF tuning in `BookbindingStage.jsx`
  * Texture & PBR material refinements in `proceduralTextures.js`, `pageTexture.js`, `coverTexture.js`
  * Camera micro-framing tweaks in `sceneConfig.js` and frosted-glass/nav-rail contrast & layout polish in `BuilderStepCard.jsx` / `App.jsx` header/rail
* **REPORT BACK (Do Not Spend Credits Rewriting):**
  * Any major architectural refactors, external GLB/HDRI asset pipeline additions, or complex state-machine changes — document exact specs, visual rationale, and implementation steps so the main engineering agent can execute them.
