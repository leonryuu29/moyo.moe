# 2026-12-08 moyo 管理台（studio 升级）：结果归档

方案与验收标准见 `2026-12-08-studio-admin-plan.md`。档位 L2。分工：Claude 设计、实现与验收；哈吉米宝宝负责方案评审（3 条建议全部采纳）和独立复验（PASS，4 条打磨项已全部修正）。

## 改了什么
- `scripts/studio.mjs`：从只改 `content.json` 的编辑器，升级成「moyo 管理台」。导出 `createStudio({ root })`，供测试在临时目录上跑。
  - 接口：
    - `/api/entries/{logs,works}`：列表，按 slug 增改删，支持改名；
    - `/api/lists/{updates,links}`：最近更新和链接的读写；
    - `/api/stale`：英文待更新清单的读写；
    - `/api/publish{,/preview,/status}`：发布、发布预览和进度。
  - 删除的文章挪进 `.studio-trash/`（已加入 gitignore）。
  - 写文件用「临时文件 + 改名」，避免写一半。
  - 发布分 4 步：`git pull --ff-only` → `npm run build && npm run verify` → `git add/commit -- 内容路径` → `git push`。
    - 只在 master 上执行；任何一步失败就停下，并保留日志尾部。
    - 提交说明由主人填写，不加署名。
- `scripts/studio-lib.mjs`（新）：纯函数，包括
  - frontmatter 读写（`yaml` 2.9.1，固定版本）；
  - 日志、作品、更新、链接的校验，错误提示用中文；
  - `isSlug`；
  - `staleDiff`（数组项按 id/name 定位，调整顺序不会把标记挂到别的条目上）；
  - `missingChars`。
- `scripts/studio.html`：重写成 6 个板块：日志、作品、最近更新、链接、文案、发布。
- `src/data/i18n-stale.json`（新）：初始 8 条，来自 21c84a0 → HEAD 之间主人只改了中文的字段（4 条推し一句话、名片签名、学历、语言水平、2025 奖学金）。
- `src/content/logs/on-the-rocks.md`（新，**草稿**）：第十一轮开发日志，等主人在管理台里看过、勾掉草稿后再发布。
- `package.json`：新增 `test:studio`，并加进 `npm run check` 的第一步。

## 关键取舍
- **字体按需重跑**（采纳哈吉米宝宝的建议，修订了验收第 4 条）：保存时只有出现 `font-charset.txt` 里没有的字才调用 `subset-fonts.py`，平时保存秒完成。发布时 `prebuild` 里的 `check-fonts` 会兜底。
- **改英文自动消标，同时提供「英文无需改」按钮**：只修错字、标点时不必为了消标去改英文。
- **序列化保持原样**：没改动的文章保存后和原文件逐字节一致（有测试覆盖），不会产生无意义的 diff。
- 写操作保持原来的三道防线：Host 必须是 `127.0.0.1:端口`、带 `x-studio: 1` 头、Origin 同源。没有 Origin 的请求（非浏览器）仍需前两项；浏览器带自定义头时会先发预检请求，而预检本身会被拒绝。

## 证据
- 基线（5d6925e + yaml）：`npm run check` 全绿。
- 测试先行：先写 `scripts/studio.test.mjs`，跑出红（`createStudio` 不存在），再补实现到绿。最终 16 项全部通过：
  - 往返序列化、逐字节一致、校验、日期不准顺延；
  - slug、待更新比对；
  - 接口层：增改删和回收站、改名、409/422/400、列表、文案标记、403 三种情况、发布预览只含内容路径。
- `npm run check`：test:studio 16/16 → build（日志 2 篇，草稿正确隐藏）→ verify 通过 → 浏览器冒烟通过。
- 浏览器走查 `art-drafts/studio/ui-check.mjs` 11/11 通过，截图在 `art-drafts/studio/shots/`。走查发现并修掉 1 个真 bug：给 textarea 设 `type` 会抛错，导致编辑器打不开。
- 哈吉米宝宝独立复验：PASS（`art-drafts/studio/verify.md`）。已修的打磨项：
  - 日志里 3 处事实措辞（雨痕是静态的、入场要先开声音并点杯子、一期是藏着而不是不加载）；
  - 保存栏移到正文上方，1280×800 一屏可见；
  - 纯中文标题的 slug 默认用日期，不再带结尾的短横线；
  - 日期校验拒绝 2026-02-31 这类会顺延的日期。

## 遗留
- 英文待更新的 8 条需要主人在管理台「文案 → 只看英文待更新」里补英文，或点「英文无需改」。
- `on-the-rocks` 日志仍是草稿，主人审阅后在管理台勾掉「草稿」→ 保存 → 发布。
