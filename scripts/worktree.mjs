import { git, fail } from './common.mjs';
const result = git(['rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir']);
if (result.status !== 0) fail(result.stderr.trim());
const [dir, common] = result.stdout.trim().split(/\r?\n/);
process.stdout.write(dir === common ? 'main\n' : 'additional\n');
