# 2026-12-08 moyo 管理台（studio 升级）：方案与验收标准

档位：L2。主人 12-08 选定：
- **形态**：本机 studio 升级（不做线上编辑，不需要新 token）；
- **范围**：管理全部内容；
- **内容**：写一篇新日志。

## 目标
双击 `studio.cmd` 打开「moyo 管理台」，在一个页面里管好全站内容，然后一键发布上线。

## 板块
| 板块 | 文件 | 能做什么 |
|---|---|---|
| 日志 | `src/content/logs/*.md` | 新建 / 编辑 / 删除 / 草稿开关；正文 Markdown |
| 作品 | `src/content/works/*.md` | 同上，多一个 status 和 tags |
| 最近更新 | `src/content/updates.json` | 增删改、排序 |
| 链接 | `src/content/links.json` | 增删改、排序 |
| 文案 | `src/data/content.json` | 沿用现有编辑器；中英并排；中文改了、英文没改的字段标「英文待更新」 |
| 发布 | git | 列出将提交的内容文件 → 本机 build + verify → 只提交内容路径 → push 到 master |

## 验收标准
1. 管理台能列出、新建、编辑、删除日志和作品。删除先移进 `.studio-trash/`（不进 git），不直接抹掉。
2. 保存前按站点 schema 校验，不合格时返回中文错误、不写文件：
   - 日志：标题、tag 必填，日期合法，草稿为布尔值；
   - 作品：在日志基础上多 status，tags 为字符串列表；
   - 更新：id 唯一，日期合法，文本非空；
   - 链接：id 唯一，url 以 `https://` 开头，order 为数字。
3. 文件名（slug）只允许 `a-z0-9-`；`../`、空 slug、重名新建一律拒绝。
4. 每次保存后自动重跑字体子集，新字不会变方块。
5. 「英文待更新」：保存 `content.json` 时，中文变了但英文没变的字段记进 `src/data/i18n-stale.json`；改了英文就移除。初始清单取主人 12-06 在 studio 里改过中文的字段。
6. 发布：
   - 只提交内容路径（`src/content`、`src/data`、字体、`font-charset.txt`）；
   - 先 `git pull --ff-only`，再本机 `npm run build` + `npm run verify`，任何一步失败就不提交、不推送，并显示日志尾部；
   - 不在 master 分支时拒绝；
   - 提交信息由主人填写，不加署名。
7. 安全沿用 studio：只监听 127.0.0.1，校验 Host（防 DNS 重绑定），写操作要求 `x-studio` 头且 Origin 同源。
8. 测试：`node --test scripts/studio.test.mjs` 覆盖解析/序列化往返、校验、slug、待更新比对，以及接口层（临时目录副本上的增删改、403、400），并加入 `npm run check`。
9. 写一篇 on the rocks 开发日志，存为草稿，由主人在管理台里看过再发布。
