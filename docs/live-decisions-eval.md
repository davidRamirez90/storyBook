# Gemini Decisions story evaluation

## Offline verification

Use Node 26, run `npm ci`, install Chromium with `npx playwright install chromium`, then run `npm test` and `npm run test:decisions`. The latter builds Folio and exercises the browser four times. A Node fake receives the same Fetch Request the forwarder would send to Google, entirely in memory. One run must produce three drafts. Two negative controls complete all 18 classifications and then return HTTP 500 during burst selection or proof review. Each must flag the failed stage, exit unsuccessfully and leave no review packet. A fourth run returns HTTP 200 throughout but drops the first accepted proof answer inside the editor. The real local auditor handles that sheet while other sheets use the provider. The run must report verified requests, fail consumption verification and leave no review packet. The wrapper checks all four outcomes and scans output and artifacts for a random fake credential. The browser check covers requests, console, DOM, form values, storage and saved books and images. PR CI runs only offline checks.

## Authorized manual run

This sends a story note, synthetic images and composite sheets to Google and can incur charges. Use an isolated trusted workstation with a reviewed checkout. Build and verify offline first. Do not configure CI, factory jobs, dotenv files, Vite variables, debug loggers or browser recording. No personal inputs are needed or accepted.

Review `caps` in `tests/e2e/helpers/decisions-forwarder.mjs` before proceeding. The fixed limits are 18 source images, 34 total provider requests including planning and sheets, zero retries and 180 seconds including both journeys. Every upstream failure stops further forwarding and produces a terminal browser response. Before forwarding each classification the runner compares its JPEG hash with the corresponding on-device image. The runner rejects redirects and only forwards the two exact Google POST routes. Planning uses gemini-3-flash-preview and image decisions use gemini-decision-1. Chromium receives a dummy key. The runner removes the credential from the inherited environment before launching Chromium, serves the built app through Playwright routing and records no traces, screenshots or video.

After authorizing that budget, use Bash in the repository root. Paste the runner key only at the hidden prompt. The subshell discards it on exit.

```bash
(
  set +x
  set -e
  unset FOLIO_GEMINI_DECISIONS_API_KEY
  IFS= read -rs -p 'Gemini runner key ' FOLIO_GEMINI_DECISIONS_API_KEY
  printf '\n'
  export FOLIO_GEMINI_DECISIONS_API_KEY
  FOLIO_LIVE_DECISIONS_OPT_IN=1 npm run eval:decisions:live
)
```

The runner removes the key from the environment before importing Vite. It builds an in-memory copy of the reviewed checkout with test-only probes for both journeys. Missing or ambiguous probe locations stop the evaluation before forwarding. The ordinary production build contains no probes. Repeat offline verification after any source change. No automatic retries or resumption. A fresh invocation requires a new spending decision.

## Review

Use only a successful run under the ignored `test-results/decisions-eval/<run-id>/`. The operator checks `stage-report.json` privately for live mode, a `fully-live` verdict, complete phase, null failure, one planning response, 18 classifications, positive burst and proof counts and zero provider fallback. The transport status `provider-requests-verified` establishes only that the expected requests received valid answers. Require `consumptionVerified: true` as well.

The probes track response objects through chapter generation, classification, burst selection and proof scoring. They count every cluster and sheet, allowing cached proof reuse only for the same sheet signature. They check that proof compilation receives the burst exclusions, the winning spreads reach book creation, and the proposed chapters and composed pages match the saved book. A local choice in the provider arm, an unused answer or missing evidence blocks review even when every request succeeded. The report retains counts without provider payloads. These checks establish use of the answers in the current editor paths. They cannot establish that a different answer would have changed a page.

Offline runs always have a null verdict. On-device local choices are expected. Ignore partial outputs on failure. Keep the report and unblind key away from reviewers.

Give reviewers the JPEGs, arm A/B/C JSON and scorecards. The Markdown shows photo order and grouping. JSON preserves layout designs. All drafts use “Under the Lights”, the same synthetic collection, pinned vows and speech, and ten spreads. The two Folio journeys approve their own proposed chapters unchanged under the same default template options. Both receive the same note.

> Start with the flowers and rings, give the vows and speeches real space, and close on the dance floor under string lights.

Score chapter coherence and repetition, list missed moments against the full collection, verify pin retention and count edits needed to say “I’d keep this.” Score before opening `unblind-key.json`. It holds the randomized mapping, shuffle seed, exact baseline rule and times. The control orders by EXIF and filename sequence, reserves pins, samples evenly spaced remaining ranks and fills on-device spread slots in order. The control borrows the on-device chapter boundaries for grouping only. All three drafts use numbered chapters to hide method-specific titles. The unblind key includes the original titles. Folio timings run from chapter proposal through saved draft, including automated confirmation. The baseline measures only selection and packing. Automated checks and fake outputs cannot establish a human preference. Keep all run files local and out of git.
