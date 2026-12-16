// Installed in the isolated evaluation page and Node pipeline tests only.
export function installObserver(ignoreFirstProof = false) {
  const sources = new WeakMap();
  const stages = {};
  for (const stage of ['planning', 'classification', 'burstDedup', 'proofCritic'])
    stages[stage] = { received: 0, consumed: 0, expected: 0, cached: 0, local: 0 };
  stages.planning.expected = 1;
  const evidence = { stages };
  let suppressed, winner;
  globalThis.__folioEval = {
    evidence,
    receive(stage, value) {
      stages[stage].received++;
      sources.set(value, { stage, used: false });
    },
    use(stage, value, signature) {
      const source = sources.get(value);
      const counts = stages[stage];
      if (source?.stage !== stage) counts.local++;
      else if (!source.used) {
        source.used = true;
        source.signature = signature;
        counts.consumed++;
      } else if (stage === 'proofCritic' && signature === source.signature) counts.cached++;
      else counts.local++;
    },
    proposed(raw, chapters) {
      this.use('planning', raw);
      evidence.chapters = structuredClone(chapters);
      return chapters;
    },
    classified(photos) {
      stages.classification.expected += photos.length;
      for (const photo of photos) this.use('classification', photo.answers);
    },
    composite(questions, answers) {
      this.receive(questions.best_frame ? 'burstDedup' : 'proofCritic', answers);
      return answers;
    },
    proof(value) {
      // Fault injection after a valid response, before the real local fallback branch.
      if (ignoreFirstProof) {
        ignoreFirstProof = false;
        return undefined;
      }
      return value;
    },
    burstResult(ids) {
      suppressed = ids;
    },
    proofInput(photos, constraints) {
      this.classified(photos);
      evidence.burstApplied = suppressed instanceof Set && constraints?.suppressedIds === suppressed;
    },
    selected(spreads) {
      winner = spreads;
    },
    composed(book, edition) {
      evidence.proofApplied = Array.isArray(winner) && edition.spreads === winner;
      evidence.pages = structuredClone(book.pages);
      evidence.id = book.id;
      return book;
    },
  };
}

// Apply the same probes before Vite minification and in the offline Node pipeline.
// Missing or ambiguous insertion points must stop the run before any provider call.
const probes = {
  'photoBook.js': [
    ['const parsed = JSON.parse(text);', "$& globalThis.__folioEval.receive('planning', parsed.chapters);"],
    ['const data = await response.json();', "$& globalThis.__folioEval.receive('classification', data.answers);"],
  ],
  'folio/compose.js': [
    ['chapters: fromGenerated(result)', 'chapters: globalThis.__folioEval.proposed(result.chapters, fromGenerated(result))'],
    ['return asBook(result, collection.id, photos);', 'return globalThis.__folioEval.composed(asBook(result, collection.id, photos), result);'],
  ],
  'editionEngine.js': [
    ['const result = await runStageBProofCritic', 'globalThis.__folioEval.burstResult(bursts.suppressedIds); $&'],
  ],
  'refinementEngine.js': [
    ['answers: data.answers || {},', "answers: globalThis.__folioEval.composite(questions, data.answers) || {},"],
    ['const { clusters } = detectBurstClusters(eligiblePhotos);', '$& globalThis.__folioEval.evidence.stages.burstDedup.expected += clusters.length;'],
    ['let areNearDups = true;', '$& let observedBurst;'],
    ['const dupAns = res.answers.are_near_duplicates;', 'observedBurst = res.answers; $&'],
    ['// Fallback or Simulator mode: pick highest-scoring photo in burst', "globalThis.__folioEval.use('burstDedup', observedBurst); $&"],
    ['// Graceful fallback to local visual + score winner', 'globalThis.__folioEval.evidence.stages.burstDedup.local++; $&'],
    ['if (areNearDups && keeperIds.size === 0) {', '$& globalThis.__folioEval.evidence.stages.burstDedup.local++;'],
    ['let currentConstraints = cloneConstraints(initialConstraints || {});', 'globalThis.__folioEval.proofInput(photos, initialConstraints); $&'],
    ['bestAvgScore = avgScore;', '$& globalThis.__folioEval.selected(currentBook.spreads);'],
    ['const nextConstraints = cloneConstraints(currentConstraints);', 'globalThis.__folioEval.evidence.stages.proofCritic.expected += sheets.length; $&'],
    ['answers = res.answers;', 'answers = globalThis.__folioEval.proof(res.answers);'],
    ['const resolveTargets = (flag) => {', "globalThis.__folioEval.use('proofCritic', answers, sig); $&"],
  ],
};

export function instrument(code, file) {
  for (const [anchor, replacement] of probes[file] ?? []) {
    if (code.split(anchor).length !== 2) throw Error('Review evaluation probe in ' + file);
    code = code.replace(anchor, replacement);
  }
  return code;
}

export async function evaluationAssets() {
  const { build } = await import('vite');
  const pending = new Set(Object.keys(probes));
  const result = await build({
    logLevel: 'silent',
    build: { write: false },
    plugins: [{
      name: 'decisions-evaluation',
      enforce: 'pre',
      transform(code, id) {
        const file = id.split('/src/').at(-1);
        if (!pending.delete(file)) return;
        return instrument(code, file);
      },
    }],
  });
  if (pending.size) throw Error('Missing evaluation probes');
  return new Map(result.output.map((item) => ['/' + item.fileName, item.code ?? item.source]));
}
