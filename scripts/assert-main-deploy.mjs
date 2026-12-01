import { execFileSync } from 'node:child_process';

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

const branch = git(['branch', '--show-current']);
if (branch !== 'main') {
  throw new Error(`Production deployment blocked: expected branch "main", found "${branch || 'detached HEAD'}".`);
}

// Ignore untracked audit artifacts/screenshots; they are not deployed. Still
// require every tracked source/config change to be committed before release.
const changes = git(['status', '--porcelain', '--untracked-files=no']);
if (changes) {
  throw new Error('Production deployment blocked: commit all tracked worktree changes first.');
}
