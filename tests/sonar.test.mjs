import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { setTimeout as pause } from 'node:timers/promises';
import { loadConfig } from '../src/node/config.mjs';
import { readCoverage } from '../src/node/report.mjs';
import { makeRunner } from '../src/node/runner.mjs';
import { inventory } from '../src/node/scope.mjs';

const filename = 'sonar-project.properties';
async function fixture(t, parent = tmpdir()) {
  const directory = await mkdtemp(join(parent, 'coverview-sonar-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test('inherits Sonar paths and exclusions while CoverView and CLI options take precedence', async t => {
  const root = await fixture(t);
  for (const file of ['src/ok.ts', 'src/generated/machine.ts', 'src/mock.ts', 'lib/other.ts', '单文件.ts', 'ignored/outside.ts']) {
    const parts = file.split('/').slice(0, -1);
    await mkdir(join(root, ...parts), { recursive: true });
    await writeFile(join(root, file), 'export const x = 1;');
  }
  await writeFile(join(root, filename), [
    '\uFEFF# Scanner settings',
    'sonar.sources : ./src, lib, \\',
    '  \\u5355文件.ts',
    'sonar.exclusions=**/mock.ts',
    'sonar.coverage.exclusions=**/generated/**',
    'sonar.javascript.lcov.reportPaths=./artifacts/coverage/lcov.info',
    'sonar.token=do-not-forward',
  ].join('\r\n'));
  const inherited = await loadConfig({ root });
  assert.deepEqual((await inventory(inherited)).expected, ['lib/other.ts', 'src/ok.ts', '单文件.ts']);
  assert.equal(inherited.report, join(inherited.root, 'artifacts/coverage/coverage-final.json'));
  assert.deepEqual(inherited.sonar.applied, ['sonar.sources', 'sonar.exclusions', 'sonar.coverage.exclusions', 'sonar.javascript.lcov.reportPaths']);
  assert.equal(JSON.stringify(inherited).includes('do-not-forward'), false);

  await writeFile(join(root, 'coverview.config.json'), JSON.stringify({ include: ['ignored/**'], exclude: [], report: 'saved.json' }));
  const overridden = await loadConfig({ root });
  assert.deepEqual((await inventory(overridden)).expected, ['ignored/outside.ts']);
  assert.equal(overridden.exclude.includes('**/generated/**'), false);
  assert.deepEqual(overridden.sonar.applied, []);
  assert.equal(basename(overridden.report), 'saved.json');
  assert.equal(basename((await loadConfig({ root, report: 'override.json' })).report), 'override.json');
});

test('ambiguous and outside-project Sonar report paths use the default with an actionable warning', async t => {
  const root = await fixture(t);
  for (const reports of ['apps/a/lcov.info,apps/b/lcov.info', '../other/lcov.info', 'apps/*/lcov.info']) {
    await writeFile(join(root, filename), `sonar.javascript.lcov.reportPaths=${reports}\nsonar.sources=../other,src\nsonar.inclusions=src/feature/**\n`);
    const config = await loadConfig({ root });
    assert.deepEqual(config.include, ['src/**/*']);
    assert.equal(config.report, join(config.root, 'coverage/coverage-final.json'));
    assert.equal(config.sonar.reportFromSonar, false);
    assert.match(config.sonar.warnings.join('\n'), /--report/);
    assert.match(config.sonar.warnings.join('\n'), /sonar\.inclusions/);
  }
});

test('Vitest honors inherited scope and preserves sibling files when Sonar points into the project root', { timeout: 30000 }, async t => {
  const parent = fileURLToPath(new URL('../.coverview/', import.meta.url));
  await mkdir(parent, { recursive: true });
  const root = await fixture(t, parent);
  await mkdir(join(root, 'lib'));
  await writeFile(join(root, 'package.json'), '{"type":"module"}');
  await writeFile(join(root, 'lib', 'code.ts'), 'export const used = 1;');
  await writeFile(join(root, 'lib', 'unwanted.ts'), 'export const ignored = 2;');
  await writeFile(join(root, 'example.test.ts'), "import { expect, test } from 'vitest'; import { used } from './lib/code'; test('example', () => expect(used).toBe(1));");
  await writeFile(join(root, filename), 'sonar.sources=lib\nsonar.coverage.exclusions=lib/unwanted.ts\nsonar.javascript.lcov.reportPaths=lcov.info\n');
  await writeFile(join(root, 'lcov.info'), 'TN:\nSF:lib/code.ts\nDA:1,1\nend_of_record\n');
  await mkdir(join(root, '.tmp'));
  await writeFile(join(root, '.tmp', 'keep'), 'unrelated');
  const config = await loadConfig({ root });
  assert.equal(config.sonar.reportFromSonar, true);
  const runner = makeRunner(config);
  runner.start();
  try { while (runner.run.running && Date.now() - Date.parse(runner.run.startedAt) < 20000) await pause(40); }
  finally { if (runner.run.running) runner.stop(); }
  assert.equal(runner.run.exitCode, 0, runner.run.logs);
  assert.equal(runner.run.reportGenerated, true);
  assert.deepEqual((await readCoverage(config)).report.files.map(file => file.path), ['lib/code.ts']);
  assert.match(await readFile(join(root, 'lcov.info'), 'utf8'), /SF:lib\/code.ts/);
  assert.equal(await readFile(join(root, '.tmp', 'keep'), 'utf8'), 'unrelated');
  assert.match(await readFile(join(root, filename), 'utf8'), /reportPaths=lcov\.info/);
});
