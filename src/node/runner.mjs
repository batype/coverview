import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { dirname, resolve, basename } from 'node:path';
import { spawn } from 'node:child_process';
export function detectVitest(config) {
  const require = createRequire(resolve(config.root, 'package.json'));
  try {
    const manifestPath = require.resolve('vitest/package.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const major = Number(manifest.version.split('.')[0]);
    if (major < 4 || major >= 6) return { ready: false, version: manifest.version, reason: '首版支持 Vitest 4 / 5；也可直接打开已有 Istanbul JSON 报告。' };
    let provider;
    try { provider = JSON.parse(readFileSync(require.resolve('@vitest/coverage-v8/package.json'), 'utf8')); }
    catch { return { ready: false, version: manifest.version, reason: `缺少覆盖率采集依赖。请执行 npm install -D @vitest/coverage-v8@${manifest.version}` }; }
    if (provider.version !== manifest.version) return { ready: false, version: manifest.version, reason: `Vitest 与 coverage-v8 版本需要一致。请执行 npm install -D @vitest/coverage-v8@${manifest.version}` };
    if (basename(config.report) !== 'coverage-final.json') return { ready: false, version: manifest.version, reason: '运行模式使用 coverage-final.json；自定义文件名的报告可继续查看。' };
    const bin = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin.vitest;
    return { ready: true, version: manifest.version, entry: resolve(dirname(manifestPath), bin) };
  } catch { return { ready: false, reason: '项目尚未安装 Vitest。请先安装 vitest 和同版本的 @vitest/coverage-v8。' }; }
}
export function makeRunner(config) {
  let child = null, run = null;
  const runner = detectVitest(config);
  const publicRunner = { ready: runner.ready, version: runner.version, reason: runner.reason };
  function start() {
    if (child) throw Object.assign(new Error('已有测试正在运行。'), { statusCode: 409 });
    if (!runner.ready) throw Object.assign(new Error(runner.reason), { statusCode: 422 });
    const args = [runner.entry, 'run', '--coverage.enabled', '--coverage.provider=v8', '--coverage.reporter=json', `--coverage.reportsDirectory=${dirname(config.report)}`, '--coverage.reportOnFailure', '--no-color'];
    for (const pattern of config.include) args.push(`--coverage.include=${pattern}`);
    for (const pattern of ['**/node_modules/**', '**/dist/**', '**/coverage/**', '**/*.{test,spec}.{js,ts,jsx,tsx}', '**/*.d.ts', '**/tests/**', '**/*.config.*']) args.push(`--coverage.exclude=${pattern}`);
    run = { running: true, startedAt: new Date().toISOString(), finishedAt: null, exitCode: null, canceled: false, reportGenerated: false, logs: '' };
    const current = run;
    const append = value => { current.logs = (current.logs + String(value)).slice(-100000); };
    child = spawn(process.execPath, args, { cwd: config.root, shell: false, env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', append); child.stderr.on('data', append);
    child.on('error', error => append(`\n${error.message}\n`));
    child.on('close', async code => {
      current.exitCode = code; current.finishedAt = new Date().toISOString();
      const info = await stat(config.report).catch(() => null);
      current.reportGenerated = Boolean(info && info.mtimeMs >= Date.parse(current.startedAt));
      current.running = false; child = null;
    });
    return run;
  }
  function stop() { if (child) { run.canceled = true; child.kill('SIGTERM'); } }
  return { runner: publicRunner, start, stop, get run() { return run; } };
}
