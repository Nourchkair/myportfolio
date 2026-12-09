import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scratch = path.join(root, 'dist', 'tmp');
fs.mkdirSync(scratch, { recursive: true });

for (const [script, extraEnv] of [
  ['scripts/test-mobile-portfolio.mjs', {}],
  ['scripts/test-nupa-desktop.mjs', { NUPA_BROWSER_SMOKE: '1' }]
]) {
  const result = spawnSync(process.execPath, [script], {
    cwd: root,
    stdio: 'inherit',
    env: {
      ...process.env,
      TMPDIR: scratch,
      ...extraEnv
    }
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
