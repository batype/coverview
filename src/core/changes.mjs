import { ratio } from './tables.mjs';
export function parsePatch(text) {
  const files = []; let current = null, line = 0;
  for (const row of text.split('\n')) {
    if (row.startsWith('diff --git ')) { current = null; continue; }
    if (row.startsWith('+++ ')) {
      let path = row.slice(4).replace(/\t$/, '');
      if (path === '/dev/null') continue;
      if (path.startsWith('"')) { try { path = JSON.parse(path); } catch { throw new Error('Git 文件路径无法解析。'); } }
      current = { path: path.replace(/^b\//, ''), lines: [], deleted: 0 }; files.push(current); continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(row);
    if (hunk) { line = Number(hunk[1]); continue; }
    if (!current) continue;
    if (row.startsWith('+')) current.lines.push(line++);
    else if (row.startsWith('-')) current.deleted++;
    else if (row.startsWith(' ')) line++;
  }
  return files;
}
export function measureChanges(changed, report, trusted) {
  const byPath = new Map((report?.files || []).map(file => [file.path, file]));
  const files = changed.map(change => {
    const file = byPath.get(change.path), valid = Boolean(file && trusted.has(change.path));
    const lines = new Set(change.lines), counters = file?.lines.filter(row => lines.has(row.line)) || [];
    const statements = (file?.statementRanges || []).filter(statement => change.lines.some(line => line >= statement.start && line <= statement.end));
    return { ...change, added: change.lines.length, status: !change.lines.length ? 'deletion' : !file ? 'missing' : !valid ? 'unverified' : 'verified', lineMetric: valid ? ratio(counters.filter(row => row.hits > 0).length, counters.length) : null, statementMetric: valid ? ratio(statements.filter(row => row.hits > 0).length, statements.length) : null, noCounter: valid ? change.lines.length - counters.length : null, uncoveredLines: valid ? counters.filter(row => row.hits === 0 || row.state === 'partial').map(row => row.line) : [], uncoveredStatements: valid ? statements.filter(row => row.hits === 0).map(row => ({ start: row.start, end: row.end })) : [] };
  });
  const sumMetric = key => ratio(files.reduce((n, file) => n + (file[key]?.covered || 0), 0), files.reduce((n, file) => n + (file[key]?.total || 0), 0));
  const unknownFiles = files.filter(file => ['missing', 'unverified'].includes(file.status)).length;
  return { files, unknownFiles, complete: unknownFiles === 0, lines: sumMetric('lineMetric'), statements: sumMetric('statementMetric'), added: files.reduce((n, file) => n + file.added, 0), noCounter: files.reduce((n, file) => n + (file.noCounter || 0), 0) };
}
