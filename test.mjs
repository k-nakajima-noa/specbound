import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { before, after, test } from 'node:test';

const here = import.meta.dirname, win = process.platform === 'win32';
const temp = realpathSync(mkdtempSync(path.join(tmpdir(), 'spec 検証 ')));
const bin = path.join(temp, 'bin'), exe = path.join(bin, win ? 'specbound.exe' : 'specbound');
const bun = path.join(here, 'node_modules', 'bun', 'bin', 'bun.exe');
const pathKey = Object.keys(process.env).find((key) => key.toLowerCase() === 'path');
const base = { ...process.env, GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@example.com', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@example.com', npm_config_cache: path.join(temp, 'npm') };
const withExe = { ...base, [pathKey]: bin + path.delimiter + process.env[pathKey] };
const TEXT = '理由 `echo x` $(echo y) $HOME %PATH% "引用" \'単\' & | > ^ !\n2行目';
let server, registry;
const sh = (command, args, cwd, env = withExe, input) => spawnSync(command, args, { cwd, env, input, encoding: 'utf8' });
const ok = (r) => { assert.equal(r.status, 0, r.stdout + r.stderr); return r.stdout; };
const script = (cwd, name, args = [], input = '', env = withExe) => sh(process.execPath, [path.join(cwd, '.claude/skills/specbound-design/scripts', name), ...args], cwd, env, input);
let count = 0;
function repo(version = '1.2.0') {
  const dir = path.join(temp, `リポ ${++count}`); mkdirSync(path.join(dir, '.specbound/specs'), { recursive: true });
  ok(sh('git', ['init', '-q', '-b', 'main'], dir));
  writeFileSync(path.join(dir, '.specbound/config.yaml'), `version: ${version}\r\ntests:\r\n  results: .specbound/test-results/**/*.xml\r\n`);
  writeFileSync(path.join(dir, '.gitignore'), '.claude/\n');
  for (const name of readdirSync(path.join(here, 'scripts'))) put(dir, `.claude/skills/specbound-design/scripts/${name}`, readFileSync(path.join(here, 'scripts', name)));
  ok(script(dir, 'commit.mjs', ['.gitignore'], '最初')); return dir;
}
const put = (dir, file, text) => { mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); writeFileSync(path.join(dir, file), text); };
before(async () => {
  mkdirSync(bin); ok(sh(bun, ['build', '--compile', path.join(here, 'dummy.mjs'), '--outfile', exe], here)); if (!win) chmodSync(exe, 0o755);
  const pkg = path.join(temp, 'package'); mkdirSync(pkg);
  writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: 'specbound', version: '2.0.0', type: 'module', bin: { specbound: 'cli.mjs' } }));
  writeFileSync(path.join(pkg, 'cli.mjs'), `#!/usr/bin/env node\nglobalThis.PACKAGE = 'npx';\nawait import('./dummy.mjs');\n`); cpSync(path.join(here, 'dummy.mjs'), path.join(pkg, 'dummy.mjs'));
  ok(sh('tar', ['-czf', 'p.tgz', 'package'], temp)); const tgz = readFileSync(path.join(temp, 'p.tgz'));
  const code = `const{createServer}=require('http');const t=Buffer.from(${JSON.stringify(tgz.toString('base64'))},'base64');const s=createServer((q,r)=>{if(q.url.endsWith('.tgz'))return r.end(t);if(q.url!=='/specbound'){r.statusCode=404;return r.end('{}')}const u='http://127.0.0.1:'+s.address().port;r.setHeader('content-type','application/json');r.end(JSON.stringify({name:'specbound','dist-tags':{latest:'2.0.0'},versions:{'2.0.0':{name:'specbound',version:'2.0.0',bin:{specbound:'cli.mjs'},dist:{tarball:u+'/p.tgz',integrity:'sha512-${createHash('sha512').update(tgz).digest('base64')}'}}}}))});s.listen(0,'127.0.0.1',()=>console.log(s.address().port))`;
  writeFileSync(path.join(temp, 'server.cjs'), code); server = spawn(process.execPath, [path.join(temp, 'server.cjs')]);
  registry = `http://127.0.0.1:${(await new Promise((resolve) => server.stdout.once('data', resolve))).toString().trim()}/`;
});
after(() => server?.kill());

test('同じバージョンの実行ファイルで、引数・標準入力・終了コードを渡す', () => {
  const r = script(repo(), 'run.mjs', ['echo', 'createOrder#372a373f', 'a b & %PATH% "q".ts'], TEXT);
  assert.equal(r.status, 3); assert.equal(r.stdout, JSON.stringify({ rest: ['createOrder#372a373f', 'a b & %PATH% "q".ts'], by: 'exe' }) + '\n' + TEXT);
});
test('違うバージョンのときは npx で実行し、標準入力と終了コードを渡す', () => {
  const dir = repo(); put(dir, '.specbound/config.yaml', "version: '2.0.0' # x\n");
  const r = script(dir, 'run.mjs', ['echo', 'createOrder#372a373f'], TEXT, { ...withExe, npm_config_registry: registry });
  assert.equal(r.status, 3, r.stdout + r.stderr); assert.equal(r.stdout, JSON.stringify({ rest: ['createOrder#372a373f'], by: 'npx' }) + '\n' + TEXT);
});
test('バージョンの形式が違うときは実行しない', () => {
  for (const version of ['1.2.0; echo x', 'latest', '"1.2.0 & calc"', '1.2']) { const dir = repo(); put(dir, '.specbound/config.yaml', `version: ${version}\n`); assert.equal(script(dir, 'run.mjs', ['--version']).status, 1); }
});
test('Node.js が無くても、specbound の実行ファイルでスクリプトを動かせる', () => {
  const dir = repo(); const r = sh(exe, [path.join(dir, '.claude/skills/specbound-design/scripts/run.mjs'), 'echo', 'a'], dir, { ...withExe, BUN_BE_BUN: '1' }, TEXT);
  assert.equal(r.status, 3, r.stderr); assert.ok(r.stdout.endsWith(TEXT)); assert.ok(r.stdout.includes('"by":"exe"'));
  put(dir, '.specbound/test-results/a.xml', 'x'); assert.equal(ok(sh(exe, [path.join(dir, '.claude/skills/specbound-design/scripts/clear-test-results.mjs')], dir, { ...withExe, BUN_BE_BUN: '1' })), '1 deleted\n');
});
test('commit：指定したファイルと specbound のファイルだけをコミットする', () => {
  const dir = repo(); put(dir, 'src/在庫 [id].ts', '1'); put(dir, 'other.txt', '1'); put(dir, '.claude/skills/other/SKILL.md', '1'); put(dir, '.specbound/specs/a.yaml', 'a');
  ok(script(dir, 'commit.mjs', ['src/在庫 [id].ts'], '題 "x" `y`\n\n本文'));
  const names = ok(sh('git', ['-c', 'core.quotePath=false', 'show', '--name-only', '--format=%B', 'HEAD'], dir));
  assert.ok(names.startsWith('題 "x" `y`\n\n本文')); assert.match(names, /src\/在庫 \[id\]\.ts/); assert.match(names, /specs\/a\.yaml/); assert.match(names, /data\/change-/); assert.doesNotMatch(names, /other/);
  assert.match(ok(sh('git', ['ls-files', '.claude'], dir)), /specbound-design\/scripts\/run\.mjs/);
});
test('commit：next が失敗し、処理仕様ファイルが変わっているときはコミットしない', () => {
  const dir = repo(); put(dir, '.specbound/specs/a.yaml', 'a'); const env = { ...withExe, DUMMY_FAIL: '1' };
  assert.equal(script(dir, 'commit.mjs', [], 'x', env).status, 1); assert.equal(ok(sh('git', ['rev-list', '--count', 'HEAD'], dir)).trim(), '1');
  const other = repo(); put(other, 'b.txt', 'b'); ok(script(other, 'commit.mjs', ['b.txt'], 'x', env));
});
test('merge と push：origin の変更を取り込み、競合を直した後に再実行できる', () => {
  const dir = repo(), bare = path.join(temp, 'o.git'), clone = path.join(temp, 'c'); ok(sh('git', ['init', '-q', '--bare', '-b', 'main', bare], temp)); ok(sh('git', ['remote', 'add', 'origin', bare], dir));
  put(dir, 'f.txt', '0\n'); ok(script(dir, 'commit.mjs', ['f.txt'], 'f')); ok(script(dir, 'push.mjs')); ok(sh('git', ['clone', '-q', bare, clone], temp)); put(clone, 'f.txt', 'main\n'); ok(sh('git', ['commit', '-qam', 'm'], clone)); ok(sh('git', ['push', '-q'], clone));
  ok(sh('git', ['switch', '-q', '-c', 'work'], dir)); put(dir, 'f.txt', 'work\n'); assert.equal(script(dir, 'merge.mjs', ['main']).status, 1, '変更が残っているとき');
  ok(script(dir, 'commit.mjs', ['f.txt'], 'w')); const r = script(dir, 'merge.mjs', ['main']); assert.equal(r.status, 1); assert.match(r.stderr, /Conflicts:\nf\.txt/); assert.match(script(dir, 'merge.mjs', ['main']).stderr, /in progress/);
  put(dir, 'f.txt', 'both\n'); ok(script(dir, 'commit.mjs', ['f.txt'], 'merge')); ok(script(dir, 'merge.mjs', ['main'])); assert.equal(ok(sh('git', ['rev-list', '--merges', '--count', 'HEAD'], dir)).trim(), '1'); ok(script(dir, 'push.mjs')); ok(sh('git', ['rev-parse', '--verify', 'refs/heads/work'], bare));
  assert.equal(script(dir, 'merge.mjs', ['--upload-pack=x']).status, 1); assert.equal(script(dir, 'merge.mjs', ['none']).status, 1);
});
test('merge と push：origin が無いとき', () => {
  const dir = repo(); ok(sh('git', ['switch', '-q', '-c', 'b'], dir)); put(dir, 'b.txt', 'b'); ok(script(dir, 'commit.mjs', ['b.txt'], 'b')); ok(sh('git', ['switch', '-q', 'main'], dir)); ok(script(dir, 'merge.mjs', ['b'])); assert.ok(existsSync(path.join(dir, 'b.txt'))); assert.match(ok(script(dir, 'push.mjs')), /no origin/);
});
test('worktree の判定', () => {
  const dir = repo(); assert.equal(ok(script(dir, 'worktree.mjs')), 'main\n'); const extra = path.join(temp, 'w'); ok(sh('git', ['worktree', 'add', '-q', extra, '-b', 'w'], dir)); assert.equal(ok(script(extra, 'worktree.mjs')), 'additional\n');
});
test('テスト結果の削除：合うファイルだけを消し、Git で管理するファイルがあれば何も消さない', () => {
  const dir = repo(); for (const f of ['.specbound/test-results/a.xml', '.specbound/test-results/x/y/b.xml', '.specbound/test-results/c.txt', 'd.xml']) put(dir, f, 'x');
  assert.equal(ok(script(dir, 'clear-test-results.mjs')), '2 deleted\n'); assert.deepEqual(readdirSync(path.join(dir, '.specbound/test-results')).sort(), ['c.txt', 'x']); assert.ok(existsSync(path.join(dir, 'd.xml')));
  put(dir, '.specbound/config.yaml', 'version: 1.2.0\ntests: { results: "**/*" }\n'); assert.equal(script(dir, 'clear-test-results.mjs').status, 1); assert.ok(existsSync(path.join(dir, 'd.xml')));
});
for (const shell of win ? ['powershell', 'pwsh', 'bash'] : ['bash', ...(process.platform === 'darwin' ? ['zsh'] : [])]) test(`${shell} から、日本語と記号を標準入力で渡し、日本語の出力を受け取る`, () => {
  const dir = repo(), target = '.claude/skills/specbound-design/scripts/run.mjs';
  const ps = shell === 'powershell' || shell === 'pwsh';
  const command = ps ? `$OutputEncoding = [System.Text.UTF8Encoding]::new($false)\n@'\n${TEXT}\n'@ | node ${target} echo\nexit $LASTEXITCODE` : `node ${target} echo <<'EOF'\n${TEXT}\nEOF`;
  const program = shell === 'bash' && win ? path.join(process.env.ProgramFiles, 'Git', 'bin', 'bash.exe') : shell;
  const r = sh(program, ps ? ['-NoProfile', '-Command', command] : ['-c', command], dir);
  assert.equal(r.status, 3, r.stderr); assert.equal(r.stdout.replace(/\r/g, '').split('\n').slice(1).join('\n').trimEnd(), TEXT);
});
if (win) test('Windows PowerShell 5.1 は、文字の設定を変えないと日本語を失う', () => {
  const r = sh('powershell', ['-NoProfile', '-Command', "'在庫' | node .claude/skills/specbound-design/scripts/run.mjs echo"], repo());
  assert.ok(!r.stdout.includes('在庫')); assert.match(r.stdout, /\?\?/);
});
test('サブフォルダーから実行しても、引数のファイルを正しくコミットする', () => {
  const dir = repo(); put(dir, 'src/a.ts', '1'); const r = spawnSync(process.execPath, ['../.claude/skills/specbound-design/scripts/commit.mjs', 'a.ts'], { cwd: path.join(dir, 'src'), env: withExe, input: 'x', encoding: 'utf8' });
  ok(r); assert.match(ok(sh('git', ['show', '--name-only', '--format=', 'HEAD'], dir)), /src\/a\.ts/);
});
