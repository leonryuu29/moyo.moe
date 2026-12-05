// 构建产物验收：npm run build 之后运行（npm run verify）。任何一项失败都以 exit 1 结束。
// 只依赖 Node 内置模块；按 dist/ 的真实 HTML 检查，而不是按源码猜。
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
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
	for (const m of html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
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

if (failures.length) {
	console.error(`\n✗ 产物验收失败 ${failures.length} 项：`);
	for (const f of failures) console.error(`  - ${f}`);
	process.exit(1);
}
console.log(`✓ 产物验收通过：${pages.size} 个页面，作品 ${works.length}、日志 ${logs.length}`);
