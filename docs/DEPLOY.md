# moyo.moe 部署与加固手册

站点是 Astro 纯静态产物（`dist/`），托管在 Cloudflare Pages 免费版；域名注册在 Porkbun，DNS 交给 Cloudflare。
仓库里**没有也不需要任何密钥**。

## 已在代码里做好的防御

| 项目 | 位置 | 作用 |
| --- | --- | --- |
| 内容安全策略 CSP | `astro.config.mjs` → 页面 `<meta>` | 只允许本站脚本/样式/字体/图片；内联脚本按 SHA-256 白名单 |
| 防闪烁脚本哈希 | `src/scripts/theme-init.js` | 唯一的内联脚本，哈希在构建时自动计算，改它无需手动同步 |
| 安全响应头 | `public/_headers` | 禁止被 iframe 嵌入、nosniff、Referrer/Permissions-Policy、COOP/CORP、HSTS |
| 防盗链 | `Cross-Origin-Resource-Policy: same-origin` | 别的网站无法在浏览器里直接嵌用立绘和字体 |
| pages.dev 不收录 | `public/_headers` | `*.pages.dev` 与预览分支返回 `X-Robots-Tag: noindex` |
| canonical | `BaseLayout.astro` | 每页声明以 `https://moyo.moe` 为准 |
| 字体漏字检查 | `scripts/check-fonts.mjs`（`prebuild`） | 文案里出现子集字体没有的字 → 构建直接失败 |

## 一、主人需要亲手做的（一次性）

### 1. 三个账号开两步验证（最重要）
- [ ] GitHub：Settings → Password and authentication → 开 2FA（推荐验证器 App / 通行密钥）
- [ ] Porkbun：Account → Security → 开 2FA
- [ ] Cloudflare：My Profile → Authentication → 开 2FA
> 任何一个账号被盗都等于域名或网站被整体接管，其余防御都救不回来。

### 2. Cloudflare Pages 建站
1. Cloudflare 面板 → **Workers & Pages** → Create → **Pages** → Connect to Git → 授权 GitHub，**只授权 `leonryuu29/moyo.moe` 这一个仓库**。
2. 构建设置：
   - Framework preset：`Astro`
   - Build command：`npm run build`
   - Build output directory：`dist`
   - Production branch：`master`
3. 保存并部署，先在 `https://<项目名>.pages.dev` 看一眼。

### 3. 域名接入 Cloudflare
1. Cloudflare 面板 → **Add a domain** → 输入 `moyo.moe` → 选 **Free** 计划。
2. Cloudflare 会给出两个 nameserver（形如 `xxx.ns.cloudflare.com`）。
3. Porkbun → Domain Management → moyo.moe → **Authoritative Nameservers** → 换成上面两个，保存。
4. 等 Cloudflare 显示 Active（几分钟到几小时）。
5. 回到 Pages 项目 → **Custom domains** → 添加 `moyo.moe`（以及 `www.moyo.moe`，并设 www → 根域名跳转）。

### 4. Porkbun 侧
- [ ] 确认 **Transfer Lock** 已开启（防止域名被转走）
- [ ] 确认 **WHOIS Privacy** 已开启
- [ ] 开启 **Auto-Renew**，别让域名过期被抢注

### 5. DNSSEC
1. Cloudflare → moyo.moe → **DNS → Settings → Enable DNSSEC**，记下给出的 DS 记录。
2. Porkbun → moyo.moe → **DNSSEC** → 填入 DS 记录（Key Tag / Algorithm / Digest Type / Digest）。

## 二、Cloudflare 面板里的开关（moyo.moe 这个 zone）

- [ ] **SSL/TLS → Edge Certificates**
  - Always Use HTTPS：开
  - Minimum TLS Version：1.2
  - Automatic HTTPS Rewrites：开
  - HSTS：先不在面板开（`_headers` 已发送 6 个月的 HSTS）；稳定运行一段时间后再考虑 preload
- [ ] **Security → Bots**：Bot Fight Mode 开；**Block AI Scrapers and Crawlers** 开
- [ ] **Security → WAF**：Managed rules（免费版的 Cloudflare Free Managed Ruleset）保持开启
- [ ] **Scrape Shield → Hotlink Protection**：开（与 CORP 头双保险）
- [ ] **Analytics → Web Analytics**：开启（不写 cookie，无需弹窗；CSP 已放行其信标脚本）

## 三、DNS 记录（防冒名邮件 + 证书锁定）

我们不用 @moyo.moe 收发邮件，所以明确声明「这个域名不发信」，防止别人冒充：

| 类型 | 名称 | 内容 |
| --- | --- | --- |
| TXT | `moyo.moe` | `v=spf1 -all` |
| TXT | `_dmarc` | `v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s` |
| MX | `moyo.moe` | `.`（优先级 0；null MX。若面板不支持可省略） |
| CAA | `moyo.moe` | `0 issue "letsencrypt.org"` |
| CAA | `moyo.moe` | `0 issue "pki.goog"` |
| CAA | `moyo.moe` | `0 issue "ssl.com"` |
| CAA | `moyo.moe` | `0 iodef "mailto:<你的邮箱>"`（可选） |

> CAA 三家是 Cloudflare 通用证书会用到的 CA；以后要是想用邮箱，再删掉 SPF/DMARC/MX 这三条重配。

## 四、上线后验收

- [ ] https://securityheaders.com/?q=moyo.moe → 目标 A 以上
- [ ] https://developer.mozilla.org/en-US/observatory → 目标 A 以上
- [ ] 浏览器开发者工具 Console 无 CSP 报错；昼夜切换、星签、点立绘台词正常
- [ ] `curl -I https://<项目名>.pages.dev` 带 `X-Robots-Tag: noindex`，`curl -I https://moyo.moe` 不带

## 日常维护

- 改了文案或新增页面后 `npm run build` 报「子集字体缺少 N 个字符」：
  1. 准备字体源（见 `scripts/subset-fonts.py` 顶部的下载地址）
  2. `python scripts/subset-fonts.py <字体源目录>`
  3. 提交 `public/fonts/*.woff2` 与 `scripts/font-charset.txt`
- 新增第三方资源（图片 CDN、嵌入播放器等）前，先在 `astro.config.mjs` 的 CSP 里放行对应域名。
