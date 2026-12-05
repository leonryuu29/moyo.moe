// sitemap：固定页面 + 每篇作品和日志。
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

const FIXED = ['/', '/en/', '/works/', '/en/works/', '/logs/', '/about/', '/en/about/'];

export const GET: APIRoute = async ({ site }) => {
	const base = site ?? new URL('https://moyo.moe');
	const works = await getCollection('works', ({ data }) => !data.draft);
	const logs = await getCollection('logs', ({ data }) => !data.draft);
	const paths = [...FIXED, ...works.map((e) => `/works/${e.id}/`), ...logs.map((e) => `/logs/${e.id}/`)];
	const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((p) => `<url><loc>${new URL(p, base).href}</loc></url>`).join('\n')}
</urlset>
`;
	return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
