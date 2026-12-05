// Bilingual site data: profile, story, now, skills atlas, works index.
// Every user-facing string is { zh, en }. Logs stay Chinese-only.
// Public scope agreed with the owner: country/city, school/major, languages, email, GitHub, Bilibili.

export type Locale = 'zh' | 'en';
export type L = { zh: string; en: string };
export const tx = (l: L, loc: Locale) => l[loc];

export const GITHUB = 'https://github.com/leonryuu29';
export const BILI_SPACE = 'https://space.bilibili.com/397636790';
// Email is assembled in the browser (CopyEmail) so the address never appears as plain text in HTML.
export const EMAIL_PARTS = ['leonryuu29', 'gmail.com'] as const;

/* ── Editable text lives in content.json (edit it with: npm run studio) ── */
import content from './content.json';

export type Tag = string | L;
export type StoryKind = 'edu' | 'work' | 'mile';
export type IndexItem = { title: L; meta: L; url: string; kind: 'bili' | 'github' | 'wip'; img?: string };

export const profile = { handle: 'moyo', alias: 'Leonryuu', ...content.profile } as {
	handle: string; alias: string; tagline: L; facts: { k: L; v: L }[]; languages: { name: L; level: L }[];
};
export const nowUpdated: string = content.nowUpdated;
export const now = content.now as { label: L; text: L }[];
export const story = content.story as { when: string; kind: StoryKind; title: L; note?: L }[];
export const oshi = content.oshi as { name: string; sub: L; avatar?: string; img?: string; w?: number; h?: number; credit?: string }[];
export const traits = content.traits as { id: string; title: L; tags: Tag[]; note: L }[];
export const album = content.album as { src: string; w: number; h: number; title: L; meta: L }[];
export const artIndex = content.artIndex as IndexItem[];
export const hardcoreIndex = content.hardcoreIndex as IndexItem[];

/* ── Skill atlas ── */
export type Magnitude = 1 | 2 | 3 | 4;
export const magnitudes: Record<Magnitude, L> = {
	1: { zh: 'Ⅰ 耀星 · 核心', en: 'I · Core' },
	2: { zh: 'Ⅱ 亮星 · 熟练', en: 'II · Proficient' },
	3: { zh: 'Ⅲ 伴星 · 能上手', en: 'III · Working' },
	4: { zh: 'Ⅳ 新星 · 探索中', en: 'IV · Exploring' },
};

export type Evidence = { kind: 'github' | 'bili' | 'cert' | 'site' | 'wip'; title: L; url?: string };
export type ConstellationId = 'codex' | 'machina' | 'lyra' | 'ludus';
export type Skill = {
	id: string;
	c: ConstellationId;
	mag: Magnitude;
	/** short ASCII label shown on the chart for the main star */
	short: string;
	name: L;
	note: L;
	evidence: Evidence[];
};

// Slot template per constellation, in local 0..100 coords. Slot 0 is the main star.
// edges only draw when both slots are filled; skills fill slots in array order.
export type Slot = { x: number; y: number; a: 'top' | 'bottom' | 'left' | 'right' };
export const constellations: { id: ConstellationId; name: L; latin: string; hue: string; slots: Slot[]; edges: [number, number][] }[] = [
	{
		id: 'codex', latin: 'Codex', hue: 'var(--wc-violet)',
		name: { zh: '代码与 AI', en: 'Code & AI' },
		slots: [
			{ x: 46, y: 40, a: 'top' }, { x: 18, y: 26, a: 'left' }, { x: 76, y: 20, a: 'right' },
			{ x: 26, y: 72, a: 'left' }, { x: 70, y: 66, a: 'right' }, { x: 50, y: 88, a: 'bottom' },
		],
		edges: [[0, 1], [0, 2], [0, 3], [0, 4], [4, 5]],
	},
	{
		id: 'machina', latin: 'Machina', hue: 'var(--wc-gold)',
		name: { zh: '工控与硬件', en: 'Automation & HW' },
		slots: [
			{ x: 52, y: 34, a: 'top' }, { x: 22, y: 58, a: 'left' }, { x: 78, y: 60, a: 'right' },
			{ x: 48, y: 84, a: 'bottom' }, { x: 84, y: 22, a: 'right' }, { x: 16, y: 20, a: 'left' },
		],
		edges: [[0, 1], [0, 2], [1, 3], [2, 3], [0, 4], [0, 5]],
	},
	{
		id: 'lyra', latin: 'Lyra', hue: 'var(--wc-magenta)',
		name: { zh: '声音与影像', en: 'Sound & Video' },
		slots: [
			{ x: 50, y: 26, a: 'top' }, { x: 24, y: 52, a: 'left' }, { x: 76, y: 52, a: 'right' },
			{ x: 32, y: 84, a: 'bottom' }, { x: 70, y: 84, a: 'bottom' }, { x: 86, y: 20, a: 'right' },
		],
		edges: [[0, 1], [0, 2], [1, 3], [2, 4], [3, 4], [0, 5]],
	},
	{
		id: 'ludus', latin: 'Ludus', hue: 'var(--wc-coral)',
		name: { zh: '语言与游艺', en: 'Languages & Play' },
		slots: [
			{ x: 30, y: 30, a: 'top' }, { x: 62, y: 22, a: 'right' }, { x: 74, y: 50, a: 'right' },
			{ x: 50, y: 70, a: 'left' }, { x: 80, y: 84, a: 'bottom' }, { x: 16, y: 74, a: 'left' },
		],
		edges: [[0, 1], [1, 2], [2, 3], [2, 4], [3, 5]],
	},
];

export const skills = content.skills as Skill[];

/* ── UI strings ── */
export const ui = {
	nav: { works: { zh: '作品', en: 'Works' }, logs: { zh: '日志', en: 'Logs' }, about: { zh: '关于我', en: 'About me' } },
	zhOnly: { zh: '', en: 'ZH' },
	atlas: {
		kicker: { zh: 'SKILLS · 能力星图', en: 'SKILLS · STAR ATLAS' },
		title: { zh: '点亮过的星', en: "Stars I've lit up" },
		hint: { zh: '点一颗星看看；越亮越熟练。', en: 'Tap a star. Brighter means more practiced.' },
		all: { zh: '全部', en: 'All' },
		chart: { zh: '星图', en: 'Chart' },
		list: { zh: '清单', en: 'List' },
		evidence: { zh: '证据', en: 'Evidence' },
		none: { zh: '暂无公开证据', en: 'No public link yet' },
	},
	profile: { kicker: { zh: 'PROFILE · 藏书票', en: 'PROFILE · EX LIBRIS' }, now: { zh: '最近', en: '' }, langs: { zh: '语言', en: 'Languages' }, more: { zh: '完整履历', en: 'Full story' } },
	story: { kicker: { zh: 'STORY · 成长年表', en: 'STORY · TIMELINE' }, edu: { zh: '学业', en: 'EDU' }, work: { zh: '实习', en: 'WORK' }, mile: { zh: '里程碑', en: 'MILESTONE' } },
	contact: { kicker: { zh: 'CONTACT · 来信', en: 'CONTACT' }, copy: { zh: '复制邮箱', en: 'Copy email' }, copied: { zh: '已复制', en: 'Copied' }, line: { zh: '合作、友链、约战非想天则，或只是打个招呼，都欢迎来信。', en: 'Collabs, link exchanges, a Hisoutensoku match, or just saying hi — write anytime.' } },
	traits: { kicker: { zh: 'TRAITS · 属性 / 我の推し', en: 'TRAITS · FAVORITES' }, title: { zh: '二次元成分表', en: "What I'm made of" }, oshi: { zh: '推し', en: 'Oshi' }, more: { zh: '完整成分表和相册', en: 'All favorites & the album' } },
	album: { kicker: { zh: 'ALBUM · 相册', en: 'ALBUM' }, title: { zh: 'cos 与 Live 的小纪念', en: 'Cosplay & live keepsakes' } },
	worksIndex: { art: { zh: '艺术 · B站', en: 'Art · Bilibili' }, hard: { zh: '硬核 · GitHub', en: 'Hardcore · GitHub' } },
} as const;
