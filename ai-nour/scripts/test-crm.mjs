import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
console.log('Running isolated receptionist/CRM tests with in-memory SQLite and mocked Calendar; no provider or production calls.');
execFileSync(process.execPath, ['--test', 'tests/receptionist.test.mjs'], { cwd: root, stdio: 'inherit' });
