import { createRequire } from 'node:module';
import { readFileSync, constants } from 'node:fs';
import { stat, readFile, rm, realpath, mkdir, mkdtemp, copyFile, rename } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { inside } from './config.mjs';
import { inventory, snapshot, settingsHash } from './scope.mjs';
import { metadataDir, saveMetadata } from './metadata.mjs';
import { normalizeExecution } from '../core/execution.mjs';
import { readCoverage } from './report.mjs';
import { dirname, resolve, basename } from 'node:path';
import { spawn } from 'node:child_process';
export function detectVitest(config) {
  const require = createRequire(resolve(config.root, 'package.json'));
  try {
    const manifestPath = require.resolve('vitest/package.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const major = Number(manifest.version.split('.')[0]);
    if (major < 4 || major >= 6) return { ready: false, version: manifest.version, reason: '支持 Vitest 4 / 5；也可直接打开已有 Istanbul JSON 报告。' };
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
    if (run?.running) throw Object.assign(new Error('已有测试正在运行。'), { statusCode: 409 });
    if (!runner.ready) throw Object.assign(new Error(runner.reason), { statusCode: 422 });
    run = { id: randomUUID(), running: true, startedAt: new Date().toISOString(), finishedAt: null, exitCode: null, canceled: false, reportGenerated: false, execution: null, logs: '' };
    const current = run;
    const append = value => { current.logs = (current.logs + String(value)).slice(-100000); };
    (async () => {
      let resultFile, temporaryCoverage;
      try {
        let ancestor = dirname(config.report), actual;
        while (!actual) {
          try { actual = await realpath(ancestor); }
          catch (error) { if (error.code !== 'ENOENT' || ancestor === dirname(ancestor)) throw error; ancestor = dirname(ancestor); }
        }
        if (!inside(config.root, actual)) throw new Error('报告目录不能指向项目外。');
        await mkdir(dirname(config.report), { recursive: true });
        const existing = await realpath(config.report).catch(() => null);
        if (existing && !inside(config.root, existing)) throw new Error('报告不能指向项目外。');
        const dir = await metadataDir(config);
        resultFile = resolve(dir, `tests-${current.id}.json`);
        const before = await snapshot(config, (await inventory(config)).expected);
        const oldStat = await stat(config.report).catch(() => null);
        // Sonar can place LCOV alongside other files. Vitest cleans its output directory.
        if (config.sonar?.lcovConfigured) temporaryCoverage = await mkdtemp(resolve(dir, 'coverage-'));
        const args = [runner.entry, 'run', '--coverage.enabled', '--coverage.provider=v8', '--coverage.reporter=json', `--coverage.reportsDirectory=${temporaryCoverage ?? dirname(config.report)}`, '--coverage.reportOnFailure', '--reporter=default', '--reporter=json', `--outputFile.json=${resultFile}`, '--no-color'];
        for (const pattern of config.include) args.push(`--coverage.include=${pattern}`);
        for (const pattern of config.exclude) args.push(`--coverage.exclude=${pattern}`);
        if (!current.canceled) {
          current.exitCode = await new Promise(resolveExit => {
            child = spawn(process.execPath, args, { cwd: config.root, shell: false, env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
            child.stdout.on('data', append); child.stderr.on('data', append);
            child.on('error', error => append(`\n${error.message}\n`));
            child.on('close', code => resolveExit(code));
          });
          try {
            if ((await stat(resultFile)).size > 16 * 1024 * 1024) throw new Error('测试结果超过 16 MB。');
            current.execution = normalizeExecution(JSON.parse(await readFile(resultFile, 'utf8')), config.root);
          } catch (error) { append(`\n测试概况未生成：${error.message}\n`); }
          if (temporaryCoverage && !current.canceled) {
            const generated = resolve(temporaryCoverage, 'coverage-final.json');
            const incoming = await readCoverage({ ...config, report: generated });
            if (incoming.report) {
              const staged = `${config.report}.${current.id}.tmp`;
              await copyFile(generated, staged, constants.COPYFILE_EXCL);
              try { await rename(staged, config.report); }
              finally { await rm(staged, { force: true }).catch(() => {}); }
            }
          }
          const data = await readCoverage(config), afterStat = await stat(config.report).catch(() => null);
          current.reportGenerated = Boolean(!current.canceled && data.report && afterStat && afterStat.mtimeMs >= Date.parse(current.startedAt) && (!oldStat || oldStat.mtimeMs !== afterStat.mtimeMs || oldStat.size !== afterStat.size));
          if (current.reportGenerated) {
            const after = await snapshot(config, (await inventory(config)).expected);
            const sources = Object.fromEntries(Object.entries(before).filter(([path, digest]) => after[path] === digest));
            await saveMetadata(config, 'coverage-meta.json', { runId: current.id, reportHash: data.reportHash, settingsHash: settingsHash(config), sources });
          }
        }
      } catch (error) { append(`\n${error.message}\n`); if (!current.canceled && current.exitCode === null) current.exitCode = 1; }
      finally {
        current.finishedAt = new Date().toISOString();
        try { await saveMetadata(config, 'run.json', { ...current, running: false }); } catch (error) { append(`\n无法保存执行记录：${error.message}\n`); }
        if (resultFile) await rm(resultFile, { force: true }).catch(() => {});
        if (temporaryCoverage) await rm(temporaryCoverage, { recursive: true, force: true }).catch(() => {});
        child = null; current.running = false;
      }
    })();
    return run;
  }
  function stop() { if (run?.running) { run.canceled = true; child?.kill('SIGTERM'); } }
  return { runner: publicRunner, start, stop, get run() { return run; } };
}
