import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve, dirname, basename } from 'node:path';
import { hash } from './scope.mjs';
import { normalizeReport } from '../core/coverage.mjs';
import { inside } from './config.mjs';
export async function readCoverage(config) {
  let actual;
  try { actual = await realpath(config.report); }
  catch (error) { if (error.code === 'ENOENT') return { status: 'missing', report: null, signature: 'missing', sources: new Map() }; throw error; }
  if (!inside(config.root, actual)) throw new Error('报告符号链接指向了项目目录外。');
  const info = await stat(actual);
  if (info.size > 32 * 1024 * 1024) throw new Error('报告超过 32 MB，请缩小统计范围。');
  const text = await readFile(actual, 'utf8');
  const raw = JSON.parse(text);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('报告应是 Istanbul JSON 对象。');
  const accepted = {}, sources = new Map();
  let ignored = 0;
  for (const [key, value] of Object.entries(raw)) {
    if (!value || typeof value !== 'object') throw new Error('报告文件条目格式无效。');
    let file = resolve(config.root, value.path || key);
    if (!inside(config.root, file)) {
      const parent = await realpath(dirname(file)).catch(() => null);
      if (parent) file = resolve(parent, basename(file));
    }
    if (!inside(config.root, file)) { ignored++; continue; }
    accepted[file] = { ...value, path: file };
  }
  const report = normalizeReport(accepted, { root: config.root });
  for (const file of report.files) sources.set(file.id, resolve(config.root, file.path));
  return { status: 'ready', report, ignored, sources, reportHash: hash(text), generatedAt: info.mtime.toISOString(), signature: `${info.mtimeMs}:${info.ctimeMs}:${info.size}` };
}
export async function readSource(config, sources, id) {
  const file = sources.get(id);
  if (!file) throw Object.assign(new Error('未找到报告中的文件。'), { statusCode: 404 });
  const actual = await realpath(file).catch(() => null);
  if (!actual) throw Object.assign(new Error('源文件不存在，请确认项目目录与报告匹配。'), { statusCode: 404 });
  if (!inside(config.root, actual)) throw Object.assign(new Error('不能读取项目目录之外的源文件。'), { statusCode: 403 });
  if ((await stat(actual)).size > 2 * 1024 * 1024) throw Object.assign(new Error('源文件超过 2 MB。'), { statusCode: 413 });
  return readFile(actual, 'utf8');
}
