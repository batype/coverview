import { readFile, realpath, stat } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';

export const sonarFilename = 'sonar-project.properties';
const sourceKey = 'sonar.sources';
const excludeKeys = ['sonar.exclusions', 'sonar.coverage.exclusions'];
const lcovKeys = ['sonar.javascript.lcov.reportPaths', 'sonar.typescript.lcov.reportPaths'];
const manualKeys = ['sonar.inclusions', 'sonar.tests', 'sonar.test.inclusions', 'sonar.test.exclusions', 'sonar.projectBaseDir'];
const recognizedKeys = new Set([sourceKey, ...excludeKeys, ...lcovKeys, ...manualKeys]);
const escapes = { t: '\t', n: '\n', r: '\r', f: '\f' };
const unescape = value => value.replace(/\\(?:u([0-9a-f]{4})|(.))/gi, (_, hex, char) => hex ? String.fromCharCode(parseInt(hex, 16)) : escapes[char] ?? char);

function readProperties(text) {
  const values = new Map();
  let pending = '';
  for (const physical of text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/)) {
    const trimmed = physical.replace(/^[ \t\f]+/, '');
    if (!pending && (!trimmed || /^[#!]/.test(trimmed))) continue;
    const line = pending + trimmed;
    if ((line.match(/\\+$/)?.[0].length ?? 0) % 2 === 1) {
      pending = line.slice(0, -1);
      continue;
    }
    pending = '';
    const entry = /^((?:\\.|[^\\:= \t\f])+)(?:[ \t\f]*[:=])?[ \t\f]*(.*)$/.exec(line);
    if (!entry) continue;
    const key = unescape(entry[1]);
    if (recognizedKeys.has(key)) values.set(key, unescape(entry[2]).trim());
  }
  return values;
}

const list = value => (value || '').split(',').map(item => item.trim()).filter(Boolean);
const wildcard = /[*?]/;
const escapeGlob = (path, preserveWildcards = false) => path.replace(/[!+@()[\]{}*?]/g, char => preserveWildcards && wildcard.test(char) ? char : `\\${char}`);
function projectPath(root, value) {
  if (/[\0\r\n]/.test(value) || /\$\{/.test(value)) return null;
  const path = relative(root, resolve(root, value));
  if (isAbsolute(path) || path === '..' || path.startsWith(`..${sep}`)) return null;
  return path.split(sep).join('/');
}

export async function readSonarConfig(root) {
  const warnings = [];
  let properties;
  try {
    const path = await realpath(resolve(root, sonarFilename));
    if (projectPath(root, path) === null) throw new Error('outside project');
    const info = await stat(path);
    if (!info.isFile() || info.size > 256 * 1024) throw new Error('invalid file');
    properties = readProperties(await readFile(path, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    return { warnings: [`无法读取 ${sonarFilename}，请检查文件是否位于项目目录内且小于 256 KB。`] };
  }

  const include = [];
  const sources = list(properties.get(sourceKey));
  for (const value of sources) {
    const path = projectPath(root, value);
    if (path === null || wildcard.test(value)) continue;
    const info = path ? await stat(resolve(root, path)).catch(() => null) : null;
    include.push(!path ? '**/*' : info?.isFile() ? escapeGlob(path) : `${escapeGlob(path)}/**/*`);
  }
  if (include.length !== sources.length) warnings.push('sonar.sources 中的通配符、变量或项目外路径未采用。请用 CoverView 的 include 确认统计范围。');

  const exclude = [];
  const usedExcludeKeys = [];
  for (const key of excludeKeys) {
    const values = list(properties.get(key));
    const paths = values.map(value => projectPath(root, value)).filter(Boolean);
    exclude.push(...paths.map(path => escapeGlob(path, true)));
    if (paths.length) usedExcludeKeys.push(key);
    if (paths.length < values.length) warnings.push(`${key} 中无法解析的路径未采用。`);
  }

  const lcovKey = lcovKeys.find(key => list(properties.get(key)).length > 0);
  let report;
  if (lcovKey) {
    const directories = list(properties.get(lcovKey)).map(value => {
      const path = projectPath(root, value);
      return path && !wildcard.test(dirname(path)) && !value.endsWith('/') ? dirname(path) : null;
    });
    if (!directories.includes(null) && new Set(directories).size === 1) {
      report = resolve(root, directories[0], 'coverage-final.json');
    } else {
      warnings.push(`${lcovKey} 无法确定唯一的项目内报告目录。请用 --report 指定要查看的完整 JSON。`);
    }
  }
  const manual = manualKeys.filter(key => properties.get(key));
  if (manual.length) warnings.push(`${manual.join('、')} 需要手动对应到 CoverView 的项目根目录或统计范围。`);
  return { include, exclude, usedExcludeKeys, lcovKey, report, warnings };
}
