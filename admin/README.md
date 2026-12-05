# moyo 后台（admin.moyo.moe）

只给站长看的数据页：访客、浏览量、热门页面、来源、国家、设备，以及主站 / 发布 / 体检 / 依赖更新的状态。

- `public/`：页面本身，零依赖，图表直接画 SVG。
- `functions/_middleware.js`：**每个请求**都先校验 Cloudflare Access 的登录凭证（签名、受众、过期、签发方、邮箱）。缺任何配置时一律 403，谁都进不来。
- `functions/api/stats.js`：用只读 token 查 Cloudflare Web Analytics（GraphQL）。
- `functions/api/status.js`：检查主站首页；可选读取 GitHub Actions 最近运行结果。
- `test/`：`node --test admin/test/functions.test.mjs`。
- 发布：改动 `admin/` 并推到 master 后，`.github/workflows/admin.yml` 自动跑测试并发布到 Pages 项目 `moyo-admin`。

## 一次性设置（站长在 Cloudflare 后台自己操作，token 不经过任何人）

1. **开启访客统计**：Cloudflare → Analytics & Logs → Web Analytics → Add a site → 选 `moyo.moe`，用自动注入（不用改代码）。记下站点的 **site tag**。
2. **绑定域名**：Workers & Pages → `moyo-admin` → Custom domains → 添加 `admin.moyo.moe`。
3. **登录保护**：Zero Trust → Access → Applications → Add → Self-hosted。
   - 域名填 `admin.moyo.moe`，再加一条 `moyo-admin.pages.dev`。
   - 策略：Allow，Include → Emails → 你自己的邮箱。
   - 登录方式选 One-time PIN（邮箱验证码）。
   - 保存后在应用的 Overview 里复制 **Application Audience (AUD) Tag**；在 Zero Trust → Settings 里查看 team domain（`https://<名字>.cloudflareaccess.com`）。
4. **只读 token**：My Profile → API Tokens → Create Custom Token，权限只给 **Account · Account Analytics · Read**，账号只选你自己的。
5. **填进 Pages 项目**：Workers & Pages → `moyo-admin` → Settings → Variables and Secrets（Production）。

   | 名称 | 类型 | 值 |
   |---|---|---|
   | `ACCESS_TEAM_DOMAIN` | 文本 | `https://<名字>.cloudflareaccess.com` |
   | `ACCESS_AUD` | 文本 | 第 3 步的 AUD |
   | `ADMIN_EMAIL` | 文本 | 你的邮箱（和 Access 策略里一致）；多个用英文逗号隔开 |
   | `CF_ACCOUNT_ID` | 文本 | `38371aac6e6b726cb988167dcd5d0c68` |
   | `CF_SITE_TAG` | 文本 | 第 1 步的 site tag |
   | `CF_ANALYTICS_TOKEN` | **Secret（加密）** | 第 4 步的 token |
   | `GH_REPO`（可选） | 文本 | `leonryuu29/moyo.moe` |
   | `GH_TOKEN`（可选） | **Secret（加密）** | GitHub 细粒度 token：只选 moyo.moe 仓库，权限只给 Actions: Read |

6. 保存后在 Deployments 里对最新一次部署点 **Retry deployment**（变量要重新部署才生效）。

## 安全要点

- 两道门：Access 先拦；就算有人直接访问 pages.dev 或 Access 规则被误删，中间件仍会拒绝。
- 统计 token 只读、只存在 Cloudflare 的加密 Secret 里，不进仓库、不进 GitHub、不回传给浏览器。
- 页面 CSP 只允许同源脚本 / 样式 / 请求，不加载任何第三方资源；全站 `noindex` + `no-store`。
