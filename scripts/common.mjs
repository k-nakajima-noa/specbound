import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const NOT_RUNNABLE = 127;
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?(\+[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?$/;
const env = { ...process.env };
delete env.BUN_BE_BUN;

export function fail(message, code = 1) {
  process.stderr.write(`${message}\n`);
  process.exit(code);
}

export function git(args, options = {}) {
  const result = spawnSync('git', args, { encoding: 'utf8', env, ...options });
  if (result.error) fail(`git could not be started: ${result.error.message}`);
  return result;
}

export function root() {
  const result = git(['rev-parse', '--show-toplevel']);
  if (result.status !== 0) fail(result.stderr.trim());
  return result.stdout.replace(/\r?\n$/, '');
}

export function configVersion(top) {
  const text = readFileSync(path.join(top, '.specbound', 'config.yaml'), 'utf8').replace(/^\uFEFF/, '');
  const value = /^version:[ \t]*(?:"([^"\r\n]*)"|'([^'\r\n]*)'|([^\s#]+))[ \t]*(?:#.*)?\r?$/m.exec(text);
  const version = value && (value[1] ?? value[2] ?? value[3]);
  if (!version || !SEMVER.test(version)) fail('The version in .specbound/config.yaml is not a Semantic Versioning value.');
  return version;
}

function npx() {
  if (process.platform !== 'win32') return { command: 'npx', prefix: [] };
  for (const dir of (process.env.PATH ?? process.env.Path ?? '').split(';')) {
    const cli = path.join(dir, 'node_modules', 'npm', 'bin', 'npx-cli.js');
    if (dir && existsSync(path.join(dir, 'npx.cmd')) && existsSync(cli)) {
      const node = path.join(dir, 'node.exe');
      return { command: existsSync(node) ? node : 'node', prefix: [cli] };
    }
  }
  return null;
}

// Runs specbound in the version written in the config file. Returns the exit code.
export function specbound(args, options = {}) {
  const version = configVersion(root());
  const stdio = options.stdio ?? 'inherit';
  const installed = spawnSync('specbound', ['--version'], { encoding: 'utf8', env });
  if (!installed.error && installed.status === 0 && installed.stdout.trim() === version) {
    return spawnSync('specbound', args, { stdio, env }).status ?? 1;
  }
  const runner = npx();
  const result = runner && spawnSync(runner.command, [...runner.prefix, '--yes', `specbound@${version}`, ...args], { stdio, env });
  if (!result || result.error) {
    process.stderr.write(`specbound ${version} could not be run. Install Node.js 22 or later, or install the specbound executable of version ${version}.\n`);
    return NOT_RUNNABLE;
  }
  return result.status ?? 1;
}

export function currentBranch() {
  const result = git(['symbolic-ref', '--quiet', '--short', 'HEAD']);
  if (result.status !== 0) fail('HEAD is not on a branch.');
  return result.stdout.trim();
}

export function hasOrigin() {
  return git(['remote', 'get-url', 'origin']).status === 0;
}

export function onOrigin(branch) {
  const result = git(['ls-remote', '--exit-code', 'origin', `refs/heads/${branch}`]);
  if (result.status === 0) return true;
  if (result.status === 2) return false;
  return fail(`origin could not be read.\n${result.stderr.trim()}`);
}
