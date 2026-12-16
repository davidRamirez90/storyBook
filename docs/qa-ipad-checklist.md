# Editor verification

## Automated browser runs

Run `npm ci`, `npx playwright install --with-deps chromium webkit`, then
`npm run test:e2e`. Playwright builds and serves the production bundle on
127.0.0.1:4173. The projects use desktop Chromium, desktop WebKit and WebKit
tablet emulation with touch at 810 × 1080. All use fresh storage, the default
on-device flow and seed 6 synthetic images. No account or API key is needed.

The CI summary reads `test-results/e2e/first-use-metrics-*.json`. Draft time
starts at file selection and ends at the first saved draft. Restore time runs
from opening chapter navigation through saving the replacement and whole-photo
fit. Manual swaps count changed slots. Pins and fit are read after reopening
the surviving edition. These are automation timings.

`npm run test:e2e:broken-save` checks Chromium's abort warning and silently drops
edits after generation. The command succeeds only if the warning test passes
and the journey fails specifically at the missing photo after reload.
Failure artifacts include synthetic screenshots and action/timing traces under
`sanitized/`. Network payloads, DOM, source, paths and free text are omitted.

## Physical iPad Safari — manual, pending

Record device, iPadOS version, Safari version, orientation and date separately.
Use synthetic JPEGs only. Leave settings untouched.

- Import 20 images via the native picker. Record time to first saved draft.
- Swipe between spreads, open the last chapter, replace a photo from Unused
  photos and show the whole frame. Record restore time, swaps, pins and crop.
- After Saved, evict the tab and reopen the same edition. Check the image,
  layout and fit. Delete a second edition and check the first again.
- Open the native print sheet, check cover, page order and clipping, then cancel.

## Human story review — manual, pending

Give a reviewer the generated draft and a chronological draft using the same
synthetic wedding scenes and length in randomized order. Record which better
communicates the day, chapter transitions and missed moments, with examples
and any ties. Use recognizable synthetic scenes for this assessment. The
automated color grids only exercise editor behavior.
