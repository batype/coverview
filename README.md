# CoverView

在项目中启动的测试覆盖率看板：运行 Vitest、查看未覆盖行/函数/分支，点击缺口定位源码。

[在线体验与报告查看](https://batype.github.io/coverview/) · [源码与问题反馈](https://github.com/batype/coverview)

第一版面向代码执行覆盖率。用例与代码的逐条关联、业务需求覆盖度、自动补写测试不包含在本版本内。覆盖率高不代表断言充分或业务逻辑正确。

## 核心能力

- 查看行、函数、语句、分支的全项目汇总，统计按可执行项加权。
- 文件树、搜索、缺口筛选、逐行源码标记和点击定位。
- 运行 Vitest 并自动刷新；标明失败、取消以及未生成新报告的情况。
- 将完全未被测试加载的源码纳入统计；隐式 else 分支定位到所属条件。
- 在浏览器中导入 Istanbul JSON、匹配本地源码目录，导出未覆盖清单。
- 亮色、深色和跟随系统；报告和源码不上传到外部服务。

## 接入已有项目

要求 Node.js 22.12+。自动运行模式支持 Vitest 4 / 5，并要求 `vitest` 与 `@vitest/coverage-v8` 版本完全一致。Vitest 5 的 Node 要求也适用。

当前以可安装的 [Release tarball](https://github.com/batype/coverview/releases/download/v0.1.0/batype-coverview-0.1.0.tgz) 提供；在完成 npm 正式发布之前，请使用交付的 tgz，避免安装一个尚未公开的包名。

```sh
npm install -D ./batype-coverview-0.1.0.tgz
npx coverview
```

缺少测试框架的项目先安装 Vitest 与同版本的覆盖率包。已有 Vitest 时只需安装相同版本的 `@vitest/coverage-v8`，不必升级整个项目。

打开 CLI 打印的 localhost 地址，点击“运行测试”。CLI 使用项目自己的 Vitest 和配置，不会改写业务源码或测试配置；运行时指定 JSON reporter、V8 provider、include 范围和报告目录。

### 配置统计范围

```sh
npx coverview init
```

生成的 `coverview.config.json`：

```json
{
  "include": ["src/**/*.{js,ts,jsx,tsx,vue,svelte}"],
  "report": "coverage/coverage-final.json",
  "port": 4318
}
```

`init` 不覆盖已有文件。默认覆盖 src 下源码；没有 src 的项目使用全项目源码模式，并排除测试、声明、构建、依赖和配置文件。请根据自己的项目调整 include，避免遗漏业务目录或把生成代码纳入分母。

```sh
npx coverview --root ./my-project --port 4318
npx coverview --report coverage/coverage-final.json
npx coverview --help
```

服务仅监听回环地址。按 Ctrl+C 关闭，同时停止当前运行的测试。看板的“停止测试”也可取消当前测试进程。

### 可选：导入 Vitest 配置辅助函数

CLI 可直接运行，辅助函数用于你仍希望通过原测试命令生成可查看报告的场景。

```ts
import { defineConfig } from 'vitest/config';
import { withCoverView } from '@batype/coverview/vitest';

export default defineConfig(withCoverView({
  test: { include: ['tests/**/*.test.ts'] }
}));
```

该函数保留已有配置、include 和 reporter，补充完整 JSON reporter，不会默认开启覆盖率。之后运行 `vitest run --coverage`，再启动 `coverview` 查看。

## 在线报告查看

线上版不运行你电脑上的测试命令。它提供一个来自真实 Vitest 执行的示例项目，也可查看自己的报告：

1. 使用测试框架的 `json` reporter 生成 `coverage-final.json`。
2. 点击“导入报告”；不要使用只含汇总信息的 `json-summary`。
3. 选择对应项目源码目录，在浏览器内存中匹配文件。
4. 点击函数或分支缺口，跳转对应源码行。

导入支持兼容的 Istanbul 文件覆盖率 JSON；自动运行仅适配 Vitest。它不宣称已经接入 Jest、Playwright 或业务场景映射。不同框架和 provider 的报告口径应分别比较。

源码匹配使用相对路径。存在同名歧义时不会随意绑定，请选择完整项目根目录。源码内容仅保留在当前页面内存，刷新后需要重新选择。

## Node API

解析报告的核心不依赖 React 或 Node，可在自己的界面复用：

```js
import { normalizeReport } from '@batype/coverview';
const result = normalizeReport(istanbulJson, { root: '/my/project' });
console.log(result.summary.lines, result.files[0]?.issues);
```

```js
import { startCoverView } from '@batype/coverview/server';
const app = await startCoverView({ root: '/my/project', port: 4318 });
console.log(app.url);
// 不再使用时 await app.close();
```

## 本地开发与示例

前端使用 React + Vite；纯覆盖率核心、本地 Node 服务和 CLI 分离。

```sh
npm ci
npm run check
npm run demo:data
npm run build
npm run demo
```

示例项目刻意只测试部分价格逻辑，不导入运费文件，用于演示真实未覆盖内容。`npm run demo:data` 运行真实 Vitest，生成线上示例报告与源码快照，不包含私人项目数据。

`npm run dev` 启动前端开发界面，使用静态示例与本地导入。生产 CLI 使用构建后的 dist，dist 不作为界面源码维护或提交。

## 数据口径与边界

- 行覆盖率按 Istanbul 语句起始行合并，同行多条语句采用最大执行次数；同行仍有未执行语句时保留部分覆盖标记。
- 分支覆盖率按条件路径计数。隐式 else 可能没有独立源码位置，显示所属 if 的位置，并明确提示。
- 完全未执行文件、没有报告、空统计范围和没有某类可执行项是不同状态；没有可执行项时显示“—”，不伪装成 100%。
- 单报告上限 32 MB；单源码文件 2 MB；网页目录导入最多 2,000 个文件、20 MB；源码每段最多渲染 400 行，可切换分段或点击缺口跳转。
- 本地源码读取限制在选定项目内，报告中的目录外路径会忽略，符号链接不能用于读取项目外源码。运行测试只接受本地看板发起的带令牌请求。
- 本地工具会执行你项目已有的测试代码。多工作区、多个报告合并、按测试用例归因和 E2E coverage 留待后续版本。

## 验证

包含加权统计、同行多语句、未执行函数/分支、隐式 else、Windows 报告路径、空/非法报告、跨源请求和目录边界等测试；真实 Vitest 集成还检查从未导入的 TS 文件及测试失败后的报告更新。npm tarball 应在独立项目安装后验证 CLI/API。

浏览器与手机端人工交互验证尚未完成，不把构建成功视作已经通过全部浏览器验证。

## License

MIT。React 与 React DOM 的第三方许可随构建产物保留。
