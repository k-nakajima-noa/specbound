import { existsSync, lstatSync, readFileSync, readdirSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { fail, git, root } from './scripts/common.mjs';

const top = root();
const pattern = parse(readFileSync(path.join(top, '.specbound', 'config.yaml'), 'utf8'))?.tests?.results;
if (typeof pattern !== 'string' || !pattern) fail('tests.results is not written in .specbound/config.yaml.');
const parts = pattern.split('/');
if (path.isAbsolute(pattern) || parts.includes('..')) fail('tests.results must be a path inside the repository.');
const literal = (text) => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, '[^/]*');
const source = parts.map((part, index) => part !== '**' ? literal(part) + (index < parts.length - 1 ? '/' : '') : index < parts.length - 1 ? '(?:[^/]+/)*' : '.+').join('');
const regex = new RegExp(`^${source}$`, 's');
const base = parts.slice(0, Math.max(0, Math.min(parts.length - 1, ...parts.map((part, index) => part.includes('*') ? index : Infinity)))).join('/');
const found = [];
const walk = (dir) => {
  for (const entry of readdirSync(path.join(top, dir), { withFileTypes: true })) {
    if (entry.name === '.git') continue;
    const file = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walk(file);
    else if (entry.isFile() && regex.test(file)) found.push(file);
  }
};
if (existsSync(path.join(top, base)) && lstatSync(path.join(top, base)).isDirectory()) walk(base);
const tracked = new Set(git(['ls-files', '-z'], { cwd: top, maxBuffer: 1 << 30 }).stdout.split('\0'));
const kept = found.filter((file) => tracked.has(file));
if (kept.length > 0) fail(`These files match tests.results but are managed by Git, so nothing was deleted:\n${kept.join('\n')}`);
for (const file of found) unlinkSync(path.join(top, file));
process.stdout.write(`${found.length} deleted\n`);
