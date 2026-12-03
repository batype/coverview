import { buildTables } from '../core/tables.mjs';
import { measureChanges } from '../core/changes.mjs';
import { inventory, snapshot, settingsHash, scopeMatcher } from './scope.mjs';
import { readMetadata } from './metadata.mjs';
import { changedFiles } from './git.mjs';
export async function analyzeProject(config, data, currentRun) {
  const scope = await inventory(config), tables = buildTables(data.report, scope.expected);
  const [meta, savedRun, git, hashes] = await Promise.all([readMetadata(config, 'coverage-meta.json'), readMetadata(config, 'run.json'), changedFiles(config, scopeMatcher(config)), snapshot(config, scope.expected)]);
  const reportHash = data.reportHash || null;
  const matched = Boolean(reportHash && meta?.reportHash === reportHash && meta.settingsHash === settingsHash(config));
  const trusted = new Set(matched ? scope.expected.filter(path => hashes[path] && hashes[path] === meta.sources?.[path]) : []);
  const stale = matched ? scope.expected.filter(path => hashes[path] && meta.sources?.[path] && hashes[path] !== meta.sources[path]) : [];
  const provenance = { status: !data.report ? 'missing' : !matched ? 'unverified' : stale.length ? 'stale' : trusted.size !== scope.expected.length ? 'partial' : 'verified', stale, verifiedFiles: trusted.size, runId: matched ? meta.runId : null };
  const testsRun = currentRun || savedRun;
  const tests = { status: !testsRun ? 'missing' : testsRun.running ? 'running' : testsRun.execution ? 'ready' : 'unavailable', run: testsRun ? { id: testsRun.id, startedAt: testsRun.startedAt, finishedAt: testsRun.finishedAt, exitCode: testsRun.exitCode, canceled: testsRun.canceled, reportGenerated: testsRun.reportGenerated } : null, execution: testsRun?.running ? null : testsRun?.execution || null, coverageLinked: Boolean(testsRun && matched && testsRun.id === meta.runId) };
  return { generatedAt: new Date().toISOString(), scope: { status: 'audited', include: config.include, exclude: config.exclude, hardExclude: ['node_modules', '.git', 'dist', 'coverage', '.coverview'], expected: scope.expected.length, measured: tables.files.filter(file => file.metrics).length, missing: tables.files.filter(file => !file.metrics).map(file => file.path), untouched: tables.files.filter(file => file.status === 'untouched').map(file => file.path), outside: scope.outside, unexpected: (data.report?.files || []).filter(file => !scope.expected.includes(file.path)).map(file => file.path), ignoredReportFiles: data.ignored || 0 }, tables, provenance, changes: { ...measureChanges(git.files, data.report, trusted), status: git.status, reason: git.reason, baseRef: git.baseRef || config.baseRef, commit: git.commit }, tests };
}
