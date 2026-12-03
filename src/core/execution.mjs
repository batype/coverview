import { ratio } from './tables.mjs';
export function normalizeExecution(raw, root = '') {
  if (!raw || !Array.isArray(raw.testResults)) throw new Error('缺少 Vitest 用例结果。');
  const relative = path => String(path || '').replaceAll('\\', '/').replace(root.replaceAll('\\', '/') + '/', '');
  const files = raw.testResults.map(file => ({ path: relative(file.name), status: file.status, duration: Math.max(0, (file.endTime || 0) - (file.startTime || 0)), message: file.message || '', tests: (file.assertionResults || []).map(test => ({ name: test.fullName || test.title, status: test.status === 'pending' ? 'skipped' : test.status, duration: test.duration ?? null, errors: test.failureMessages || [] })) }));
  const tests = files.flatMap(file => file.tests), count = state => tests.filter(test => test.status === state).length;
  const passed = count('passed'), failed = count('failed'), skipped = count('skipped'), todo = count('todo');
  return { files, total: tests.length, passed, failed, skipped, todo, other: tests.length - passed - failed - skipped - todo, fileCount: files.length, failedFiles: files.filter(file => file.status === 'failed').length, success: raw.success === true, passRate: ratio(passed, passed + failed), executionRate: ratio(passed + failed, tests.length), duration: files.length ? Math.max(...raw.testResults.map(file => file.endTime || raw.startTime)) - raw.startTime : 0 };
}
