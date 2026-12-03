import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { normalizeReport } from '../src/core/coverage.mjs';
import { buildTables, overallCoverage, ratio } from '../src/core/tables.mjs';
import { parsePatch, measureChanges } from '../src/core/changes.mjs';
import { normalizeExecution } from '../src/core/execution.mjs';
import { loadConfig } from '../src/node/config.mjs';
import { inventory, scopeMatcher, snapshot, settingsHash, hash } from '../src/node/scope.mjs';
import { analyzeProject } from '../src/node/analysis.mjs';
import { saveMetadata } from '../src/node/metadata.mjs';
import { readCoverage } from '../src/node/report.mjs';
import { changedFiles } from '../src/node/git.mjs';
const loc = (start, end = start) => ({ start: { line: start, column: 0 }, end: { line: end, column: 20 } });
const entry = (path, hits = [1], ranges = hits.map((_, i) => loc(i + 1))) => ({ path, statementMap: Object.fromEntries(ranges.map((value, i) => [i, value])), s: Object.fromEntries(hits.map((value, i) => [i, value])), fnMap: {}, f: {}, branchMap: {}, b: {} });
async function project(t) {
  const root = await mkdtemp(join(tmpdir(), 'coverview-audit-')); t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'src')); await mkdir(join(root, 'coverage'));
  return root;
}
test('file and directory tables preserve unknown files and weight all four metrics by item counts', () => {
  const report = normalizeReport({ a: entry('src/a.ts', [1]), b: entry('src/sub/b.ts', [0, 0, 0]) });
  const tables = buildTables(report, ['src/a.ts', 'src/sub/b.ts', 'src/missing.ts']);
  assert.equal(tables.summary.lines.pct, 25); assert.equal(tables.summary.statements.pct, 25);
  assert.equal(tables.files.find(row => row.status === 'missing').metrics, null);
  assert.equal(tables.modules.find(row => row.path === 'src').missing, 1);
  assert.equal(tables.modules.find(row => row.path === 'src/sub').metrics.lines.pct, 0);
  assert.equal(tables.summary.functions.pct, null);
});
test('overall coverage weights line and branch counters and distinguishes zero coverage from no data', () => {
  const summary = { lines: ratio(80, 100), branches: ratio(4, 10), functions: ratio(0, 30), statements: ratio(40, 60) };
  assert.deepEqual(overallCoverage(summary), { covered: 84, total: 110, pct: 76.36 });
  assert.deepEqual(overallCoverage({ ...summary, branches: ratio(0, 0) }), summary.lines);
  assert.deepEqual(overallCoverage({ lines: ratio(0, 3) }), { covered: 0, total: 3, pct: 0 });
  assert.deepEqual(overallCoverage(null), { covered: 0, total: 0, pct: null });
  assert.equal(overallCoverage({ lines: ratio(0, 0), branches: ratio(0, 0) }).pct, null);
});
test('scope audit applies include/exclude, finds missing and unexpected report files, and rejects unsafe links', async t => {
  const root = await project(t);
  for (const name of ['a.ts', 'missing.ts', 'a.test.ts', 'excluded.ts', 'type.d.ts']) await writeFile(join(root, 'src', name), 'export const a = 1;\n');
  await mkdir(join(root, 'legacy')); await writeFile(join(root, 'legacy/old.ts'), 'export const a = 1;');
  await mkdir(join(root, 'node_modules')); await writeFile(join(root, 'node_modules/hidden.ts'), 'private');
  await symlink('/etc/passwd', join(root, 'src/linked.ts'));
  const config = await loadConfig({ root, exclude: ['src/excluded.ts'] });
  const scope = await inventory(config); assert.deepEqual(scope.expected, ['src/a.ts', 'src/missing.ts']);
  assert.equal(scope.outside.length, 4);
  const raw = { a: entry(join(root, 'src/a.ts'), [0]), old: entry(join(root, 'legacy/old.ts')) };
  await writeFile(config.report, JSON.stringify(raw));
  const analysis = await analyzeProject(config, await readCoverage(config));
  assert.deepEqual(analysis.scope.missing, ['src/missing.ts']); assert.deepEqual(analysis.scope.untouched, ['src/a.ts']);
  assert.deepEqual(analysis.scope.unexpected, ['legacy/old.ts']); assert.equal(analysis.provenance.status, 'unverified');
  assert.equal(analysis.changes.status, 'unavailable'); assert.equal(analysis.tests.status, 'missing');
  await assert.rejects(loadConfig({ root, exclude: 'src/a.ts' }), /exclude/);
});
test('Git changes include staged, unstaged, untracked Unicode paths and deletions relative to the chosen commit', async t => {
  const root = await project(t), git = args => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  git(['init', '-q']);
  for (const name of ['a.ts', 'gone.ts', 'space name.ts']) await writeFile(join(root, 'src', name), 'export const a = 1;\n');
  git(['add', '.']); git(['-c', 'user.name=Tests', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'base']);
  await writeFile(join(root, 'src/a.ts'), 'export const a = 2;\n'); git(['add', 'src/a.ts']);
  await writeFile(join(root, 'src/space name.ts'), 'export const a = 3;\n');
  await writeFile(join(root, 'src/新增.ts'), 'export const fresh = 1;\n'); await rm(join(root, 'src/gone.ts'));
  const config = await loadConfig({ root });
  const changes = await changedFiles(config, scopeMatcher(config)); assert.equal(changes.status, 'ready'); assert.equal(changes.files.length, 4);
  assert.deepEqual(changes.files.find(file => file.path === 'src/a.ts').lines, [1]);
  assert.deepEqual(changes.files.find(file => file.path === 'src/新增.ts').lines, [1]);
  assert.equal(changes.files.find(file => file.path === 'src/gone.ts').lines.length, 0);
  assert.equal((await changedFiles({ ...config, baseRef: 'missing-ref' }, scopeMatcher(config))).status, 'unavailable');
});
test('change coverage distinguishes independent line counters, multiline statements and unverified data', () => {
  const patch = 'diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n@@ -2 +2 @@\n- old\n+ new\n';
  assert.deepEqual(parsePatch(patch)[0].lines, [2]);
  const report = normalizeReport({ a: entry('src/a.ts', [0], [loc(1, 3)]) });
  const measured = measureChanges(parsePatch(patch), report, new Set(['src/a.ts']));
  assert.equal(measured.lines.pct, null); assert.equal(measured.statements.pct, 0); assert.equal(measured.noCounter, 1);
  assert.equal(measured.files[0].uncoveredStatements.length, 1);
  const unverified = measureChanges(parsePatch(patch), report, new Set());
  assert.equal(unverified.unknownFiles, 1); assert.equal(unverified.files[0].lineMetric, null); assert.equal(unverified.complete, false);
});
test('source snapshots detect changed source, report replacement and configuration changes without certifying external reports', async t => {
  const root = await project(t); await writeFile(join(root, 'src/a.ts'), 'export const a = 1;\n');
  const config = await loadConfig({ root }); const raw = JSON.stringify({ a: entry(join(root, 'src/a.ts')) }); await writeFile(config.report, raw);
  await saveMetadata(config, 'coverage-meta.json', { runId: 'run1', reportHash: hash(raw), settingsHash: settingsHash(config), sources: await snapshot(config, ['src/a.ts']) });
  const data = await readCoverage(config);
  assert.equal((await analyzeProject(config, data)).provenance.status, 'verified');
  await writeFile(join(root, 'src/a.ts'), 'export const a = 2;\n');
  const stale = await analyzeProject(config, data); assert.equal(stale.provenance.status, 'stale'); assert.deepEqual(stale.provenance.stale, ['src/a.ts']);
  await writeFile(config.report, JSON.stringify({ a: entry(join(root, 'src/a.ts'), [0]) }));
  assert.equal((await analyzeProject(config, await readCoverage(config))).provenance.status, 'unverified');
  assert.equal((await analyzeProject({ ...config, include: ['**/*.ts'] }, data)).provenance.status, 'unverified');
});
test('execution counts actual files and test statuses, keeping failure messages and zero denominators honest', () => {
  const raw = { startTime: 10, success: false, numTotalTestSuites: 8, testResults: [{ name: '/app/tests/a.ts', status: 'failed', startTime: 20, endTime: 70, assertionResults: ['passed', 'failed', 'pending', 'todo'].map(status => ({ status, title: status, duration: status === 'passed' ? 2 : undefined, failureMessages: status === 'failed' ? ['expected 2, received 1'] : [] })) }] };
  const result = normalizeExecution(raw, '/app'); assert.equal(result.fileCount, 1); assert.equal(result.total, 4); assert.equal(result.passRate.pct, 50); assert.equal(result.executionRate.pct, 50); assert.equal(result.skipped, 1); assert.equal(result.todo, 1); assert.equal(result.duration, 60); assert.equal(result.files[0].path, 'tests/a.ts'); assert.ok(result.files[0].tests[1].errors.length);
  assert.equal(normalizeExecution({ startTime: 1, testResults: [] }).passRate.pct, null);
});
