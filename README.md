# CoverView

在项目中启动的测试覆盖率看板：运行 Vitest、查看未覆盖行/函数/分支，点击缺口定位源码。

[在线体验与报告查看](https://batype.github.io/coverview/) · [源码与问题反馈](https://github.com/batype/coverview)

当前版本面向代码执行覆盖率。用例与代码的逐条关联、业务需求覆盖度、自动补写测试不包含在本版本内。覆盖率高不代表断言充分或业务逻辑正确。

## 核心能力

- 查看行、函数、语句、分支的全项目汇总，统计按可执行项加权。
- 统计范围核验：应统计、已采集、缺少数据、完全未执行、排除文件和报告范围外文件。
- 完整模块 / 文件表：行、函数、语句、分支的覆盖率、covered / total 与未覆盖数量，支持筛选、排序与源码定位。
- Git 变更覆盖：当前工作区相对基准提交，区分独立行计数、涉及语句与来源未核验的内容。
- 测试执行概况：实际测试文件、通过 / 失败 / 跳过 / 待实现、耗时、失败原因及执行率。
- 文件树、搜索、缺口筛选、逐行源码标记和点击定位。
- 运行 Vitest 并自动刷新；标明失败、取消以及未生成新报告的情况。
- 将完全未被测试加载的源码纳入统计；隐式 else 分支定位到所属条件。
- 在浏览器中导入 Istanbul JSON、匹配本地源码目录，导出未覆盖清单。
- 亮色、深色和跟随系统；报告和源码不上传到外部服务。

## 接入已有项目

要求 Node.js 22.12+。自动运行模式支持 Vitest 4 / 5，并要求 `vitest` 与 `@vitest/coverage-v8` 版本完全一致。Vitest 5 的 Node 要求也适用。

当前以可安装的 [Release tarball](https://github.com/batype/coverview/releases/download/v0.2.1/batype-coverview-0.2.1.tgz) 提供；在完成 npm 正式发布之前，请使用交付的 tgz，避免安装一个尚未公开的包名。

```sh
npm install -D ./batype-coverview-0.2.1.tgz
npx coverview
```

缺少测试框架的项目先安装 Vitest 与同版本的覆盖率包。已有 Vitest 时只需安装相同版本的 `@vitest/coverage-v8`，不必升级整个项目。

打开 CLI 打印的 localhost 地址，点击“运行测试”。CLI 使用项目自己的 Vitest 和配置，不会改写业务源码或测试配置；运行时指定覆盖率 JSON 与测试结果 JSON reporter、V8 provider、include / exclude 范围和报告目录。

启动时，终端会显示报告路径。文件缺失时会提示如何生成报告。通过看板生成后，报告会自动刷新。

### 配置统计范围

```sh
npx coverview init
```

生成的 `coverview.config.json`：

```json
{
  "include": ["src/**/*.{js,ts,jsx,tsx,mjs,cjs,mts,cts,vue,svelte}"],
  "exclude": [],
  "baseRef": "HEAD",
  "report": "coverage/coverage-final.json",
  "port": 4318
}
```

`init` 不覆盖已有文件。默认覆盖 src 下源码；没有 src 的项目使用全项目源码模式，并排除测试、声明、构建、依赖和配置文件。请根据自己的项目调整 include，避免遗漏业务目录或把生成代码纳入分母。`exclude` 追加到内置排除规则；内置排除测试、声明、配置、依赖、构建与 CoverView 自身数据目录。设置较大的 include 后，范围核验会将未采集源码明确列出。

```sh
npx coverview --root ./my-project --port 4318
npx coverview --report coverage/coverage-final.json
npx coverview --base origin/main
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

## 四项分析的统计口径

### 统计范围核验

扫描项目内 JS / TS / JSX / TSX / MJS / CJS / MTS / CTS / Vue / Svelte 源码，按当前 `include` 与 `exclude` 生成应统计清单，与实际报告逐项比对。符号链接不跟随，`node_modules`、`.git`、`dist`、`coverage`、`.coverview` 不扫描。

- **缺少数据**：源码在范围内，但报告没有该文件；无法判断执行情况，不补造 0%。
- **完全未执行**：报告有该文件和可执行项，执行次数全部为零。
- **报告范围外**：报告有文件，但当前配置或源码清单不包含它；不计入当前范围的模块汇总。
- **来源核验**：通过 CoverView 运行时保存报告与源码内容摘要。之后源码变化、报告替换或范围配置变化，会标记过期 / 未核验；外部生成的报告可查看，但不冒充已验证快照。

### 模块 / 文件指标表

每项同时展示百分比、已覆盖 / 总数和未覆盖数量。模块包括全部子目录，按各项的数量加权，不平均文件百分比。缺少数据文件保留空值，模块汇总只代表已采集部分。无可执行项显示“—”；完全未执行文件显示实际 0%。

### 变更代码覆盖

默认 `baseRef: "HEAD"`，比较基准提交与当前工作区，包括暂存、未暂存和未跟踪的范围内源码。可通过配置、`--base origin/main` 或看板修改基准；看板修改仅对当前会话生效。这里是“指定提交 → 工作区”的直接比较，不是自动寻找 merge-base；如需 PR 分叉点，可传入自行确定的提交 SHA。

- 删除行不进入覆盖率分母，重命名按删除 / 新增处理。
- **变更可执行行**仅统计变更中有 Istanbul 独立语句起始行计数的位置。
- **涉及语句**统计源码范围与变更相交的语句，辅助发现跨行表达式中的未覆盖内容；这不等于变更分支覆盖率。
- 无独立计数的行单独列出，可能属于注释、空行或跨行表达式，不推测成已覆盖。
- 缺少报告、源码快照不匹配或报告来源未核验的文件不进入已核验分母，并明确提示不完整。无 Git 仓库或无效基准时显示不可用。

### 测试执行概况

独立读取本次 Vitest 测试 JSON，而非从覆盖率推测测试数量。测试文件按实际结果文件计数，不将 describe 分组算成文件。展示通过、失败、跳过、待实现、每个用例耗时及失败原因。通过率 = 通过 /（通过 + 失败）；执行率 =（通过 + 失败）/ 总用例；无分母显示“—”。执行总耗时从 Vitest 开始到最后一个测试文件结束，不等同于整个 CLI 的构建或覆盖率生成耗时。

失败用例仍可能产生新的覆盖率报告；执行结果与覆盖率分别标注是否关联。最近执行记录保存在项目 `.coverview/`，重启后仍可查看，建议将 `.coverview/` 加入项目 `.gitignore`。它不提供每条用例与代码的归因关系。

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

示例项目刻意只测试部分价格逻辑，不导入运费与退款文件，并包含跳过和待实现用例。示例生成过程创建独立临时 Git 仓库，产生真实变更，用于演示四项分析。`npm run demo:data` 运行真实 Vitest，生成线上示例报告与源码快照，不包含私人项目数据。

`npm run dev` 启动前端开发界面，使用静态示例与本地导入。生产 CLI 使用构建后的 dist，dist 不作为界面源码维护或提交。

## 数据口径与边界

- 行覆盖率按 Istanbul 语句起始行合并，同行多条语句采用最大执行次数；同行仍有未执行语句时保留部分覆盖标记。
- 分支覆盖率按条件路径计数。隐式 else 可能没有独立源码位置，显示所属 if 的位置，并明确提示。
- 完全未执行文件、没有报告、空统计范围和没有某类可执行项是不同状态；没有可执行项时显示“—”，不伪装成 100%。
- 本地源码清单最多 10,000 个文件；来源摘要核验最多 64 MB、单文件 2 MB，超出或不可读文件保持未核验。Git diff 超过 16 MB 或读取超时会显示不可用。
- 单报告上限 32 MB；单源码文件 2 MB；网页目录导入最多 2,000 个文件、20 MB；源码每段最多渲染 400 行，可切换分段或点击缺口跳转。
- 本地源码读取限制在选定项目内，报告中的目录外路径会忽略，符号链接不能用于读取项目外源码。运行测试只接受本地看板发起的带令牌请求。
- 本地工具会执行你项目已有的测试代码。多工作区、多个报告合并、按测试用例归因和 E2E coverage 留待后续版本。

## 验证

包含加权统计、同行多语句、未执行函数/分支、隐式 else、Windows 报告路径、空/非法报告、跨源请求和目录边界等测试；真实 Vitest 集成还检查从未导入的 TS 文件及测试失败后的报告更新，以及实际跳过 / 待实现结果、范围缺失、模块加权、Git 暂存 / 未暂存 / 未跟踪 / 删除变更、跨行语句和过期报告识别。npm tarball 应在独立项目安装后验证 CLI/API。

浏览器与手机端人工交互验证尚未完成，不把构建成功视作已经通过全部浏览器验证。

## License

MIT。React 与 React DOM 的第三方许可随构建产物保留。
