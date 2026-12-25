import { currentBranch, git, hasOrigin } from './common.mjs';
if (!hasOrigin()) process.stdout.write('There is no origin, so nothing was pushed.\n');
else {
  const branch = currentBranch();
  process.exitCode = git(['push', '--set-upstream', 'origin', `refs/heads/${branch}:refs/heads/${branch}`], { stdio: 'inherit' }).status ?? 1;
}
