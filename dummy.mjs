import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const [command, ...rest] = process.argv.slice(2);
if (command === '--version') console.log(process.env.DUMMY_VERSION ?? '1.2.0');
else if (command === 'next') { if (process.env.DUMMY_FAIL) process.exit(1); mkdirSync('.specbound/data', { recursive: true }); writeFileSync(`.specbound/data/change-${Date.now()}.json`, '{}'); console.log('next'); }
else if (command === 'echo') { const input = readFileSync(0, 'utf8').replace(/^\uFEFF/, ''); process.stdout.write(JSON.stringify({ rest, by: globalThis.PACKAGE ?? 'exe' }) + '\n'); process.stdout.write(input); process.exit(3); }
