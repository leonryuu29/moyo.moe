# 2026-12-05 生成式水彩背景 + 代码手绘印章

## 改了什么
- `scripts/gen-watercolor.py`：分层多边形变形水彩（Tyler Hobbs 思路）生成 `public/wash/{a,b,c}.webp`，替换原先 CSS 径向渐变色块。
  - 48 层逐层变形，颜料按"量"累积再按比例混色；纸纹颗粒 + 低频浓度场；Beer-Lambert 不透明度；干燥边缘加深；画布边缘羽化。
  - 固定种子，两次运行 sha256 完全一致（已验证）。站点构建不需要 Python，产物直接提交。
- `@keyframes drift` 改为**只平移**（去掉 rotate/scale）。
- `scripts/verify-dist.mjs` 新增护栏：drift 含 rotate/scale 即失败；背景必须引用 `/wash/{a,b,c}.webp`。
- `scripts/draw-stamps.py`：代码手绘三枚印章（猎户座用真实 J2000 赤经赤纬、月牙、星屑），SVG 噪声滤镜做墨色质感；导出为透明 PNG（暂存 `art-drafts/stamps/`，阶段 B/D 再接入，用 CSS mask 随主题换色）。

## 证据链
| 项 | 基线（渐变） | 结果 |
|---|---|---|
| 水彩图总大小 | — | 195 KB（预算 ≤300 KB） |
| 首页空闲 CPU（无 GPU 软渲染，交错测量） | 约 15–17% | 约 10–14%（中位 ~13%） |
| `npm run build` + `npm run verify` | 通过 | 通过 |
| 截图 | — | 昼/夜两套均检查，水彩呈湿边晕染，不再是贴纸感 |

## 遇到的异常
- 第一版接入后 CPU 从 ~16% 涨到 ~50%（交错 A/B 确认不是噪声）。逐项消融：去掉 will-change、去掉动画、只平移三组对照，定位到 drift 里的 `rotate + scale`：每帧都要对整张 RGBA 大图重新采样。渐变版没暴露是因为渐变本身便宜。改为只平移后降到基线以下，并加 verify 护栏防回归。
- 顺序跑 bench 噪声极大（同配置 13%–48%），结论一律以**交错**测量为准。
- 无头截图偶尔拍到夜间立绘尚未解码（`decoding="async"` + 透明度过渡），属截图时序问题，非页面 bug。

## 遗留
- 404 插图：Gemini 出了 404-v1（坐月牙看星图），v2/v3 因生图配额耗尽未出，需要时再补。
- 印章接入位置待阶段 B/D 决定。
