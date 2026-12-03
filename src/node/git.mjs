import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parsePatch } from '../core/changes.mjs';
import { inside } from './config.mjs';
const exec = promisify(execFile);
const git = async (config, args) => (await exec('git', ['-C', config.root, '-c', 'core.quotePath=false', ...args], { maxBuffer: 16 * 1024 * 1024, timeout: 10000, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' } })).stdout;
export async function resolveBase(config, ref) {
  if (typeof ref !== 'string' || !ref.length || ref.length > 256 || /[\0\r\n]/.test(ref)) throw new Error('请输入有效的 Git 基准。');
  const sha = (await git(config, ['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`])).trim();
  if (!/^[a-f0-9]{40,64}$/.test(sha)) throw new Error('Git 基准未解析为提交。');
  return sha;
}
export async function changedFiles(config, eligible) {
  try { await git(config, ['rev-parse', '--show-toplevel']); }
  catch { return { status: 'unavailable', reason: '当前项目不在 Git 仓库中，无法计算变更代码。', files: [] }; }
  let sha;
  try { sha = await resolveBase(config, config.baseRef); }
  catch { return { status: 'unavailable', reason: `Git 基准 ${config.baseRef} 无法解析；请先提交代码或指定存在的分支/提交。`, files: [] }; }
  try {
    const patch = await git(config, ['diff', '--relative', '--no-ext-diff', '--no-textconv', '--no-renames', '--unified=0', sha, '--', '.']);
    const files = parsePatch(patch).filter(file => eligible(file.path));
    // Pure deletions have no +++ current path: list them separately, no coverage denominator.
    const deleted = (await git(config, ['diff', '--relative', '--no-renames', '--name-only', '--diff-filter=D', '-z', sha, '--', '.'])).split('\0').filter(path => path && eligible(path));
    for (const path of deleted) files.push({ path, lines: [], deleted: null });
    const untracked = (await git(config, ['ls-files', '--others', '--exclude-standard', '-z', '--', '.'])).split('\0').filter(path => path && eligible(path));
    for (const path of untracked) {
      const actual = await realpath(resolve(config.root, path)).catch(() => null);
      if (!actual || !inside(config.root, actual) || (await stat(actual)).size > 2 * 1024 * 1024) throw new Error('变更源码不可读取或超过 2 MB。');
      const source = await readFile(actual, 'utf8');
      const total = source.length ? source.split('\n').length - (source.endsWith('\n') ? 1 : 0) : 0;
      files.push({ path, lines: Array.from({ length: total }, (_, i) => i + 1), deleted: 0, untracked: true });
    }
    return { status: 'ready', baseRef: config.baseRef, commit: sha, files };
  } catch (error) { return { status: 'unavailable', reason: `Git 变更读取失败：${error.message}`, files: [] }; }
}
