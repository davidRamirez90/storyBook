const root = 'https://generativelanguage.googleapis.com/v1beta/';
const decisions = root + 'decisions';
const vision = root + 'models/gemini-3-flash-preview:generateContent';
export const syntheticKey = 'synthetic';

const planning = {
  title: 'Synthetic wedding',
  chapters: [
    { key: 'chapter_1', title: 'Preparation', description: 'Flowers and dressing', reason: 'Set the scene' },
    { key: 'chapter_2', title: 'Ceremony', description: 'Ring exchange', reason: 'Show the vows' },
    { key: 'chapter_3', title: 'Reception', description: 'First dance', reason: 'Close with movement' },
  ],
  featured_chapter: 'chapter_2', favorite_moment_question: 'Is this the ring exchange or first dance?',
  noul_checks: [], story_importance_question: 'How essential is this moment?',
  rubric_0: 'Unrelated', rubric_1: 'Background', rubric_2: 'Relevant', rubric_3: 'Defining moment',
};
const proof = {
  sheet_coherence_score: { score: 3 }, duplicate_spread: { choice: 'none' },
  bad_crop_spread: { choice: 'none' }, mood_clash_spread: { choice: 'none' },
  weakest_spread: { choice: 'none_all_strong' },
};
const burst = {
  are_near_duplicates: { noul: 'yes', confidence: 0.99 },
  best_frame: { choice: 'A' }, keep_second_angle: { choice: 'none' },
};

export class UnexpectedNetworkAccessError extends Error {
  constructor(url) {
    super('Blocked unexpected request to ' + url);
    this.name = 'UnexpectedNetworkAccessError';
    this.url = url;
  }
}

export function installNetworkGuard({ photos = [], timeout = false, rateLimits = 0 } = {}) {
  const original = globalThis.fetch;
  const classifications = new Map(photos.map(p => [p.base64NoPrefix, p.answers]));
  const calls = [];
  const blocked = [];
  globalThis.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    function block() {
      blocked.push(url);
      throw new UnexpectedNetworkAccessError(url);
    }
    const isVision = url === vision + '?key=' + syntheticKey;
    if (init?.method !== 'POST' || !(url === decisions || url === vision || isVision)) return block();
    let body;
    try {
      body = JSON.parse(init.body);
    } catch {
      return block();
    }
    let kind, answers;
    if (url === vision && body?.generationConfig?.responseSchema?.properties?.chapters) {
      kind = 'planning';
      answers = planning;
    } else {
      const parts = body?.contents?.[0]?.parts;
      let questions = body?.questions;
      if (isVision && parts?.[1]?.inline_data) {
        try {
          questions = JSON.parse(parts[0].text.split('Questions:\n')[1]);
        } catch {
          return block();
        }
      } else if (url !== decisions || body?.model !== 'gemini-decision-1') return block();
      if (questions?.sheet_coherence_score) {
        kind = 'proof';
        answers = proof;
      } else if (questions?.best_frame) {
        kind = 'burst';
        answers = burst;
      } else if (questions?.story_chapter && url === decisions) {
        kind = 'classification';
        answers = classifications.get(body.input?.[0]?.data);
      }
    }
    if (!answers) return block();
    if (timeout === true || timeout === kind) {
      calls.push({ kind, error: 'AbortError' });
      throw new DOMException('Synthetic timeout', 'AbortError');
    }
    const limited = calls.length < rateLimits;
    const status = limited ? 429 : 200;
    const payload = limited
      ? { error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Synthetic rate limit' } }
      : url === decisions
        ? { answers, usage: { input_tokens: 300 } }
        : {
            candidates: [{ content: { parts: [{ text: JSON.stringify(answers) }] } }],
            usageMetadata: { promptTokenCount: 400, candidatesTokenCount: 100 },
          };
    calls.push({ kind, status, payload });
    return Response.json(payload, { status });
  };
  return { calls, blocked, restore() { globalThis.fetch = original; } };
}

export async function withMockedFetch(options, run) {
  const guard = installNetworkGuard(options);
  try {
    const result = await run(guard);
    // Critics can swallow request errors and silently switch to local scoring.
    if (guard.blocked.length) throw new UnexpectedNetworkAccessError(guard.blocked[0]);
    return result;
  } finally {
    guard.restore();
  }
}

export function stubCanvas(t) {
  const noop = () => {};
  const ctx = {
    save: noop, restore: noop, beginPath: noop, rect: noop, clip: noop, drawImage: noop,
    fillRect: noop, fillText: noop, createLinearGradient: () => ({ addColorStop: noop }),
  };
  globalThis.document = {
    createElement: () => ({ getContext: () => ctx, toDataURL: () => 'data:image/jpeg;base64,c3lu' }),
  };
  globalThis.Image = class {
    width = 800;
    height = 600;
    set src(_) { this.onload(); }
  };
  t.after(() => {
    delete globalThis.document;
    delete globalThis.Image;
  });
}
