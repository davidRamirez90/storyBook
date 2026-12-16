import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { assertNoPersonalData } from '../../../scripts/fixtures/synthetic-wedding.mjs';

// Rebuild a timing/action trace. Never forward arbitrary strings, network events,
// source files, snapshots, request bodies, attachments or original archive paths.
const operations = new Set([
  'goto', 'reload', 'click', 'fill', 'setInputFiles', 'evaluateExpression',
  'evaluateExpressionHandle', 'expect', 'waitForSelector', 'count', 'tap',
]);
const numeric = value => Number.isFinite(value) ? value : 0;

export function sanitizeTrace(bytes) {
  const files = unzipSync(bytes, { filter: file => /\.trace$/.test(file.name) });
  const result = {};
  let index = 0;
  for (const data of Object.values(files)) {
    const ids = new Map();
    const events = [];
    for (const line of strFromU8(data).split('\n').filter(Boolean)) {
      const e = JSON.parse(line);
      if (e.type === 'context-options') {
        events.push({
          type: e.type, version: numeric(e.version), origin: 'library',
          browserName: e.browserName === 'webkit' ? 'webkit' : 'chromium',
          options: {}, platform: 'linux', wallTime: numeric(e.wallTime), monotonicTime: numeric(e.monotonicTime),
        });
      } else if (e.type === 'before') {
        const callId = 'action' + (ids.size + 1);
        ids.set(e.callId, callId);
        const method = operations.has(e.method) ? e.method : 'step';
        events.push({ type: e.type, callId, startTime: numeric(e.startTime),
          class: 'Page', method, apiName: method, title: method, params: {} });
      } else if (e.type === 'after' && ids.has(e.callId)) {
        events.push({ type: e.type, callId: ids.get(e.callId), endTime: numeric(e.endTime),
          ...(e.error && { error: { message: 'Action failed' } }) });
      }
    }
    if (!events.some(e => e.type === 'before')) continue;
    const lines = events.map(e => JSON.stringify(e));
    lines.forEach(line => assertNoPersonalData(JSON.parse(line)));
    result[index + '-trace.trace'] = strToU8(lines.join('\n') + '\n');
    result[index + '-trace.network'] = new Uint8Array();
    index++;
  }
  if (!index) throw Error('Missing trace actions');
  return zipSync(result);
}
