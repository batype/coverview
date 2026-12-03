import { mkdir, readFile, realpath, rename, writeFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { inside } from './config.mjs';
export async function metadataDir(config) {
  const path = resolve(config.root, '.coverview');
  await mkdir(path, { recursive: true });
  const actual = await realpath(path);
  if (!inside(config.root, actual)) throw new Error('.coverview 不能指向项目外。');
  return actual;
}
export async function saveMetadata(config, name, data) {
  const dir = await metadataDir(config), temp = resolve(dir, `${name}.${randomUUID()}.tmp`);
  await writeFile(temp, JSON.stringify(data)); await rename(temp, resolve(dir, name));
}
export async function readMetadata(config, name) {
  try {
    const path = await realpath(resolve(config.root, '.coverview', name));
    if (!inside(config.root, path)) return null;
    if ((await stat(path)).size > 32 * 1024 * 1024) return null;
    const text = await readFile(path, 'utf8');
    return text.length <= 32 * 1024 * 1024 ? JSON.parse(text) : null;
  } catch { return null; }
}
