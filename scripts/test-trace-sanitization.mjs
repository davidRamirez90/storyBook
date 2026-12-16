import test from 'node:test';
import assert from 'node:assert/strict';
import { strFromU8, strToU8, zipSync, unzipSync } from 'fflate';
import { sanitizeTrace } from '../tests/e2e/helpers/sanitize-trace.mjs';

test('failure archive only contains anonymous actions and timing', () => {
  const secret = 'Bearer fake /home/example/file x-goog-api-key Authorization';
  const events = [
    { type: 'context-options', version: 8, options: { headers: secret } },
    { type: 'before', method: 'click', callId: secret, params: { selector: secret } },
    { type: 'after', callId: secret, error: { message: secret } },
    { type: 'frame-snapshot', html: secret },
  ];
  const output = unzipSync(sanitizeTrace(zipSync({
    'user.trace': strToU8(events.map(e => JSON.stringify(e)).join('\n')),
    'user.network': strToU8(secret),
    'resources/secret': strToU8(secret),
  })));
  assert.deepEqual(Object.keys(output), ['0-trace.trace', '0-trace.network']);
  assert.equal(output['0-trace.network'].length, 0);
  const trace = strFromU8(output['0-trace.trace']);
  assert.match(trace, /click/);
  assert.match(trace, /Action failed/);
  assert.doesNotMatch(trace, /Bearer|home|example|x-goog-api-key|Authorization/);
});

test('rejects malformed or empty traces', () => {
  assert.throws(() => sanitizeTrace(zipSync({ 'test.trace': strToU8('bad') })));
  assert.throws(() => sanitizeTrace(zipSync({})));
});
