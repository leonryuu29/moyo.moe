# 项目规范与协作开发手册（`moyo.moe`）

本手册面向所有协作者（**人类开发者与 AI 编程代理共用同一套规范**），旨在确保 `moyo.moe`（星夜水彩绘本主站）与 `admin.moyo.moe`（站长后台）保持轻量化、无障碍、严密纵深防御以及清晰可追溯的研发流程。

---

## 一、仓库架构与模块边界

| 路径 | 对应标签 | 职责与边界 |
| :--- | :--- | :--- |
| `src/`、`public/` | `area: site` | **主站（`moyo.moe`，Astro 纯静态 + Cloudflare Pages）**：白昼/星夜水彩绘本主题、`on the rocks` 心情（`src/scripts/rocks-extra.ts` 独立懒加载）、能力星图、立绘舞台、合成音效（`src/scripts/sound.ts`）、安全响应头（`public/_headers`）与自托管子集字体（`public/fonts/`）。 |
| `src/content/`、`src/data/` | `area: content` | **站点内容与双语数据**：作品（`works/*.md`）、日志（`logs/*.md`，仅中文）、链接（`links.json`）、最近更新（`updates.json`）、站点文案（`content.json`、`site.ts`）与英文待更新清单（`i18n-stale.json`）。 |
| `scripts/studio*`、`studio.cmd` | `area: studio` | **本地管理台（`npm run studio`）**：仅绑定 `127.0.0.1` 的本地内容编辑与一键发布工具，含纯函数库 `studio-lib.mjs` 与单测 `studio.test.mjs`。 |
| `admin/` | `area: admin` | **站长后台（`admin.moyo.moe`，Cloudflare Pages + Functions）**：零依赖前端（`admin/public/`）、Cloudflare Access 鉴权中间件（`functions/_middleware.js`）、统计与状态接口（`functions/api/`）及测试（`admin/test/functions.test.mjs`）。 |
| `scripts/`、`docs/`、`.github/` | `area: infra` | **工程校验、决策归档与自动化工作流**：`check-content.mjs`、`check-fonts.mjs`、`build-extra.mjs`、`verify-dist.mjs`、`smoke-browser.mjs`、`health-check.mjs`、`subset-fonts.py`、设计/部署/决策文档与 GitHub Actions。 |

---

## 二、本地开发环境与常用命令

- **Node.js**：`>= 22.23.4`（仓库根目录 `.node-version` 锁定 `22`）
- **包管理器**：`npm`（严格使用 `package-lock.json`，CI 安装用 `npm ci`）
- **常用命令**：
  - `npm ci`：按锁文件安装依赖。
  - `npm run dev`：启动本地 Astro 开发服务器（Agent 后台启动请用 `astro dev --background`，见 [AGENTS.md](../AGENTS.md)）。
  - `npm run studio`：启动本地内容管理台（仅监听 `127.0.0.1`）。
  - `npm run build`：自动执行 `prebuild`（`check-content.mjs` + `check-fonts.mjs` + `build-extra.mjs`）并运行 `astro build` 生成静态产物到 `dist/`。
  - `npm run verify`：运行 `scripts/verify-dist.mjs` 产物全量验收（详情/归档完整性、死链、canonical、CSP 哈希、CSS GPU 护栏、双语 `hreflang`、WCAG AA 对比度、SEO/JSON-LD、字体与 JS 预算）。
  - `npm run test:studio`：运行本地管理台单测（`node --test scripts/studio.test.mjs`）。
  - `node --test admin/test/functions.test.mjs`：运行站长后台鉴权与统计接口单测。
  - `npm run test:e2e`：运行本地浏览器冒烟测试（`scripts/smoke-browser.mjs`，需本机 Edge，适合前端改动后本地核查）。
  - `npm run fonts:check`：单独检查 `src/` 字符是否全部覆盖在子集字体内；若报缺字，执行 `python scripts/subset-fonts.py <字体源目录>` 并提交更新后的 `public/fonts/*.woff2` 与 `scripts/font-charset.txt`。

---

## 三、项目红线（不可违反）

> [!CAUTION]
> **任何 PR 触犯以下任意一条红线，直接驳回合并：**

### 1. 架构、视觉与性能红线（详见 [docs/DESIGN.md](../docs/DESIGN.md)）
- **纯静态零重型框架**：主站保持 Astro 纯静态输出，**严禁引入 React / WebGL / Tailwind**，不使用外链图片与第三方脚本，字体必须自托管。
- **对比度与色板**：白昼、星夜、`on the rocks` 三套语义色板的正文/次要文字/链接对比度必须满足 **WCAG AA ≥ 4.5:1**（由 `verify-dist.mjs` 自动校验）。
- **GPU 与动画约束**：**禁止**在 CSS 中使用 `filter: blur()` 与 `mix-blend-mode`；常驻循环动画（`infinite`）只允许操作 `opacity` / `translate`，不得动 `scale` / `rotate` / `filter` / `box-shadow`；全部动效必须兼容 `prefers-reduced-motion: reduce`。
- **资源与体积预算**：
  - 圆体只保留 `moyo-round-700.woff2`（`font-weight: 700 900`），字体总量 **≤ 460 KB**。
  - `on the rocks` 二期脚本 `rocks-extra.js` 保持独立构建与懒加载（**≤ 2.5 KB**，不得有 `import`，不得出现在页面 HTML 静态引用中）；首页 JS 增量控制在预算内。
  - 严禁在 `dist/` 中放入音视频文件（声音仅由 `src/scripts/sound.ts` 实时合成），页面禁止 `<iframe|<audio|<video>` 嵌入；`on the rocks` 致敬只保留 niconico 外链，不使用原曲音频、歌词、PV 画面或角色形象。

### 2. 安全与隐私红线（详见 [docs/DEPLOY.md](../docs/DEPLOY.md) 与 [admin/README.md](../admin/README.md)）
- **零密钥入库**：严禁在代码、配置、文档、Commit、Issue 或 PR diff 中写入任何 API Token、密钥、密码或真实个人隐私信息。
- **CSP 与安全响应头**：`astro.config.mjs` 的 SHA-256 CSP 策略与 `public/_headers` 安全头（`frame-ancestors 'none'`、`CORP: same-origin`、`*.pages.dev` `X-Robots-Tag: noindex` 等）不得削弱；`theme-init.js` 是唯一内联脚本，由构建脚本自动计算哈希。
- **防抓取隐私保护**：构建后的 HTML 中**不得**直接出现完整邮箱地址（邮箱仅在前端交互时拼接）。
- **管理面纵深防御**：
  - `admin/` 必须保持双重防护：Cloudflare Zero Trust Access + `functions/_middleware.js` 强制验签，缺任何环境变量配置时一律返回 `403`；统计只读 Token 仅存放在 Cloudflare Pages 加密 Secret 中，绝不进仓库、不回传浏览器。
  - 本地管理台 `scripts/studio.mjs` 必须保持 `127.0.0.1` 监听及写操作三道校验（Host、同源 Origin、`x-studio: 1` 头）。

### 3. 内容、字体与双语红线
- 改动文案或新增页面后，必须保证 `npm run fonts:check` 通过，缺字须重跑 `scripts/subset-fonts.py`。
- `/`、`/works/`、`/about/` 保持中英成对并互指 `hreflang`；日志 `/logs/` 仅保留中文，不得声明 `hreflang="en"` 或生成 `/en/logs/` 链接。
- 含 `draft: true` 的 Markdown 草稿不得出现在公开构建产物中。

---

## 四、协作流程：Issue、分支、Commit 与 PR 规范

人类与 AI 代理均按以下流程协作：

### 1. Issue 先行
- 任何新功能、缺陷修复、重构或规范变更，先使用 Issue 表单（`feature_request.yml` / `bug_report.yml`）或 `gh issue create` 建单。
- Issue 正文需写清三段：**背景**、**目标与验收标准**、**范围**。
- 标签体系：
  - 类型：`type: feature` | `type: fix` | `type: polish` | `type: security` | `type: docs`
  - 模块：`area: site` | `area: content` | `area: studio` | `area: admin` | `area: infra`
  - 优先级：`priority: high` | `priority: medium`
  - 状态：`status: planned` | `status: in-progress` | `status: on-hold`

### 2. 一个 Issue → 一个分支 → 一个 PR
- **分支命名**：从默认分支 `master` 拉出，命名为 `feat/<desc>`、`fix/<desc>`、`docs/<desc>`、`chore/<desc>`、`security/<desc>`。
- **Commit 格式**：`<type>(<scope>): <简洁描述>`，例如 `feat(site): 新增首页星签动画`、`chore(.github): 建立 Issue/PR 模板与 CI 门禁`。
- **范围收敛**：一个 PR 只解决一个 Issue；过程中顺手发现的无关问题请另开 Issue，不要混入当前 PR。

### 3. PR 描述与验收门禁
- PR 描述必须遵循 [.github/pull_request_template.md](./pull_request_template.md)，开头三行固定写明：
  ```markdown
  Owner: <实际执行者>
  Reviewer: <验收者，默认 全知全能之神Claude>
  Closes #<Issue号>
  ```
- 开 PR 的协作者负责跟踪 CI（[.github/workflows/ci.yml](./workflows/ci.yml)）与 Review 意见，直至所有检查全绿、达到可合并状态。
- **合并方式**：CI 全绿且 Reviewer 验收通过后，由项目主人决定并使用 **Squash and merge** 合并进 `master`，合并后删除源分支。
