# Folio · Personal photo books

Open the root URL to make a book. Choose photos or try the wedding collection. Add a title and an optional story note, mark any essential frames, then choose **Make my book**. **Shape chapters first** opens an optional review.

## Working with a book

- Tap a photo to fit the full image, replace it from the collection or device, or swap it with a photo already in the book.
- **Layout** previews arrangements for the current spread. **Original** restores its suggested composition while keeping photo replacements. Changing the photo count creates a new arrangement. Undo reverses the change.
- **Cover** edits the title, photo, cloth colour and dedication. **Text** edits the current chapter name and spread caption.
- **Read** starts at the cover. Swipe or use the arrow keys to turn pages. The **…** menu offers a new edition and browser printing for a reading copy.

## Data and analysis

The default path uses local image characteristics, capture time or import order, and simple story templates. The wedding collection includes scene tags. The settings button enables optional Gemini analysis with a session-only API key. The story note and direction go to Google for chapter planning, followed by images and proof sheets after review and confirmation.

Books use IndexedDB on the current browser and origin. Editions share one collection of resized images. Clearing site data removes those books. The PDF uses these resized photos and browser print settings. Keep original files separately for high-resolution printing.

## Architecture

- `src/folio/` contains the book creation flow, editor, reader and local library.
- `src/editionPlan.js` and `src/editionEngine.js` plan chapters and coordinate selection.
- `src/photoBook.js` imports photos, runs optional Gemini requests and composes spreads with the culling and refinement modules.

## Local Development
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
```

## Tests

`npm test` checks burst eligibility, chapter planning and per-spread editing.

### Reproduce the pull request check

In the **Tests and production build** job, find the PR head, checked-out merge
commit and Node/npm versions in the job summary or the **Record candidate and runtime** log. Use a fresh
checkout of the logged merge commit with Node 26.12.0 and its bundled npm.

```bash
npm ci && npm test && npm run build
```

The check uses synthetic tests and requires no API keys. To verify failure in a
disposable checkout, change the expected value of `getNoulYesProb(null)` from
`0` to `1` in `scripts/test-burst-eligibility.mjs`. The test must exit nonzero
and skip the build. Save the failed job log, restore the assertion, then
repeat the check and save the passing job log with its candidate SHA.
