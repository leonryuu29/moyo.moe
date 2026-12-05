# 阶段 A：详情页 + 归档页（2026-12-05）

档位：L2（新功能）。基线 commit `10fb972`。

## 改了什么

- **详情页** `/works/[slug]/`、`/logs/[slug]/`：共用 `EntryPage` 组件的「绘本内页」版式——页眉（分区 · No.xx）、竖排日期印章、水彩墨线收尾、书签式上一页/下一页（按日期排序，上一页 = 更早）。
- **归档页** `/works/`（明信片墙，按序号轻微歪斜）、`/logs/`（按月分组，吸顶月份圆章）。
- **站点外壳** 抽成 `SiteLayout` + `SiteHeader`（品牌、作品/日志导航、昼夜印章），首页改用它；首页卡片条目可点进详情，并加「全部作品 / 全部日志」入口。
- **链接** 加上 GitHub（`https://github.com/leonryuu29`，新标签页 + `rel=noopener`）。
- 内容集合：works 增加 `summary`、`tags`；logs 增加 `summary`。四篇内容补全正文。
- 字体子集重新生成（639 字，约 138/116/116 KB）。

## 关键取舍

- 纯静态 `getStaticPaths`，不引入客户端路由或框架组件；草稿（`draft: true`）不生成页面。
- 编号按日期从旧到新递增（No.01 最早），新增内容不会改动已有编号的相对顺序。
- 验收写成构建后脚本 `scripts/verify-dist.mjs`（只用 Node 内置模块），直接检查 `dist/` 产物，CI 发布前跑 `npm run verify`，挂了就不发布。

## 证据

| 验收项 | 结果 |
|---|---|
| 每篇作品/日志都有详情页，含页眉、日期章、翻页、墨线、回目录链接 | verify 通过 |
| 归档页列出全部条目（明信片墙 / 月份索引） | verify 通过 |
| 首页链到详情与归档；GitHub 链接存在 | verify 通过 |
| 站内无死链；canonical 正确 | verify 通过 |
| CSP：所有内联 script/style 的哈希都在策略里 | verify 通过；无头 Edge 逐页无 CSP 违规、无脚本报错 |
| 字体无漏字 | prebuild 检查通过（639 字） |
| 昼 / 夜 / 手机宽度视觉 | 截图人工检查通过 |

基线：verify 在实现前 **43 项失败**；实现后 **0 失败**（7 个页面，作品 2、日志 2）。

## 过程中的异常

- 无头 Edge 的最小布局宽度是 504px，`--window-size=390` 截出来的图会被裁切、看起来像横向溢出。改用 390px 宽 iframe 包裹页面后确认手机布局正常。
- 截图与本机正在运行的 Edge 抢配置目录会卡住，需单独 `--user-data-dir`。
- `build-notes` 正文首句与摘要重复，已删去。
- **卡顿**：主人反馈本地浏览器很卡。原因是背景三团 `.wash`（近一屏大）同时带 `filter: blur(38px)` + `mix-blend-mode` 并持续动画，GPU 每帧重算模糊与混合。已去掉滤镜与混合，柔边改由渐变色标实现；默认夜间，`fetchpriority="high"` 从白天立绘挪到夜间立绘。
- 字体检查会扫 CSS 注释里的中文，新注释需用字库已有的字或英文。

## 遗留

- `astro check` 需要在项目里装 `@astrojs/check`，本轮未接入。
- GitHub Actions 的 action 版本有 Node 20 弃用提示，后续升级。
- 下一步：阶段 C（RSS + sitemap）→ 阶段 B（404 + OG，素材已由 Gemini 画好，在 `art-drafts/`）→ 阶段 D（彩蛋）。
