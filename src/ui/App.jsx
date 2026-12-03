import React, { useEffect, useRef, useState } from 'react';
import { ScopePanel, TablesPanel, ChangesPanel, ExecutionPanel } from './AnalysisPanels.jsx';
import { SetupGuide } from './SetupGuide.jsx';
import { overallCoverage } from '../core/tables.mjs';
import { normalizeReport } from '../core/coverage.mjs';
const views = { overview: '覆盖总览', scope: '统计范围核验', tables: '模块 / 文件指标', changes: '变更代码覆盖', execution: '测试执行概况' };
const names = { lines: '代码行', functions: '函数', branches: '分支', statements: '语句' };
const kinds = { line: '代码行', function: '函数', branch: '分支' };
const fmt = metric => metric?.pct === null || !metric ? '—' : `${Number(metric.pct.toFixed(1))}%`;
const tone = metric => metric?.pct === null ? 'neutral' : metric?.pct >= 90 ? 'good' : metric?.pct >= 60 ? 'warn' : 'bad';
const baseURL = new URL(import.meta.env.BASE_URL, document.baseURI);
const api = path => new URL(`api/${path}`, baseURL);
function Icon({ name, size = 18 }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
    code: <><path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 20"/></>,
    play: <path d="m8 5 11 7-11 7Z"/>, stop: <rect x="5" y="5" width="14" height="14" rx="2"/>,
    search: <><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></>,
    folder: <path d="M3 6h7l2 3h9v11H3ZM3 6V4h7l2 2"/>,
    file: <><path d="M5 3h9l5 5v13H5Z"/><path d="M14 3v6h5M8 13h8M8 17h6"/></>,
    upload: <><path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/></>,
    moon: <path d="M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11Z"/>,
    sun: <><circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></>,
    book: <><path d="M3 4h7l2 2 2-2h7v16h-7l-2 2-2-2H3ZM12 6v16"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    branch: <><circle cx="6" cy="5" r="2"/><circle cx="18" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><path d="M6 7v10m0-6c6 0 12-1 12-4"/></>,
    close: <path d="m6 6 12 12M6 18 18 6"/>,
    download: <><path d="M12 3v13m-5-5 5 5 5-5M4 18v3h16v-3"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.file}</svg>;
}
function OverallCard({ summary, scope }) {
  const metric = overallCoverage(summary);
  const missing = scope?.missing?.length ?? 0;
  const note = !summary ? '等待覆盖率报告' : !scope ? '仅统计报告内文件，项目范围未核验' : missing ? `仅统计已采集项 · ${missing} 个应统计文件缺少数据` : `已采集 ${scope.measured} / ${scope.expected} 个范围内文件`;
  return (
    <section className={`metric-card overall-card ${tone(metric)}`} aria-labelledby="overall-heading">
      <div className="overall-value">
        <h2 id="overall-heading" className="metric-label">总体覆盖率</h2>
        <strong>{fmt(metric)}</strong>
      </div>
      <div className="overall-details">
        <p>{metric.total ? <>行与分支合计覆盖 <strong>{metric.covered} / {metric.total}</strong> 项</> : summary ? '当前统计范围内无行或分支计数' : '生成或导入报告后显示整体比例'}</p>
        <div className="meter" aria-hidden="true"><i style={{ width: `${metric.pct ?? 0}%` }}/></div>
        <small>{note}</small>
      </div>
    </section>
  );
}
function treeOf(files) {
  const root = { folders: {}, files: [] };
  for (const file of files) {
    const parts = file.path.split('/'); let node = root;
    for (const part of parts.slice(0, -1)) node = (node.folders[part] ??= { folders: {}, files: [] });
    node.files.push(file);
  }
  return root;
}
function Tree({ node, selected, onSelect }) {
  return <>{Object.entries(node.folders).map(([name, child]) => <details open key={name} className="tree-folder"><summary><Icon name="folder" size={15}/>{name}</summary><div className="tree-indent"><Tree node={child} selected={selected} onSelect={onSelect}/></div></details>)}{node.files.map(file => <button key={file.id} className={`tree-file ${selected === file.id ? 'selected' : ''}`} onClick={() => onSelect(file.id)} aria-current={selected === file.id ? 'true' : undefined} title={file.path}><span><Icon name="file" size={15}/>{file.path.split('/').at(-1)}</span><span className={`file-pct ${tone(file.metrics.lines)}`}>{fmt(file.metrics.lines)}</span></button>)}</>;
}
export default function App() {
  const [report, setReport] = useState(null), [backend, setBackend] = useState(null), [mode, setMode] = useState('loading');
  const [view, setView] = useState('overview'), [analysis, setAnalysis] = useState(null), [analysisError, setAnalysisError] = useState('');
  const pendingJump = useRef(0);
  const modeRef = useRef('loading'), signature = useRef(''), sourceBundle = useRef({});
  const [project, setProject] = useState('CoverView'), [selected, setSelected] = useState('');
  const [search, setSearch] = useState(''), [onlyMissing, setOnlyMissing] = useState(false);
  const [source, setSource] = useState(''), [sourceError, setSourceError] = useState(''), [sourceRevision, setSourceRevision] = useState(0);
  const [error, setError] = useState(''), [toast, setToast] = useState(''), [activeTab, setActiveTab] = useState('code');
  const [focusLine, setFocusLine] = useState(0), [chunk, setChunk] = useState(0), [gapFilter, setGapFilter] = useState('all'), [onlyGapLines, setOnlyGapLines] = useState(false);
  const [onboarding, setOnboarding] = useState(false), [showLogs, setShowLogs] = useState(false);
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('coverview-theme') || 'system'; } catch { return 'system'; } });
  const importRef = useRef(null), directoryRef = useRef(null), codeRef = useRef(null);
  const file = report?.files.find(item => item.id === selected);
  function changeMode(value) { modeRef.current = value; setMode(value); }
  function acceptReport(value) {
    setReport(value);
    setSelected(previous => value?.files.some(item => item.id === previous) ? previous : value?.files.find(item => item.issues.length && item.metrics.statements.covered > 0)?.id || value?.files[0]?.id || '');
    setSourceRevision(value => value + 1);
  }
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => { document.documentElement.dataset.theme = theme === 'system' ? media.matches ? 'dark' : 'light' : theme; };
    apply(); media.addEventListener('change', apply);
    try { localStorage.setItem('coverview-theme', theme); } catch {}
    return () => media.removeEventListener('change', apply);
  }, [theme]);
  useEffect(() => {
    if (!onboarding) return;
    const previous = document.activeElement;
    const dialog = document.querySelector('.modal');
    dialog?.querySelector('button')?.focus();
    const handle = event => {
      if (event.key === 'Escape') setOnboarding(false);
      if (event.key !== 'Tab' || !dialog) return;
      const items = [...dialog.querySelectorAll('button,a[href],input')].filter(item => !item.disabled);
      const first = items[0], last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', handle);
    return () => { document.removeEventListener('keydown', handle); previous?.focus?.(); };
  }, [onboarding]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 2600); return () => clearTimeout(timer); }, [toast]);
  useEffect(() => {
    let active = true, timer;
    async function readLive() {
      const response = await fetch(api('state'), { signal: AbortSignal.timeout(3500) });
      if (!response.ok) throw new Error('本地服务不可用');
      const state = await response.json();
      if (state.mode !== 'local') throw new Error('不是本地服务');
      if (!active) return;
      setBackend(state);
      if (modeRef.current === 'loading') { changeMode('live'); setProject(state.project); }
      if (modeRef.current === 'live') {
        setProject(state.project);
        if (signature.current !== state.report.signature || state.report.status !== 'ready') {
          const data = await (await fetch(api('report'))).json();
          if (active && modeRef.current === 'live') { acceptReport(data.report); setError(data.error || ''); signature.current = state.report.signature; }
        }
      }
      if (modeRef.current === 'live') {
        try { const result = await fetch(api('analysis')); const value = await result.json(); if (!result.ok) throw new Error(value.error); if (active && modeRef.current === 'live') { setAnalysis(value); setAnalysisError(''); } }
        catch (err) { if (active && modeRef.current === 'live') setAnalysisError(`分析未完成：${err.message}`); }
      }
      if (active) timer = setTimeout(() => readLive().catch(() => { if (active) setError('本地服务连接中断，请确认 CLI 仍在运行后刷新页面。'); }), 1400);
    }
    readLive().catch(async () => {
      if (!active) return;
      changeMode('demo'); setProject('示例商店');
      try {
        const response = await fetch(new URL('demo.json', baseURL));
        if (!response.ok) throw new Error('示例数据尚未构建，可以先导入自己的覆盖率报告。');
        const data = await response.json(); if (!active) return;
        sourceBundle.current = data.sources; setAnalysis(data.analysis || null); acceptReport(data.report);
      } catch (err) { if (active) setError(err.message); }
    });
    return () => { active = false; clearTimeout(timer); };
  }, []);
  useEffect(() => {
    const target = pendingJump.current; pendingJump.current = 0; setFocusLine(target); setChunk(Math.floor(Math.max(0, target - 1) / 400)); setSource(''); setSourceError('');
    if (!selected) return;
    if (modeRef.current !== 'live') {
      const value = sourceBundle.current[selected];
      if (value === undefined) setSourceError('还没有匹配的源码。选择项目源码目录后，即可查看代码。'); else setSource(value);
      return;
    }
    const controller = new AbortController();
    fetch(api(`source?id=${encodeURIComponent(selected)}`), { signal: controller.signal }).then(async response => {
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      setSource(data.source);
    }).catch(err => { if (err.name !== 'AbortError') setSourceError(err.message); });
    return () => controller.abort();
  }, [selected, sourceRevision]);
  useEffect(() => { if (focusLine) codeRef.current?.querySelector(`[data-line="${focusLine}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [focusLine, chunk, activeTab, source, view]);
  async function runTests(stop = false) {
    setError('');
    try {
      const response = await fetch(api(stop ? 'stop' : 'run'), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CoverView-Token': backend.token }, body: '{}' });
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      const state = await (await fetch(api('state'))).json(); setBackend(state);
      setToast(stop ? '正在停止测试' : '测试已开始，报告生成后自动更新');
    } catch (err) { setError(err.message); }
  }
  function chooseFile(path, line = 0) {
    if (!report?.files.some(file => file.id === path)) { setToast('该文件尚无报告数据，请重新运行测试'); return; }
    setView('overview'); setActiveTab('code');
    if (selected === path) { setFocusLine(line); setChunk(Math.floor(Math.max(0, line - 1) / 400)); }
    else { pendingJump.current = line; setSelected(path); }
  }
  async function changeBase(baseRef) {
    const response = await fetch(api('base'), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CoverView-Token': backend.token }, body: JSON.stringify({ baseRef }) });
    const data = await response.json(); if (!response.ok) throw new Error(data.error);
    const next = await fetch(api('analysis')); const value = await next.json(); if (!next.ok) throw new Error(value.error); setAnalysis(value);
  }
  async function importReport(event) {
    const input = event.target.files[0]; if (!input) return;
    try {
      if (input.size > 32 * 1024 * 1024) throw new Error('报告超过 32 MB，请缩小统计范围。');
      const data = normalizeReport(JSON.parse(await input.text()));
      sourceBundle.current = {}; setAnalysis(null); setAnalysisError(''); changeMode('import'); setProject(input.name); setError(''); acceptReport(data); setToast('报告已导入，请选择对应的源码目录');
    } catch (err) { setError(err.message); }
    event.target.value = '';
  }
  async function importDirectory(event) {
    const inputs = [...event.target.files].filter(input => /\.(?:[cm]?[jt]sx?|vue|svelte)$/.test(input.name) && !/(^|\/)(node_modules|dist|coverage|\.git|\.coverview)(\/|$)/.test(input.webkitRelativePath || input.name));
    try {
      if (inputs.length > 2000 || inputs.reduce((sum, input) => sum + input.size, 0) > 20 * 1024 * 1024) throw new Error('源码目录最多 2,000 个文件、20 MB，请选择更小的目录。');
      const contents = await Promise.all(inputs.filter(input => input.size <= 2 * 1024 * 1024).map(async input => ({ path: (input.webkitRelativePath || input.name).split('/').slice(1).join('/') || input.name, text: await input.text() })));
      let matched = 0;
      for (const f of report?.files || []) {
        const candidates = contents.filter(input => input.path === f.path || input.path.endsWith('/' + f.path) || f.path.endsWith('/' + input.path));
        if (candidates.length === 1) { sourceBundle.current[f.id] = candidates[0].text; matched++; }
      }
      setSourceRevision(value => value + 1); setToast(`已匹配 ${matched} 个源文件，内容仅保留在浏览器内存中`);
    } catch (err) { setError(err.message); }
    event.target.value = '';
  }
  function jump(issue) { setActiveTab('code'); setFocusLine(issue.line); setChunk(Math.floor((issue.line - 1) / 400)); }
  function exportGaps() {
    if (!report) return;
    const value = { project, exportedAt: new Date().toISOString(), summary: report.summary, files: report.files.filter(f => f.issues.length).map(({ path, issues }) => ({ path, issues })) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'coverview-gaps.json'; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function copy(value) { try { await navigator.clipboard.writeText(value); setToast('接入命令已复制'); } catch { setToast('复制不可用，请手动选择命令'); } }
  const files = (report?.files || []).filter(f => f.path.toLowerCase().includes(search.toLowerCase()) && (!onlyMissing || f.issues.length > 0));
  const issues = (file?.issues || []).filter(issue => gapFilter === 'all' || issue.kind === gapFilter);
  const lineMap = new Map(file?.lines.map(line => [line.line, line]) || []);
  const lines = source.split('\n'), issueLines = new Set(file?.issues.map(issue => issue.line));
  const visibleLines = lines.map((text, i) => ({ text, number: i + 1 })).filter(row => row.number > chunk * 400 && row.number <= (chunk + 1) * 400 && (!onlyGapLines || issueLines.has(row.number)));
  const summary = report ? analysis?.tables?.summary ?? report.summary : null;
  const stale = backend?.run && !backend.run.running && !backend.run.reportGenerated;
  return <div className="app-shell">
    <aside className="sidebar">
      <a href="#" className="brand" aria-label="CoverView 首页"><span className="brand-mark"><Icon name="branch" size={23}/></span><span>CoverView<small>看清每一个测试缺口</small></span></a>
      <div className="workspace"><span className="workspace-icon"><Icon name="folder"/></span><span><small>当前项目</small><strong title={project}>{project}</strong></span><span className="mode-chip">{mode === 'live' ? '本地' : mode === 'import' ? '导入' : '示例'}</span></div>
      <div className="side-label">工作台</div><nav className="view-nav" aria-label="分析视图">{Object.entries(views).map(([key, label]) => <button key={key} className={`nav-item ${view === key ? 'current' : ''}`} onClick={() => setView(key)}><Icon name={key === 'changes' ? 'branch' : key === 'execution' ? 'play' : key === 'scope' ? 'folder' : 'grid'}/>{label}</button>)}</nav>
      <div className="side-label file-label">项目文件 <span>{files.length}</span></div>
      <label className="search"><Icon name="search" size={16}/><input aria-label="搜索文件" placeholder="搜索文件…" value={search} onChange={e => setSearch(e.target.value)}/><kbd>⌕</kbd></label>
      <label className="check-row"><input type="checkbox" checked={onlyMissing} onChange={e => setOnlyMissing(e.target.checked)}/>仅看存在缺口的文件</label>
      <div className="file-tree"><Tree node={treeOf(files)} selected={selected} onSelect={chooseFile}/>{!files.length && <p className="small-empty">{report ? '没有匹配的文件' : '生成报告后显示文件'}</p>}</div>
      <div className="side-bottom"><p><span className="privacy-dot"/>报告与源码只在本地处理</p><button onClick={() => setOnboarding(true)}><Icon name="book" size={16}/>接入说明</button><button onClick={() => setTheme(theme === 'system' ? 'light' : theme === 'light' ? 'dark' : 'system')} aria-label="切换主题"><Icon name={theme === 'dark' ? 'moon' : 'sun'} size={16}/>{({ system: '跟随系统', light: '浅色模式', dark: '深色模式' })[theme]}</button></div>
    </aside>
    <main className="main">
      <header className="topbar"><span className="breadcrumb">工作台 <span>/</span> <strong>{views[view]}</strong></span><div className="top-actions"><button className="button quiet" onClick={() => setOnboarding(true)}><Icon name="book" size={16}/>接入项目</button><button className="button" onClick={() => importRef.current.click()}><Icon name="upload" size={16}/>导入报告</button><button className="button primary" disabled={mode !== 'live' || (!backend?.runner.ready && !backend?.run?.running)} onClick={() => runTests(backend?.run?.running)}><Icon name={backend?.run?.running ? 'stop' : 'play'} size={16}/>{backend?.run?.running ? '停止测试' : '运行测试'}</button></div></header>
      <div className="main-content">
        <div className="page-heading"><div><div className="eyebrow">COVERAGE EXPLORER</div><h1>{view === 'overview' ? '覆盖率，看得见。' : views[view]}</h1><p>从统计范围到代码变更，让每一项覆盖率都有据可查。</p></div><div className="report-state"><span className={backend?.run?.running ? 'state-dot running' : 'state-dot'}/>{backend?.run?.running ? '测试执行中' : report ? '报告已就绪' : '等待覆盖率报告'}<small>{mode === 'live' ? '本地 Vitest · 自动刷新' : mode === 'import' ? '浏览器本地导入' : '真实 Vitest 示例报告'}</small></div></div>
        {mode === 'demo' && <div className="notice"><Icon name="code"/><span><strong>正在体验示例项目</strong> · 查看刻意保留的测试缺口。导入自己的报告，或在项目中启动 CLI，即可查看真实项目。</span><button onClick={() => setOnboarding(true)}>查看接入方式</button></div>}
        {mode === 'import' && <div className="notice"><Icon name="upload"/><span>报告已在浏览器本地解析。选择对应的项目源码目录，即可跳转查看原文。</span><button onClick={() => directoryRef.current.click()}>选择源码目录</button></div>}
        {error && <div role="alert" className="notice error"><span>{error}</span><button aria-label="关闭提示" onClick={() => setError('')}><Icon name="close" size={16}/></button></div>}
        {mode === 'live' && backend?.sonar && <div className={`notice ${backend.sonar.warnings.length ? 'warn' : ''}`}>
          <Icon name="folder"/>
          <div><strong>检测到 sonar-project.properties</strong>{backend.sonar.applied.length ? ` · 已采用 ${backend.sonar.applied.join('、')}` : ' · 当前采用 CoverView 配置或默认值'}
            {backend.sonar.reportFromSonar && <> · JSON 报告 <code>{backend.report.path}</code></>}
            {backend.sonar.lcovConfigured && backend.report.status === 'missing' && <div>请生成完整的 Istanbul JSON。LCOV 可继续供 SonarQube 使用。</div>}
            {backend.sonar.warnings.map(warning => <div key={warning}>{warning}</div>)}
          </div>
        </div>}
        {mode === 'live' && !backend?.runner.ready && <div className="notice warn"><span>{backend?.runner.reason}</span><button onClick={() => setOnboarding(true)}>接入说明</button></div>}
        {mode === 'live' && backend?.run && !backend.run.running && <div className={`notice ${backend.run.exitCode === 0 ? 'success' : 'warn'}`}><span>{backend.run.canceled ? '测试已停止。' : backend.run.exitCode === 0 ? '测试执行通过。' : '测试未通过。'}{stale ? ' 当前展示的是之前的报告，本次没有生成新报告。' : ' 本次覆盖率报告已更新。'}</span><button onClick={() => setShowLogs(!showLogs)}>查看日志</button></div>}
        {showLogs && <pre className="run-logs" aria-label="测试执行日志">{backend?.run?.logs || '还没有执行日志。'}</pre>}
        {analysisError && <div role="alert" className="notice warn"><span>{analysisError}；当前分析数据可能已过期。</span></div>}
        {analysis?.provenance && report && <div className={`notice ${analysis.provenance.status === 'verified' ? 'success' : 'warn'}`}><span><strong>{({ verified: '报告与当前源码匹配', stale: '报告后源码已变化', unverified: '报告来源尚未核验', partial: '部分文件无法核验', missing: '尚无报告' })[analysis.provenance.status]}</strong> · 已核验 {analysis.provenance.verifiedFiles} 个文件。{analysis.provenance.status !== 'verified' && '请运行测试刷新；未经核验的变更不会进入覆盖率分母。'}</span></div>}
        {view === 'scope' && <ScopePanel analysis={analysis} onSelect={chooseFile}/>}
        {view === 'tables' && <TablesPanel analysis={analysis} report={report} onSelect={chooseFile}/>}
        {view === 'changes' && <ChangesPanel analysis={analysis} mode={mode} onBase={changeBase} onSelect={chooseFile}/>}
        {view === 'execution' && <ExecutionPanel analysis={analysis} run={backend?.run}/>}
        {view === 'overview' && <>
        <OverallCard summary={summary} scope={analysis?.scope}/>
        <section className="metrics" aria-label="项目覆盖率">{Object.entries(names).map(([key, label]) => { const metric = summary?.[key]; return <div className={`metric-card ${tone(metric)}`} key={key}><div className="metric-label">{label}覆盖率<Icon name={key === 'branches' ? 'branch' : 'code'} size={17}/></div><strong>{fmt(metric)}</strong><span>{metric ? `${metric.covered} / ${metric.total} 个${label === '代码行' ? '可执行行' : label}已覆盖` : '等待报告数据'}</span><div className="meter"><i style={{ width: `${metric?.pct || 0}%` }}/></div></div>; })}</section>
        <div className="scope-line"><span><Icon name="folder" size={15}/>{report?.fileCount || 0} 个文件 <b>·</b> {report?.uncoveredFiles || 0} 个完全未覆盖 <b>·</b> {report?.issueCount || 0} 处待检查缺口</span><button onClick={exportGaps} disabled={!report}><Icon name="download" size={15}/>导出未覆盖清单</button></div>
        {report && file ? <section className="explorer">
          <div className="source-panel"><div className="file-heading"><span className="file-icon"><Icon name="file"/></span><div><h2>{file.path.split('/').at(-1)}</h2><span>{file.path}</span></div><span className={`file-score ${tone(file.metrics.lines)}`}>{fmt(file.metrics.lines)} 行覆盖</span></div>
            <div className="editor-tabs"><button className={activeTab === 'code' ? 'active' : ''} onClick={() => setActiveTab('code')}><Icon name="code" size={16}/>源码覆盖</button><button className={activeTab === 'gaps' ? 'active' : ''} onClick={() => setActiveTab('gaps')}>未覆盖清单 <span>{file.issues.length}</span></button><div className="legend"><span className="hit">已覆盖</span><span className="partial">分支缺口</span><span className="miss">未覆盖</span></div></div>
            {activeTab === 'code' ? <><div className="code-toolbar"><span>{file.metrics.functions.covered}/{file.metrics.functions.total} 函数 · {file.metrics.branches.covered}/{file.metrics.branches.total} 分支</span><label><input type="checkbox" checked={onlyGapLines} onChange={e => setOnlyGapLines(e.target.checked)}/>只看缺口行</label></div>
              {sourceError ? <div className="empty-state"><Icon name="file" size={32}/><h3>暂时无法展示源码</h3><p>{sourceError}</p>{mode !== 'live' && <button className="button" onClick={() => directoryRef.current.click()}>选择源码目录</button>}</div> : !source ? <div className="empty-state">正在读取源文件…</div> : <><div className="code-scroll" ref={codeRef} role="region" aria-label={`${file.path} 源码`} tabIndex="0">{visibleLines.map(row => { const coverage = lineMap.get(row.number), fallbackMiss = issueLines.has(row.number); const state = coverage?.state || (file.issues.some(issue => issue.line === row.number && issue.kind === 'branch') ? 'partial' : fallbackMiss ? 'miss' : 'none'); return <div key={row.number} data-line={row.number} className={`code-line ${state} ${focusLine === row.number ? 'focused' : ''}`}><span className="line-number">{row.number}</span><span className="hit-count" title={coverage ? `${coverage.hits} 次执行` : '非计数行'}>{coverage ? coverage.hits === 0 ? '×' : `${coverage.hits}×` : ''}</span><code>{row.text || ' '}</code></div>; })}{!visibleLines.length && <div className="small-empty">当前范围没有缺口行。</div>}</div>{lines.length > 400 && <div className="chunk-control"><button disabled={!chunk} onClick={() => setChunk(chunk - 1)}>上一段</button><span>{chunk * 400 + 1}–{Math.min((chunk + 1) * 400, lines.length)} / {lines.length} 行</span><button disabled={(chunk + 1) * 400 >= lines.length} onClick={() => setChunk(chunk + 1)}>下一段</button></div>}</>}
            </> : <div className="all-gaps">{file.issues.map((issue, i) => <button key={i} onClick={() => jump(issue)}><span className={`kind-tag ${issue.kind}`}>{kinds[issue.kind]}</span><strong>{issue.title}</strong><span>第 {issue.line} 行</span></button>)}{!file.issues.length && <div className="empty-state"><Icon name="check" size={32}/><h3>该文件没有未覆盖项</h3><p>代码执行覆盖不等于业务断言充分，仍需检查测试质量。</p></div>}</div>}
            <div className="source-footer">颜色表示执行情况，不代表测试断言或业务逻辑一定正确。</div>
          </div>
          <aside className="gaps-panel"><div className="gaps-heading"><span className="gap-symbol"><Icon name="branch"/></span><div><h2>待补测位置</h2><p>点击定位到具体代码</p></div><span className="count-badge">{file.issues.length}</span></div><div className="gap-filters">{[['all', '全部'], ['branch', '分支'], ['function', '函数'], ['line', '行']].map(([key, label]) => <button className={gapFilter === key ? 'active' : ''} key={key} onClick={() => setGapFilter(key)}>{label}</button>)}</div><div className="gap-list">{issues.map((issue, i) => <button className={`gap-item ${focusLine === issue.line ? 'selected' : ''}`} onClick={() => jump(issue)} key={`${issue.kind}-${issue.line}-${i}`}><span className={`kind-tag ${issue.kind}`}>{kinds[issue.kind]}</span><span className="issue-line">L{issue.line}</span><strong>{issue.title}</strong><p>{issue.detail}</p><span className="locate-label">查看源码</span></button>)}{!issues.length && <div className="small-empty"><Icon name="check" size={24}/><p>当前分类没有未覆盖项</p></div>}</div><div className="gap-tip">先补关键分支与异常路径，再考虑提升整体覆盖率。</div></aside>
        </section> : <section className="empty-state report-empty"><Icon name="grid" size={40}/><h2>{mode === 'loading' ? '正在连接看板…' : report ? '统计范围内没有文件' : '从第一份覆盖率报告开始'}</h2><p>{report ? '检查 include 是否匹配实际源码；没有可执行项时显示 —，不会当作 100%。' : '已有报告可以直接导入；已接入 Vitest 的本地项目可以点击“运行测试”。'}</p><div className="report-empty-actions"><button className="button" onClick={() => importRef.current.click()}>导入 coverage-final.json</button>{!report && <button className="button" onClick={() => setOnboarding(true)}>如何生成报告</button>}</div></section>}
        </>}
        <footer className="bottom-note"><span>CoverView · 0.2.3</span><span>{mode === 'live' ? `统计范围：${backend?.include?.join('，') || '项目源码'}` : '支持 Istanbul JSON · Vitest 原始源码映射'} </span></footer>
      </div>
    </main>
    <input type="file" accept=".json,application/json" ref={importRef} onChange={importReport} hidden aria-label="导入覆盖率 JSON"/>
    <input type="file" multiple webkitdirectory="" ref={directoryRef} onChange={importDirectory} hidden aria-label="选择源码目录"/>
    {toast && <div className="toast" role="status"><Icon name="check" size={16}/>{toast}</div>}
    {onboarding && <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) setOnboarding(false); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="setup-title">
        <button className="modal-close" aria-label="关闭接入说明" onClick={() => setOnboarding(false)}><Icon name="close"/></button>
        <SetupGuide onCopy={copy} onClose={() => setOnboarding(false)}/>
      </section>
    </div>}
  </div>;
}
