import React, { useEffect, useState } from 'react';
import { vitestConfig, jestConfig, e2eViteConfig, playwrightFixture, cypressConfig, cypressNyc, nodeConfig } from './docs-examples.mjs';

const npm = 'https://www.npmjs.com/package/@batype/coverview';
const repository = 'https://github.com/batype/coverview';
const navigation = [
  ['start', '快速开始'], ['frameworks', '选择测试框架'], ['vitest', 'Vitest'], ['jest', 'Jest'],
  ['e2e', '浏览器覆盖率准备'], ['playwright', 'Playwright'], ['cypress', 'Cypress'], ['node', 'Mocha / Node.js'],
  ['config', '项目配置与 Sonar'], ['troubleshooting', '常见问题'],
];
const frameworks = [
  ['vitest', 'Vitest 4 / 5', 'V8 覆盖率插件', '看板运行或读取报告', 'coverage/vitest/coverage-final.json'],
  ['jest', 'Jest', '内置覆盖率', '读取报告', 'coverage/jest/coverage-final.json'],
  ['playwright', 'Playwright', 'Istanbul 插桩和自定义 fixture', '读取报告', 'coverage/playwright/coverage-final.json'],
  ['cypress', 'Cypress', 'Istanbul 插桩和官方采集插件', '读取报告', 'coverage/cypress/coverage-final.json'],
  ['node', 'Mocha / Node.js', 'c8', '读取报告', 'coverage/node/coverage-final.json'],
];

function Snippet({ label, children }) {
  const [copied, setCopied] = useState('');
  async function copy() {
    try { await navigator.clipboard.writeText(children); setCopied('已复制'); }
    catch { setCopied('请手动复制'); }
  }
  return (
    <div className="docs-snippet">
      <div className="docs-snippet-head">
        <span>{label}</span>
        <button type="button" aria-label={`复制 ${label}`} onClick={copy}>{copied || '复制'}</button>
      </div>
      <pre tabIndex={0}><code>{children}</code></pre>
      <span className="docs-sr-only" role="status">{copied}</span>
    </div>
  );
}

export default function DocsPage() {
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    function updateTheme() {
      let theme;
      try { theme = localStorage.getItem('coverview-theme'); } catch {}
      document.documentElement.dataset.theme = theme === 'dark' || (theme !== 'light' && media.matches) ? 'dark' : 'light';
    }
    updateTheme();
    media.addEventListener('change', updateTheme);
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
    return () => media.removeEventListener('change', updateTheme);
  }, []);

  return (
    <div className="docs-page">
      <a className="docs-skip" href="#start">跳到文档正文</a>
      <header className="docs-header">
        <div className="docs-header-inner">
          <a className="docs-brand" href="../">CoverView</a>
          <nav aria-label="产品导航"><a href={npm}>npmjs</a><a className="button" href="../">返回看板</a></nav>
        </div>
      </header>
      <div className="docs-layout">
        <aside className="docs-sidebar">
          <nav aria-label="文档目录">
            <h2>接入文档</h2>
            {navigation.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
          </nav>
        </aside>
        <main className="docs-main" id="start" tabIndex={-1}>
          <h1>CoverView 接入文档</h1>
          <p className="docs-intro">配置测试覆盖率，让报告里的未覆盖行、函数和分支对应到你的源码。</p>
          <p>在实际运行测试的项目或子项目目录安装。CoverView CLI 需要 Node.js 22.12 或更新版本。</p>
          <Snippet label="安装与启动">{'npm install -D @batype/coverview\nnpx coverview'}</Snippet>
          <p>打开终端打印的地址。已配置 Vitest 4 / 5 和同版本覆盖率插件时，可以点击「运行测试」。其他框架先用自己的测试命令生成报告，再用 <code>--report</code> 指定文件。手上已有完整 JSON 时，也可在看板点击「导入报告」。</p>

          <section id="frameworks">
            <h2>选择测试框架</h2>
            <div className="docs-table-wrap" tabIndex={0}>
              <table>
                <thead><tr><th scope="col">测试框架</th><th scope="col">覆盖率来源</th><th scope="col">CoverView 接入</th><th scope="col">本文示例输出</th></tr></thead>
                <tbody>{frameworks.map(([id, name, collection, integration, output]) => <tr key={id}><th scope="row"><a href={`#${id}`}>{name}</a></th><td>{collection}</td><td>{integration}</td><td><code>{output}</code></td></tr>)}</tbody>
              </table>
            </div>
            <p>统一输入为包含语句、函数和分支位置的 Istanbul JSON，常见文件名是 <code>coverage-final.json</code>。<code>coverage-summary.json</code>、<code>lcov.info</code> 和用例执行 JSON 各有独立用途。</p>
          </section>

          <section id="vitest">
            <h2>Vitest</h2>
            <h3>从看板运行</h3>
            <p>运行 <code>npm ls vitest @vitest/coverage-v8</code> 核对已安装版本。比如项目使用 Vitest <code>4.1.12</code>，安装 <code>npm install -D @vitest/coverage-v8@4.1.12</code>。随后执行 <code>npx coverview</code> 并点击「运行测试」。默认报告路径是 <code>coverage/coverage-final.json</code>。</p>
            <h3>沿用现有 Vitest 脚本</h3>
            <p>把下列 <code>test.coverage</code> 字段合并到现有配置。使用 <code>withCoverView</code> 可以自动补充 JSON reporter，也可以直接配置 <code>reporter</code>。</p>
            <Snippet label="vitest.config.ts">{vitestConfig}</Snippet>
            <Snippet label="生成并查看 Vitest 报告">{'npx vitest run --coverage\nnpx coverview --report coverage/vitest/coverage-final.json'}</Snippet>
            <p><a href="https://vitest.dev/config/coverage.html">Vitest 覆盖率配置</a></p>
          </section>

          <section id="jest">
            <h2>Jest</h2>
            <p>应先让项目原有的 Jest 测试能运行。把以下字段合并到配置，保留 TypeScript、JSX 或路径别名所需的转换器。<code>collectCoverageFrom</code> 用于覆盖范围，<code>json</code> reporter 生成逐文件报告。</p>
            <Snippet label="jest.config.cjs">{jestConfig}</Snippet>
            <Snippet label="生成并查看 Jest 报告">{'npx jest --coverage\nnpx coverview --report coverage/jest/coverage-final.json'}</Snippet>
            <p><a href="https://jestjs.io/docs/configuration#coveragereporters-arraystring--string-options">Jest 覆盖率配置</a></p>
          </section>

          <section id="e2e">
            <h2>浏览器覆盖率准备</h2>
            <p>下面的 Playwright 和 Cypress 示例共用一套 Vite 应用插桩。让测试访问启用了 Istanbul 的本地应用，浏览器才会生成 <code>window.__coverage__</code>。其他构建工具可用其 Istanbul 插桩方式，并继续使用后续收集步骤。</p>
            <Snippet label="安装 Vite 插桩插件">{'npm install -D vite-plugin-istanbul'}</Snippet>
            <p>把条件配置合并到现有 Vite 配置，保留 React、Vue 等已有插件和配置。选择适配项目 Vite 版本的插件。</p>
            <Snippet label="vite.config.ts">{e2eViteConfig}</Snippet>
            <p>在单独的终端启动测试用应用，另开终端执行对应的 E2E 命令。</p>
            <Snippet label="启动插桩后的 Vite 应用">{'npx vite --mode coverage --host 127.0.0.1 --port 4173 --strictPort'}</Snippet>
            <p><a href="https://github.com/iFaxity/vite-plugin-istanbul">Vite Istanbul 插桩配置</a></p>
          </section>

          <section id="playwright">
            <h2>Playwright</h2>
            <p>将现有配置中的 <code>use.baseURL</code> 指向 <code>http://127.0.0.1:4173</code>。如果配置了 <code>webServer</code>，请让它启动上面的插桩应用，或使用已启动的服务。</p>
            <Snippet label="安装报告工具">{'npm install -D nyc'}</Snippet>
            <p>把下面的文件放到测试目录。参与覆盖率统计的用例从这个 fixture 导入 <code>test</code> 和 <code>expect</code>，例如 <code>import {'{ test, expect }'} from './coverage-fixture'</code>。</p>
            <Snippet label="tests/coverage-fixture.ts">{playwrightFixture}</Snippet>
            <p>如果是多页面或有整页跳转的用例，需要在页面关闭或刷新前收集需要保留的计数。下面的 fixture 读取每个用例结束时主页面的覆盖数据，适用于单页流程。运行前清理该收集目录，避免合并上一次结果。</p>
            <Snippet label="运行 Playwright 并合并覆盖率">{'node -e "require(\'node:fs\').rmSync(\'.nyc_output/playwright\', { recursive: true, force: true })"\nnpx playwright test\nnpx nyc report --temp-dir .nyc_output/playwright --report-dir coverage/playwright --reporter=json\nnpx coverview --report coverage/playwright/coverage-final.json'}</Snippet>
            <p><a href="https://playwright.dev/docs/test-fixtures#automatic-fixtures">Playwright 自动 fixtures</a></p>
          </section>

          <section id="cypress">
            <h2>Cypress</h2>
            <Snippet label="安装 Cypress 覆盖率插件">{'npm install -D @cypress/code-coverage nyc'}</Snippet>
            <p>将下面的导入加入 <code>cypress/support/e2e.ts</code>（或项目实际的 E2E support 文件）。组件测试请在组件测试的 support 文件与事件配置中分别接入。</p>
            <Snippet label="cypress/support/e2e.ts">{"import '@cypress/code-coverage/support';"}</Snippet>
            <p>在已有 <code>setupNodeEvents</code> 内注册任务，同时保留其他事件和返回的配置。</p>
            <Snippet label="cypress.config.ts">{cypressConfig}</Snippet>
            <p>在现有 <code>package.json</code> 中合并 <code>nyc</code> 字段，明确要求完整 JSON。</p>
            <Snippet label="package.json 的 nyc 配置">{cypressNyc}</Snippet>
            <Snippet label="生成并查看 Cypress 报告">{'npx cypress run\nnpx coverview --report coverage/cypress/coverage-final.json'}</Snippet>
            <p><a href="https://docs.cypress.io/app/tooling/code-coverage">Cypress 覆盖率文档</a> · <a href="https://github.com/cypress-io/code-coverage#custom-reporters">Cypress 自定义报告配置</a></p>
          </section>

          <section id="node">
            <h2>Mocha / Node.js 测试</h2>
            <p>对在 Node.js 中执行的测试，可使用 c8 生成 Istanbul JSON。示例涵盖 <code>src</code> 下的 JavaScript，<code>all</code> 会纳入未被加载的匹配文件。</p>
            <Snippet label="安装 c8">{'npm install -D c8'}</Snippet>
            <Snippet label=".c8rc.json">{nodeConfig}</Snippet>
            <Snippet label="Node.js 内置测试运行器">{'npx c8 node --test\nnpx coverview --report coverage/node/coverage-final.json'}</Snippet>
            <p>Mocha 项目使用 <code>npx c8 mocha</code>，并沿用项目已有的 Mocha 参数。<a href="https://github.com/bcoe/c8#cli-options--configuration">c8 配置文档</a></p>
          </section>

          <section id="config">
            <h2>项目配置与 Sonar</h2>
            <p><code>npx coverview init</code> 会创建 <code>coverview.config.json</code>。可按项目保留配置文件中的相关字段，或用 CLI 临时覆盖报告路径与项目根目录。</p>
            <Snippet label="coverview.config.json">{'{\n  "include": ["src/**/*.{js,jsx,ts,tsx}"],\n  "exclude": ["src/generated/**"],\n  "report": "coverage/vitest/coverage-final.json",\n  "baseRef": "HEAD",\n  "port": 4318\n}'}</Snippet>
            <p><code>include</code> 和 <code>exclude</code> 按项目根目录匹配。<code>report</code> 指向项目内的 JSON 文件。多个子包可以各自启动看板，例如 <code>npx coverview --root packages/web --report coverage/coverage-final.json</code>。</p>
            <p>项目根目录里有 <code>sonar-project.properties</code> 时，可继承 <code>sonar.sources</code>、<code>sonar.exclusions</code> 和 <code>sonar.coverage.exclusions</code>。明确设置的 CoverView 字段优先。LCOV 路径能确定唯一目录时，CoverView 会在同目录寻找完整 JSON。<a href={`${repository}#复用-sonar-配置`}>Sonar 配置示例</a></p>
          </section>

          <section id="troubleshooting">
            <h2>常见问题</h2>
            <dl className="docs-faq">
              <dt>测试通过，为什么仍在等待报告？</dt>
              <dd>测试命令需要打开覆盖率采集并启用 <code>json</code> reporter。核对生成文件与启动时打印的路径，用 <code>--report</code> 指定实际文件。</dd>
              <dt>「运行测试」按钮为什么不可用？</dt>
              <dd>在 CLI 打印的本地地址访问看板，并核对 Vitest 4 / 5 与对应版本的 <code>@vitest/coverage-v8</code>。Jest、Playwright、Cypress 和 Mocha 按本文命令生成报告后查看。</dd>
              <dt>为什么浏览器 E2E 报告里没有文件？</dt>
              <dd>先确认测试访问的是插桩后的应用，并在浏览器控制台查看 <code>window.__coverage__</code>。再核对 Playwright 是否使用了收集 fixture 或 Cypress 是否注册了插件。</dd>
              <dt>报告里有覆盖率，为什么点击后找不到源码？</dt>
              <dd>检查启动目录、报告中的源码路径和 source map。导入 CI 报告时，选择同一版本的源码目录，避免把统计位置映射到其他提交。</dd>
              <dt>为什么测试执行概况或变更覆盖没有结果？</dt>
              <dd>导入的覆盖率 JSON 包含代码命中数据。需要用例执行概况或已核验的 Git 变更覆盖时，在本地看板发起一次 Vitest 运行。</dd>
            </dl>
          </section>
          <footer className="docs-footer"><a href="../">返回看板</a><a href={`${repository}/issues`}>反馈文档问题</a></footer>
        </main>
      </div>
    </div>
  );
}
