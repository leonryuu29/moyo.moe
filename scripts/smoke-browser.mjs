// 浏览器冒烟测试：npm run build 之后运行（npm run test:e2e）。
// 用本机 Edge（channel: 'msedge'），不下载浏览器；内置一个只读静态服务器伺服 dist/。
// 检查：控制台错误 / 加载失败、横向溢出、昼夜切换持久化、星图交互、标签重叠、减少动态、复制邮箱、立绘粒子。
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
if (!existsSync(dist)) {
	console.error('✗ 没有 dist/，先运行 npm run build');
	process.exit(1);
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain' };
const server = createServer((req, res) => {
	const url = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
	let file = normalize(join(dist, url));
	if (!file.startsWith(normalize(dist))) { res.writeHead(403).end(); return; }
	if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
	if (!existsSync(file)) { res.writeHead(404).end('not found'); return; }
	res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
	createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const failures = [];
const fail = (m) => failures.push(m);
const browser = await chromium.launch({ channel: 'msedge' });

const PAGES = ['/', '/en/', '/works/', '/en/works/', '/about/', '/en/about/', '/logs/'];
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 844 } };

async function open(ctx, path, tag) {
	const page = await ctx.newPage();
	page.on('console', (m) => { if (m.type() === 'error') fail(`${tag} ${path} 控制台错误：${m.text()}`); });
	// 唯一放过的一条：浏览器自动发起的页面间过场（@view-transition navigation: auto）在测试里偶发被中止，
	// 新页面抛 InvalidStateError。基线 316984f 上同样约半数复现，与我们的脚本无关，访客最多少一次淡入淡出。
	// 见 docs/decisions/2026-12-05-round10-first-screen-fonts.md「遗留」。其他任何脚本异常仍然判失败。
	const VT_ABORT = /^Transition was aborted because of invalid state/;
	page.on('pageerror', (e) => { if (!VT_ABORT.test(e.message)) fail(`${tag} ${path} 脚本异常：${e.message}`); });
	page.on('requestfailed', (r) => fail(`${tag} ${path} 请求失败：${r.url()}`));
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

// ── 减少动态：没有在跑的 CSS 动画 ──
{
	const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop, reducedMotion: 'reduce' });
	const page = await open(ctx, '/', '[reduce]');
	await page.waitForTimeout(500);
	const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
	if (running) fail(`减少动态模式下仍有 ${running} 个动画在跑`);
	await page.locator('[data-stage]').click();
	if (await page.locator('[data-glyphs] i').count()) fail('减少动态模式下仍然放出了符号粒子');
	await ctx.close();
}

await browser.close();
server.close();
if (failures.length) {
	console.error(`\n✗ 浏览器冒烟失败 ${failures.length} 项：`);
	for (const f of [...new Set(failures)]) console.error(`  - ${f}`);
	process.exit(1);
}
console.log(`✓ 浏览器冒烟通过：${PAGES.length} 个页面 × 2 视口 × 2 主题 + 交互 + 减少动态`);
