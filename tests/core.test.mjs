import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeReport, inferRoot } from '../src/core/coverage.mjs';
import { withCoverView } from '../src/vitest.mjs';
const loc = line => ({ start: { line, column: 0 }, end: { line, column: 12 } });
export const entry = (path, counts = [1, 0]) => ({ path, statementMap: Object.fromEntries(counts.map((_, i) => [i, loc(i + 1)])), s: Object.fromEntries(counts.map((n, i) => [i, n])), fnMap: {}, f: {}, branchMap: {}, b: {} });
test('project summary is weighted by executable locations, not file percentages', () => {
  const report = normalizeReport({ a: entry('/project/src/a.ts'), b: entry('/project/src/b.ts', Array(8).fill(0)) }, { root: '/project' });
  assert.equal(report.summary.lines.pct, 10); assert.equal(report.uncoveredFiles, 1); assert.equal(report.files[0].path, 'src/a.ts');
});
test('multiple statements on one line count as one line and retain a partial marker', () => {
  const file = entry('/project/a.ts', [0, 3]); file.statementMap[1] = loc(1);
  const report = normalizeReport({ file });
  assert.equal(report.summary.lines.pct, 100); assert.equal(report.summary.statements.pct, 50); assert.equal(report.files[0].lines[0].state, 'partial');
  assert.match(report.files[0].issues[0].title, /未执行语句/);
});
test('uncovered conditional paths remain visible even when line coverage is complete', () => {
  const file = entry('/project/a.ts', [2]); file.branchMap[0] = { type: 'if', loc: loc(1), locations: [loc(1), loc(1)] }; file.b[0] = [2, 0];
  const report = normalizeReport({ file });
  assert.equal(report.summary.lines.pct, 100); assert.equal(report.summary.branches.pct, 50);
  assert.equal(report.files[0].issues.filter(x => x.kind === 'branch').length, 1); assert.equal(report.files[0].lines[0].state, 'partial');
});
test('zero-count functions and completely untouched files are reported', () => {
  const file = entry('/project/untested.ts', [0]); file.fnMap[0] = { name: 'untested', loc: loc(1) }; file.f[0] = 0;
  const result = normalizeReport({ file }); assert.equal(result.uncoveredFiles, 1); assert.equal(result.summary.functions.pct, 0); assert.equal(result.files[0].issues.find(x => x.kind === 'function').title, 'untested');
});
test('no executable items display no percentage instead of fabricated 100%', () => {
  assert.equal(normalizeReport({}).summary.lines.pct, null); assert.equal(normalizeReport({}).fileCount, 0);
});
test('invalid and summary-only reports fail with an actionable error', () => {
  assert.throws(() => normalizeReport(null), /Istanbul/); assert.throws(() => normalizeReport({ total: { lines: { pct: 90 } } }), /json-summary/);
  assert.throws(() => normalizeReport({ file: entry('a.ts', [-1]) }), /无效/);
});
test('Windows report paths are normalized and infer a project directory', () => {
  const raw = { a: entry('C:\\project\\src\\a.ts'), b: entry('C:\\project\\src\\b.ts') };
  assert.equal(inferRoot(raw), 'C:/project/src'); assert.equal(normalizeReport(raw).files[0].path, 'a.ts');
});
test('Vitest helper preserves user settings and ensures a full JSON reporter', () => {
  const original = { resolve: { alias: { '@': '/src' } }, test: { include: ['unit/**'], coverage: { include: ['lib/**'], reporter: ['lcov'], enabled: false } } };
  const result = withCoverView(original); assert.deepEqual(result.resolve, original.resolve); assert.deepEqual(result.test.include, ['unit/**']); assert.deepEqual(result.test.coverage.include, ['lib/**']); assert.deepEqual(result.test.coverage.reporter, ['lcov', 'json']); assert.equal(result.test.coverage.enabled, false); assert.deepEqual(original.test.coverage.reporter, ['lcov']);
});

test('V8 implicit else locations fall back to the owning condition', () => {
  const file = entry('/project/price.ts', [1]);
  file.branchMap[0] = { type: 'if', loc: loc(1), locations: [loc(1), { start: {}, end: {} }] }; file.b[0] = [1, 0];
  const result = normalizeReport({ file });
  assert.equal(result.summary.branches.pct, 50); assert.equal(result.files[0].issues[0].line, 1); assert.match(result.files[0].issues[0].detail, /隐式/);
});
