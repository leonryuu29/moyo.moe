// @ts-check
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';

// 唯一的内联脚本（防闪烁主题恢复）：Astro 不会给 is:inline 脚本自动算哈希，这里手动算
const themeInit = readFileSync(new URL('./src/scripts/theme-init.js', import.meta.url), 'utf8');
/** @type {`sha256-${string}`} */
const themeInitHash = `sha256-${createHash('sha256').update(themeInit).digest('base64')}`;

// Cloudflare Web Analytics 的信标脚本（在 Cloudflare 面板开启后自动注入）
const CF_ANALYTICS = 'https://static.cloudflareinsights.com';

// https://astro.build/config
export default defineConfig({
	site: 'https://moyo.moe',
	output: 'static',
	// Shiki 的内联样式与 CSP 冲突，代码高亮改用基于 class 的 Prism
	markdown: { syntaxHighlight: 'prism' },
	security: {
		// 构建时为每个内联 <script>/<style> 计算哈希，写进页面的 CSP <meta>
		csp: {
			algorithm: 'SHA-256',
			directives: [
				"default-src 'self'",
				"img-src 'self' data:",
				"font-src 'self'",
				`connect-src 'self' https://cloudflareinsights.com`,
				"object-src 'none'",
				"base-uri 'self'",
				"form-action 'self'",
				'upgrade-insecure-requests',
			],
			scriptDirective: {
				resources: ["'self'", CF_ANALYTICS],
				hashes: [themeInitHash],
			},
			styleDirective: {
				// 仅放行 style="--tilt:…" 这类属性里的 CSS 变量；<style> 元素仍按哈希校验
				resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }],
				// style-src-attr 不回落到 style-src，单独声明即可，上面的 'self' 只作用于 <style>/<link>
			},
		},
	},
});
