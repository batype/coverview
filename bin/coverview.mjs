#!/usr/bin/env node
import { resolve } from 'node:path';
import { stat, writeFile } from 'node:fs/promises';
import { detectVitest } from '../src/node/runner.mjs';
import { sonarFilename } from '../src/node/sonar.mjs';
import { startCoverView } from '../src/node/server.mjs';

async function printReportHint(config) {
  try {
    const info = await stat(config.report);
    if (!info.isFile()) console.warn('覆盖率报告路径需要指向 JSON 文件。请检查上方路径。');
    return;
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.warn(`无法检查覆盖率报告：${error.message}`);
      return;
    }
  }

  console.warn('未找到覆盖率报告。请先生成报告，看板会自动更新。');
  if (config.sonar?.lcovConfigured) console.warn('Sonar 使用 LCOV。请同时生成上方路径的完整 Istanbul JSON，供 CoverView 读取。');
  const runner = detectVitest(config);
  if (runner.ready) {
    console.warn('打开上方地址，点击「运行测试」生成报告。');
  } else {
    console.warn(runner.reason);
    console.warn('也可用项目的测试工具生成完整 Istanbul JSON 报告。若输出路径不同，可用 --report 指定文件，或在看板中导入。');
  }
}

const help = `CoverView · 测试覆盖率与源码缺口看板

用法：coverview [--root <项目目录>] [--port <端口>] [--report <报告路径>] [--base <Git基准>]
      coverview init [--root <项目目录>]

默认报告：coverage/coverage-final.json；默认端口：4318。
自动运行支持 Vitest 4 / 5 + 同版本的 @vitest/coverage-v8。
看板同时支持已有 Istanbul JSON；不要使用 json-summary。
报告和源码只在本机处理。按 Ctrl+C 停止服务。`;
try {
  const args = process.argv.slice(2), options = {};
  if (args.includes('--help') || args.includes('-h')) { console.log(help); process.exit(0); }
  if (args.includes('--version')) { console.log('0.2.3'); process.exit(0); }
  const init = args[0] === 'init';
  if (init) args.shift();
  for (let i = 0; i < args.length; i += 2) {
    const name = { '--root': 'root', '--port': 'port', '--report': 'report', '--base': 'baseRef' }[args[i]];
    if (!name || !args[i + 1]) throw new Error(`未知或缺少参数：${args[i]}。使用 --help 查看用法。`);
    options[name] = name === 'port' ? Number(args[i + 1]) : args[i + 1];
  }
  if (init) {
    const file = resolve(options.root ?? process.cwd(), 'coverview.config.json');
    await writeFile(file, JSON.stringify({ include: ['src/**/*.{js,ts,jsx,tsx,mjs,cjs,mts,cts,vue,svelte}'], exclude: [], baseRef: 'HEAD', report: 'coverage/coverage-final.json', port: 4318 }, null, 2) + '\n', { flag: 'wx' });
    console.log(`已创建 ${file}，未修改你的测试配置。\n运行 coverview 启动看板。`);
  } else {
    const app = await startCoverView(options);
    console.log(`\nCoverView  http://localhost:${new URL(app.url).port}\n项目：${app.config.root}\n报告：${app.config.report}\n按 Ctrl+C 停止。\n`);
    let closing = false;
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { if (!closing) { closing = true; await app.close(); process.exit(0); } });
    if (app.config.sonar) {
      const { applied, warnings } = app.config.sonar;
      console.log(`检测到 ${sonarFilename}${applied.length ? `，已采用：${applied.join('、')}` : '，当前采用 CoverView 配置或默认值'}。`);
      for (const warning of warnings) console.warn(warning);
    }
    await printReportHint(app.config);
  }
} catch (error) { console.error(`CoverView: ${error.code === 'EEXIST' ? '配置文件已存在，未覆盖。' : error.message}`); process.exitCode = 1; }
