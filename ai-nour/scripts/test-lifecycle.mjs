import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
console.log('Running isolated CRM, consent, privacy-erasure, and email lifecycle tests; all providers are mocked.');
execFileSync(process.execPath, ['--test',
  'tests/receptionist.test.mjs',
  'tests/consent.test.mjs',
  'tests/privacy-erasure.test.mjs',
  'tests/email.test.mjs'
], { cwd: root, stdio: 'inherit' });
