// Usage: merge.mjs <branch>. Run it again after resolving conflicts.
import { currentBranch, fail, git, hasOrigin, onOrigin, root } from './common.mjs';

const top = root();
const branch = process.argv[2] ?? '';
if (branch.startsWith('-') || git(['check-ref-format', `refs/heads/${branch}`]).status !== 0) fail('Pass the name of the branch to merge.');
if (git(['rev-parse', '--quiet', '--verify', 'MERGE_HEAD']).status === 0) fail('A merge is in progress. Resolve the conflicts and commit it first.');
if (git(['status', '--porcelain'], { cwd: top }).stdout) fail('There are uncommitted changes. Commit them with commit.mjs first.');
const merge = (args) => {
  const result = git(args, { cwd: top, stdio: ['ignore', 'inherit', 'inherit'] });
  if (result.status === 0) return;
  const conflicts = git(['diff', '--name-only', '--diff-filter=U', '-z'], { cwd: top }).stdout.split('\0').filter(Boolean);
  if (conflicts.length > 0) fail(`Conflicts:\n${conflicts.join('\n')}`);
  fail('The merge failed.');
};
const current = currentBranch();
const origin = hasOrigin();
if (origin && onOrigin(current)) merge(['pull', '--no-rebase', '--no-edit', 'origin', `refs/heads/${current}`]);
if (origin && onOrigin(branch)) merge(['pull', '--no-rebase', '--no-edit', 'origin', `refs/heads/${branch}`]);
else merge(['merge', '--no-ff', '--no-edit', `refs/heads/${branch}`]);
