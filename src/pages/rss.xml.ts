// RSS：作品和日志合在一起，按日期倒序。手写 XML，不引入额外依赖。
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const GET: APIRoute = async ({ site }) => {
	const base = site ?? new URL('https://moyo.moe');
	const works = await getCollection('works', ({ data }) => !data.draft);
	const logs = await getCollection('logs', ({ data }) => !data.draft);
	const items = [
		...works.map((e) => ({ title: e.data.title, summary: e.data.summary ?? '', date: e.data.date, path: `/works/${e.id}/`, cat: '作品' })),
		...logs.map((e) => ({ title: e.data.title, summary: e.data.summary ?? '', date: e.data.date, path: `/logs/${e.id}/`, cat: '日志' })),
	].sort((a, b) => b.date.getTime() - a.date.getTime());
	const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
<title>moyo 的个人主页</title>
<link>${base.href}</link>
<description>moyo 的作品和日志</description>
<language>zh-CN</language>
${items
	.map((i) => {
		const url = new URL(i.path, base).href;
		return `<item><title>${esc(i.title)}</title><link>${url}</link><guid>${url}</guid><category>${i.cat}</category><pubDate>${i.date.toUTCString()}</pubDate><description>${esc(i.summary)}</description></item>`;
	})
	.join('\n')}
</channel>
</rss>
`;
	return new Response(body, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
