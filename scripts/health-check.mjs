// 线上体检：node scripts/health-check.mjs [--full]
// 平时（每 3 小时）：主要页面能打开、内容没被换掉、安全头还在、站长后台没登录被拦。
// --full（每周一次）：再查站内外链、HTTPS 证书剩余天数、DNSSEC 和防冒名邮件记录。
// 有任何一项不过就以非 0 退出，GitHub 会给仓库主人发邮件。
import tls from 'node:tls';

const SITE = 'https://moyo.moe';
const full = process.argv.includes('--full');
const problems = [];
const fail = (m) => problems.push(m);
const UA = { 'user-agent': 'moyo-health-check' };

// Cloudflare 的防机器人偶尔会对机房 IP 的第一下请求回 403/429，隔几秒重试，连续 3 次都不行才算失败
const get = async (url, init = {}) => {
	let r;
	for (let i = 0; i < 3; i++) {
		r = await fetch(url, { headers: UA, redirect: 'manual', signal: AbortSignal.timeout(20000), ...init });
		if (![403, 429, 502, 503, 504].includes(r.status)) return r;
		await new Promise((ok) => setTimeout(ok, 5000 * (i + 1)));
	}
	return r;
};

// ── 1. 页面与资源 ──
const PAGES = {
	'/': 'moyo',
	'/en/': 'moyo',
	'/works/': '结月缘桌宠',
	'/works/yukari-pet/': 'Electron',
	'/logs/': '建站手记',
	'/about/': 'HSBI',
	'/rss.xml': '<rss',
	'/sitemap.xml': '<urlset',
	'/robots.txt': 'Sitemap:',
};
const htmlOf = {};
for (const [path, marker] of Object.entries(PAGES)) {
	try {
		const r = await get(SITE + path);
		if (r.status !== 200) { fail(`${path} 返回 ${r.status}`); continue; }
		const body = await r.text();
		if (!body.includes(marker)) fail(`${path} 里找不到「${marker}」，内容可能不对`);
		if (path.endsWith('/')) htmlOf[path] = body;
	} catch (e) {
		fail(`${path} 打不开：${e.message}`);
	}
}
for (const asset of ['/og.jpg', '/moyo/yukari-night.webp', '/fonts/moyo-round-700.woff2']) {
	try {
		const r = await get(SITE + asset, { method: 'HEAD' });
		if (r.status !== 200) fail(`${asset} 返回 ${r.status}`);
	} catch (e) { fail(`${asset} 打不开：${e.message}`); }
}
try {
	const r = await get(`${SITE}/this-page-should-not-exist-${Date.now()}`);
	if (r.status !== 404) fail(`不存在的地址返回 ${r.status}，应为 404`);
} catch (e) { fail(`404 检查失败：${e.message}`); }
try {
	const r = await get('http://moyo.moe/');
	if (![301, 308].includes(r.status) || !String(r.headers.get('location')).startsWith('https://moyo.moe')) fail(`http 没有跳到 https（${r.status}）`);
	const w = await get('https://www.moyo.moe/');
	if (![301, 308].includes(w.status)) fail(`www 没有跳到根域名（${w.status}）`);
} catch (e) { fail(`跳转检查失败：${e.message}`); }

// ── 2. 安全头与 CSP ──
try {
	const r = await get(`${SITE}/`);
	const h = r.headers;
	const need = {
		'strict-transport-security': /max-age=\d{7,}/,
		'x-content-type-options': /nosniff/,
		'x-frame-options': /DENY/i,
		'referrer-policy': /strict-origin/,
		'content-security-policy': /frame-ancestors 'none'/,
	};
	for (const [k, re] of Object.entries(need)) if (!re.test(h.get(k) ?? '')) fail(`响应头 ${k} 缺失或被改动：${h.get(k)}`);
	const html = htmlOf['/'] ?? '';
	if (!/http-equiv="content-security-policy"[^>]*img-src 'self' data:/i.test(html)) fail('首页 <meta> CSP 缺失或 img-src 被放宽');
} catch (e) { fail(`安全头检查失败：${e.message}`); }

// ── 3. 站长后台：没登录必须被拦（跳到 Access 登录页，或中间件直接 403），绝不能 200 ──
for (const host of ['https://admin.moyo.moe', 'https://moyo-admin.pages.dev']) {
	for (const path of ['/', '/api/stats', '/api/status', '/app.js']) {
		try {
			const r = await get(host + path);
			const to = r.headers.get('location') ?? '';
			const blocked = (r.status === 302 && /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com\//.test(to)) || r.status === 403;
			if (!blocked) fail(`后台 ${host}${path} 没登录也返回 ${r.status}${to ? ` → ${to.slice(0, 80)}` : ''}，登录保护可能失效`);
		} catch (e) { fail(`后台 ${host}${path} 检查失败：${e.message}`); }
	}
}

if (full) {
	// ── 3. 链接 ──
	const links = new Set();
	for (const html of Object.values(htmlOf)) {
		for (const m of html.matchAll(/href="([^"#]+)"/g)) links.add(m[1]);
	}
	for (const href of links) {
		if (href.startsWith('mailto:') || href.includes('bilibili.com')) continue; // B站会风控自动请求，不查
		const url = href.startsWith('http') ? href : href.startsWith('/') ? SITE + href : null;
		if (!url) continue;
		try {
			const r = await get(url, { redirect: 'follow' });
			if (r.status >= 400) fail(`链接坏了（${r.status}）：${url}`);
		} catch (e) { fail(`链接打不开：${url}（${e.message}）`); }
	}

	// ── 4. 证书 ──
	await new Promise((resolve) => {
		const s = tls.connect({ host: 'moyo.moe', port: 443, servername: 'moyo.moe' }, () => {
			const cert = s.getPeerCertificate();
			const days = Math.floor((new Date(cert.valid_to).getTime() - Date.now()) / 864e5);
			if (days < 14) fail(`HTTPS 证书只剩 ${days} 天`);
			else console.log(`证书还有 ${days} 天`);
			s.end();
			resolve();
		});
		s.on('error', (e) => { fail(`TLS 连接失败：${e.message}`); resolve(); });
	});

	// ── 5. DNS ──
	const dns = async (name, type) => {
		const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${name}&type=${type}`, { headers: { accept: 'application/dns-json' } });
		return r.json();
	};
	try {
		const ds = await dns('moyo.moe', 'DS');
		if (!ds.Answer?.length) fail('DNSSEC 的 DS 记录不见了');
		const a = await dns('moyo.moe', 'A');
		if (!a.AD) fail('DNS 应答没有通过 DNSSEC 验证（AD 位为假）');
		const spf = await dns('moyo.moe', 'TXT');
		if (!JSON.stringify(spf.Answer ?? []).includes('v=spf1 -all')) fail('SPF「本域名不发信」记录不见了');
		const dmarc = await dns('_dmarc.moyo.moe', 'TXT');
		if (!JSON.stringify(dmarc.Answer ?? []).includes('p=reject')) fail('DMARC 记录不见了或不再是 reject');
	} catch (e) { fail(`DNS 检查失败：${e.message}`); }
}

if (problems.length) {
	console.error(`✗ 线上体检发现 ${problems.length} 个问题：`);
	for (const p of problems) console.error(`  - ${p}`);
	process.exit(1);
}
console.log(`✓ 线上体检通过（${full ? '完整' : '快速'}）`);
