export const metricKinds = ['lines', 'functions', 'branches', 'statements'];
export const ratio = (covered, total) => ({ covered, total, pct: total ? Math.round(covered / total * 10000) / 100 : null });
export function overallCoverage(summary) {
  const lines = summary?.lines;
  const branches = summary?.branches;
  return ratio((lines?.covered ?? 0) + (branches?.covered ?? 0), (lines?.total ?? 0) + (branches?.total ?? 0));
}
export function aggregate(rows) {
  return Object.fromEntries(metricKinds.map(kind => [kind, ratio(rows.reduce((n, row) => n + (row.metrics?.[kind]?.covered || 0), 0), rows.reduce((n, row) => n + (row.metrics?.[kind]?.total || 0), 0))]));
}
export function buildTables(report, expected) {
  const byPath = new Map((report?.files || []).map(file => [file.path, file]));
  const files = [...(expected ?? byPath.keys())].sort().map(path => {
    const file = byPath.get(path);
    return { path, metrics: file?.metrics ?? null, status: !file ? 'missing' : file.metrics.statements.total === 0 ? 'empty' : file.metrics.statements.covered === 0 ? 'untouched' : 'measured', issues: file?.issues.length ?? null };
  });
  const groups = new Map();
  for (const file of files) {
    const parts = file.path.split('/').slice(0, -1);
    for (let i = 0; i <= parts.length; i++) {
      const path = parts.slice(0, i).join('/') || '.';
      if (!groups.has(path)) groups.set(path, []);
      groups.get(path).push(file);
    }
  }
  const modules = [...groups].map(([path, rows]) => ({ path, files: rows.length, missing: rows.filter(row => !row.metrics).length, metrics: aggregate(rows) })).sort((a, b) => a.path.localeCompare(b.path));
  return { files, modules, summary: aggregate(files) };
}
