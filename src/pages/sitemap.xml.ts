// sitemap：固定页面 + 每篇作品和日志（详情页带 lastmod，取文章日期）。
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

const FIXED = ['/', '/en/', '/works/', '/en/works/', '/logs/', '/about/', '/en/about/'];
const day = (d: Date) => d.toISOString().slice(0, 10);

export const GET: APIRoute = async ({ site }) => {
	const base = site ?? new URL('https://moyo.moe');
	const works = await getCollection('works', ({ data }) => !data.draft);
	const logs = await getCollection('logs', ({ data }) => !data.draft);
	const entries: { path: string; lastmod?: string }[] = [
		...FIXED.map((path) => ({ path })),
		...works.map((e) => ({ path: `/works/${e.id}/`, lastmod: day(e.data.date) })),
		...logs.map((e) => ({ path: `/logs/${e.id}/`, lastmod: day(e.data.date) })),
	];
	const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map(({ path, lastmod }) => `<url><loc>${new URL(path, base).href}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`;
	return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
