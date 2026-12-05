import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
console.log('Isolated Sheet-sync validation only: fake Sheets and stubbed adapters; this script never contacts Google Sheets.');
execFileSync(process.execPath, ['--test',
  'tests/crm-sync.test.mjs',
  'tests/crm-sheets.test.mjs',
  'tests/google-adapters.test.mjs'
], { cwd: root, stdio: 'inherit' });
