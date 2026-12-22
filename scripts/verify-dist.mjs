// 构建产物验收：npm run build 之后运行（npm run verify）。任何一项失败都以 exit 1 结束。
// 只依赖 Node 内置模块；按 dist/ 的真实 HTML 检查，而不是按源码猜。
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = process.argv[2] ? resolve(process.argv[2]) : join(root, 'dist');
const SITE = 'https://moyo.moe';
const GITHUB = 'https://github.com/leonryuu29';

const failures = [];
const fail = (msg) => failures.push(msg);

if (!existsSync(dist)) {
	console.error('✗ 没有 dist/，先运行 npm run build');
	process.exit(1);
}

// ── 工具 ──
function* walk(dir) {
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, e.name);
		if (e.isDirectory()) yield* walk(p);
		else yield p;
	}
}
const htmlFiles = [...walk(dist)].filter((p) => p.endsWith('.html'));
const urlOf = (file) => {
	const rel = relative(dist, file).split(sep).join('/');
	if (rel === 'index.html') return '/';
	if (rel.endsWith('/index.html')) return `/${rel.slice(0, -'index.html'.length)}`;
	return `/${rel.replace(/\.html$/, '')}`;
};
const pages = new Map(htmlFiles.map((f) => [urlOf(f), readFileSync(f, 'utf8')]));
const page = (url) => {
	const html = pages.get(url);
	if (html === undefined) fail(`缺少页面 ${url}`);
	return html ?? '';
};
const resolves = (path) => {
	const clean = decodeURI(path.split(/[?#]/)[0]);
	const target = join(dist, clean);
	if (clean.endsWith('/')) return existsSync(join(target, 'index.html'));
	if (existsSync(target) && statSync(target).isFile()) return true;
	return existsSync(`${target}.html`) || existsSync(join(target, 'index.html'));
};
const attrs = (html, name) => [...html.matchAll(new RegExp(`\\s${name}="([^"]*)"`, 'g'))].map((m) => m[1]);
const sha256 = (s) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;

// 内容清单：与 content.config.ts 的 glob loader 一致（文件名即 id，draft: true 不发布）
const entries = (dir) =>
	readdirSync(join(root, 'src', 'content', dir))
		.filter((f) => f.endsWith('.md'))
		.filter((f) => !/^draft:\s*true\s*$/m.test(readFileSync(join(root, 'src', 'content', dir, f), 'utf8').split(/^---$/m)[1] ?? ''))
		.map((f) => f.replace(/\.md$/, ''));
const works = entries('works');
const logs = entries('logs');
const music = JSON.parse(readFileSync(join(root, 'src/data/music.json'), 'utf8'));

// ── 1. 详情页与归档页齐全 ──
for (const [col, ids] of [['works', works], ['logs', logs]]) {
	const archive = page(`/${col}/`);
	for (const id of ids) {
		const detail = page(`/${col}/${id}/`);
		if (!archive.includes(`href="/${col}/${id}/"`)) fail(`/${col}/ 归档页没有链接到 ${id}`);
		if (!detail.includes('data-page="detail"')) fail(`/${col}/${id}/ 不是详情页版式`);
		for (const mark of ['data-running-head', 'data-date-seal', 'data-pager', 'data-ink-line']) {
			if (!detail.includes(mark)) fail(`/${col}/${id}/ 缺少 ${mark}`);
		}
		if (!detail.includes(`href="/${col}/"`)) fail(`/${col}/${id}/ 没有回目录链接`);
	}
}
if (!page('/works/').includes('data-postcard-wall')) fail('/works/ 不是明信片墙版式');
if (!page('/logs/').includes('data-month-index')) fail('/logs/ 不是月份印章目录版式');

// ── 2. 首页入口 ──
const home = page('/');
if (!home.includes(`href="${GITHUB}"`)) fail(`首页没有 GitHub 链接 ${GITHUB}`);
for (const col of ['works', 'logs']) {
	if (!home.includes(`href="/${col}/"`)) fail(`首页没有「查看全部」→ /${col}/`);
}
if (!works.some((id) => home.includes(`href="/works/${id}/"`))) fail('首页作品卡片条目没有链接到详情页');
if (!logs.some((id) => home.includes(`href="/logs/${id}/"`))) fail('首页日志卡片条目没有链接到详情页');

// ── 3. 全站：死链、canonical、CSP ──
for (const [url, html] of pages) {
	for (const ref of [...attrs(html, 'href'), ...attrs(html, 'src')]) {
		if (ref.startsWith('/') && !ref.startsWith('//') && !resolves(ref)) fail(`${url} 死链 ${ref}`);
	}
	if (url !== '/404') {
		const canon = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
		if (canon !== `${SITE}${url}`) fail(`${url} canonical 应为 ${SITE}${url}，实际 ${canon}`);
	}
	const csp = html.match(/http-equiv="content-security-policy" content="([^"]+)"/i)?.[1];
	if (!csp) {
		fail(`${url} 缺少 CSP meta`);
		continue;
	}
	const directive = (n) => csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${n} `)) ?? '';
	if (url === '/music/' || url === '/en/music/') {
		const mediaPolicy = directive('media-src') || directive('default-src');
		if (!/^\S+ 'self'$/.test(mediaPolicy)) fail(`${url}: CSP must restrict media to this origin`);
	}
	// JSON-LD 是数据块，浏览器不执行，CSP 不管它
	for (const m of html.matchAll(/<script(?![^>]*\ssrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)) {
		if (m[1] && !directive('script-src').includes(sha256(m[1]))) fail(`${url} 内联 <script> 哈希不在 CSP 里`);
	}
	for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
		if (m[1] && !directive('style-src').includes(sha256(m[1]))) fail(`${url} 内联 <style> 哈希不在 CSP 里`);
	}
}

// ── 样式：外部 CSS + 内联 <style> 一起检查 ──
const cssSources = [
	...[...walk(dist)].filter((p) => p.endsWith('.css')).map((p) => [p.slice(dist.length), readFileSync(p, 'utf8')]),
	...[...pages].flatMap(([url, html]) => [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => [`${url} <style>`, m[1]])),
];
const externalCss = cssSources.filter(([src]) => src.endsWith('.css'))
	.reduce((bytes, [, css]) => bytes + Buffer.byteLength(css), 0);
const inlineHomeCss = [...page('/').matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)]
	.reduce((bytes, [, css]) => bytes + Buffer.byteLength(css), 0);
console.log(`  CSS: ${externalCss} external + ${inlineHomeCss} inline homepage bytes`);

const allCss = cssSources.map(([, css]) => css).join('\n');
for (const [src, css] of cssSources) {
	for (const m of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
		const ref = m[1];
		if (ref.startsWith('/') && !ref.startsWith('//') && !resolves(ref)) fail(`${src} 引用了不存在的文件 ${ref}`);
	}
	// 性能护栏：大面积动画图层上的 blur 滤镜 / 混合模式曾让 GPU 持续满载（见 docs/decisions）
	if (/filter\s*:\s*[^;}]*blur\(/.test(css)) fail(`${src} 含 filter: blur()，会导致持续 GPU 重绘`);
	if (/mix-blend-mode\s*:/.test(css)) fail(`${src} 含 mix-blend-mode，会导致持续 GPU 混合`);
}
// 漂移动画只允许平移：旋转/缩放会让合成器每帧重新采样整张图片
const drift = allCss.match(/@keyframes drift\{([\s\S]*?\})\s*\}/)?.[1] ?? '';
if (/rotate|scale/.test(drift)) fail('@keyframes drift 含 rotate/scale，会导致每帧重新采样背景图');
// 背景水彩用生成的图片（scripts/gen-watercolor.py）
for (const n of ['a', 'b', 'c']) {
	if (!allCss.includes(`/wash/${n}.webp`)) fail(`背景水彩没有使用生成图 /wash/${n}.webp`);
}

// 常驻动画（infinite）只许动 opacity / translate：scale/rotate/filter 会让合成器每帧重采样或重绘
const keyframes = new Map([...allCss.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/g)].map((m) => [m[1], m[2]]));
const persistent = new Set();
for (const m of allCss.matchAll(/animation(?:-name)?\s*:\s*([^;}]+)/g)) {
	const value = m[1];
	const names = value.split(/[\s,]+/).filter((t) => keyframes.has(t));
	if (/infinite/.test(value) || m[0].startsWith('animation-name')) names.forEach((n) => persistent.add(n));
}
for (const n of persistent) {
	if (/scale|rotate|filter|box-shadow/.test(keyframes.get(n))) fail(`常驻动画 @keyframes ${n} 动了 scale/rotate/filter/box-shadow`);
}
// 同一条规则里既有常驻动画又有 filter：滤镜会跟着每帧重绘
for (const m of allCss.matchAll(/\{([^{}]*)\}/g)) {
	if (/animation[^;]*infinite/.test(m[1]) && /(^|;)\s*filter\s*:/.test(m[1])) fail(`常驻动画元素带 filter：${m[1].slice(0, 80)}`);
}

// ── 4. 中英双语：/、/works/、/about/ 成对存在且互相 hreflang；日志只有中文 ──
for (const zh of ['/', '/works/', '/about/']) {
	const en = `/en${zh}`;
	for (const [url, lang] of [[zh, 'zh-CN'], [en, 'en']]) {
		const html = page(url);
		if (!html.includes(`<html lang="${lang}"`)) fail(`${url} 的 <html lang> 应为 ${lang}`);
		if (!html.includes(`hreflang="zh-CN" href="${SITE}${zh}"`)) fail(`${url} 缺少 hreflang zh-CN → ${zh}`);
		if (!html.includes(`hreflang="en" href="${SITE}${en}"`)) fail(`${url} 缺少 hreflang en → ${en}`);
	}
}
for (const [url, html] of pages) {
	if (url.startsWith('/logs/') && html.includes('rel="alternate" hreflang="en"')) fail(`${url} 只有中文，不应声明 hreflang en`);
	if (/href="\/en\/logs\//.test(html)) fail(`${url} 链接到了不存在的英文日志`);
}

// ── 5. 能力图鉴、名片、年表、联系 ──
for (const url of ['/', '/en/']) {
	const html = page(url);
	if (!html.includes('data-atlas')) fail(`${url} 没有能力星图 data-atlas`);
	if (!html.includes('id="profile"')) fail(`${url} 没有藏书票名片 #profile`);
	const stars = [...html.matchAll(/<button[^>]*\sdata-star="([^"]+)"[^>]*>/g)].map((m) => m[0]);
	if (!stars.length) fail(`${url} 星图里没有星星`);
	const perSky = {};
	for (const b of stars) {
		const c = b.match(/data-c="([^"]+)"/)?.[1] ?? '?';
		perSky[c] = (perSky[c] ?? 0) + 1;
	}
	for (const [c, n] of Object.entries(perSky)) if (n > 6) fail(`${url} 星座 ${c} 有 ${n} 颗星，模板只有 6 个位置`);
	const cards = (html.match(/\sdata-card="/g) ?? []).length;
	if (cards !== stars.length) fail(`${url} 星星 ${stars.length} 颗，但卡片 ${cards} 张（无 JS 时卡片就是清单）`);
}
for (const url of ['/about/', '/en/about/']) {
	const html = page(url);
	for (const mark of ['data-story', 'id="contact"', 'data-copy-email']) if (!html.includes(mark)) fail(`${url} 缺少 ${mark}`);
}
for (const url of ['/works/', '/en/works/']) {
	if (!page(url).includes('data-works-index')) fail(`${url} 缺少作品索引 data-works-index`);
}
// 邮箱只在浏览器里拼出来，HTML 里不出现完整地址
for (const [url, html] of pages) {
	if (/leonryuu29@gmail\.com/.test(html)) fail(`${url} HTML 里出现了完整邮箱地址`);
}

// ── 6. 文字对比度（WCAG AA 4.5:1）：正文/次要/链接色 × 纸/卡片，昼夜各一套 ──
const globalCss = readFileSync(join(root, 'src', 'styles', 'global.css'), 'utf8');
const tokens = (block) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
const dayTok = tokens(globalCss.match(/:root\s*\{([^}]*)\}/)?.[1] ?? '');
const nightTok = tokens(globalCss.match(/:root\[data-theme='night'\]\s*\{([^}]*)\}/)?.[1] ?? '');
const lum = (h) => {
	const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
	return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => {
	const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
	return (x + 0.05) / (y + 0.05);
};
const rocksTok = { ...nightTok, ...tokens(globalCss.match(/:root\[data-theme='night'\]\[data-mood='rocks'\]\s*\{([^}]*)\}/)?.[1] ?? '') };
if (rocksTok.paper !== '#101322') fail('on the rocks 色板缺失（:root[data-theme=night][data-mood=rocks] 应定义 --paper: #101322）');
for (const [name, t] of [['昼', dayTok], ['夜', nightTok], ['on the rocks ', rocksTok]]) {
	for (const fg of ['ink', 'ink-2', 'ink-3', 'link']) {
		for (const bg of ['paper', 'card']) {
			if (!t[fg] || !t[bg]) { fail(`${name}间色板缺少 --${fg} 或 --${bg}`); continue; }
			const r = ratio(t[fg], t[bg]);
			if (r < 4.5) fail(`${name}间 --${fg} 在 --${bg} 上对比度 ${r.toFixed(2)} < 4.5`);
		}
	}
}

// ── 7. SEO / 无障碍：跳到正文、页脚 RSS、结构化数据、sitemap lastmod ──
const ldOf = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => {
	if (m[1].includes('<')) fail('JSON-LD 里有未转义的 <（标题含 </script> 会截断脚本块）');
	try { return JSON.parse(m[1]); } catch { fail('JSON-LD 不是合法 JSON'); return {}; }
});
for (const [url, html] of pages) {
	if (!html.includes('class="skip-link"') && !/class="skip-link[ "]/.test(html)) fail(`${url} 缺少「跳到正文」链接`);
	if (!html.includes('href="/rss.xml" data-rss')) fail(`${url} 页脚缺少 RSS 链接`);
}
for (const url of ['/', '/en/']) {
	const types = ldOf(page(url)).flatMap((j) => (j['@graph'] ?? [j]).map((n) => n['@type']));
	if (!types.includes('WebSite') || !types.includes('Person')) fail(`${url} 缺少 WebSite/Person 结构化数据`);
}
for (const [col, ids] of [['works', works], ['logs', logs]]) {
	for (const id of ids) {
		const html = page(`/${col}/${id}/`);
		if (!html.includes('property="og:type" content="article"')) fail(`/${col}/${id}/ og:type 应为 article`);
		const post = ldOf(html).find((j) => j['@type'] === 'BlogPosting');
		if (!post?.datePublished || !post?.headline) fail(`/${col}/${id}/ 缺少 BlogPosting 结构化数据`);
	}
}
{
	const sm = readFileSync(join(dist, 'sitemap.xml'), 'utf8');
	for (const [col, ids] of [['works', works], ['logs', logs]]) {
		for (const id of ids) if (!new RegExp(`/${col}/${id}/</loc><lastmod>\\d{4}-\\d{2}-\\d{2}</lastmod>`).test(sm)) fail(`sitemap 里 /${col}/${id}/ 缺少 lastmod`);
	}
}

// ── 8. 字体减重：圆体只留 700 一个文件，900 用它（声明 700 900 区间，不做假粗体）；字体总量有上限 ──
{
	const fontDir = join(dist, 'fonts');
	const woff2 = readdirSync(fontDir).filter((f) => f.endsWith('.woff2'));
	const total = woff2.reduce((s, f) => s + statSync(join(fontDir, f)).size, 0);
	if (woff2.includes('moyo-round-900.woff2')) fail('仍然发布了 moyo-round-900.woff2（已合并进 700）');
	if (allCss.includes('moyo-round-900')) fail('CSS 仍引用 moyo-round-900.woff2');
	if (!/font-weight:\s*700 900/.test(allCss)) fail('moyo Round 应声明 font-weight: 700 900，让 900 直接用 700 字形');
	if (total > 460 * 1024) fail(`字体总量 ${(total / 1024).toFixed(0)} KB，超过 460 KB 上限`);
}

// ── 9. 第十一轮 on the rocks：入口每页都有，霓虹牌只在首页，致敬只用外链，不带原曲素材，JS 有预算 ──
{
	const homes = ['/', '/en/'];
	for (const [url, html] of pages) {
		if (url.startsWith('/404')) continue;
		if (!html.includes('id="rocks-toggle"')) fail(`${url} 顶栏缺少 on the rocks 入口章`);
		if (!html.includes('data-coaster-card')) fail(`${url} 缺少杯垫致敬卡`);
		const neon = html.includes('data-rocks-neon');
		if (homes.includes(url) !== neon) fail(`${url} 霓虹牌${neon ? '不应出现' : '缺失'}（只放首页）`);
		if (/<iframe|<audio|<video/i.test(html)) fail(`${url} 出现了 iframe/audio/video 嵌入`);
	}
	for (const url of homes) {
		if (!page(url).includes('nicovideo.jp/watch/sm23954284')) fail(`${url} 杯垫卡缺少原曲外链`);
		for (const k of ['data-rocks-glass', 'data-cheers', 'data-piano', 'data-waltz']) if (!page(url).includes(k)) fail(`${url} 缺少 ${k}`);
	}
	const allowedMedia = new Set(music.map(({ file }) => join(dist, file)));
	const media = [...walk(dist)].filter((p) => /\.(opus|ogg|oga|mp3|wav|m4a|aac|flac|mp4|webm|mov|m3u8)$/i.test(p) && !allowedMedia.has(p));
	if (media.length) fail(`dist 里有音视频文件：${media.map((p) => relative(dist, p)).join(', ')}`);
	for (const file of allowedMedia) if (!existsSync(file)) fail(`Missing track ${relative(dist, file)}`);
	for (const path of ['/music/', '/en/music/']) {
		const html = page(path);
		if (html.includes('data-radio-controls') !== Boolean(music.length)) fail(`${path}: controls must follow the manifest`);
	}
	for (const [url, html] of pages) {
		if (url === '/404') continue;
		if (html.includes('data-radio=') !== Boolean(music.length)) fail(`${url}: header player must follow the manifest`);
		if (['/', '/en/'].includes(url) && /href="(?:\/en)?\/music\/"/.test(html) !== Boolean(music.length)) fail(`${url}: music link must follow the manifest`);
		if ([...attrs(html, 'src'), ...attrs(html, 'href')].some((ref) => /\/player\.js(?:[?#]|$)/.test(ref))) fail(`${url}: eager player reference`);
	}
	// JS budget: all bundled chunks + the home page's inline module scripts; baseline bf2cd3e = 15202 + 5790 bytes
	const astroDir = join(dist, '_astro');
	const chunks = readdirSync(astroDir).filter((f) => f.endsWith('.js'));
	const playerPath = join(dist, 'player.js');
	if (chunks.some((f) => /^player[.-]/.test(f))) fail('player.js must be built outside the Astro bundles');
	if (!existsSync(playerPath)) fail('Missing /player.js');
	else {
		const size = statSync(playerPath).size;
		if (size > 4096) fail(`player.js ${size} bytes exceeds 4,096 bytes`);
		if (/\bimport\s*(?:[\w{*"'(])/.test(readFileSync(playerPath, 'utf8'))) fail('player.js must be self-contained');
		console.log(`  JS: lazy player.js ${size} bytes`);
	}
	// phase 2 (waltz + bar piano) is /rocks-extra.js, built on its own and added as a module <script> only inside the mood:
	// not counted in the eager budget, never referenced by a page's HTML, and has its own 2.5 KB budget
	const lazyPath = join(dist, 'rocks-extra.js');
	if (chunks.some((f) => f.startsWith('rocks-extra'))) fail('rocks-extra 不应被 Vite 打进 _astro（会带上 preload 助手）');
	if (!existsSync(lazyPath)) fail('缺少二期懒加载模块 /rocks-extra.js');
	else {
		const size = statSync(lazyPath).size;
		if (size > 2560) fail(`rocks-extra.js ${size} 字节，超过 2.5 KB`);
		if (/^\s*import[\s{]/m.test(readFileSync(lazyPath, 'utf8'))) fail('rocks-extra.js 不应有 import（音色由首页经 window.moyoSnd 传入）');
		for (const [url, html] of pages) if (html.includes('rocks-extra')) fail(`${url} 的 HTML 直接引用了懒加载模块`);
		console.log(`  JS：二期懒加载 rocks-extra.js ${size} 字节`);
	}
	// v3.4 sound effects: /sfx.js, added by SiteLayout only after sound is switched on; own 3 KB budget
	const sfxPath = join(dist, 'sfx.js');
	if (chunks.some((f) => f.startsWith('sfx'))) fail('sfx 不应被 Vite 打进 _astro');
	if (!existsSync(sfxPath)) fail('缺少音效懒加载模块 /sfx.js');
	else {
		const size = statSync(sfxPath).size;
		if (size > 3072) fail(`sfx.js ${size} 字节，超过 3 KB`);
		if (/^\s*import[\s{]/m.test(readFileSync(sfxPath, 'utf8'))) fail('sfx.js 不应有 import');
		for (const [url, html] of pages) if (/<script[^>]*src=["']?\/sfx\.js/i.test(html)) fail(`${url} 的 HTML 直接引用了 sfx.js`);
		console.log(`  JS：音效懒加载 sfx.js ${size} 字节`);
	}
	// v3.5 star cards: /cards.js, added by home.ts when idle or on the first touch of the slip; own 3 KB budget
	const cardsPath = join(dist, 'cards.js');
	if (chunks.some((f) => f.startsWith('cards'))) fail('cards must be built outside the Astro bundles');
	if (!existsSync(cardsPath)) fail('Missing /cards.js');
	else {
		const size = statSync(cardsPath).size;
		if (size > 3072) fail(`cards.js ${size} bytes exceeds 3,072 bytes`);
		if (/import\s*(?:[\w{*"'(])/.test(readFileSync(cardsPath, 'utf8'))) fail('cards.js must be self-contained');
		for (const [url, html] of pages) if (/<script[^>]*src=["']?\/cards\.js/i.test(html)) fail(`${url}: eager cards.js reference`);
		console.log(`  JS: lazy cards.js ${size} bytes`);
	}
	const ext = chunks.reduce((s, f) => s + statSync(join(astroDir, f)).size, 0);
	const inline = [...page('/').matchAll(/<script type="module"[^>]*>([\s\S]*?)<\/script>/g)].reduce((s, m) => s + m[1].length, 0);
	const BASE_JS = 15202 + 5790;
	// v3 budget (v3.2): +8 KB over baseline, set once for the whole v3 round instead of small raises per feature.
	// Eager v3 bytes: sfx loader, player opener + remembered music, shared volume, sky dial, meteor loop; daily (v3.5) fits the rest.
	// Everything heavier stays lazy with its own cap (player.js 4 KB, sfx.js 3 KB, cards.js 3 KB, rocks-extra.js 2.5 KB).
	// See docs/decisions/2026-12-21-v3-plan.md.
	const JS_BUDGET = 8 * 1024;
	if (ext + inline - BASE_JS > JS_BUDGET) fail(`新增 JS ${ext + inline - BASE_JS} 字节，超过 ${JS_BUDGET} 字节预算`);
	console.log(`  JS：外部 ${ext} + 首页内联 ${inline} 字节（比基线 ${ext + inline - BASE_JS >= 0 ? '+' : ''}${ext + inline - BASE_JS}）`);
}

if (failures.length) {
	console.error(`\n✗ 产物验收失败 ${failures.length} 项：`);
	for (const f of failures) console.error(`  - ${f}`);
	process.exit(1);
}
console.log(`✓ 产物验收通过：${pages.size} 个页面，作品 ${works.length}、日志 ${logs.length}`);
