import React from 'react';

const release = 'https://github.com/batype/coverview/releases/download/v0.2.3/batype-coverview-0.2.3.tgz';
const manualCoverage = 'npx vitest run --coverage.enabled --coverage.reporter=json --coverage.reportsDirectory=coverage';

function Command({ children, label, onCopy }) {
  return (
    <div className="setup-code">
      <code>{children}</code>
      <button aria-label={label} onClick={() => onCopy(children)}>复制</button>
    </div>
  );
}

export function SetupGuide({ onCopy, onClose }) {
  return (
    <div className="setup-guide">
      <h2 id="setup-title">CoverView 接入说明</h2>
      <p>首次接入可以在本地看板运行测试。已有覆盖率 JSON 时，可以直接读取或导入。</p>

      <section>
        <h3>在本地看板运行测试</h3>
        <ol>
          <li>进入实际运行测试的项目或子项目目录，使用 Node.js 22.12+ 和 Vitest 4 / 5。覆盖率插件 <code>@vitest/coverage-v8</code> 要与 Vitest 完全同版本。</li>
          <li><a href={release}>下载 v0.2.3 安装包</a>，放到项目目录后安装并启动。</li>
        </ol>
        <Command label="复制安装和启动命令" onCopy={onCopy}>{'npm install -D ./batype-coverview-0.2.3.tgz\nnpx coverview'}</Command>
        <p>打开终端打印的本地地址，点击「运行测试」。首次没有报告时，终端会提示如何生成。默认文件是 <code>coverage/coverage-final.json</code>，生成后看板自动刷新。</p>
      </section>

      <section>
        <h3>用现有命令生成报告</h3>
        <p>如果平时直接运行 Vitest，可以用下面的命令开启覆盖率并输出完整 JSON。</p>
        <Command label="复制生成报告命令" onCopy={onCopy}>{manualCoverage}</Command>
        <p>有报告后，用 <code>--report</code> 指向实际文件。路径相对项目根目录。</p>
        <Command label="复制读取报告命令" onCopy={onCopy}>npx coverview --report coverage/coverage-final.json</Command>
      </section>

      <section>
        <h3>只查看已有报告</h3>
        <p>点击「导入报告」，选择完整的 Istanbul 覆盖率 JSON，例如 <code>coverage-final.json</code>，然后选择同版本的源码目录定位缺口。报告和源码在浏览器内处理。</p>
      </section>

      <section>
        <h3>一直显示「等待覆盖率报告」</h3>
        <dl>
          <dt>普通测试跑完，报告没生成</dt>
          <dd>点看板的「运行测试」，或用上面的命令开启覆盖率并选择 <code>json</code> 输出。</dd>
          <dt>「运行测试」按钮不可用</dt>
          <dd>用终端打印的本地地址打开看板，检查顶部提示。可运行 <code>npm ls vitest @vitest/coverage-v8</code> 核对版本。</dd>
          <dt>测试结束后仍在等</dt>
          <dd>先点「查看日志」检查测试或采集错误。已有报告时，核对终端打印的文件路径，用 <code>--report</code> 对齐实际输出位置。</dd>
          <dt>报告有了，但源码或执行概况缺失</dt>
          <dd>在「统计范围核验」检查源码范围。要记录用例结果并核验当前源码，从本地看板运行一次测试。</dd>
        </dl>
      </section>

      <section>
        <h3>已有 SonarQube 配置</h3>
        <p>项目根目录有 <code>sonar-project.properties</code> 时，CoverView 会读取 <code>sonar.sources</code>、<code>sonar.exclusions</code> 和 <code>sonar.coverage.exclusions</code>，并根据 LCOV 路径查找同目录的 <code>coverage-final.json</code>。</p>
        <p>CoverView 的显式配置优先。LCOV 可继续供 SonarQube 使用，请同时输出完整的 JSON 供看板定位源码缺口。</p>
        <a href="https://github.com/batype/coverview#复用-sonar-配置">配置优先级和完整示例</a>
      </section>

      <section>
        <h3>配置源码范围和报告路径</h3>
        <p>运行 <code>npx coverview init</code> 创建 <code>coverview.config.json</code>。用 <code>include</code> 和 <code>exclude</code> 设置源码范围，用 <code>report</code> 指定报告文件。调整后重启 CLI，再运行测试。</p>
        <p>覆盖率目录请单独存放报告，Vitest 默认会在采集前清理该目录。</p>
      </section>

      <div className="setup-guide-actions">
        <a href="https://github.com/batype/coverview#接入已有项目">完整接入与配置文档</a>
        <button className="button primary" onClick={onClose}>返回看板</button>
      </div>
    </div>
  );
}
