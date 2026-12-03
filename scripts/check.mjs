import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
async function scan(dir) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const file = resolve(dir, item.name);
    if (item.isDirectory()) await scan(file);
    else if (item.name.endsWith('.mjs')) {
      const check = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
      if (check.status !== 0) process.exit(check.status || 1);
    }
  }
}
await scan(resolve(root, 'src')); await scan(resolve(root, 'bin')); await scan(resolve(root, 'scripts'));
const tests = (await readdir(resolve(root, 'tests'))).filter(file => file.endsWith('.test.mjs')).map(file => resolve(root, 'tests', file));
if (tests.length) { const result = spawnSync(process.execPath, ['--test', ...tests], { stdio: 'inherit', cwd: root }); if (result.status !== 0) process.exit(result.status || 1); }
const types = spawnSync(process.execPath, [resolve(root, 'node_modules/typescript/bin/tsc'), '-p', resolve(root, 'tsconfig.types.json')], { stdio: 'inherit', cwd: root });
if (types.status !== 0) process.exit(types.status || 1);
console.log('Source syntax, behavioral and public type checks passed.');
