import { isDeepStrictEqual } from 'node:util';
import { createHash } from 'node:crypto';
import { brief, pool } from '../../../scripts/fixtures/staged-wedding-eval.mjs';

export const imageHash = (dataUrl) => createHash('sha256').update(dataUrl).digest('hex');
export const dummy = 'folio-eval-browser-dummy-key';
export const origin = 'https://generativelanguage.googleapis.com';
export const planning = '/v1beta/models/gemini-3-flash-preview:generateContent';
export const decisions = '/v1beta/decisions';
export const caps = Object.freeze({ maxImages: 18, maxTotalCalls: 34, maxRetries: 0, maxElapsedMs: 180000 });

function check(condition, reason = 'invalid-output') {
  if (!condition) throw Error(reason);
}

export function clean(value, key) {
  check(!value.includes(key) && !value.includes(encodeURIComponent(key)), 'credential-leak');
  return value;
}

function validate(stage, questions, data, key) {
  if (stage === 'planning') {
    const plan = JSON.parse(data.candidates[0].content.parts[0].text);
    clean(JSON.stringify(plan), key);
    const { chapters, noul_checks } = plan;
    const filled = (s) => typeof s === 'string' && s.trim();
    check(['title', 'favorite_moment_question', 'story_importance_question',
      'rubric_0', 'rubric_1', 'rubric_2', 'rubric_3'].every((field) => filled(plan[field])));
    check(Array.isArray(noul_checks) && noul_checks.every((q) => filled(q.key) && filled(q.question)));
    check(
      Array.isArray(chapters) &&
        chapters.length >= 2 &&
        chapters.length <= 7 &&
        (plan.featured_chapter === '' || chapters.some((c) => c.key === plan.featured_chapter)) &&
        new Set(chapters.map((c) => c.key)).size === chapters.length &&
        new Set(chapters.map((c) => c.title.trim().toLowerCase())).size === chapters.length &&
        chapters.every((c) => [c.key, c.title, c.description, c.reason].every(filled)),
    );
    return;
  }
  for (const [id, q] of Object.entries(questions)) {
    const answer = data.answers?.[id];
    check(answer);
    if (answer.confidence !== undefined)
      check(Number.isFinite(answer.confidence) && answer.confidence >= 0 && answer.confidence <= 1);
    if (q.type === 'choice')
      check(typeof answer.choice === 'string' && Object.hasOwn(q.criteria, answer.choice));
    else if (q.type === 'score')
      check(Number.isFinite(answer.score) && answer.score >= 0 && answer.score <= 3);
    else {
      const n = answer.noul ?? answer.probabilities?.yes;
      check(q.type === 'noul' && (['yes', 'no'].includes(n) || (Number.isFinite(n) && n >= 0 && n <= 1)));
    }
  }
}

export function forwarder({ key, fake, live = false, limits = caps, now = () => performance.now() }) {
  check(
    live
      ? !fake && key && key !== dummy && !key.startsWith('FAKE_DECISIONS_KEY_SENTINEL_') &&
        process.env.FOLIO_LIVE_DECISIONS_OPT_IN === '1' && process.env.CI === undefined &&
        process.env.npm_lifecycle_event === 'eval:decisions:live'
      : typeof fake === 'function',
    'wrong-upstream',
  );
  check(limits.maxRetries === 0, 'retry-budget');
  for (const [name, maximum] of Object.entries(caps))
    check(Number.isInteger(limits[name]) && limits[name] >= 0 && limits[name] <= maximum, 'invalid-budget');
  const started = now();
  const report = {
    mode: fake ? 'offline-fake' : 'live',
    origin,
    limits,
    images: pool.length,
    calls: [],
    retries: 0,
    failure: null,
  };
  let hashes;
  function bindAssets(assets) {
    check(!hashes && !report.calls.length && assets.length === pool.length, 'image-budget');
    hashes = assets.map((asset) => asset.hash);
  }
  function budget() {
    report.elapsedMs = Math.ceil(now() - started);
    check(!report.failure, 'stopped');
    check(pool.length <= limits.maxImages, 'image-budget');
    check(report.elapsedMs < limits.maxElapsedMs, 'deadline');
  }
  async function send({ url, method, headers, body }) {
    let entry;
    const start = now();
    try {
      budget();
      const incoming = new Headers(headers);
      check(
        method === 'POST' &&
          [origin + planning, origin + decisions].includes(url) &&
          incoming.get('x-goog-api-key') === dummy &&
          incoming.get('content-type') === 'application/json' &&
          !incoming.has('authorization'),
        'blocked-route',
      );
      check(!live || hashes, 'blocked-payload');
      const payload = JSON.parse(clean(body, key));
      const q = payload.questions;
      const stage =
        url === origin + planning
          ? 'planning'
          : q?.story_chapter
            ? 'classification'
            : q?.best_frame
              ? 'burstDedup'
              : q?.sheet_coherence_score
                ? 'proofCritic'
                : null;
      const plan = stage === 'planning';
      const count = report.calls.filter((c) => c.stage === stage).length;
      check(
        stage &&
          (plan
            ? payload.contents?.length === 1 &&
              payload.contents[0].parts.length === 1 &&
              payload.contents[0].parts[0].text === `Story thread description: "Tell the story from beginning to end.\n${brief}"` &&
              Object.keys(payload).every((k) => ['contents', 'systemInstruction', 'generationConfig'].includes(k))
            : payload.model === 'gemini-decision-1' &&
              Object.keys(payload).length === 3 &&
              Array.isArray(payload.input) && payload.input.length === 1 &&
              Object.keys(payload.input[0]).length === 4 &&
              payload.input[0].resolution === (stage === 'classification' ? 'low' : 'medium') &&
              payload.input[0].type === 'image' &&
              payload.input[0].mime_type === 'image/jpeg' &&
              payload.input[0].data?.startsWith('/9j/')),
        'blocked-payload',
      );
      check(plan ? !count : report.calls[0]?.outcome === 'answered', 'unexpected-call');
      if (stage === 'classification') {
        check(count < pool.length, 'image-budget');
        if (hashes) check(imageHash('data:image/jpeg;base64,' + payload.input[0].data) === hashes[count], 'blocked-payload');
        check(report.calls.length === 1 + count, 'unexpected-call');
      } else if (!plan) {
        const previous = report.calls.at(-1)?.stage;
        check(stage === 'burstDedup' ? previous !== 'proofCritic' :
          previous === 'burstDedup' || previous === 'proofCritic', 'unexpected-call');
        check(
          report.calls.filter((c) => c.stage === 'classification' && c.outcome === 'answered').length ===
            pool.length,
          'unexpected-call',
        );
      }
      check(report.calls.length < limits.maxTotalCalls, 'call-budget');
      entry = {
        stage,
        endpoint: plan ? planning : decisions,
        model: plan ? 'gemini-3-flash-preview' : 'gemini-decision-1',
        outcome: 'failed',
      };
      report.calls.push(entry);
      // Never pass through provider errors or redirects. A terminal 400 also disables Folio's backoff retries.
      const request = new Request(url, {
        method,
        redirect: 'error',
        body,
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        signal: AbortSignal.timeout(limits.maxElapsedMs - report.elapsedMs),
      });
      const response = await (fake ? fake(request) : fetch(request));
      entry.status = response.status;
      check(response.ok, 'http-error');
      const data = JSON.parse(clean(await response.text(), key));
      validate(stage, q, data, key);
      budget();
      clean(JSON.stringify(data), key);
      entry.outcome = 'answered';
      return { status: 200, json: data };
    } catch (error) {
      const codes = [
        'image-budget',
        'deadline',
        'blocked-route',
        'blocked-payload',
        'unexpected-call',
        'call-budget',
        'credential-leak',
        'http-error',
      ];
      report.failure ||= codes.includes(error.message)
        ? error.message
        : error.name === 'TimeoutError'
          ? 'deadline'
          : 'invalid-response';
      return { status: 400, json: { error: 'Evaluation stopped' } };
    } finally {
      if (entry) entry.latencyMs = Math.ceil(now() - start);
    }
  }
  function summarize() {
    report.verdict = null;
    report.consumptionVerified = false;
    report.stages ||= {};
    for (const stage of ['planning', 'classification', 'burstDedup', 'proofCritic']) {
      const calls = report.calls.filter((c) => c.stage === stage);
      const attempted = calls.length;
      const answered = calls.filter((c) => c.outcome === 'answered').length;
      const failed = attempted - answered;
      const required = stage === 'classification' ? pool.length : 1;
      report.stages[stage] = {
        ...report.stages[stage], attempted, answered, failed,
        fallbackDetected: report.stages[stage]?.verified === false || failed > 0 || answered < required,
      };
    }
  }
  function verify(expectedLive, evidence, book) {
    report.stages = {};
    summarize();
    check(expectedLive === live, 'wrong-upstream');
    budget();
    check(Object.values(report.stages).every((stage) => !stage.fallbackDetected), 'missing-stage');
    report.transport = 'provider-requests-verified';
    for (const [name, stage] of Object.entries(report.stages)) {
      const observed = evidence?.stages?.[name];
      const verified = observed?.received === stage.answered &&
        observed.consumed === stage.answered && observed.local === 0 &&
        observed.expected === observed.consumed + observed.cached &&
        (name !== 'planning' || (Array.isArray(evidence.chapters) &&
          isDeepStrictEqual(evidence.chapters, book?.plan?.chapters))) &&
        (name !== 'burstDedup' || evidence.burstApplied === true) &&
        (name !== 'proofCritic' || evidence.proofApplied === true);
      Object.assign(stage, { ...observed, verified, fallbackDetected: !verified });
    }
    check(Object.values(report.stages).every((stage) => stage.verified) &&
      book?.id && evidence.id === book.id && Array.isArray(evidence.pages) &&
      isDeepStrictEqual(evidence.pages, book.pages), 'unverified-consumption');
    report.consumptionVerified = true;
    if (live) report.verdict = 'fully-live';
  }
  return { bindAssets, send, report, budget, summarize, verify };
}
