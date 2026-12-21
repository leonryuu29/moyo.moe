import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, relative, resolve } from 'node:path';
import { chromium } from 'playwright';

// Build both revisions separately, then pass their dist directories here.
// Usage: node scripts/compare-home.mjs <before-dist> <after-dist> <screenshots>
const [before, after, output] = process.argv.slice(2);
assert(before && after && output, 'Expected before-dist, after-dist and screenshot directories');

const mime = {
	'.html': 'text/html; charset=utf-8',
	'.css': 'text/css',
	'.js': 'text/javascript',
	'.svg': 'image/svg+xml',
	'.webp': 'image/webp',
	'.woff2': 'font/woff2',
};
const date = new Date('2026-12-21T20:00:00Z');
const viewports = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } };

async function serve(directory) {
	const root = resolve(directory);
	await stat(join(root, 'index.html'));
	const server = createServer(async (req, res) => {
		const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
		let file = resolve(root, `.${path}`);
		if (relative(root, file).startsWith('..')) {
			res.writeHead(403).end();
			return;
		}
		try {
			if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
			await stat(file);
		} catch {
			res.writeHead(404).end();
			return;
		}
		res.writeHead(200, { 'content-type': mime[extname(file)] ?? 'application/octet-stream' });
		createReadStream(file).pipe(res);
	});
	await new Promise((done, reject) => {
		server.once('error', reject);
		server.listen(0, '127.0.0.1', done);
	});
	return server;
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge' });
const servers = [];
let matched = 0;
const diffs = [];

async function capture(server, build, { path, viewport, mode }, name) {
	// Keep viewport metrics and the visitor's calendar fixed across both builds.
	const noJS = mode === 'no-js';
	const theme = mode === 'day' ? 'day' : 'night';
	const context = await browser.newContext({
		viewport,
		deviceScaleFactor: 1,
		colorScheme: theme === 'day' ? 'light' : 'dark',
		reducedMotion: 'reduce',
		timezoneId: 'Europe/Berlin',
		javaScriptEnabled: !noJS,
	});
	try {
		const page = await context.newPage();
		if (!noJS) {
			await page.clock.setFixedTime(date);
			await page.addInitScript(({ theme, mode }) => {
				localStorage.setItem('moyo-theme', theme);
				if (mode === 'rocks') localStorage.setItem('moyo-mood', 'rocks');
			}, { theme, mode });
		}
		await page.goto(`http://127.0.0.1:${server.address().port}${path}`, { waitUntil: 'networkidle' });
		const portrait = noJS ? 'noscript img' : `[data-portrait="${theme}"]`;
		await page.locator(portrait).evaluate((image) => image.decode());
		if (noJS) {
			await page.locator('[data-fortune]').waitFor({ state: 'visible' });
			assert.equal(await page.locator('[data-fortune-again]').isVisible(), false);
		} else {
			assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
			assert.equal(await page.locator('html').getAttribute('data-mood'), mode === 'rocks' ? 'rocks' : null);
			await page.locator('[data-fortune-date]').waitFor({ state: 'visible' });
			assert.equal(await page.locator('[data-fortune-date]').textContent(), '12.21');
		}
		// Decode lazy images without scrolling, so full-page captures use the same
		// raster and reveal state as the viewport capture.
		await page.evaluate(async (noJS) => {
			await document.fonts.ready;
			await Promise.all([...document.images].filter((image) => image.getAttribute('src')).map((image) => {
				if (image.loading === 'lazy') image.loading = 'eager';
				return image.decode();
			}));
			if (!noJS) await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
		}, noJS);
		const screenshot = (suffix, fullPage) => page.screenshot({
			path: join(output, `${name}-${suffix}-${build}.png`),
			fullPage,
			animations: 'disabled',
			caret: 'hide',
		});
		// Prime the compositor before recording the first image in each context.
		await page.screenshot({ animations: 'disabled', caret: 'hide' });
		const result = { viewport: await screenshot('viewport', false), full: await screenshot('full', true) };
		if (mode === 'night') {
			const seal = page.locator('[data-seal]');
			const dialog = page.locator('[data-stagecard]');
			await seal.click();
			await dialog.waitFor({ state: 'visible' });
			result.dialog = await screenshot('dialog', false);
			await page.keyboard.press('Escape');
			await dialog.waitFor({ state: 'hidden' });
			assert.equal(await seal.evaluate((button) => document.activeElement === button), true);
		}
		return result;
	} finally {
		await context.close();
	}
}

try {
	servers.push(await serve(before));
	servers.push(await serve(after));
	console.log(`Browser ${browser.version()}, ${date.toISOString()}, Europe/Berlin, DPR 1`);
	for (const [locale, path] of Object.entries({ zh: '/', en: '/en/' })) {
		for (const [size, viewport] of Object.entries(viewports)) {
			for (const mode of ['day', 'night', 'rocks', 'no-js']) {
				const name = `${locale}-${size}-${mode}`;
				const params = { path, viewport, mode };
				const baseline = await capture(servers[0], 'before', params, name);
				const candidate = await capture(servers[1], 'after', params, name);
				for (const [shot, png] of Object.entries(baseline)) {
					if (png.equals(candidate[shot])) matched++;
					else diffs.push(`${name}-${shot}`);
				}
			}
		}
	}
	console.log(`${matched} byte-identical PNG pairs, ${diffs.length} different`);
	assert.deepEqual(diffs, []);
} finally {
	await browser.close();
	for (const server of servers) server.close();
}
