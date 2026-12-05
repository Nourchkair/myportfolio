import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
console.log('Running Google adapter and CRM tests with stubbed HTTP and in-memory Calendar; no Google credentials or network calls are used.');
execFileSync(process.execPath, ['--test', 'tests/google-adapters.test.mjs', 'tests/receptionist.test.mjs'], { cwd: root, stdio: 'inherit' });
