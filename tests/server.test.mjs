import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { request } from 'node:http';
import { join } from 'node:path';
import { startCoverView } from '../src/node/server.mjs';
const loc = { start: { line: 1, column: 0 }, end: { line: 1, column: 14 } };
const entry = path => ({ path, statementMap: { 0: loc }, s: { 0: 0 }, fnMap: {}, f: {}, branchMap: {}, b: {} });
test('local API exposes real reports and source but rejects origin, token and traversal requests', async t => {
  const root = await mkdtemp(join(tmpdir(), 'coverview-api-')); t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'src')); await mkdir(join(root, 'coverage')); await writeFile(join(root, 'src/a.ts'), 'export const a = 1;\n');
  await writeFile(join(root, 'coverage/coverage-final.json'), JSON.stringify({ a: entry(join(root, 'src/a.ts')), outside: entry('/etc/passwd') }));
  execFileSync('git', ['-C', root, 'init', '-q']); execFileSync('git', ['-C', root, 'add', '.']); execFileSync('git', ['-C', root, '-c', 'user.name=Tests', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'base']);
  const app = await startCoverView({ root, port: 0 }); t.after(() => app.close());
  const state = await (await fetch(app.url + '/api/state')).json(); assert.equal(state.report.status, 'ready'); assert.equal(state.report.ignored, 1); assert.equal(state.runner.ready, false);
  const data = await (await fetch(app.url + '/api/report')).json(); assert.equal(data.report.files[0].path, 'src/a.ts');
  const analysis = await (await fetch(app.url + '/api/analysis')).json(); assert.equal(analysis.scope.expected, 1); assert.equal(analysis.provenance.status, 'unverified');
  assert.equal((await fetch(app.url + '/api/base', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"baseRef":"HEAD"}' })).status, 403);
  const headers = { 'Content-Type': 'application/json', 'X-CoverView-Token': state.token };
  assert.equal((await fetch(app.url + '/api/base', { method: 'POST', headers, body: JSON.stringify({ baseRef: 'missing' }) })).status, 422);
  assert.equal((await fetch(app.url + '/api/base', { method: 'POST', headers, body: JSON.stringify({ baseRef: 'HEAD' }) })).status, 200);
  assert.equal((await (await fetch(app.url + '/api/analysis')).json()).changes.status, 'ready');
  assert.equal((await (await fetch(app.url + '/api/source?id=src%2Fa.ts')).json()).source, 'export const a = 1;\n');
  assert.equal((await fetch(app.url + '/api/source?id=../../etc/passwd')).status, 404);
  assert.equal((await fetch(app.url + '/api/state', { headers: { Origin: 'https://untrusted.example' } })).status, 403);
  assert.equal((await fetch(app.url + '/api/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 403);
  assert.equal((await fetch(app.url + '/api/run', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CoverView-Token': state.token }, body: '{}' })).status, 422);
  const hostStatus = await new Promise((resolveStatus, reject) => {
    const req = request(app.url + '/api/state', { headers: { Host: 'untrusted.example' } }, res => { res.resume(); resolveStatus(res.statusCode); });
    req.on('error', reject); req.end();
  });
  assert.equal(hostStatus, 403);
});
test('a symlink cannot expose source outside the selected project', async t => {
  const base = await mkdtemp(join(tmpdir(), 'coverview-link-')); t.after(() => rm(base, { recursive: true, force: true }));
  const root = join(base, 'project'); await mkdir(join(root, 'coverage'), { recursive: true });
  await writeFile(join(base, 'private.ts'), 'sensitive content'); await symlink(join(base, 'private.ts'), join(root, 'link.ts'));
  await writeFile(join(root, 'coverage/coverage-final.json'), JSON.stringify({ file: entry(join(root, 'link.ts')) }));
  const app = await startCoverView({ root, port: 0 }); t.after(() => app.close());
  assert.equal((await fetch(app.url + '/api/source?id=link.ts')).status, 403);
});
test('missing reports stay missing instead of reporting false zero or full coverage', async t => {
  const root = await mkdtemp(join(tmpdir(), 'coverview-empty-')); t.after(() => rm(root, { recursive: true, force: true }));
  const app = await startCoverView({ root, port: 0 }); t.after(() => app.close());
  const state = await (await fetch(app.url + '/api/state')).json(); assert.equal(state.report.status, 'missing');
  assert.equal((await (await fetch(app.url + '/api/report')).json()).report, null);
});
