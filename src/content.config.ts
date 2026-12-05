import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';

// 作品：一篇 Markdown 一件作品
const works = defineCollection({
	loader: glob({ pattern: '**/*.md', base: './src/content/works' }),
	schema: z.object({
		title: z.string(),
		status: z.string(),
		date: z.coerce.date(),
		/** 一句话简介：卡片、归档页、分享描述用 */
		summary: z.string().optional(),
		tags: z.array(z.string()).default([]),
		draft: z.boolean().default(false),
	}),
});

// 日志：一篇 Markdown 一篇手记
const logs = defineCollection({
	loader: glob({ pattern: '**/*.md', base: './src/content/logs' }),
	schema: z.object({
		title: z.string(),
		tag: z.string(),
		date: z.coerce.date(),
		summary: z.string().optional(),
		draft: z.boolean().default(false),
	}),
});

// 链接：外部主页与友链
const links = defineCollection({
	loader: file('src/content/links.json'),
	schema: z.object({
		label: z.string(),
		meta: z.string(),
		url: z.url().optional(),
		order: z.number().default(0),
	}),
});

// 最近更新：首页时间线
const updates = defineCollection({
	loader: file('src/content/updates.json'),
	schema: z.object({
		date: z.coerce.date(),
		text: z.string(),
	}),
});

export const collections = { works, logs, links, updates };
