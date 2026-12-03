import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve, relative, isAbsolute, basename, sep } from 'node:path';
export const inside = (root, file) => { const rel = relative(root, file); return rel === '' || (!rel.startsWith('..' + sep) && rel !== '..' && !isAbsolute(rel)); };
export async function loadConfig(options = {}) {
  const root = await realpath(resolve(options.root ?? process.cwd()));
  if (!(await stat(root)).isDirectory()) throw new Error('项目 root 必须是目录。');
  let saved = {};
  try { saved = JSON.parse(await readFile(resolve(root, 'coverview.config.json'), 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw new Error(`coverview.config.json 读取失败：${error.message}`); }
  if (!saved || Array.isArray(saved) || typeof saved !== 'object') throw new Error('配置必须是 JSON 对象。');
  const include = options.include ?? saved.include ?? [(await stat(resolve(root, 'src')).catch(() => null))?.isDirectory() ? 'src/**/*.{js,ts,jsx,tsx,vue,svelte}' : '**/*.{js,ts,jsx,tsx,vue,svelte}'];
  if (!Array.isArray(include) || !include.length || include.some(item => typeof item !== 'string' || !item.length || /[\0\r\n]/.test(item))) throw new Error('include 必须是非空 glob 字符串数组。');
  const report = resolve(root, options.report ?? saved.report ?? 'coverage/coverage-final.json');
  if (!inside(root, report) || !report.endsWith('.json')) throw new Error('报告必须是项目目录内的 JSON 文件。');
  const port = options.port ?? saved.port ?? 4318;
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('端口必须是 0–65535 的整数。');
  return { root, include, report, port, name: basename(root) };
}
