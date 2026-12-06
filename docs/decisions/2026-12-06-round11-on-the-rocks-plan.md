# 2026-12-06 第十一轮方案：「on the rocks」微醺夜色（调研 + 方案）

档位：L2（新功能，推 master 即上线，可回滚）。本页对应流程第 1–3 步（目标与验收、基线、拆解）；实现、验证、归档在主人拍板后进行。
分工：哈吉米宝宝（Gemini）负责氛围调研、三形态方案、静态样稿（`art-drafts/round11/`）；Claude 负责事实核对、审方案、架构取舍、验收/部署/测试方案。

## 1. 调研结论（已核对）
- 《on the rocks》：OSTER project 词曲编，MEIKO × KAITO 二重唱；为 3DS《Project mirai》供曲，2014-07-08 投稿 niconico（sm23954284）。曲绘 ぶーた，影像 うさぎ，实录小号 湯本淳希。BPM 150，摇摆爵士。收录于 Project DIVA、Project SEKAI（2020-10-14）、maimai DX（2022-02-25）。
  来源：Sekaipedia、SilentBlue RemyWiki、Gamerch、나무위키、Project DIVA Wiki、萌娘百科。
- 「on the rocks」= 威士忌加冰。
- **题材是成人向**（酒吧里的暧昧一夜），DIVA 版删过最露骨的一段。站内只取「夜色 / 鸡尾酒 / 微醺 / 蓝红共舞 / 爵士」的气氛，不碰暧昧情节。
- PV 具体画面：可访问的维基都没有描述，哈吉米宝宝报告中的画面描写记为**未核实**，设计不依赖它。

## 2. 硬约束
1. 版权：不用原曲音频、歌词、PV 画面、官方立绘、MEIKO/KAITO 形象。只用公认母题：加冰的古典杯、琥珀酒液、爵士（小号 / 走路贝斯 / 九和弦）、红（MEIKO 印象色）与蓝（KAITO 印象色）两束光共舞。致敬只放外链（niconico 原曲、萌娘百科）。
2. 音效：用站内 `src/scripts/sound.ts` 浏览器实时合成，**原创**和弦与贝斯，不复刻原曲旋律；默认静音。
3. 站点身份：「绘本里多出来的一页夜色酒吧」，不换站。
4. 性能：不引 WebGL/框架/第三方脚本；无 `filter: blur()`、无 `mix-blend-mode`；常驻动画只动 translate/opacity（`verify-dist` 已有护栏）；昼/夜两种主题下首屏 0 新增下载；新增 JS 压缩后 ≤ 6KB。
5. 字体：现有子集 441KB，上限 460KB。新文案尽量复用已有汉字，不加日文假名长句。
6. AI 图：本轮不生图；以后若加，只能是 og-bg 水彩风，只在微醺模式懒加载。

## 3. 方案选择
哈吉米宝宝给了三个互斥形态（详见 `art-drafts/round11/report.md`）：

| 形态 | 说明 | 结论 |
|---|---|---|
| A 星夜深夜层 | 22:00 后自动叠加 | 不采纳：白天来的人看不到；和猎户座星空互相掣肘 |
| B 第三主题 | 昼夜印章旁加一枚入口章（定稿为 `on the rocks`），任意时刻进入，跨页保持 | **采纳体验** |
| C 隐藏地下酒吧 | 暗门触发 / 独立 `/bar/` | 不采纳：发现率低，手机难触发，跨页割裂 |

**Claude 的结构修改**：B 的体验，用「星夜的一种心情」实现，而不是第三个 `data-theme`。
- 现有代码里有 26 处 `[data-theme='night']` / `=== 'night'`（星星、月相、金印章、按主题加载立绘……）。新增 `data-theme="rocks"` 要把它们全改成双选择器，回归面大。
- 改为 `<html data-theme="night" data-mood="rocks">`：微醺只覆盖色板令牌并叠加氛围层，星夜已有的一切自动继承，立绘按需加载逻辑不动。
- 状态机：
  - 点 `on the rocks` 章：进入星夜 + 微醺；再点：关闭微醺，留在星夜。
  - 微醺中点昼夜印章：去白昼，同时清除微醺。
  - 微醺存单独的 `localStorage['moyo-mood']`；`theme-init.js` 首帧恢复，`theme-color` 同步为 `#101322`。
  - 回滚到旧代码时旧代码不认这个键，网站自动回到普通昼夜，不会卡在半截状态。

## 4. 主人 12-06 的调整与最终加法清单
主人意见：在现有网站上加东西，不另做一套页面；要好玩；入口章直接写英文 `on the rocks`（不用「醺」）；哈吉米宝宝别赶工，先商量清楚，以 Claude 的标准定。
→ 哈吉米宝宝暂停样稿，改为文字评审（`art-drafts/round11/additions-feedback.md`），Claude 定稿 `art-drafts/round11/additions.md` v2。

一期：
1. 会化的冰：前台停留约 2 分钟分 4 档化完，点杯子加冰；
2. 双人舞跟着你：蓝红光团慢半拍追随指针或手指；
3. 四拍入场：开声后跟 150 BPM 拍点连点杯子，宽松判定，奖励 4 小节原创走路贝斯和 `JAM SESSION` 霓虹；
4. 碰杯：点星签小杯印，一步完成，换成今夜微醺签；
5. 杯垫致敬卡：附原曲外链。

二期：红蓝双星华尔兹、吧台五键小钢琴。
不采纳：Last Call、红蓝比例调酒、擦雨雾窗（理由见 additions.md）。

画面只做衬托：
- 深靛底、琥珀链接、雨窗纹、6 颗光斑；
- 首页小霓虹牌；
- 三色胶带；
- 0 新增图片。

## 6. 验收标准（实现时先写成测试，确认红，再实现）
| # | 标准 | 检查方式 |
|---|---|---|
| 1 | 微醺色板正文、次要文字、注释、链接在纸和卡片上对比度 ≥ 4.5:1 | `verify-dist` §6 增加微醺令牌块 |
| 2 | 无 blur 滤镜 / 混合模式；新增常驻动画只动 translate/opacity | `verify-dist` 现有护栏（不改宽） |
| 3 | 昼、夜冷加载首屏请求与基线一致：0 新增图片 / 字体 / 脚本文件 | 冒烟请求监听，对比基线清单 |
| 4 | 点 `on the rocks` 章：`data-theme=night` + `data-mood=rocks`，theme-color `#101322`；刷新、跨页保持；首帧无闪 | 冒烟 |
| 5 | 状态机：再点一次回星夜；微醺中点昼夜印章 去白昼并清除微醺；无 JS 时按钮不出现 | 冒烟 |
| 6 | 390×844、375×667 顶栏不换行、无横向滚动；第十轮首屏立绘露出指标不回退 | 冒烟（沿用第十轮断言） |
| 7 | 非微醺主题下氛围层 `display:none`、零运行中的动画；微醺下常驻动画数 ≤ 12 | 冒烟 `document.getAnimations()` |
| 8 | reduced-motion 下微醺无常驻动画 | 冒烟（emulateMedia） |
| 9 | 一期 5 个互动都能用鼠标、键盘、触屏触发；杯垫卡 Esc 关闭、焦点归还；开声前不发声、不创建 AudioContext | 冒烟 |
| 9b | 会化的冰只计前台时间（隐藏标签页时不走）、跨页续算；杯子按钮与立绘点击互不触发；四拍判定连点不触发双击缩放（`touch-action: manipulation`） | 冒烟（假时钟 + visibilitychange） |
| 10 | 新增 JS（压缩）≤ 6KB；字体总量 ≤ 460KB | `verify-dist` + 构建产物比对 |
| 11 | 站内不含原曲歌词 / 音频 / 外部嵌入；致敬只有外链 | `verify-dist`：无 iframe、无音频文件；文案人工复核 |
| 12 | 独立复验：哈吉米宝宝按样稿截 before/after（昼、夜、on the rocks × 桌面/手机）并逐项测量 | `art-drafts/round11/after/` |

## 7. 实现拆解（每步都跑 `npm run check`，通过才提交）
1. **基线**：记录当前 commit、`npm run check` 结果、首屏请求清单、字体大小、JS 体积。
2. **测试先行**：写验收 1、3–8、10–11 的断言，确认按预期变红。
3. **结构**：`theme-init.js`（恢复 mood + theme-color）、`SiteHeader.astro`（`on the rocks` 章 + 状态机 + 复用水彩晕开过场）、`global.css` 微醺令牌。
4. **氛围层**：`SiteLayout.astro` 背景容器；`HomePage.astro` 霓虹牌、古典杯、胶带。
5. **彩蛋一期**：`sound.ts`（`clink`、`jazzChord`、`walkingBass`）、杯垫 `<dialog>`、台词池、`site.ts` 双语文案；重跑字体子集。
6. **复验 + 复核**：哈吉米宝宝独立截图测量；Claude 代码复核；补 `docs/DESIGN.md` 第 10 节；写实施归档。

## 8. 部署方案
- 生产：推 master → GitHub Actions `Deploy` → Cloudflare Pages（现有流程，不改）。
- 门控：`npm run check` 退出码为 0 才 commit/push（第十轮事故后的规矩），check / commit / push 分开执行。
- **预览（新增，需主人同意）**：在 `deploy.yml` 加一个只对 `preview/*` 分支触发的作业，执行 `wrangler pages deploy dist --branch=<分支名>`，得到 `<分支>.moyo.pages.dev` 预览地址。主人先在手机上看预览，满意再合进 master。
  - 复用仓库已有的 Cloudflare secret，不新增密钥。
  - 预览环境加 `X-Robots-Tag: noindex`。
- 分两次上线：①结构 + 氛围层；②彩蛋。每次上线后做线上验收：
  - 用 `curl --resolve` 检查 HTML 中有 `on the rocks` 章、CSS 中有微醺令牌；
  - 第十轮首屏断言对线上再跑一次。
- 回滚：
  - 触发条件：线上体检失败、首屏多出请求、任一主题对比度不达标，或主人觉得不好看。
  - 做法：`git revert <commit>` → 推 master，约 2 分钟回到上一版。也可以在 Cloudflare Pages 后台把上一部署设为生产，即时生效。
  - 访客浏览器里残留的 `moyo-mood` 会被旧代码忽略，无副作用。

## 9. 测试方案
- **静态**（`verify-dist.mjs`）：
  - 微醺令牌对比度；
  - blur、混合模式和常驻动画护栏；
  - 无 iframe 和音频文件；
  - 字体 ≤ 460KB；
  - 新增 JS 体积 ≤ 6KB；
  - 霓虹牌只出现在首页 HTML。
- **浏览器冒烟**（`smoke-browser.mjs`，Edge 无头）：
  - 状态机与持久化；
  - 跨页保持；
  - 首帧不闪（加载前注入 localStorage 后检查首个 paint 的 data 属性）；
  - 冷加载请求清单；
  - `getAnimations` 计数；
  - reduced-motion；
  - 窄屏顶栏；
  - 彩蛋的键盘、鼠标触发；
  - 杯垫卡的焦点管理；
  - 静音状态下不创建 AudioContext。
- **回归**：第十轮全部断言（首屏露出、立绘按主题加载、JSON-LD、跳到正文等）保持绿。
- **视觉**：哈吉米宝宝 before/after 截图矩阵（昼 / 夜 / on the rocks × 1280×800 / 390×844 / 375×667 + 内页一张），Claude 抽看。
- **线上**：部署后 `curl` 抽查 + 体检工作流。
- 已知偶发：浏览器页面间过场中止（第十轮已放行的那一条），不新增放行项。

## 10. 主人决定（12-06）
1. 一期 5 个互动：同意。
2. 预览分支部署：同意（「可以先来个预览站」）。
实现归档见 `2026-12-06-round11-on-the-rocks.md`。
