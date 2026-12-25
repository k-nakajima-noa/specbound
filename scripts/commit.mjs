// Usage: commit.mjs [file]... < message
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fail, git, root, specbound } from './common.mjs';

const top = root();
const files = process.argv.slice(2).map((file) => path.relative(top, path.resolve(file)));
const message = readFileSync(0, 'utf8').replace(/^\uFEFF/, '').trim();
if (!message) fail('Pass the commit message through standard input.');
if (specbound(['next'], { stdio: ['ignore', 'ignore', 'inherit'] }) !== 0) {
  const changed = git(['status', '--porcelain', '--untracked-files=all', '--', '.specbound/specs'], { cwd: top }).stdout;
  if (changed) fail('specbound next failed, so the change history of .specbound/specs was not recorded. Nothing was committed.');
}
const own = ['.claude/agents/specbound-reviewer.md'];
for (const parent of ['.claude/skills', '.agents/skills']) {
  const names = existsSync(path.join(top, parent)) ? readdirSync(path.join(top, parent)) : [];
  const tracked = git(['ls-files', '-z', '--', `:(glob)${parent}/specbound-*/**`], { cwd: top }).stdout.split('\0').filter(Boolean);
  for (const name of new Set([...names, ...tracked.map((file) => file.split('/')[2])])) {
    if (name.startsWith('specbound-')) own.push(`${parent}/${name}`);
  }
}
const known = (file) => existsSync(path.join(top, file)) || git(['ls-files', '--error-unmatch', '--', `:(literal)${file}`], { cwd: top }).status === 0;
const add = (force, list) => {
  if (list.length === 0) return;
  const result = git(['--literal-pathspecs', 'add', '--all', ...(force ? ['--force'] : []), '--', ...list], { cwd: top });
  if (result.status !== 0) fail(result.stderr.trim());
};
add(false, [...files, '.specbound']);
add(true, own.filter(known));
const merging = git(['rev-parse', '--quiet', '--verify', 'MERGE_HEAD']).status === 0;
if (!merging && git(['diff', '--cached', '--quiet'], { cwd: top }).status === 0) {
  process.stdout.write('There is nothing to commit.\n');
} else {
  const result = git(['commit', '--quiet', '--file=-'], { cwd: top, input: message, stdio: ['pipe', 'inherit', 'inherit'] });
  process.exitCode = result.status ?? 1;
}
