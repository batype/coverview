import { glob } from 'tinyglobby';
import picomatch from 'picomatch';
import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { inside, sourcePattern, hardExclude } from './config.mjs';
const digestCache = new Map();
export const hash = data => createHash('sha256').update(data).digest('hex');
export const settingsHash = config => hash(JSON.stringify({ include: config.include, exclude: config.exclude }));
export function scopeMatcher(config) {
  const source = picomatch(sourcePattern, { dot: true }), include = picomatch(config.include, { dot: true }), exclude = picomatch(config.exclude, { dot: true });
  return path => source(path) && include(path) && !exclude(path);
}
export async function inventory(config) {
  const paths = await glob(sourcePattern, { cwd: config.root, ignore: hardExclude, dot: true, followSymbolicLinks: false });
  if (paths.length > 10000) throw new Error('源码超过 10,000 个文件，请缩小项目 root。');
  const eligible = scopeMatcher(config);
  const excluded = picomatch(config.exclude, { dot: true });
  return { expected: paths.filter(eligible).sort(), outside: paths.filter(path => !eligible(path)).sort().map(path => ({ path, reason: excluded(path) ? 'excluded' : 'outside-include' })) };
}
export async function snapshot(config, paths) {
  const result = {}; let bytes = 0;
  for (const path of paths) {
    try {
      const file = await realpath(resolve(config.root, path));
      if (!inside(config.root, file)) continue;
      const info = await stat(file); bytes += info.size;
      if (info.size > 2 * 1024 * 1024 || bytes > 64 * 1024 * 1024) continue;
      const stamp = `${info.size}:${info.mtimeMs}:${info.ctimeMs}`;
      const cached = digestCache.get(file);
      const digest = cached?.stamp === stamp ? cached.digest : hash(await readFile(file));
      if (digestCache.size > 20000) digestCache.clear();
      digestCache.set(file, { stamp, digest }); result[path] = digest;
    } catch { /* Missing/unreadable files stay unverified. */ }
  }
  return result;
}
