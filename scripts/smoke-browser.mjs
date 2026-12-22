// 浏览器冒烟测试：npm run build 之后运行（npm run test:e2e）。
// Serve dist/ read-only. Default to local Edge and let CI select Playwright Chromium.
// 检查：控制台错误 / 加载失败、横向溢出、昼夜切换持久化、星图交互、标签重叠、减少动态、复制邮箱、立绘粒子。
import { createReadStream, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { makeRadioAudio } from './fixtures/radio-audio.mjs';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
if (!existsSync(dist)) {
	console.error('✗ 没有 dist/，先运行 npm run build');
	process.exit(1);
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain' };
let fixtureDir;
const fixtureAudio = makeRadioAudio();
const server = createServer((req, res) => {
	const url = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
	const fixture = fixtureDir && req.headers['x-radio-fixture'] === '1';
	if (fixture && /^\/music\/(hearth|window)\.opus$/.test(url)) {
		const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
		const end = fixtureAudio.length - 1;
		const start = range ? Number(range[1]) : 0;
		const last = range?.[2] ? Math.min(Number(range[2]), end) : end;
		res.setHeader('Accept-Ranges', 'bytes');
		if (start > last) { res.writeHead(416, { 'Content-Range': `bytes */${fixtureAudio.length}` }).end(); return; }
		if (range) res.setHeader('Content-Range', `bytes ${start}-${last}/${fixtureAudio.length}`);
		res.writeHead(range ? 206 : 200, { 'Content-Type': 'audio/ogg', 'Content-Length': last - start + 1 });
		res.end(fixtureAudio.subarray(start, last + 1));
		return;
	}
	const directory = fixture ? fixtureDir : dist;
	let file = normalize(join(directory, url));
	if (!file.startsWith(normalize(directory))) { res.writeHead(403).end(); return; }
	if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
	if (!existsSync(file)) { res.writeHead(404).end('not found'); return; }
	res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
	createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const failures = [];
const fail = (m) => failures.push(m);
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge' });

const PAGES = ['/', '/en/', '/works/', '/en/works/', '/about/', '/en/about/', '/logs/', '/music/', '/en/music/'];
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 844 } };

async function open(ctx, path, tag) {
	const page = await ctx.newPage();
	page.on('console', (m) => { if (m.type() === 'error') fail(`${tag} ${path} 控制台错误：${m.text()}`); });
	// 唯一放过的一条：浏览器自动发起的页面间过场（@view-transition navigation: auto）在测试里偶发被中止，
	// 新页面抛 InvalidStateError。基线 316984f 上同样约半数复现，与我们的脚本无关，访客最多少一次淡入淡出。
	// 见 docs/decisions/2026-12-05-round10-first-screen-fonts.md「遗留」。其他任何脚本异常仍然判失败。
	const VT_ABORT = /^Transition was aborted because of invalid state/;
	page.on('pageerror', (e) => { if (!VT_ABORT.test(e.message)) fail(`${tag} ${path} 脚本异常：${e.message}`); });
	// Leaving or reloading a page aborts streaming music and the idle /cards.js fetch; only those aborts are fine.
	const normalAbort = (r) => /(?:\.opus|\/cards\.js)$/.test(r.url()) && r.failure()?.errorText === 'net::ERR_ABORTED';
	page.on('requestfailed', (r) => { if (!normalAbort(r)) fail(`${tag} ${path} 请求失败：${r.url()}`); });
	page.on('response', (r) => { if (r.url().startsWith(BASE) && r.status() >= 400) fail(`${tag} ${path} ${r.status()}：${r.url()}`); });
	await page.goto(BASE + path, { waitUntil: 'load' });
	return page;
}

// 可见的星星标签两两不重叠（包括和其他星点）
async function labelOverlaps(page) {
	return page.evaluate(() => {
		const boxes = [...document.querySelectorAll('[data-label]')]
			.map((el) => ({ id: el.closest('[data-star]')?.getAttribute('data-star'), r: el.getBoundingClientRect() }))
			.filter((b) => b.r.width > 0 && b.r.height > 0);
		const hit = [];
		for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
			const a = boxes[i].r, b = boxes[j].r;
			if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) hit.push(`${boxes[i].id}×${boxes[j].id}`);
		}
		return { count: boxes.length, hit };
	});
}

for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
	for (const theme of ['night', 'day']) {
		const ctx = await browser.newContext({ viewport });
		await ctx.addInitScript((t) => { try { localStorage.setItem('moyo-theme', t); } catch {} }, theme);
		const tag = `[${vpName}/${theme}]`;
		for (const path of PAGES) {
			const page = await open(ctx, path, tag);
			// 懒加载图片：滚到底再回来，确保都被请求过
			await page.evaluate(async () => { window.scrollTo(0, document.body.scrollHeight); await new Promise((r) => setTimeout(r, 300)); window.scrollTo(0, 0); });
			// 没写 src 的图（按需加载的另一主题立绘）还没开始加载，不算坏图
			const broken = await page.evaluate(() => [...document.images].filter((i) => i.getAttribute('src') && i.complete && i.naturalWidth === 0).map((i) => i.src));
			if (broken.length) fail(`${tag} ${path} 图片坏了：${broken.join(', ')}`);
			const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
			if (over > 1) fail(`${tag} ${path} 横向溢出 ${over}px`);
			if ((await page.evaluate(() => document.documentElement.dataset.theme)) !== theme) fail(`${tag} ${path} 没有恢复主题 ${theme}`);

			if (path === '/' || path === '/en/') {
				await page.locator('[data-atlas]').scrollIntoViewIfNeeded();
				const filters = vpName === 'desktop' ? ['all', 'lyra'] : ['codex', 'machina', 'lyra', 'ludus'];
				for (const f of filters) {
					if (f !== 'all') await page.click(`[data-filter="${f}"]`);
					if (f !== 'all') {
						// 选中的星座必须完全可见（曾因选择器优先级被一起隐藏/调暗）
						const shown = await page.locator(`[data-region="${f}"]`).evaluate((r) => getComputedStyle(r).display !== 'none' && getComputedStyle(r).opacity === '1');
						if (!shown) fail(`${tag} ${path} 选中 ${f} 后该星座不可见或被调暗`);
					}
					const { count, hit } = await labelOverlaps(page);
					if (!count) fail(`${tag} ${path} 星图 ${f} 没有可见标签`);
					if (hit.length) fail(`${tag} ${path} 星图 ${f} 标签重叠：${hit.join(', ')}`);
				}
			}
			await page.close();
		}
		await ctx.close();
	}
}

// ── 交互 ──
{
	const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop, permissions: ['clipboard-read', 'clipboard-write'] });
	const page = await open(ctx, '/', '[interact]');

	// 昼夜切换并在刷新后保持
	const before = await page.evaluate(() => document.documentElement.dataset.theme);
	await page.click('#theme-toggle');
	// 等昼夜过场放完再刷新：过场中途跳转会让浏览器中止页面间过场并抛异常（测试竞态，约一半概率）
	await page.waitForFunction(() => !document.documentElement.classList.contains('theme-vt'), null, { timeout: 5000 });
	const after = await page.evaluate(() => document.documentElement.dataset.theme);
	if (before === after) fail('点击昼夜印章后主题没有变化');
	await page.reload();
	if ((await page.evaluate(() => document.documentElement.dataset.theme)) !== after) fail('刷新后昼夜选择没有保持');

	// 星图：点一颗星 → 对应卡片成为当前卡片且可见
	await page.locator('[data-atlas]').scrollIntoViewIfNeeded();
	const star = page.locator('[data-star]').nth(3);
	const id = await star.getAttribute('data-star');
	await star.click();
	if ((await star.getAttribute('aria-pressed')) !== 'true') fail('点击星星后 aria-pressed 没变 true');
	if (!(await page.locator(`[data-card="${id}"]`).isVisible())) fail(`点击星星 ${id} 后卡片不可见`);
	// 清单模式：所有卡片可见
	await page.click('[data-mode-btn="list"]');
	const hidden = await page.locator('[data-card]').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height === 0).length);
	if (hidden) fail(`清单模式下仍有 ${hidden} 张卡片隐藏`);
	await page.click('[data-mode-btn="chart"]');
	// 四颗主星都点过 → STARGAZER
	for (const m of await page.locator('[data-star].main').all()) await m.click();
	if (!(await page.locator('[data-atlas]').evaluate((e) => e.classList.contains('is-stargazer')))) fail('点遍主星后没有出现 STARGAZER 彩蛋');
	// 键盘：方向键在星星之间移动
	await page.locator('[data-star]').first().focus();
	await page.keyboard.press('ArrowRight');
	const focused = await page.evaluate(() => document.activeElement?.getAttribute('data-star'));
	if (!focused || focused === (await page.locator('[data-star]').first().getAttribute('data-star'))) fail('方向键没有移动到下一颗星');

	// 复制邮箱
	await page.locator('[data-copy]').first().click();
	const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
	if (clip !== ['leonryuu29', 'gmail.com'].join('@')) fail(`复制邮箱得到「${clip}」`);

	// 点立绘：台词 + 符号粒子
	await page.locator('[data-stage]').scrollIntoViewIfNeeded();
	await page.locator('[data-stage]').click();
	if (!(await page.locator('[data-bubble]').isVisible())) fail('点击立绘后没有台词便签');
	if (!(await page.locator('[data-glyphs] i').count())) fail('点击立绘后没有符号粒子');
	// 连点 30 下：同屏粒子有上限，停手后全部清掉（曾经卡住越堆越多）
	{
		const r = await page.locator('[data-stage]').boundingBox();
		for (let i = 0; i < 30; i++) { await page.mouse.click(r.x + 100, r.y + 150); await page.waitForTimeout(40); }
		const peak = await page.locator('[data-glyphs] i').count();
		if (peak > 12) fail(`连点立绘后同屏粒子 ${peak} 颗，超过上限 12`);
		await page.waitForTimeout(1800);
		const left = await page.locator('[data-glyphs] i').count();
		if (left) fail(`连点立绘停手后仍残留 ${left} 颗粒子`);
	}

	// 跳到正文：Tab 第一下聚焦到它
	{
		const fresh = await ctx.newPage();
		await fresh.goto(new URL('/', page.url()).href);
		await fresh.keyboard.press('Tab');
		const cls = await fresh.evaluate(() => document.activeElement?.className ?? '');
		if (!String(cls).includes('skip-link')) fail(`Tab 第一下聚焦到「${cls}」，不是跳到正文`);
		// 地址栏颜色跟着昼夜走
		const before = await fresh.evaluate(() => document.querySelector('meta[name="theme-color"]').content);
		await fresh.evaluate(() => { document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'day' ? 'night' : 'day'; });
		await fresh.waitForTimeout(50);
		const after = await fresh.evaluate(() => document.querySelector('meta[name="theme-color"]').content);
		if (before === after) fail('切换昼夜后 theme-color 没变');
		await fresh.close();
	}

	// 「百代」印章：单点就打开舞台卡，点背景关闭
	await page.locator('[data-seal]').scrollIntoViewIfNeeded();
	await page.locator('[data-seal]').click();
	if (!(await page.locator('[data-stagecard]').evaluate((d) => d.open))) fail('单点「百代」印章没有打开舞台卡');
	await page.mouse.click(5, 5);
	if (await page.locator('[data-stagecard]').evaluate((d) => d.open)) fail('点舞台卡背景没有关闭');

	// 语言切换
	await page.locator('.lang-switch').click();
	await page.waitForURL(/\/en\/$/);
	// 同理：等页面间的原生过场放完再关，避免中途销毁抛异常
	await page.waitForLoadState('load');
	await page.waitForFunction(() => !document.getAnimations().some((a) => String(a.effect?.pseudoElement ?? '').startsWith('::view-transition')), null, { timeout: 5000 });
	await ctx.close();
}

// ── 第十轮（二）：手机首屏看得到立绘；首屏只下载当前主题的立绘 ──
{
	const visible = (page) => page.evaluate(() => {
		const r = document.querySelector('.stage-page').getBoundingClientRect();
		const f = document.querySelector('.fortune').getBoundingClientRect();
		const shown = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
		return { top: Math.round(r.top), ratio: shown / r.height, fortuneBelow: f.top >= r.bottom - 1, fortuneLeft: f.right <= r.left + 1 };
	});
	// [视口, 最低露出比例]：立绘顶部要在 360px 以内
	for (const [vp, min] of [[{ width: 390, height: 844 }, 0.9], [{ width: 375, height: 667 }, 0.75]]) {
		const ctx = await browser.newContext({ viewport: vp });
		const page = await open(ctx, '/', `[first-screen ${vp.width}x${vp.height}]`);
		const v = await visible(page);
		if (v.top > 360) fail(`${vp.width}×${vp.height} 立绘顶部在 ${v.top}px，应 ≤ 360px`);
		if (v.ratio < min) fail(`${vp.width}×${vp.height} 首屏只露出立绘 ${(v.ratio * 100).toFixed(0)}%，应 ≥ ${min * 100}%`);
		if (!v.fortuneBelow) fail(`${vp.width}×${vp.height} 星签不在立绘下方`);
		await ctx.close();
	}
	{
		const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop });
		const page = await open(ctx, '/', '[first-screen desktop]');
		if (!(await visible(page)).fortuneLeft) fail('桌面端星签应在左列（立绘左侧）');
		await ctx.close();
	}
	for (const theme of ['night', 'day']) {
		const other = theme === 'day' ? 'night' : 'day';
		const ctx = await browser.newContext({ viewport: VIEWPORTS.mobile });
		await ctx.addInitScript((t) => { try { localStorage.setItem('moyo-theme', t); } catch {} }, theme);
		const got = [];
		ctx.on('request', (r) => { const m = r.url().match(/yukari-(day|night)\.webp/); if (m) got.push(m[1]); });
		const page = await open(ctx, '/', `[portrait ${theme}]`);
		await page.waitForTimeout(800);
		if (!got.includes(theme)) fail(`${theme} 首屏没有下载 ${theme} 立绘`);
		if (got.includes(other)) fail(`${theme} 首屏多下载了 ${other} 立绘`);
		const shownOk = await page.evaluate((t) => {
			const img = document.querySelector(`[data-portrait="${t}"]`);
			return !!img && img.complete && img.naturalWidth === 900;
		}, theme);
		if (!shownOk) fail(`${theme} 当前主题立绘没有显示出来`);
		// 切换主题后，另一张按需加载出来
		await page.locator('#theme-toggle').click();
		await page.waitForFunction((t) => { const i = document.querySelector(`[data-portrait="${t}"]`); return i && i.complete && i.naturalWidth === 900; }, other, { timeout: 5000 }).catch(() => fail(`${theme} → ${other} 切换后 ${other} 立绘没加载出来`));
		await ctx.close();
	}
}

// ── 第十一轮：on the rocks 之夜（星夜里的一种心情：data-theme=night + data-mood=rocks）──
{
	const mood = (page) => page.evaluate(() => ({
		theme: document.documentElement.dataset.theme,
		mood: document.documentElement.dataset.mood ?? null,
		color: document.querySelector('meta[name="theme-color"]').content,
		pressed: document.getElementById('rocks-toggle')?.getAttribute('aria-pressed'),
	}));
	const settle = (page) => page.waitForFunction(() => !document.documentElement.classList.contains('theme-vt'), null, { timeout: 5000 });
	// animations whose target sits inside a rocks-only element
	const rocksAnims = (page) => page.evaluate(() => document.getAnimations().filter((a) => {
		const t = a.effect?.target;
		return a.playState === 'running' && t instanceof Element && t.closest('[data-rocks-only]');
	}).length);

	const BASE_REQ = [
		'/',
		'/_astro/HomePage.astro_astro_type_script_index_0_lang.js',
		'/_astro/HomePage.css',
		'/_astro/SiteLayout.css',
		'/_astro/SkillAtlas.astro_astro_type_script_index_0_lang.js',
		'/_astro/Traits.css',
		'/_astro/sound.js',
		'/fonts/moyo-hand-400.woff2',
		'/fonts/moyo-round-700.woff2',
		'/icon-192.png',
		'/sky/stars.webp',
		'/wash/a.webp',
		'/wash/b.webp',
		'/wash/c.webp',
	];
	// Browsers may fetch the lazy avatar early. Allow it either way and hold
	// its response until the initial document and first screen have loaded.
	const deferred = '/oshi/yukari-av.webp';
	for (const theme of ['night', 'day']) {
		const ctx = await browser.newContext({ viewport: VIEWPORTS.mobile });
		ctx.setDefaultNavigationTimeout(10000);
		await ctx.addInitScript((t) => { try { localStorage.setItem('moyo-theme', t); } catch {} }, theme);
		// v3.5b: /cards.js (2.7 KB) is fetched on requestIdleCallback after the first screen, so today's card shows without a touch
		const allowed = new Set([...BASE_REQ, `/moyo/yukari-${theme}.webp`, deferred, '/cards.js']);
		const requested = new Set();
		const unexpected = new Set();
		ctx.on('request', (request) => {
			const { origin, pathname: path } = new URL(request.url());
			if (origin === BASE) requested.add(path.replace(/\.[\w-]{8}\.(js|css)$/, '.$1'));
			if (request.resourceType() === 'media'
				|| /\.(?:opus|ogg|oga|mp3|wav|m4a|aac|flac|mp4|webm|mov|m3u8)(?:$|\/)/i.test(path)
				|| /(?:^|\/)(?:player|rocks-extra|sfx)(?:[.-][\w-]+)?\.m?js$/i.test(path)
				|| path.startsWith('/music/') && request.resourceType() !== 'document') {
				unexpected.add(path);
			}
		});
		let releaseAvatar;
		const avatarReady = new Promise((resolve) => { releaseAvatar = resolve; });
		await ctx.route(`**${deferred}`, async (route) => {
			await avatarReady;
			await route.continue();
		});
		try {
			const page = await open(ctx, '/', `[cold ${theme}]`);
			const avatar = page.locator(`img[src="${deferred}"]`);
			const belowFold = await avatar.evaluate((image) =>
				image.loading === 'lazy'
				&& image.decoding === 'async'
				&& image.fetchPriority !== 'high'
				&& image.getBoundingClientRect().top >= window.innerHeight
				&& ![...document.querySelectorAll('link[rel="preload"]')]
					.some((link) => link.href === image.src || link.href === image.currentSrc));
			if (!belowFold) fail(`${theme}: the avatar must remain lazy and below the fold without preload or high priority`);
			if (!(await page.locator('#hero-title').isVisible())
				|| !(await page.locator(`[data-portrait="${theme}"]`).evaluate((image) => image.complete && image.naturalWidth > 0))) {
				fail(`${theme}: the first screen did not load while the avatar was deferred`);
			}
			await page.waitForTimeout(800);
			const extra = [...requested].filter((path) => !allowed.has(path));
			if (extra.length) fail(`${theme}: requests outside the cold-load allow-list: ${extra.join(', ')}`);
			if (unexpected.size) fail(`${theme}: media or deferred module requested on cold load: ${[...unexpected].join(', ')}`);
			if (await rocksAnims(page)) fail(`${theme}: rocks animations ran on cold load`);
			releaseAvatar();
			await avatar.scrollIntoViewIfNeeded();
			// decode() rejects while a lazy image is still loading, so wait for the download first.
			await avatar.evaluate((image) => image.complete && image.naturalWidth ? undefined : new Promise((resolve, reject) => {
				image.addEventListener('load', resolve, { once: true });
				image.addEventListener('error', () => reject(new Error('avatar failed to load')), { once: true });
			}));
			await avatar.evaluate((image) => image.decode());
		} finally {
			releaseAvatar();
			await ctx.close();
		}
	}

	// 2. state machine + persistence + across pages
	{
		const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop });
		const page = await open(ctx, '/', '[rocks]');
		if (!(await page.locator('#rocks-toggle').isVisible())) fail('顶栏没有 on the rocks 入口章');
		let s = await mood(page);
		if (s.mood || s.pressed !== 'false') fail(`默认不应处于 on the rocks：${JSON.stringify(s)}`);
		await page.click('#rocks-toggle');
		await settle(page);
		s = await mood(page);
		if (s.theme !== 'night' || s.mood !== 'rocks' || s.pressed !== 'true') fail(`点入口章后状态不对：${JSON.stringify(s)}`);
		if (s.color !== '#101322') fail(`on the rocks 下 theme-color 是 ${s.color}，应为 #101322`);
		if (!(await page.locator('[data-rocks-amb]').isVisible())) fail('on the rocks 下氛围层没有显示');
		const n = await rocksAnims(page);
		if (n < 1 || n > 12) fail(`on the rocks 下常驻动画 ${n} 个，应在 1–12 之间`);
		if ((await page.locator('[data-rocks-neon]').count()) !== 1 || !(await page.locator('[data-rocks-neon]').isVisible())) fail('首页没有霓虹牌');
		await page.reload();
		s = await mood(page);
		if (s.mood !== 'rocks' || s.color !== '#101322') fail(`刷新后 on the rocks 没有保持：${JSON.stringify(s)}`);
		await page.goto(BASE + '/works/', { waitUntil: 'load' });
		if ((await mood(page)).mood !== 'rocks') fail('换页后 on the rocks 没有保持');
		if (await page.locator('[data-rocks-neon]').count()) fail('内页不应出现霓虹牌');
		// toggle again: back to plain night
		await page.click('#rocks-toggle');
		await settle(page);
		s = await mood(page);
		if (s.theme !== 'night' || s.mood || s.color !== '#1b1530') fail(`再点入口章应回到普通星夜：${JSON.stringify(s)}`);
		// rocks → day/night stamp goes to day and clears the mood
		await page.click('#rocks-toggle');
		await settle(page);
		await page.click('#theme-toggle');
		await settle(page);
		s = await mood(page);
		if (s.theme !== 'day' || s.mood) fail(`on the rocks 中点昼夜印章应去白昼并清掉心情：${JSON.stringify(s)}`);
		await page.reload();
		if ((await mood(page)).mood) fail('去白昼后刷新又回到了 on the rocks');
		// from day: entry stamp goes straight to night + rocks
		await page.click('#rocks-toggle');
		await settle(page);
		s = await mood(page);
		if (s.theme !== 'night' || s.mood !== 'rocks') fail(`白昼下点入口章应进入星夜 + on the rocks：${JSON.stringify(s)}`);
		// keyboard: Enter toggles
		await page.locator('#rocks-toggle').focus();
		await page.keyboard.press('Enter');
		await settle(page);
		if ((await mood(page)).mood) fail('键盘 Enter 不能切换入口章');
		await ctx.close();
	}

	// 3. first paint already in rocks (theme-init), no flash
	{
		const ctx = await browser.newContext({ viewport: VIEWPORTS.mobile });
		await ctx.addInitScript(() => {
			try { localStorage.setItem('moyo-theme', 'night'); localStorage.setItem('moyo-mood', 'rocks'); } catch {}
			document.addEventListener('DOMContentLoaded', () => {
				window.__dcl = { mood: document.documentElement.dataset.mood, color: document.querySelector('meta[name="theme-color"]').content };
			});
		});
		const page = await open(ctx, '/about/', '[rocks first paint]');
		const dcl = await page.evaluate(() => window.__dcl);
		if (dcl?.mood !== 'rocks' || dcl?.color !== '#101322') fail(`首帧没有恢复 on the rocks：${JSON.stringify(dcl)}`);
		// a stale mood with day theme is ignored
		await page.evaluate(() => { localStorage.setItem('moyo-theme', 'day'); });
		await ctx.addInitScript(() => { try { localStorage.setItem('moyo-theme', 'day'); } catch {} });
		await page.reload();
		if ((await mood(page)).mood) fail('白昼下残留的 moyo-mood 不应生效');
		await ctx.close();
	}

	// 4. phones: header stays one row, first screen still shows the portrait
	for (const [vp, min] of [[{ width: 390, height: 844 }, 0.9], [{ width: 375, height: 667 }, 0.75]]) {
		const ctx = await browser.newContext({ viewport: vp });
		await ctx.addInitScript(() => { try { localStorage.setItem('moyo-theme', 'night'); localStorage.setItem('moyo-mood', 'rocks'); } catch {} });
		for (const path of ['/', '/en/', '/about/']) {
			const page = await open(ctx, path, `[rocks ${vp.width}x${vp.height}]`);
			const h = await page.evaluate(() => {
				const a = document.getElementById('rocks-toggle').getBoundingClientRect();
				const b = document.getElementById('theme-toggle').getBoundingClientRect();
				const brand = document.querySelector('.brand').getBoundingClientRect();
				return { dy: Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2), dyBrand: Math.abs((a.top + a.bottom) / 2 - (brand.top + brand.bottom) / 2), w: a.width, hgt: a.height, over: document.documentElement.scrollWidth - innerWidth };
			});
			if (h.dy > 6 || h.dyBrand > 12) fail(`${vp.width}×${vp.height} ${path} 顶栏折行了（入口章不在同一行）`);
			if (h.w < 40 || h.hgt < 40) fail(`${vp.width}×${vp.height} ${path} 入口章触控区 ${h.w}×${h.hgt}，应 ≥ 40×40`);
			if (h.over > 1) fail(`${vp.width}×${vp.height} ${path} 横向溢出 ${h.over}px`);
			if (path === '/') {
				const v = await page.evaluate(() => {
					const r = document.querySelector('.stage-page').getBoundingClientRect();
					return { top: r.top, ratio: (Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / r.height };
				});
				if (v.top > 360 || v.ratio < min) fail(`${vp.width}×${vp.height} on the rocks 下首屏立绘露出退步：top ${Math.round(v.top)}px，${(v.ratio * 100).toFixed(0)}%`);
			}
			await page.close();
		}
		await ctx.close();
	}

	// 5. interactions (fake clock for the melting ice)
	{
		const ctx = await browser.newContext({ viewport: VIEWPORTS.mobile, hasTouch: true });
		await ctx.addInitScript(() => {
			try { localStorage.setItem('moyo-theme', 'night'); localStorage.setItem('moyo-mood', 'rocks'); localStorage.setItem('moyo-sound', '0'); } catch {}
			window.__audio = 0;
			const A = window.AudioContext;
			if (A) window.AudioContext = class extends A { constructor(...a) { super(...a); window.__audio++; } };
		});
		const page = await ctx.newPage();
		page.on('pageerror', (e) => fail(`[rocks interact] 脚本异常：${e.message}`));
		await page.clock.install();
		await page.goto(BASE + '/', { waitUntil: 'load' });
		// freeze page time: a Playwright tap itself takes hundreds of real ms, so only runFor() may move the clock
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		const glass = page.locator('[data-rocks-glass]');
		if (!(await glass.isVisible())) fail('首页没有古典杯');
		const ta = await glass.evaluate((e) => getComputedStyle(e).touchAction);
		if (ta !== 'manipulation') fail(`古典杯 touch-action 是 ${ta}，应为 manipulation（防双击放大）`);
		const melt = () => glass.getAttribute('data-melt');
		if ((await melt()) !== '0') fail(`刚进来冰块应是满的（data-melt=0），实际 ${await melt()}`);
		await page.clock.runFor(65_000);
		if ((await melt()) !== '2') fail(`停留 65 秒后冰块应化到第 2 档，实际 ${await melt()}`);
		// hidden tab does not melt
		await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
		await page.clock.runFor(60_000);
		if ((await melt()) !== '2') fail(`标签页在后台时冰块不该继续化，实际 ${await melt()}`);
		await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
		await page.clock.runFor(60_000);
		if ((await melt()) !== '4') fail(`前台累计约 125 秒后冰块应化完（4），实际 ${await melt()}`);
		const said = await page.locator('[data-bubble]').evaluate((b) => !b.hidden && b.textContent.length > 0);
		if (!said) fail('冰化完时 moyo 没有说话');
		// tap the glass: ice refills, the stage bubble logic is not triggered by the glass
		await page.locator('[data-bubble]').evaluate((b) => { b.hidden = true; });
		await glass.tap();
		if ((await melt()) !== '0') fail(`点杯子后应加满冰，实际 ${await melt()}`);
		if (await page.locator('[data-bubble]').isVisible()) fail('点杯子误触发了立绘台词');
		// keyboard works too
		await glass.focus();
		await page.keyboard.press('Enter');
		// melt progress carries across pages (sessionStorage)
		await page.clock.runFor(40_000);
		await page.goto(BASE + '/en/', { waitUntil: 'load' });
		if ((await page.locator('[data-rocks-glass]').getAttribute('data-melt')) !== '1') fail('换页后冰块进度没有接着算');
		// muted: no AudioContext was created, and fast taps do not start a jam
		await page.goto(BASE + '/', { waitUntil: 'load' });
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		for (let i = 0; i < 4; i++) { await page.locator('[data-rocks-glass]').tap(); await page.clock.runFor(400); }
		if (await page.evaluate(() => window.__audio)) fail('静音状态下创建了 AudioContext');
		if ((await page.locator('[data-rocks-neon]').getAttribute('data-jam')) !== null) fail('静音状态下不该触发四拍入场');
		// sound on: four even taps at ~150 BPM → jam; uneven taps → no jam
		await page.evaluate(() => { localStorage.setItem('moyo-sound', '1'); window.dispatchEvent(new CustomEvent('moyo:sound', { detail: true })); });
		for (const gap of [700, 150, 700]) { await page.locator('[data-rocks-glass]').tap(); await page.clock.runFor(gap); }
		await page.locator('[data-rocks-glass]').tap();
		if ((await page.locator('[data-rocks-neon]').getAttribute('data-jam')) !== null) fail('节奏不匀也触发了四拍入场');
		await page.clock.runFor(3000);
		for (let i = 0; i < 4; i++) { await page.locator('[data-rocks-glass]').tap(); if (i < 3) await page.clock.runFor(400); }
		if ((await page.locator('[data-rocks-neon]').getAttribute('data-jam')) === null) fail('150 BPM 均匀点四下没有触发四拍入场');
		await page.clock.runFor(9000);
		if ((await page.locator('[data-rocks-neon]').getAttribute('data-jam')) !== null) fail('四拍入场结束后霓虹牌没有恢复');
		// phase 2: the jam unlocks the bar piano (5 pentatonic keys); low keys step the blue light, the middle key resets
		const piano = page.locator('[data-piano]');
		if (!(await piano.isVisible())) fail('四拍入场成功后没有解锁吧台小钢琴');
		const keys = piano.locator('button');
		if ((await keys.count()) !== 5) fail(`小钢琴应有 5 个键，实际 ${await keys.count()}`);
		for (const b of await keys.all()) {
			const r = await b.boundingBox();
			if (!r || r.height < 40 || r.width < 40) fail(`小钢琴键触控区 ${r && Math.round(r.width)}×${r && Math.round(r.height)}，应 ≥ 40×40`);
		}
		const step = () => page.evaluate(() => { const s = getComputedStyle(document.querySelector('[data-rocks-amb]')); return [s.getPropertyValue('--sb').trim(), s.getPropertyValue('--sr').trim()]; });
		await keys.nth(0).tap();
		await keys.nth(0).tap();
		const [sb] = await step();
		if (!sb || sb === '0') fail(`按两下低音键，蓝光没有迈步（--sb=${sb}）`);
		await keys.nth(4).tap();
		if (!(await step())[1] || (await step())[1] === '0') fail('按高音键，红光没有迈步');
		await keys.nth(2).tap();
		if ((await step()).some((v) => v && v !== '0')) fail(`按中间键应让两团光回原位，实际 ${await step()}`);
		await page.reload();
		if (!(await page.locator('[data-piano]').isVisible())) fail('刷新后小钢琴没有保持解锁（本次会话内）');
		// cheers on the fortune slip
		const cheers = page.locator('[data-cheers]');
		if (!(await cheers.isVisible())) fail('星签上没有碰杯小杯');
		const beforeText = await page.locator('[data-fortune]').textContent();
		await cheers.tap();
		// the rocks slip lives in the lazy /cards.js; a tap before it has loaded is replayed once it runs
		await page.waitForFunction(() => document.querySelector('[data-fortunes]')?.dataset.fortuneMode === 'rocks', null, { timeout: 5000 }).catch(() => {});
		if ((await page.locator('[data-fortunes]').getAttribute('data-fortune-mode')) !== 'rocks') fail('碰杯后星签没有换成今夜微醺签');
		if ((await page.locator('[data-fortune]').textContent()) === beforeText) fail('碰杯后星签文字没变');
		await ctx.close();
	}

	// 5b. phase 2 waltz: Betelgeuse then Rigel (muted works too); the phase-2 chunk is only fetched inside the mood
	{
		const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop });
		await ctx.addInitScript(() => { try { localStorage.setItem('moyo-theme', 'night'); localStorage.setItem('moyo-mood', 'rocks'); localStorage.setItem('moyo-sound', '0'); } catch {} });
		const lazyReq = [];
		ctx.on('request', (r) => { if (/rocks-extra/.test(r.url())) lazyReq.push(r.url()); });
		const page = await open(ctx, '/', '[rocks waltz]');
		await page.waitForTimeout(600);
		if (!lazyReq.length) fail('进入 on the rocks 后没有加载二期模块');
		if (await page.locator('[data-piano]').isVisible()) fail('没有四拍入场前，小钢琴不应出现');
		await page.locator('[data-stage]').scrollIntoViewIfNeeded();
		const center = (k) => page.locator(`[data-o="${k}"]`).evaluate((g) => { const r = g.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
		const b = await center('betelgeuse');
		await page.mouse.click(b.x, b.y);
		const r = await center('rigel');
		await page.mouse.click(r.x, r.y);
		const waltz = page.locator('[data-waltz]');
		if ((await waltz.getAttribute('data-on')) === null) fail('先点参宿四再点参宿七，没有跳起华尔兹');
		const bubbleText = await page.locator('[data-bubble]').textContent();
		if (!/华尔兹|waltz/i.test(bubbleText ?? '')) fail(`华尔兹时 moyo 应说话，实际「${bubbleText}」`);
		await page.waitForTimeout(8000);
		if ((await waltz.getAttribute('data-on')) !== null) fail('华尔兹结束后没有收场');
		if ((await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.target?.closest?.('[data-waltz]')).length))) fail('华尔兹结束后仍有动画在跑');
		await ctx.close();
		// day / night: the phase-2 chunk is never requested
		const plain = await browser.newContext({ viewport: VIEWPORTS.desktop });
		const plainReq = [];
		plain.on('request', (q) => { if (/rocks-extra/.test(q.url())) plainReq.push(q.url()); });
		const p2 = await open(plain, '/', '[rocks waltz plain]');
		await p2.waitForTimeout(600);
		if (plainReq.length) fail('普通星夜也加载了二期模块');
		await plain.close();
	}

	// 6. coaster homage card (footer, every page), keyboard + Esc + focus return
	{
		const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop });
		await ctx.addInitScript(() => { try { localStorage.setItem('moyo-theme', 'night'); localStorage.setItem('moyo-mood', 'rocks'); } catch {} });
		for (const path of ['/about/', '/']) {
			const page = await open(ctx, path, '[rocks coaster]');
			const btn = page.locator('[data-coaster]');
			if (!(await btn.isVisible())) { fail(`${path} 页脚没有杯垫印记`); await page.close(); continue; }
			await btn.focus();
			await page.keyboard.press('Enter');
			const card = page.locator('[data-coaster-card]');
			if (!(await card.evaluate((d) => d.open))) fail(`${path} 杯垫卡没有打开`);
			if (!(await card.locator('a[href*="sm23954284"]').count())) fail(`${path} 杯垫卡缺少原曲外链`);
			await page.keyboard.press('Escape');
			if (await card.evaluate((d) => d.open)) fail(`${path} Esc 没有关闭杯垫卡`);
			const back = await page.evaluate(() => document.activeElement?.hasAttribute('data-coaster'));
			if (!back) fail(`${path} 关闭杯垫卡后焦点没有回到杯垫印记`);
			await page.close();
		}
		// not in rocks: coaster / glass / cheers are hidden
		await ctx.addInitScript(() => { try { localStorage.removeItem('moyo-mood'); } catch {} });
		const page = await open(ctx, '/', '[rocks off]');
		for (const sel of ['[data-coaster]', '[data-rocks-glass]', '[data-cheers]', '[data-rocks-neon]', '[data-rocks-amb]']) {
			if (await page.locator(sel).first().isVisible()) fail(`普通星夜下 ${sel} 不应显示`);
		}
		await ctx.close();
	}

	// 7. reduced motion: nothing runs in rocks either; no JS: entry stamp hidden
	{
		const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop, reducedMotion: 'reduce' });
		await ctx.addInitScript(() => { try { localStorage.setItem('moyo-theme', 'night'); localStorage.setItem('moyo-mood', 'rocks'); } catch {} });
		const page = await open(ctx, '/', '[rocks reduce]');
		await page.waitForTimeout(500);
		// persistent motion = CSS animations (one-shot reveal transitions may still sit in their delay here)
		const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a instanceof CSSAnimation).length);
		if (running) fail(`减少动态 + on the rocks 下仍有 ${running} 个动画在跑`);
		await ctx.close();
		const nojs = await browser.newContext({ viewport: VIEWPORTS.desktop, javaScriptEnabled: false });
		const p2 = await nojs.newPage();
		await p2.goto(BASE + '/', { waitUntil: 'load' });
		if (await p2.locator('#rocks-toggle').isVisible()) fail('无 JS 时不应显示 on the rocks 入口章');
		await nojs.close();
	}
}

// ── 减少动态：没有在跑的 CSS 动画 ──
{
	const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop, reducedMotion: 'reduce' });
	const page = await open(ctx, '/', '[reduce]');
	await page.waitForTimeout(500);
	const running = await page.evaluate(() => document.getAnimations().flatMap((animation) => {
		if (animation.playState !== 'running') return [];
		const duration = animation.effect?.getComputedTiming().activeDuration;
		// Reduced-motion CSS uses a 0.01 ms transition so transition events can still fire.
		if (animation instanceof CSSTransition && duration <= 0.01) return [];
		return [`${animation.animationName ?? animation.transitionProperty ?? 'Web Animation'} (${duration} ms)`];
	}));
	if (running.length) fail(`Reduced motion: unexpected running animations: ${running.join(', ')}`);
	await page.locator('[data-stage]').click();
	if (await page.locator('[data-glyphs] i').count()) fail('减少动态模式下仍然放出了符号粒子');
	await ctx.close();
}

// v3.5b star cards: three draws per local day, then disabled until the next day; cards land in the collection
// book and survive reload; the book opens and closes from the keyboard; reduced motion never runs the flip
{
	const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop });
	const page = await ctx.newPage();
	page.on('pageerror', (e) => fail(`[cards] 脚本异常：${e.message}`));
	await page.clock.setFixedTime(new Date('2026-12-21T10:00:00'));
	const cardsReq = [];
	page.on('request', (r) => { if (new URL(r.url()).pathname === '/cards.js') cardsReq.push(r.url()); });
	await page.goto(BASE + '/', { waitUntil: 'load' });
	const ready = () => page.waitForFunction(() => document.querySelector('[data-fortunes]')?.dataset.ready !== undefined, null, { timeout: 5000 });
	await ready().catch(() => fail('[cards] /cards.js did not load when idle'));
	if (cardsReq.length !== 1) fail(`[cards] /cards.js requested ${cardsReq.length} times`);
	const slip = page.locator('[data-slip]');
	const draw = page.locator('[data-fortune-again]');
	if ((await slip.getAttribute('data-face')) !== 'back') fail('[cards] before the first draw the slip should be face down');
	const drawn = [];
	// draws 1–3 are forced to SSR, N, R: the first Math.random() picks the rarity, the second the card inside it
	for (const [want, x] of [['SSR', 0.999], ['N', 0.1], ['R', 0.7]]) {
		await page.evaluate((v) => { const seq = [v, 0.5]; Math.random = () => seq.shift() ?? 0.5; }, x);
		await draw.click();
		const r = await slip.getAttribute('data-rarity');
		if (r !== want) fail(`[cards] draw ${drawn.length + 1}: rarity ${r}, expected ${want}`);
		const cls = await slip.locator('.slip-front').evaluate((el) => getComputedStyle(el).borderTopWidth);
		if (want === 'SSR' && cls !== '3px') fail(`[cards] SSR frame not applied (border ${cls})`);
		drawn.push(await page.locator('[data-fortune]').textContent());
	}
	if ((await draw.getAttribute('aria-disabled')) !== 'true') fail('[cards] after three draws the button should be disabled');
	const lastText = drawn[2];
	await draw.click({ force: true });
	if ((await page.locator('[data-fortune]').textContent()) !== lastText) fail('[cards] a fourth draw on the same day changed the card');
	const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('moyo-cards')));
	if (saved.n !== 3 || saved.g.length !== 3) fail(`[cards] saved state ${JSON.stringify(saved)}`);
	// reload on the same day: still spent, last card face up
	await page.reload({ waitUntil: 'load' });
	await ready();
	if ((await draw.getAttribute('aria-disabled')) !== 'true') fail('[cards] reload on the same day re-enabled the draw');
	if ((await page.locator('[data-fortune]').textContent()) !== lastText) fail('[cards] reload did not keep the last card face up');
	// collection book: keyboard open, n / total, found vs silhouette, Esc closes and focus returns
	await page.locator('[data-card-book-open]').focus();
	await page.keyboard.press('Enter');
	const book = page.locator('[data-card-book]');
	if (!(await book.evaluate((d) => d.open))) fail('[cards] Enter on the book button did not open the dialog');
	const total = await page.locator('[data-card-book] [data-id]').count();
	if ((await page.locator('[data-book-count]').textContent()) !== `3 / ${total}`) fail(`[cards] book count ${await page.locator('[data-book-count]').textContent()}`);
	if ((await page.locator('[data-card-book] [data-got]').count()) !== 3) fail('[cards] the book should show 3 found cards');
	const gotTexts = await page.locator('[data-card-book] [data-got] [data-t]').allTextContents();
	for (const t of drawn) if (!gotTexts.includes(t)) fail(`[cards] drawn card missing from the book: ${t}`);
	await page.keyboard.press('Escape');
	if (await book.evaluate((d) => d.open)) fail('[cards] Esc did not close the book');
	if (!(await page.locator('[data-card-book-open]').evaluate((el) => el === document.activeElement))) fail('[cards] focus did not return to the book button');
	// next local day: three fresh draws, collection kept
	await page.clock.setFixedTime(new Date('2026-12-22T00:00:05'));
	await page.reload({ waitUntil: 'load' });
	await ready();
	if ((await draw.getAttribute('aria-disabled')) !== 'false') fail('[cards] the next day did not reset the draws');
	if ((await slip.getAttribute('data-face')) !== 'back') fail('[cards] the next day should start face down');
	await draw.click();
	const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('moyo-cards')));
	if (kept.n !== 1 || kept.g.length < 3) fail(`[cards] next-day state ${JSON.stringify(kept)}`);
	await ctx.close();
}
{
	const ctx = await browser.newContext({ viewport: VIEWPORTS.mobile, reducedMotion: 'reduce' });
	const page = await open(ctx, '/en/', '[cards reduce]');
	await page.waitForFunction(() => document.querySelector('[data-fortunes]')?.dataset.ready !== undefined, null, { timeout: 5000 });
	await page.locator('[data-fortune-again]').click();
	const flips = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && /card-flip|foil-sweep/.test(a.animationName ?? '')).length);
	if (flips) fail(`[cards] reduced motion still ran ${flips} flip animations`);
	if ((await page.locator('[data-slip]').getAttribute('data-face')) !== 'front') fail('[cards] reduced motion: the drawn card is not face up');
	if (!/^Draw · 2$/.test((await page.locator('[data-fortune-again]').textContent()).trim())) fail(`[cards] en label: ${await page.locator('[data-fortune-again]').textContent()}`);
	await ctx.close();
}

// v3.4 sound effects: muted visitors never fetch /sfx.js; with sound on it loads and every effect plays without errors
{
	const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop });
	await ctx.addInitScript(() => { try { localStorage.setItem('moyo-sound', '1'); } catch {} });
	const page = await open(ctx, '/', '[sfx]');
	await page.waitForFunction(() => typeof window.moyoSfx === 'function', null, { timeout: 5000 }).catch(() => fail('开声后 /sfx.js 没有加载或没有挂上 window.moyoSfx'));
	const errs = await page.evaluate(() => {
		const out = [];
		for (const [n, r] of [['page'], ['stamp'], ['chime'], ['tick'], ['draw', 'n'], ['draw', 'ssr']]) {
			try { window.moyoSfx(n, r); } catch (e) { out.push(`${n}: ${e.message}`); }
		}
		return out;
	});
	if (errs.length) fail(`音效播放出错：${errs.join('; ')}`);
	await page.locator('#theme-toggle').click();
	await page.waitForTimeout(300);
	await ctx.close();
}

// v3.3b radio autostart: silent cold load, music from the first gesture, quiet again once paused
{
	const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop });
	const page = await ctx.newPage();
	const early = [];
	page.on('request', (r) => { if (/\/player\.js|\.opus/.test(r.url())) early.push(r.url()); });
	await page.goto(BASE + '/en/', { waitUntil: 'load' });
	await page.waitForTimeout(800);
	if (early.length) fail(`Radio autostart: requested before any gesture: ${early.join(', ')}`);
	await page.mouse.click(5, 300);
	await page.waitForFunction(() => document.documentElement.classList.contains('radio-ready'), null, { timeout: 5000 })
		.catch(() => fail('Radio autostart: first click did not load the player'));
	if (await page.evaluate(() => localStorage.getItem('moyo-radio-on')) !== '1') fail('Radio autostart: first click did not turn music on');
	await page.evaluate(() => { localStorage.setItem('moyo-radio-on', '0'); });
	await page.goto(BASE + '/en/', { waitUntil: 'load' });
	await page.mouse.click(5, 300);
	await page.waitForTimeout(1200);
	if (await page.evaluate(() => document.documentElement.classList.contains('radio-ready'))) fail('Radio autostart: music came back after the visitor turned it off');
	await ctx.close();
}

// Autoplay blocked: when the first gesture is the play button itself, that one press must play, not play and pause
{
	const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop });
	await ctx.addInitScript(() => {
		localStorage.setItem('moyo-radio-on', '1');
		const play = HTMLMediaElement.prototype.play;
		let blocked = true;
		HTMLMediaElement.prototype.play = function () {
			if (blocked) { blocked = false; return Promise.reject(new DOMException('blocked', 'NotAllowedError')); }
			return play.call(this);
		};
	});
	const page = await open(ctx, '/music/', '[radio blocked]');
	await page.waitForFunction(() => document.documentElement.classList.contains('radio-ready'), null, { timeout: 5000 });
	await page.locator('[data-r-play]:visible').first().click();
	await page.waitForTimeout(400);
	const on = await page.evaluate(() => localStorage.getItem('moyo-radio-on'));
	if (on !== '1' || !(await page.locator('[data-playing]').count())) fail('Radio autoplay blocked: pressing play paused the music again');
	await ctx.close();
}

// v3.2 sky phases: the dial switches dusk / night / deep night, text stays readable, few animations run
{
	const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop });
	await ctx.addInitScript(() => { try { localStorage.setItem('moyo-theme', 'night'); } catch {} });
	const page = await open(ctx, '/', '[sky]');
	for (const phase of ['dusk', 'night', 'deep-night']) {
		await page.locator(`[data-sky="${phase}"]`).click();
		const r = await page.evaluate(() => {
			const css = getComputedStyle(document.documentElement);
			const lum = (hex) => {
				const v = hex.trim().replace('#', '').match(/../g).map((x) => parseInt(x, 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
				return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
			};
			const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
			const low = [];
			for (const fg of ['--ink', '--ink-2', '--ink-3', '--link']) for (const bg of ['--paper', '--card']) {
				const c = ratio(css.getPropertyValue(fg), css.getPropertyValue(bg));
				if (c < 4.5) low.push(`${fg}/${bg} ${c.toFixed(2)}`);
			}
			return { mood: document.documentElement.dataset.skyMood, pressed: document.querySelector('[data-sky][aria-pressed="true"]')?.getAttribute('data-sky'), low };
		});
		if (r.mood !== phase || r.pressed !== phase) fail(`夜色拨片：点 ${phase} 后是 ${r.mood} / ${r.pressed}`);
		if (r.low.length) fail(`夜色 ${phase} 对比度不足：${r.low.join(', ')}`);
	}
	await page.waitForTimeout(2500);
	// Steady state only: infinite, document-timeline animations (entrance reveals and scroll timelines excluded).
	const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity && a.timeline === document.timeline).length);
	if (running > 16) fail(`夜空常驻动画 ${running} 个，超过 16`);
	await page.reload();
	if (await page.evaluate(() => document.documentElement.dataset.skyMood) !== 'deep-night') fail('夜色拨片：刷新后档位没保留');
	await ctx.close();
}

// v3.5 daily pick: the section renders on / and /en/, today's picture and song depend only on the local date,
// only today's picture is ever requested, and without JS the first picture still shows.
const dailyData = JSON.parse(readFileSync(new URL('../src/data/daily.json', import.meta.url), 'utf8'));
const DAILY_AT = new Date(2026, 11, 21, 21, 30).getTime();
const localDay = () => { const n = new Date(); return Math.floor((n.getTime() - n.getTimezoneOffset() * 60000) / 86400000); };
async function openDaily(ctx, path, at, tag) {
	const page = await ctx.newPage();
	page.on('pageerror', (e) => fail(`${tag} ${path} script error: ${e.message}`));
	page.on('console', (m) => { if (m.type() === 'error') fail(`${tag} ${path} console error: ${m.text()}`); });
	await page.clock.setFixedTime(at);
	await page.goto(BASE + path, { waitUntil: 'load' });
	return page;
}
const dailyPick = (page) => page.evaluate(() => ({
	scenes: [...document.querySelectorAll('[data-pick=s]:not([hidden])')].map((el) => el.querySelector('img')?.dataset.srcset?.match(/\/scenes\/([a-z0-9-]+?)-480\.webp/)?.[1]),
	tracks: [...document.querySelectorAll('[data-pick=t]:not([hidden]) [data-r-track]')].map((el) => el.dataset.rTrack),
}));
{
	const music = JSON.parse(readFileSync(new URL('../src/data/music.json', import.meta.url), 'utf8'));
	for (const path of ['/', '/en/']) {
		for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
			const tag = `[daily ${vpName}]`;
			const ctx = await browser.newContext({ viewport });
			const scenes = [];
			ctx.on('request', (r) => { const p = new URL(r.url()).pathname; if (p.startsWith('/scenes/')) scenes.push(p); });
			const page = await openDaily(ctx, path, DAILY_AT, tag);
			const day = await page.evaluate(localDay);
			const want = { scene: dailyData.scenes[day % dailyData.scenes.length].id, track: music[day % music.length].id };
			const got = await dailyPick(page);
			if (got.scenes.join() !== want.scene || got.tracks.join() !== want.track) {
				fail(`${tag} ${path} picked ${got.scenes}/${got.tracks}, expected ${want.scene}/${want.track} for day ${day}`);
			}
			if (scenes.length) fail(`${tag} ${path} scene requested before scrolling: ${scenes.join(', ')}`);
			const section = page.locator('[data-daily]');
			await section.scrollIntoViewIfNeeded();
			const img = page.locator('[data-pick=s]:not([hidden]) img');
			await img.evaluate((el) => el.decode()).catch(() => fail(`${tag} ${path} today's picture did not load`));
			if (!(await section.isVisible()) || !(await img.isVisible())) fail(`${tag} ${path} daily section or picture not visible`);
			if (!(await page.locator('[data-pick=t]:not([hidden]) .daily-play').isVisible())) fail(`${tag} ${path} play button not visible`);
			await page.waitForTimeout(400);
			if (scenes.length !== 1 || !scenes[0].startsWith(`/scenes/${want.scene}`)) fail(`${tag} ${path} expected one request for ${want.scene}, got ${scenes.join(', ') || 'none'}`);
			// same date again: same pair; the next day: the next picture
			await page.reload({ waitUntil: 'load' });
			if (JSON.stringify(await dailyPick(page)) !== JSON.stringify(got)) fail(`${tag} ${path} pick changed on reload`);
			const next = await openDaily(ctx, path, DAILY_AT + 86400000, tag);
			if ((await dailyPick(next)).scenes.join() === want.scene) fail(`${tag} ${path} the next day showed the same picture`);
			await ctx.close();
		}
	}
	const nojs = await browser.newContext({ viewport: VIEWPORTS.desktop, javaScriptEnabled: false });
	const p = await nojs.newPage();
	await p.goto(BASE + '/', { waitUntil: 'load' });
	const still = p.locator('[data-daily] noscript + img, [data-daily] .daily-pic img[src]').first();
	await p.locator('[data-daily]').scrollIntoViewIfNeeded();
	if (!(await still.isVisible().catch(() => false))) fail('daily: no-JS default picture is not visible');
	if (await p.locator('[data-daily] .daily-play').first().isVisible()) fail('daily: play button shown without JS');
	await nojs.close();
}

// Exercise the real built header, controls and CSP with a generated playlist.
{
	const scratch = mkdtempSync(fileURLToPath(new URL('../node_modules/.radio-smoke-', import.meta.url)));
	try {
		fixtureDir = join(scratch, 'site');
		execFileSync(process.execPath, [
			'node_modules/astro/bin/astro.mjs', 'build', '--config', 'scripts/fixtures/radio.config.mjs', '--outDir', fixtureDir,
		], { stdio: 'inherit' });
		const screenshots = process.env.RADIO_SCREENSHOTS;
		for (const [view, viewport] of Object.entries(VIEWPORTS)) {
			if (screenshots) {
				const baseline = await browser.newContext({ viewport, colorScheme: 'dark', reducedMotion: 'reduce' });
				const home = await open(baseline, '/en/', `[radio ${view} baseline]`);
				await home.screenshot({ path: join(screenshots, `${view}-before.jpg`), quality: 82 });
				await baseline.close();
			}
			const ctx = await browser.newContext({
				viewport, colorScheme: 'dark', reducedMotion: 'reduce', extraHTTPHeaders: { 'x-radio-fixture': '1' },
			});
			await ctx.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }));
			const requested = [];
			ctx.on('request', (req) => {
				const path = new URL(req.url()).pathname;
				if (path === '/player.js' || path.endsWith('.opus')) requested.push(path);
			});
			const page = await open(ctx, '/en/', `[radio ${view}]`);
			if (requested.length) fail(`Radio ${view}: cold load requested ${requested}`);
			await page.locator('.radio-chip').click();
			const play = page.locator('.radio-dock [data-r-play]');
			await play.waitFor();
			if (requested.join() !== '/player.js') fail(`Radio ${view}: opening controls requested ${requested}`);
			const response = page.waitForResponse((res) => res.url().endsWith('/hearth.opus') && res.status() === 206);
			await play.click();
			await response;
			await page.waitForFunction(() => document.querySelector('.radio-dock [data-r-time]')?.textContent === '0:01');
			if (screenshots) await page.screenshot({ path: join(screenshots, `${view}-after.jpg`), quality: 82 });
			await play.click();
			// The clock may tick once more before the pause lands, so compare with the time it actually stopped at.
			const stoppedAt = await page.locator('.radio-dock [data-r-time]').textContent();
			const played = requested.filter((x) => x.endsWith('.opus')).length;
			await page.locator('.radio-link').click();
			await page.waitForURL('**/en/music/');
			if (await page.locator('[data-playing]').count() || requested.filter((x) => x.endsWith('.opus')).length !== played) {
				fail(`Radio ${view}: navigation started playback`);
			}
			await page.locator('.unlock').click();
			// The click only starts import('/player.js'); wait until the module has booted and restored state.
			await page.waitForFunction(() => document.documentElement.classList.contains('radio-ready'));
			if (await page.locator('.transport [data-r-time]').textContent() !== stoppedAt) fail(`Radio ${view}: resume position lost`);
			const seek = page.locator('[data-r-seek]');
			await seek.focus();
			await seek.press('End');
			await seek.press('ArrowLeft');
			await seek.press('ArrowLeft');
			if (await seek.inputValue() !== '4') fail(`Radio ${view}: keyboard seek did not set 0:04`);
			const mainPlay = page.locator('.transport [data-r-play]');
			await mainPlay.click();
			await page.waitForFunction(() => document.querySelector('.transport [data-r-time]')?.textContent === '0:05');
			await mainPlay.click();
			if (await page.evaluate(() => navigator.mediaSession?.metadata?.title) !== 'Inn by the Hearth') fail(`Radio ${view}: missing media metadata`);
			const volume = page.locator('[data-r-volume]');
			await volume.focus();
			await volume.press('Home');
			if (await page.evaluate(() => localStorage.getItem('moyo-volume')) !== '0') fail(`Radio ${view}: volume did not persist`);
			if (screenshots) await page.screenshot({ path: join(screenshots, `${view}-playlist.jpg`), quality: 82, fullPage: true });
			await page.locator('[data-r-track="window"]').click();
			await page.waitForFunction(() => document.querySelector('[data-r-track="window"]')?.getAttribute('aria-pressed') === 'true');
			await page.goBack();
			if (await page.locator('.radio-dock:not([open])').count()) await page.locator('.radio-chip').click();
			await play.waitFor();
			// The track was left playing, so the music stays on: Back keeps the newer track and continues it.
			if (await page.locator('.radio-dock [data-r-title]').textContent() !== 'Rain on the Window') {
				fail(`Radio ${view}: Back did not restore the newer track`);
			}
			if (await page.evaluate(() => localStorage.getItem('moyo-radio-on')) !== '1') fail(`Radio ${view}: playing did not remember music on`);
			// A fresh visit with music left on loads the player straight away; pausing turns that off again.
			const again = await open(ctx, '/en/', `[radio ${view} again]`);
			await again.waitForFunction(() => document.documentElement.classList.contains('radio-ready'), null, { timeout: 5000 })
				.catch(() => fail(`Radio ${view}: music left on did not load the player`));
			if (await again.locator('.radio-dock:not([open])').count()) await again.locator('.radio-chip').click();
			const againPlay = again.locator('.radio-dock [data-r-play]');
			// Wait for playback to really start (autoplay may be pending or blocked) before pausing.
			const playing = again.locator('[data-playing]').first();
			if (!(await playing.waitFor({ timeout: 3000 }).then(() => true, () => false))) await againPlay.click();
			await playing.waitFor({ timeout: 5000 }).catch(() => fail(`Radio ${view}: music left on did not start`));
			await againPlay.click();
			await again.waitForFunction(() => localStorage.getItem('moyo-radio-on') === '0', null, { timeout: 3000 })
				.catch(() => fail(`Radio ${view}: pausing did not turn music off`));
			await again.close();
			if (await page.locator('#theme-toggle').evaluate((el) => el.getBoundingClientRect().right > innerWidth)) {
				fail(`Radio ${view}: header overflow`);
			}
			await ctx.close();
		}
		// v3.5 daily pick: today's song button starts that song in the header player (player not loaded yet)
		const fixtureTracks = JSON.parse(readFileSync(new URL('./fixtures/radio.json', import.meta.url), 'utf8'));
		for (const at of [DAILY_AT, DAILY_AT + 86400000]) {
			const ctx = await browser.newContext({ viewport: VIEWPORTS.mobile, reducedMotion: 'reduce', extraHTTPHeaders: { 'x-radio-fixture': '1' } });
			const page = await openDaily(ctx, '/en/', at, '[daily play]');
			const day = await page.evaluate(localDay);
			const want = fixtureTracks[day % fixtureTracks.length];
			const button = page.locator('[data-pick=t]:not([hidden]) .daily-play');
			if (await button.getAttribute('data-r-track') !== want.id) fail(`Daily play: button is not today's song ${want.id}`);
			const response = page.waitForResponse((res) => res.url().endsWith(want.file) && res.status() < 300, { timeout: 8000 });
			await button.click();
			await response.catch(() => fail(`Daily play: ${want.file} was not requested`));
			await page.locator('.radio-dock[data-playing]').waitFor({ timeout: 5000 }).catch(() => fail(`Daily play: ${want.id} did not start`));
			const title = await page.locator('.radio-dock [data-r-title]').first().textContent();
			if (title !== want.title.en) fail(`Daily play: header shows ${title}, expected ${want.title.en}`);
			if (await button.getAttribute('aria-pressed') !== 'true') fail('Daily play: the button does not show its song as current');
			// with the player loaded, the same button keeps working (pause from the header, then play again here)
			await page.locator('.radio-chip').click();
			await page.locator('.radio-dock [data-r-play]').click();
			await page.locator('.radio-dock:not([data-playing])').waitFor({ timeout: 3000 });
			await button.click();
			await page.locator('.radio-dock[data-playing]').waitFor({ timeout: 5000 }).catch(() => fail('Daily play: second tap did not play'));
			await ctx.close();
		}
	} catch (error) {
		fail(`Night Radio fixture: ${error.message}`);
	} finally {
		fixtureDir = undefined;
		rmSync(scratch, { recursive: true, force: true });
	}
}

await browser.close();
server.close();
if (failures.length) {
	console.error(`\n✗ 浏览器冒烟失败 ${failures.length} 项：`);
	for (const f of [...new Set(failures)]) console.error(`  - ${f}`);
	process.exit(1);
}
console.log(`✓ 浏览器冒烟通过：${PAGES.length} 个页面 × 2 视口 × 2 主题 + 交互 + 减少动态`);
