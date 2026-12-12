Owner: <!-- 谁做的：全知全能之神Claude / Gemini主力 · 哈吉米宝宝 / 牛马DS · Codex / 人名 -->
Reviewer: 全知全能之神Claude
Closes #

## 变更摘要 (Summary)
<!-- 简述做了什么、改了哪些模块（site / content / studio / admin / infra），以及体积/性能变化（如有请给数字） -->

## 变更类型 (Type of Change)
- [ ] `feat`: 新功能或新板块
- [ ] `fix`: 缺陷修复
- [ ] `style`: 视觉样式、排版或动效打磨
- [ ] `refactor`: 代码重构
- [ ] `security`: 安全、CSP、Access 或隐私加固
- [ ] `chore` / `docs`: 工程配置、CI/CD、依赖或文档更新

## 效果截图（前端改动必填）
<!-- 涉及页面、样式或交互改动时，请附桌面端 (1280×800) 与移动端 (390×844) 截图或前后对比；纯非前端改动可填「N/A（无前端改动）」 -->

## 验收清单 (Acceptance Checklist)
<!-- 逐条勾选，与 .github/workflows/ci.yml 门禁和项目红线对齐 -->
- [ ] `npm run build` 通过（含 `check-content.mjs`、`check-fonts.mjs`、`build-extra.mjs` 与 `astro build`）
- [ ] `npm run verify`（`scripts/verify-dist.mjs`）通过（死链、canonical、CSP 哈希、WCAG AA 对比度、字体与 JS 预算）
- [ ] `npm run test:studio` 与 `node --test admin/test/functions.test.mjs` 全部通过
- [ ] **密钥与隐私红线**：diff 中不包含任何 API Token、密钥或真实隐私信息；HTML 源码未直出完整邮箱地址
- [ ] **架构与性能红线**：保持 Astro 纯静态，未引入 React / WebGL / Tailwind、外链图片或第三方字体 CDN；字体总量 ≤ 460 KB；`rocks-extra.js` 保持独立懒加载（≤ 2.5 KB）；常驻动画仅动 `opacity` / `translate`（无 `filter: blur()`、`mix-blend-mode`）
- [ ] **安全与内容红线**：未削弱 CSP（`astro.config.mjs`、`public/_headers`）或 `admin/` Cloudflare Access 中间件；文案改动已同步子集字体及中英双语约定（日志仅中文）
