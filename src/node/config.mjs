import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve, relative, isAbsolute, basename, sep } from 'node:path';
import { readSonarConfig } from './sonar.mjs';
export const inside = (root, file) => { const rel = relative(root, file); return rel === '' || (!rel.startsWith('..' + sep) && rel !== '..' && !isAbsolute(rel)); };
export const sourcePattern = '**/*.{js,ts,jsx,tsx,mjs,cjs,mts,cts,vue,svelte}';
export const hardExclude = ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/coverage/**', '**/.coverview/**'];
export const defaultExclude = [...hardExclude, '**/*.{test,spec}.{js,ts,jsx,tsx,mjs,cjs,mts,cts}', '**/*.d.{ts,mts,cts}', '**/{tests,__tests__}/**', '**/*.config.*'];
export async function loadConfig(options = {}) {
  const root = await realpath(resolve(options.root ?? process.cwd()));
  if (!(await stat(root)).isDirectory()) throw new Error('项目 root 必须是目录。');
  let saved = {};
  try { saved = JSON.parse(await readFile(resolve(root, 'coverview.config.json'), 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw new Error(`coverview.config.json 读取失败：${error.message}`); }
  if (!saved || Array.isArray(saved) || typeof saved !== 'object') throw new Error('配置必须是 JSON 对象。');
  const sonarSettings = await readSonarConfig(root);
  const explicitInclude = options.include ?? saved.include;
  const sonarInclude = explicitInclude == null && Boolean(sonarSettings?.include?.length);
  const include = explicitInclude ?? (sonarInclude ? sonarSettings.include : undefined) ?? [(await stat(resolve(root, 'src')).catch(() => null))?.isDirectory() ? 'src/**/*.{js,ts,jsx,tsx,mjs,cjs,mts,cts,vue,svelte}' : sourcePattern];
  if (!Array.isArray(include) || !include.length || include.some(item => typeof item !== 'string' || !item.length || /[\0\r\n]/.test(item))) throw new Error('include 必须是非空 glob 字符串数组。');
  const explicitExclude = options.exclude ?? saved.exclude;
  const customExclude = explicitExclude ?? sonarSettings?.exclude ?? [];
  if (!Array.isArray(customExclude)) throw new Error('exclude 必须是 glob 字符串数组。');
  const exclude = [...new Set([...defaultExclude, ...customExclude])];
  if (exclude.some(item => typeof item !== 'string' || !item.length || /[\0\r\n]/.test(item))) throw new Error('exclude 必须是 glob 字符串数组。');
  const baseRef = options.baseRef ?? saved.baseRef ?? 'HEAD';
  if (typeof baseRef !== 'string' || !baseRef.length || baseRef.length > 256 || /[\0\r\n]/.test(baseRef)) throw new Error('baseRef 必须是有效的 Git 引用。');
  const explicitReport = options.report ?? saved.report;
  const reportFromSonar = explicitReport == null && Boolean(sonarSettings?.report);
  const report = resolve(root, explicitReport ?? sonarSettings?.report ?? 'coverage/coverage-final.json');
  if (!inside(root, report) || !report.endsWith('.json')) throw new Error('报告必须是项目目录内的 JSON 文件。');
  const port = options.port ?? saved.port ?? 4318;
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('端口必须是 0–65535 的整数。');
  const sonar = sonarSettings ? {
    applied: [
      ...(sonarInclude ? ['sonar.sources'] : []),
      ...(explicitExclude == null ? sonarSettings.usedExcludeKeys ?? [] : []),
      ...(reportFromSonar ? [sonarSettings.lcovKey] : []),
    ],
    lcovConfigured: Boolean(sonarSettings.lcovKey),
    reportFromSonar,
    warnings: sonarSettings.warnings,
  } : null;
  return { root, include, exclude, baseRef, report, port, name: basename(root), sonar };
}
