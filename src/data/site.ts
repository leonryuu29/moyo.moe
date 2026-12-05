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

/* ── Profile (ex-libris card) ── */
export const profile = {
	handle: 'moyo',
	alias: 'Leonryuu',
	tagline: { zh: '写代码、调歌姬、弹吉他，打 maimai 内屏，玩东方第 6 年', en: 'Developer, CeVIO tuner and guitarist; maimai touch-screen player, six years into Touhou' },
	facts: [
		{ k: { zh: '现居', en: 'Based in' }, v: { zh: '德国', en: 'Germany' } },
		{ k: { zh: '来自', en: 'From' }, v: { zh: '中国 · 昆山', en: 'Kunshan, China' } },
		{ k: { zh: '学业', en: 'Study' }, v: { zh: 'HSBI · 软件工程 · 2027 年本科毕业', en: 'BSc Software Engineering · HSBI · graduating 2027' } },
		{ k: { zh: '游艺', en: 'Play' }, v: { zh: '东方 6 年 · 非想天则 LV5 铃仙 · maimai 内屏 15400+ 真極', en: '6 yrs of Touhou · Hisoutensoku LV5 Reisen · maimai touch-screen 15400+, Shin Kiwami' } },
	],
	languages: [
		{ name: { zh: '中文', en: 'Chinese' }, level: { zh: '母语', en: 'Native' } },
		{ name: { zh: '德语', en: 'German' }, level: { zh: 'C1 · telc Hochschule', en: 'C1 · telc Hochschule' } },
		{ name: { zh: '英语', en: 'English' }, level: { zh: 'CET-6 · 备考 IELTS', en: 'CET-6 · preparing IELTS' } },
		{ name: { zh: '日语', en: 'Japanese' }, level: { zh: '入门', en: 'Beginner' } },
	],
} as const;

/* ── NOW ── */
export const now: { label: L; text: L }[] = [
	{ label: { zh: '在学', en: 'Studying' }, text: { zh: '软件工程最后一个学期', en: 'Final semester of Software Engineering' } },
	{ label: { zh: '备考', en: 'Exams' }, text: { zh: '期末考试 1 月 4 日至 12 日；IELTS 目标 6.5–7.0，1–2 月应考', en: 'Finals Jan 4–12; IELTS (target 6.5–7.0) in Jan–Feb' } },
	{ label: { zh: '在做', en: 'Building' }, text: { zh: '结月缘桌宠 v0.4（语音合成 + 口型同步），以及这座小站', en: 'Yukari desktop pet v0.4 (voice + lip-sync) and this site' } },
];
export const nowUpdated = '2026-12';

/* ── STORY ── */
export type StoryKind = 'edu' | 'work' | 'mile';
export const story: { when: string; kind: StoryKind; title: L; note?: L }[] = [
	{ when: '2020', kind: 'mile', title: { zh: '高一入坑东方 Project', en: 'Fell into Touhou Project in high school' }, note: { zh: '后来练成了非想天则 LV5 铃仙', en: 'Later grew into an LV5 Reisen in Hisoutensoku' } },
	{ when: '2023.09', kind: 'edu', title: { zh: '本科入学 · 中德双学位轨道', en: 'Started BSc · Sino-German double-degree track' } },
	{ when: '2024', kind: 'work', title: { zh: 'Crazy Sports · 海外推广与剪辑实习', en: 'Crazy Sports · overseas marketing & video intern' }, note: { zh: '第一段实习，获评「优秀剪辑」', en: 'First internship · named "Outstanding Editor"' } },
	{ when: '2024.12', kind: 'mile', title: { zh: '学业奖学金 · 第一学年', en: 'Academic scholarship · first year' } },
	{ when: '2025', kind: 'work', title: { zh: '江苏帝联 · AI 应用与 EDR 部署实习', en: 'Jiangsu Dilian · AI apps & EDR deployment intern' }, note: { zh: '做了劳动法数字人和 Dify 工作流', en: 'Built a labor-law digital human and Dify workflows' } },
	{ when: '2025', kind: 'mile', title: { zh: '学业奖学金 · 年级前 5%', en: 'Academic scholarship · top 5%' } },
	{ when: '2025.12', kind: 'work', title: { zh: '魏德米勒（上海）· APS/ASN 部门 · 自动化应用实习', en: 'Weidmüller Shanghai · APS/ASN · automation intern' }, note: { zh: '至 2026.02，PLC 与远程 IO 调试', en: 'Until 2026.02 · PLC and remote I/O testing' } },
	{ when: '2026.11', kind: 'mile', title: { zh: '德语 telc C1 Hochschule', en: 'German telc C1 Hochschule' } },
	{ when: '2026.11', kind: 'mile', title: { zh: 'CeVIO AI 简中汉化工具开源', en: 'Open-sourced a CeVIO AI zh-CN localization kit' } },
	{ when: '2026.12', kind: 'mile', title: { zh: 'moyo.moe 上线', en: 'moyo.moe goes live' } },
	{ when: '2027.06', kind: 'edu', title: { zh: '本科毕业 · HSBI 软件工程', en: 'BSc graduation · HSBI Software Engineering' } },
];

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

const bili = (title: L, url: string): Evidence => ({ kind: 'bili', title, url });
const BV = (id: string) => `https://www.bilibili.com/video/${id}/`;
export const VIDEOS = {
	namida: BV('BV1G3cCzZEKd'), // [留学纪念] ナミダと流星 · maimai 内屏手元
	fumino: BV('BV1VE9PBNEb9'), // 《文乃的幸福理论》指弹
	clown: BV('BV14h1UzLEXk'), // CeVIO 星界 · 活动投稿《小丑》
	brokenMoon: BV('BV1pi4y1u7pA'), // 东方萃梦想「碎月」指弹
	hisoutensoku: BV('BV16Y4y1w7cu'), // 东方非想天则 · 铃仙对战录像
} as const;
const gh = (repo: string, title?: L): Evidence => ({ kind: 'github', title: title ?? { zh: repo, en: repo }, url: `${GITHUB}/${repo}` });

export const skills: Skill[] = [
	// Codex
	{ id: 'fullstack', c: 'codex', mag: 1, short: 'TS', name: { zh: 'TypeScript 全栈', en: 'TypeScript full-stack' },
		note: { zh: 'Next.js + NestJS + MongoDB，带 OpenAPI 契约测试和中英双语数据。', en: 'Next.js + NestJS + MongoDB with OpenAPI contract tests and bilingual data.' },
		evidence: [gh('Anitrack', { zh: 'Anitrack · 追番全栈项目', en: 'Anitrack · anime tracker' })] },
	{ id: 'agent', c: 'codex', mag: 2, short: 'MCP', name: { zh: 'AI Agent 与 MCP', en: 'AI agents & MCP' },
		note: { zh: '在 2 核 2G 云主机上跑自愈 Agent，手写 MCP 服务；桌宠也接了大模型对话。', en: 'A self-healing agent on a 2 GB VM with a hand-written MCP server; the desktop pet chats too.' },
		evidence: [gh('cloud-server', { zh: 'cloud-server · 自愈 Agent', en: 'cloud-server · self-healing agent' }), { kind: 'wip', title: { zh: '结月缘桌宠 · 制作中', en: 'Yukari desktop pet · WIP' }, url: '/works/#hardcore' }] },
	{ id: 'data', c: 'codex', mag: 2, short: 'Py', name: { zh: 'Python 与数据', en: 'Python & data' },
		note: { zh: 'Redis、Cassandra、Docker 和 CI，77 个测试；还做过 ERP 数据契约。', en: 'Redis, Cassandra, Docker and CI with 77 tests; plus an ERP data contract.' },
		evidence: [gh('Big-Data-Praktikum'), gh('ipm-datenerhebung')] },
	{ id: 'cv', c: 'codex', mag: 3, short: 'CV', name: { zh: '计算机视觉', en: 'Computer vision' },
		note: { zh: 'YOLOv3 + SORT 车流计数与测速。', en: 'Vehicle counting and speed estimation with YOLOv3 + SORT.' },
		evidence: [gh('yolov3-traffic-counter')] },
	{ id: 'web', c: 'codex', mag: 3, short: 'Web', name: { zh: '前端与网页小游戏', en: 'Front-end & web games' },
		note: { zh: '这座 Astro 小站，以及 Phaser 3 粒子群小游戏。', en: 'This Astro site, plus a Phaser 3 particle-swarm game.' },
		evidence: [{ kind: 'site', title: { zh: 'moyo.moe', en: 'moyo.moe' }, url: '/' }, gh('particle-swarm-game')] },
	// Machina
	{ id: 'plc', c: 'machina', mag: 2, short: 'PLC', name: { zh: 'PLC 编程', en: 'PLC programming' },
		note: { zh: '魏德米勒实习：PLC 程序、远程 IO 模块测试与现场调试。', en: 'At Weidmüller: PLC programs, remote I/O module testing and commissioning.' },
		evidence: [{ kind: 'cert', title: { zh: '魏德米勒（上海）实习', en: 'Weidmüller Shanghai internship' } }] },
	{ id: 'mcu', c: 'machina', mag: 3, short: 'MCU', name: { zh: '单片机与嵌入式 C', en: 'MCU & embedded C' },
		note: { zh: 'Keil、CubeMX，C/C++ 与 Qt。', en: 'Keil, CubeMX, C/C++ and Qt.' }, evidence: [] },
	{ id: 'circuit', c: 'machina', mag: 3, short: 'EE', name: { zh: '数字电路与电路分析', en: 'Digital circuits' },
		note: { zh: '能看懂电路图。', en: 'Comfortable reading schematics.' }, evidence: [] },
	// Lyra
	{ id: 'cevio', c: 'lyra', mag: 1, short: 'CeVIO', name: { zh: 'CeVIO AI 歌声调音', en: 'CeVIO AI vocal tuning' },
		note: { zh: '翻调术曲、做原创，还给 CeVIO AI 做了简体中文汉化。', en: 'Covers and originals with CeVIO AI; also localized its UI to Chinese.' },
		evidence: [bili({ zh: '星界《小丑》· 活动投稿', en: 'SEKAI · "Clown" (event entry)' }, VIDEOS.clown), gh('cevio-ai-zh-cn', { zh: 'CeVIO AI 简中汉化', en: 'CeVIO AI zh-CN kit' })] },
	{ id: 'guitar', c: 'lyra', mag: 2, short: 'Guitar', name: { zh: '吉他', en: 'Guitar' },
		note: { zh: '弹了很多年。', en: 'Playing for many years.' },
		evidence: [bili({ zh: '《文乃的幸福理论》指弹', en: 'Fumino’s theory of happiness · fingerstyle' }, VIDEOS.fumino), bili({ zh: '萃梦想「碎月」指弹', en: 'Touhou “Broken Moon” · fingerstyle' }, VIDEOS.brokenMoon)] },
	{ id: 'edit', c: 'lyra', mag: 2, short: 'Edit', name: { zh: '剪辑与歌词 PV', en: 'Video editing & lyric PVs' },
		note: { zh: 'Premiere 与剪映；实习时获评「优秀剪辑」。', en: 'Premiere and CapCut; named "Outstanding Editor" as an intern.' },
		evidence: [] },
	{ id: 'sd', c: 'lyra', mag: 3, short: 'SD', name: { zh: 'AI 绘图', en: 'AI image generation' },
		note: { zh: '用 Stable Diffusion 做过海外推广素材。', en: 'Made marketing assets with Stable Diffusion.' }, evidence: [] },
	// Ludus
	{ id: 'german', c: 'ludus', mag: 1, short: 'DE C1', name: { zh: '德语', en: 'German' },
		note: { zh: 'telc C1 Hochschule，在德国读书和生活。', en: 'telc C1 Hochschule; studying and living in Germany.' },
		evidence: [{ kind: 'cert', title: { zh: 'telc C1 Hochschule · 2026.11', en: 'telc C1 Hochschule · 2026.11' } }] },
	{ id: 'maimai', c: 'ludus', mag: 2, short: 'maimai', name: { zh: 'maimai DX', en: 'maimai DX' },
		note: { zh: 'DX Rating 15400+，拿到了真極。内屏玩家：拍屏幕，不拍外键。', en: 'DX Rating 15400+ with the Shin Kiwami plate. A touch-screen player: I hit the screen, not the outer buttons.' },
		evidence: [bili({ zh: 'ナミダと流星 · 内屏手元', en: 'Namida to Ryuusei · touch-screen hand-cam' }, VIDEOS.namida)] },
	{ id: 'english', c: 'ludus', mag: 2, short: 'EN', name: { zh: '英语', en: 'English' },
		note: { zh: 'CET-4/6 一次过，正在备考 IELTS。', en: 'Passed CET-4/6 first try; preparing for IELTS.' },
		evidence: [{ kind: 'cert', title: { zh: 'CET-6', en: 'CET-6' } }] },
	{ id: 'l10n', c: 'ludus', mag: 3, short: 'L10n', name: { zh: '工程汉化', en: 'Software localization' },
		note: { zh: '1716 条界面文本、校验器和卫星程序集构建脚本。', en: '1,716 UI strings, a QA validator and satellite-assembly build scripts.' },
		evidence: [gh('cevio-ai-zh-cn')] },
	{ id: 'touhou', c: 'ludus', mag: 2, short: 'Touhou', name: { zh: '东方 Project · 非想天则', en: 'Touhou · Hisoutensoku' },
		note: { zh: '2020 年高一入坑，第 6 年。非想天则（TH12.3）LV5 铃仙·优昙华院·因幡，德国最强铃仙，欢迎找我约战！平时也玩 maimai、英雄联盟、如龙、BLACK SOULS 和 galgame。', en: 'Six years into Touhou since 2020. LV5 Reisen Udongein Inaba in Hisoutensoku (TH12.3), the strongest Reisen in Germany: challengers welcome! Also into maimai, League of Legends, Yakuza, BLACK SOULS and visual novels.' },
		evidence: [bili({ zh: '非想天则 · 铃仙对战录像', en: 'Hisoutensoku · Reisen match replay' }, VIDEOS.hisoutensoku)] },
	{ id: 'japanese', c: 'ludus', mag: 4, short: 'JA', name: { zh: '日语', en: 'Japanese' },
		note: { zh: '入门。', en: 'Beginner.' }, evidence: [] },
];

/* ── Works index ── */
export type IndexItem = { title: L; meta: L; url: string; kind: 'bili' | 'github' | 'wip'; img?: string };
export const artIndex: IndexItem[] = [
	{ kind: 'bili', title: { zh: 'ナミダと流星 · maimai 内屏手元', en: 'Namida to Ryuusei · maimai touch-screen hand-cam' }, meta: { zh: '留学纪念 · 最喜欢的歌', en: 'Study-abroad memento · my favorite song' }, url: VIDEOS.namida },
	{ kind: 'bili', title: { zh: '《小丑》· CeVIO 星界', en: 'Clown · CeVIO SEKAI' }, meta: { zh: '歌声调音 · 活动投稿', en: 'Vocal tuning · event entry' }, url: VIDEOS.clown },
	{ kind: 'bili', title: { zh: '《文乃的幸福理论》· 吉他指弹', en: 'Fumino’s Theory of Happiness · fingerstyle' }, meta: { zh: '吉他', en: 'Guitar' }, url: VIDEOS.fumino },
	{ kind: 'bili', title: { zh: '东方萃梦想「碎月」· 吉他指弹', en: 'Touhou “Broken Moon” · fingerstyle' }, meta: { zh: '吉他 · 东方', en: 'Guitar · Touhou' }, url: VIDEOS.brokenMoon },
	{ kind: 'bili', title: { zh: '东方非想天则 · 铃仙对战录像', en: 'Touhou Hisoutensoku · Reisen match replay' }, meta: { zh: 'TH12.3 · LV5 铃仙 · 欢迎约战', en: 'TH12.3 · LV5 Reisen · challengers welcome' }, url: VIDEOS.hisoutensoku },
];
export const hardcoreIndex: IndexItem[] = [
	{ kind: 'wip', title: { zh: '结月缘桌宠', en: 'Yukari desktop pet' }, meta: { zh: 'Electron · Three.js · VRM · 制作中', en: 'Electron · Three.js · VRM · WIP' }, url: '/works/#hardcore', img: '/works/yukari-pet.webp' },
	{ kind: 'github', title: { zh: 'Anitrack', en: 'Anitrack' }, meta: { zh: 'Next.js · NestJS · MongoDB', en: 'Next.js · NestJS · MongoDB' }, url: `${GITHUB}/Anitrack` },
	{ kind: 'github', title: { zh: 'cloud-server', en: 'cloud-server' }, meta: { zh: '自愈 Agent · MCP', en: 'Self-healing agent · MCP' }, url: `${GITHUB}/cloud-server` },
	{ kind: 'github', title: { zh: 'cevio-ai-zh-cn', en: 'cevio-ai-zh-cn' }, meta: { zh: 'CeVIO AI 简中汉化', en: 'CeVIO AI zh-CN kit' }, url: `${GITHUB}/cevio-ai-zh-cn` },
	{ kind: 'github', title: { zh: 'Big-Data-Praktikum', en: 'Big-Data-Praktikum' }, meta: { zh: 'Redis · Cassandra · Docker', en: 'Redis · Cassandra · Docker' }, url: `${GITHUB}/Big-Data-Praktikum` },
	{ kind: 'github', title: { zh: 'yolov3-traffic-counter', en: 'yolov3-traffic-counter' }, meta: { zh: 'YOLOv3 · OpenCV', en: 'YOLOv3 · OpenCV' }, url: `${GITHUB}/yolov3-traffic-counter` },
];

/* ── 属性 · 我の推し（首页摘要，关于我页完整） ── */
export type Tag = string | L;
export const oshi: { name: string; sub: L }[] = [
	{ name: '結月ゆかり', sub: { zh: '桌宠就是为她做的', en: 'The desktop pet is for her' } },
	{ name: 'ReoNa', sub: { zh: '2024 上海 5th 巡演到场', en: 'Saw her 5th anniversary tour in Shanghai' } },
	{ name: '小山百代', sub: { zh: '「moyo」这个名字的由来', en: 'Where the name “moyo” comes from' } },
];
export const traits: { id: string; title: L; tags: Tag[]; note: L }[] = [
	{ id: 'touhou', title: { zh: '東方 Project', en: 'Touhou Project' }, tags: [{ zh: '6 年目', en: 'Year 6' }, { zh: '非想天则 LV5 铃仙', en: 'Hisoutensoku LV5 Reisen' }, '魂音泉 TAMAONSEN'],
		note: { zh: '2020 年高一入坑。同人音乐最爱魂音泉，签名 CD 一直好好收着。', en: 'Hooked since 2020. Favorite doujin circle: TAMAONSEN; their signed CD is on my shelf.' } },
	{ id: 'vocaloid', title: { zh: 'ボカロ · 术力口', en: 'Vocaloid' }, tags: ['40mP', 'wotaku', 'R Sound Design', 'Thoma', '夏代孝明'],
		note: { zh: '初中开始听。年度歌手连着三年都是初音ミク，今年说不定要换人了。', en: 'Listening since middle school. Hatsune Miku topped my year three times in a row; this year might be different.' } },
	{ id: 'revue', title: { zh: '少女☆歌劇 レヴュースタァライト', en: 'Revue Starlight' }, tags: ['愛城華恋', '露崎まひる', '小山百代'],
		note: { zh: '因为喜欢小山百代（もよもよ），才有了 moyo 这个名字。2025 年初去日本看了 4th「Starry Ocean」。', en: 'I love Momoyo Koyama, hence the name moyo. Flew to Japan for the 4th live “Starry Ocean” in early 2025.' } },
	{ id: 'music', title: { zh: '耳机里', en: 'On repeat' }, tags: ['JPOP', { zh: '音游曲', en: 'Rhythm-game songs' }, { zh: 'gal 纯音乐', en: 'Visual-novel OSTs' }, '川谷絵音', { zh: '凯尔特 · 多利亚调式', en: 'Celtic · Dorian' }],
		note: { zh: '口味很杂，最喜欢能让人安静下来的曲子。偶尔补番。', en: 'Eclectic, but I love music that makes the room go quiet. Some anime now and then.' } },
	{ id: 'live', title: { zh: 'Live 足迹', en: 'Live shows' }, tags: ['ReoNa', 'Roselia', 'Ichika', { zh: 'スタァライト 4th', en: 'Starlight 4th' }],
		note: { zh: '很喜欢跑 Live 展，台下喊到嗓子哑也值。', en: 'I love going to lives, even if I lose my voice.' } },
	{ id: 'travel', title: { zh: '去过的地方', en: 'Been to' }, tags: [{ zh: '日本', en: 'Japan' }, { zh: '新加坡', en: 'Singapore' }, { zh: '荷兰', en: 'Netherlands' }, { zh: '德国', en: 'Germany' }],
		note: { zh: '还想去更多地方。', en: 'More places to come.' } },
];

/* ── 相册：cos 与 Live（照片都已重新编码、去掉元数据） ── */
export const album: { src: string; w: number; h: number; title: L; meta: L }[] = [
	{ src: '/album/cos-reisen.webp', w: 506, h: 900, title: { zh: 'cos 鈴仙・優曇華院・イナバ', en: 'Cosplay · Reisen Udongein Inaba' }, meta: { zh: '南京 THO · 2024.07', en: 'Nanjing THO · 2024.07' } },
	{ src: '/album/cos-kimika.webp', w: 900, h: 648, title: { zh: 'cos 橘希実香 ·《素晴らしき日々》', en: 'Cosplay · Kimika Tachibana (Subahibi)' }, meta: { zh: '2025.07.21', en: '2025.07.21' } },
	{ src: '/album/reona-stage.webp', w: 900, h: 675, title: { zh: 'ReoNa 5th Anniversary Concert Tour', en: 'ReoNa 5th Anniversary Concert Tour' }, meta: { zh: '上海 · 2024.08.03', en: 'Shanghai · 2024.08.03' } },
	{ src: '/album/reona-standee.webp', w: 828, h: 900, title: { zh: '会场外的花篮与立牌', en: 'Flower stands and standee outside the venue' }, meta: { zh: '上海 · 2024.08.03', en: 'Shanghai · 2024.08.03' } },
	{ src: '/album/elysion-cd.webp', w: 800, h: 665, title: { zh: '魂音泉《Elysion》签名 CD', en: 'TAMAONSEN “Elysion”, signed' }, meta: { zh: '東方同人音乐', en: 'Touhou doujin music' } },
];

/* ── UI strings ── */
export const ui = {
	nav: { works: { zh: '作品', en: 'Works' }, logs: { zh: '日志', en: 'Logs' }, about: { zh: '关于我', en: 'About me' } },
	zhOnly: { zh: '', en: 'ZH' },
	atlas: {
		kicker: { zh: 'SKILLS · 能力星图', en: 'SKILLS · STAR ATLAS' },
		title: { zh: '仰望我的能力星空', en: 'A sky of things I can do' },
		hint: { zh: '点一颗星看看；越亮越熟练。', en: 'Tap a star. Brighter means more practiced.' },
		all: { zh: '全部', en: 'All' },
		chart: { zh: '星图', en: 'Chart' },
		list: { zh: '清单', en: 'List' },
		evidence: { zh: '证据', en: 'Evidence' },
		none: { zh: '暂无公开证据', en: 'No public link yet' },
	},
	profile: { kicker: { zh: 'PROFILE · 藏书票', en: 'PROFILE · EX LIBRIS' }, now: { zh: '最近', en: 'Now' }, langs: { zh: '语言', en: 'Languages' }, more: { zh: '完整履历', en: 'Full story' } },
	story: { kicker: { zh: 'STORY · 成长年表', en: 'STORY · TIMELINE' }, edu: { zh: '学业', en: 'EDU' }, work: { zh: '实习', en: 'WORK' }, mile: { zh: '里程碑', en: 'MILESTONE' } },
	contact: { kicker: { zh: 'CONTACT · 来信', en: 'CONTACT' }, copy: { zh: '复制邮箱', en: 'Copy email' }, copied: { zh: '已复制', en: 'Copied' }, line: { zh: '合作、友链、约战非想天则，或只是打个招呼，都欢迎来信。', en: 'Collabs, link exchanges, a Hisoutensoku match, or just saying hi — write anytime.' } },
	traits: { kicker: { zh: 'TRAITS · 属性 / 我の推し', en: 'TRAITS · FAVORITES' }, title: { zh: '二次元成分表', en: 'What I’m made of' }, oshi: { zh: '推し', en: 'Oshi' }, more: { zh: '看相册', en: 'See the album' } },
	album: { kicker: { zh: 'ALBUM · 相册', en: 'ALBUM' }, title: { zh: 'cos 与 Live 的小纪念', en: 'Cosplay & live keepsakes' } },
	worksIndex: { art: { zh: '艺术 · B站', en: 'Art · Bilibili' }, hard: { zh: '硬核 · GitHub', en: 'Hardcore · GitHub' } },
} as const;
