import { mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { sanitizeTrace } from './sanitize-trace.mjs';

export default class Reporter {
  failed = false;
  errors = 0;
  results = [];

  onError() { this.errors++; }

  onTestEnd(test, result) {
    this.results.push(result);
    const project = test.parent.project();
    for (const { name, path } of result.attachments) {
      if (name !== 'trace' || !path) continue;
      try {
        const dir = join(project.outputDir, 'sanitized', project.name, test.id);
        const safe = sanitizeTrace(readFileSync(path));
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, 'trace.zip'), safe);
      } catch {
        this.failed = true;
        console.error('Could not sanitize failure trace');
      } finally {
        unlinkSync(path);
      }
    }
  }

  onEnd(result) {
    if (this.failed) return { status: 'failed' };
    if (!process.env.INJECT_BROKEN_SAVE || this.errors || result.status !== 'failed') return;
    const failures = this.results.filter(r => r.status === 'failed');
    if (this.results.length === 2 && this.results.some(r => r.status === 'passed') &&
        failures.length === 1 && failures[0].errors.length === 1 &&
        failures[0].error.message.includes('Reload lost the restored photo')) {
      writeFileSync(process.env.SAVE_PROOF_FILE, 'detected');
    }
  }
}
