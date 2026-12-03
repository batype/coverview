const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const slash = value => String(value).replace(/\\/g, '/').replace(/\/$/, '');
const count = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const location = value => object(value) && object(value.start) && object(value.end)
  && Number.isInteger(value.start.line) && value.start.line > 0
  && Number.isInteger(value.end.line) && value.end.line >= value.start.line;
const metric = values => {
  const total = values.length, covered = values.filter(value => value > 0).length;
  return { total, covered, pct: total ? Math.round(covered / total * 10000) / 100 : null };
};
export function inferRoot(raw) {
  const paths = Object.entries(raw).map(([key, value]) => slash(value?.path || key));
  if (!paths.length || paths.some(path => !path.startsWith('/') && !/^[a-z]:\//i.test(path))) return '';
  let parts = paths[0].split('/').slice(0, -1);
  for (const path of paths.slice(1)) {
    const other = path.split('/').slice(0, -1);
    parts = parts.slice(0, parts.findIndex((part, i) => part !== other[i]) < 0 ? parts.length : parts.findIndex((part, i) => part !== other[i]));
  }
  return parts.join('/');
}
export function normalizeReport(raw, options = {}) {
  if (!object(raw)) throw new Error('报告应是 Istanbul JSON 对象，请使用 json reporter 导出 coverage-final.json。');
  const root = options.root ?? inferRoot(raw);
  const entries = Object.entries(raw);
  if (entries.length > 10000) throw new Error('报告文件数超过 10,000，请缩小统计范围。');
  const base = slash(root);
  const files = entries.map(([key, data]) => {
    if (!object(data) || !['statementMap', 'fnMap', 'branchMap', 's', 'f', 'b'].every(name => object(data[name]))) {
      throw new Error('报告不是完整的 Istanbul JSON；json-summary 仅有汇总数据，无法定位源码。');
    }
    const original = slash(data.path || key);
    const path = base && original.startsWith(base + '/') ? original.slice(base.length + 1) : original.replace(/^\.\//, '');
    const lineHits = new Map(), mixed = new Set(), issues = [];
    for (const [id, hits] of Object.entries(data.s)) {
      const loc = data.statementMap[id];
      if (!count(hits) || !location(loc)) throw new Error(`语句数据无效：${path}`);
      const line = loc.start.line;
      const previous = lineHits.get(line);
      if (previous !== undefined && (previous === 0) !== (hits === 0)) mixed.add(line);
      lineHits.set(line, Math.max(previous ?? 0, hits));
    }
    for (const [line, hits] of lineHits) {
      if (!hits) issues.push({ kind: 'line', line, title: `第 ${line} 行未执行`, detail: '该可执行行没有被本次测试触达。' });
      else if (mixed.has(line)) issues.push({ kind: 'line', line, title: `第 ${line} 行仍有未执行语句`, detail: '这行已有语句被执行，但仍包含未覆盖语句；行覆盖率不能代替语句覆盖率。' });
    }
    for (const [id, hits] of Object.entries(data.f)) {
      const fn = data.fnMap[id];
      if (!count(hits) || !location(fn?.loc)) throw new Error(`函数数据无效：${path}`);
      if (!hits) issues.push({ kind: 'function', line: fn.loc.start.line, title: fn.name || '匿名函数', detail: '这个函数尚未被测试执行。' });
    }
    const branchValues = [];
    for (const [id, hits] of Object.entries(data.b)) {
      const branch = data.branchMap[id];
      if (!Array.isArray(hits) || !hits.every(count) || !object(branch)) throw new Error(`分支数据无效：${path}`);
      hits.forEach((value, index) => {
        const ownLoc = branch.locations?.[index];
        const loc = location(ownLoc) ? ownLoc : branch.loc;
        if (!location(loc)) throw new Error(`分支位置无效：${path}`);
        branchValues.push(value);
        if (!value) issues.push({ kind: 'branch', line: loc.start.line, title: `${branch.type || '条件'} · 分支 ${index + 1}/${hits.length}`, detail: location(ownLoc) ? '这个条件路径尚未被执行；同一行执行过，也可能存在未覆盖分支。' : '这是未执行的隐式分支，已定位到所属条件；需要补充另一路径的测试。' });
      });
    }
    const metrics = { lines: metric([...lineHits.values()]), functions: metric(Object.values(data.f)), branches: metric(branchValues), statements: metric(Object.values(data.s)) };
    const partial = new Set(issues.filter(issue => issue.kind === 'branch').map(issue => issue.line));
    const lines = [...lineHits].sort(([a], [b]) => a - b).map(([line, hits]) => ({ line, hits, state: hits === 0 ? 'miss' : mixed.has(line) || partial.has(line) ? 'partial' : 'hit' }));
    issues.sort((a, b) => a.line - b.line || a.kind.localeCompare(b.kind));
    const statementRanges = Object.entries(data.s).map(([id, hits]) => ({ start: data.statementMap[id].start.line, end: data.statementMap[id].end.line, hits }));
    return { id: path, path, metrics, lines, issues, statementRanges };
  }).sort((a, b) => a.path.localeCompare(b.path));
  if (new Set(files.map(file => file.id)).size !== files.length) throw new Error('报告包含重复文件路径，请检查项目根目录。');
  const summary = Object.fromEntries(['lines', 'functions', 'branches', 'statements'].map(name => {
    const total = files.reduce((sum, file) => sum + file.metrics[name].total, 0);
    const covered = files.reduce((sum, file) => sum + file.metrics[name].covered, 0);
    return [name, { total, covered, pct: total ? Math.round(covered / total * 10000) / 100 : null }];
  }));
  return { files, summary, fileCount: files.length, uncoveredFiles: files.filter(file => file.metrics.statements.total > 0 && file.metrics.statements.covered === 0).length, issueCount: files.reduce((sum, file) => sum + file.issues.length, 0) };
}
