import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, extname } from 'node:path';
import { loadConfig, inside } from './config.mjs';
import { readCoverage, readSource } from './report.mjs';
import { makeRunner } from './runner.mjs';
const dist = fileURLToPath(new URL('../../dist/', import.meta.url));
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };
export async function startCoverView(options = {}) {
  const config = await loadConfig(options), runner = makeRunner(config);
  const token = randomBytes(24).toString('hex');
  let cached, cachedStamp = '', reportError = '';
  async function coverage() {
    const s = await stat(config.report).catch(() => null);
    const stamp = s ? `${s.mtimeMs}:${s.size}` : 'missing';
    if (!cached || stamp !== cachedStamp) {
      try { cached = await readCoverage(config); reportError = ''; }
      catch (error) { cached = { status: 'invalid', report: null, sources: new Map(), signature: stamp }; reportError = error.message; }
      cachedStamp = stamp;
    }
    return cached;
  }
  const json = (res, code, value) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(value)); };
  const server = createServer(async (req, res) => {
    try {
      const port = server.address().port;
      const allowed = [`127.0.0.1:${port}`, `localhost:${port}`];
      if (!allowed.includes(req.headers.host)) return json(res, 403, { error: '无效的本地主机。' });
      if (req.headers.origin && !allowed.map(host => `http://${host}`).includes(req.headers.origin)) return json(res, 403, { error: '仅允许本地看板访问。' });
      const url = new URL(req.url, `http://127.0.0.1:${port}`);
      if (req.method === 'POST') {
        if (req.headers['x-coverview-token'] !== token || !req.headers['content-type']?.startsWith('application/json')) return json(res, 403, { error: '本地运行令牌无效，请刷新页面。' });
        if (url.pathname === '/api/run') { runner.start(); return json(res, 202, { ok: true }); }
        if (url.pathname === '/api/stop') { runner.stop(); return json(res, 202, { ok: true }); }
        return json(res, 404, { error: '未找到接口。' });
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: '不支持的请求方法。' });
      if (url.pathname === '/api/state') {
        const data = await coverage();
        return json(res, 200, { mode: 'local', project: config.name, include: config.include, token, runner: runner.runner, run: runner.run, report: { status: data.status, signature: data.signature, generatedAt: data.generatedAt, ignored: data.ignored, error: reportError } });
      }
      if (url.pathname === '/api/report') { const data = await coverage(); return json(res, 200, { report: data.report, error: reportError }); }
      if (url.pathname === '/api/source') { const data = await coverage(); return json(res, 200, { source: await readSource(config, data.sources, url.searchParams.get('id')) }); }
      if (url.pathname.startsWith('/api/')) return json(res, 404, { error: '未找到接口。' });
      const decoded = decodeURIComponent(url.pathname);
      const file = resolve(dist, '.' + (decoded === '/' ? '/index.html' : decoded));
      if (!inside(dist, file)) return json(res, 403, { error: '路径不可访问。' });
      const body = await readFile(file).catch(() => null);
      if (!body) return json(res, 404, { error: '页面资源不存在，请先执行 npm run build。' });
      res.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'" });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch (error) { json(res, error.statusCode ?? 500, { error: error.message }); }
  });
  await new Promise((resolveReady, reject) => { server.once('error', reject); server.listen(config.port, '127.0.0.1', resolveReady); });
  const url = `http://127.0.0.1:${server.address().port}`;
  return { url, config, close: async () => { runner.stop(); server.closeAllConnections(); await new Promise(resolveClosed => server.close(resolveClosed)); } };
}
