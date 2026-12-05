# moyo.moe 设计说明 v2 ·「星夜水彩绘本」

> 视觉参考：buzzG feat.GUMI《オリオンの夢》视频封面（插画 モゲラッタ）。只借鉴氛围与手法，不复制画面、构图或人物。

## 1. 定位
看板娘 moyo 的个人小站。整站像一本摊在木桌上的水彩绘本 / 素描本：白天是暖纸页，夜晚是被水彩星云点亮的星图页。主题句「白昼拾光，星夜写梦」。

## 2. 色彩
| 用途 | 白昼 | 星夜 |
|---|---|---|
| 页面底 | 奶油纸 `#F6EEDC` | 深紫夜 `#1B1530` |
| 纸面卡片 | `#FBF6EA` | `#241C3D` |
| 正文 | 墨褐 `#3B2F2A` | 月白 `#EEE8F6` |
| 次要文字 | `#7A6A5E` | `#B8ADCF` |
| 链接/交互（保证对比度） | 深品红 `#B23A72` | 亮粉 `#F49AC1` |
| 水彩装饰（只做晕染、星云、胶带） | 品红 `#E0508C` · 紫罗兰 `#8A5CC8` · 珊瑚 `#F28B6B` · 暖金 `#F2C46D` | 同色，加 `mix-blend-mode: screen` 发光 |

规则：粉嫩/饱和色只用于装饰，文字与交互用上表语义色，正文对比度 ≥ 4.5:1。

## 3. 字体
- 标题/圆体：Resource Han Rounded CN（源样黑体圆体）Bold 700 / Heavy 900。
- 手写注释：LXGW WenKai（霞鹜文楷，Klee One 的中文衍生）Regular 400。
- 两者均为 OFL 1.1，用 `scripts/subset-fonts.py` 按 `src/` 内实际用字子集化成 woff2（各 ~90–105KB），授权文本随字体放在 `public/fonts/`。**改了文案后重跑一次子集脚本。**
- 正文走系统中文字体。

## 4. 质感
- 底纹：纸张颗粒 + 极淡圆点（SVG noise / CSS），取代毛玻璃。
- 水彩星云：2–3 块 SVG/CSS 晕染斑块（径向渐变 + turbulence 滤镜做水渍边），散布细碎白色星点。
- 卡片：纸片，带轻微投影；每张只贴一处半透明和纸胶带或角标；内部虚线分隔 + 手写短注释。
- 标题旁可有手写感竖排小字。

## 5. 首屏
- 左：标题「moyo / もよ」、主题句、三颗锚点按钮。
- 右：立绘舞台 = 一页绘本：白昼 `portrait.webp`（奶油纸底）/ 星夜 `portrait-night.webp`（深紫夜空底），同构图，切换时交叉淡入；`portrait-blue.webp` 为备用。
- 立绘左上（moyo 仰望的方向）叠一层手绘金线猎户座 SVG：7 颗主星 + Meissa，虚点连线，星星错峰闪烁；白昼琥珀铅笔线，星夜暖金发光。
- 角落：昼夜印章（小圆章，切换时换图案）。
- 移动端：收紧间距，首屏同时看到标题与立绘上半身。

## 6. 动效（纯 CSS + 原生 JS，压缩后 < 5KB）
- 星点闪烁、星云极慢漂移；只动 transform / opacity。
- 昼夜切换：日/月沿弧线交替（~600ms），星夜时立绘后方 6–8 颗星尘慢漂。
- 滚动浮现：IntersectionObserver，错峰 60–80ms，触发一次后取消；无 JS 时内容默认可见。
- 点击立绘：便签风台词气泡，白昼/星夜两套台词池，轻微弹跳。
- `prefers-reduced-motion` 下全部退化为淡入淡出或静止。

## 7. 内容结构
- 作品 `src/content/works/*.md`、日志 `src/content/logs/*.md`（Markdown，`draft: true` 不显示）；链接 `src/content/links.json`；首页各取最新 2 条。
- 「最近更新」：`src/content/updates.json`，日期印章排布的时间线。
- 每日星签：按访客本地日期确定性选一句 moyo 的小签，纯前端。
- 详情页「绘本内页」：页眉（分区 · No.xx）、竖排日期印章、水彩墨线收尾、书签式翻页（上一页 = 更早）。组件 `src/components/EntryPage.astro`。
- 归档页：`/works/` 明信片墙（轻微歪斜、胶带）；`/logs/` 按月分组，吸顶月份圆章。
- 全站外壳 `src/layouts/SiteLayout.astro`（页眉导航 + 昼夜印章 + 页脚）；构建后验收 `npm run verify`。

## 8. 技术约束
- Astro 纯静态，部署 Cloudflare Pages 免费版；不引入 React/WebGL/Tailwind。
- 不使用外链图片与第三方脚本；字体自托管。
- 无任何密钥入库。
