// 管理台的纯函数：frontmatter 读写、校验、slug、英文待更新比对。studio.mjs 与测试共用。
import YAML from 'yaml';

export const KINDS = {
	logs: ['title', 'tag', 'date', 'summary', 'draft'],
	works: ['title', 'status', 'date', 'summary', 'tags', 'draft'],
};

export const isSlug = (s) => typeof s === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);

const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const filled = (s) => typeof s === 'string' && s.trim() !== '';

export function parseEntry(text) {
	const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
	if (!m) return { data: {}, body: text };
	const data = YAML.parse(m[1]) ?? {};
	if (data.date instanceof Date) data.date = data.date.toISOString().slice(0, 10);
	return { data, body: m[2].replace(/^\r?\n/, '') };
}

export function serializeEntry(kind, data, body) {
	const out = {};
	for (const k of KINDS[kind]) {
		const v = data[k];
		if (k === 'draft') { if (v === true) out.draft = true; continue; }
		if (k === 'summary' && !filled(v)) continue;
		if (k === 'tags') { out.tags = Array.isArray(v) ? v : []; continue; }
		if (v !== undefined) out[k] = v;
	}
	const doc = new YAML.Document(out);
	const tags = doc.get('tags', true);
	if (tags) tags.flow = true;
	return `---\n${doc.toString({ lineWidth: 0, flowCollectionPadding: false })}---\n\n${String(body ?? '').trim()}\n`;
}

export function validateEntry(kind, data, body) {
	const e = [];
	if (!KINDS[kind]) return [`不认识的类型：${kind}`];
	if (!data || typeof data !== 'object') return ['内容格式不对'];
	if (!filled(data.title)) e.push('标题不能空着');
	if (kind === 'logs' && !filled(data.tag)) e.push('标签（tag）不能空着，比如 SITE');
	if (kind === 'works' && !filled(data.status)) e.push('状态（status）不能空着，比如「进行中」');
	if (!isDay(data.date)) e.push('日期要写成 2026-12-08 这样');
	if (data.summary !== undefined && typeof data.summary !== 'string') e.push('摘要要是文字');
	if (data.draft !== undefined && typeof data.draft !== 'boolean') e.push('草稿只能是勾或不勾');
	if (kind === 'works' && data.tags !== undefined && !(Array.isArray(data.tags) && data.tags.every(filled))) e.push('标签要是一组不空的词');
	if (typeof body !== 'string') e.push('正文要是文字');
	return e;
}

export function validateList(name, list) {
	if (!Array.isArray(list)) return ['提交的不是列表'];
	const e = [];
	const ids = new Set();
	list.forEach((x, i) => {
		const at = `第 ${i + 1} 条`;
		if (!x || typeof x !== 'object') return e.push(`${at}格式不对`);
		if (!filled(x.id)) e.push(`${at}缺 ID`);
		else if (ids.has(x.id)) e.push(`${at}的 ID「${x.id}」重复了`);
		ids.add(x.id);
		if (name === 'updates') {
			if (typeof x.date !== 'string' || Number.isNaN(Date.parse(x.date))) e.push(`${at}的时间不对，写成 2026-12-08T10:00:00Z`);
			if (!filled(x.text)) e.push(`${at}的内容不能空着`);
		} else if (name === 'links') {
			if (!filled(x.label)) e.push(`${at}缺名称`);
			if (typeof x.meta !== 'string') e.push(`${at}的副标题要是文字`);
			if (x.url !== undefined && x.url !== '' && !(typeof x.url === 'string' && /^https:\/\/[^\s]+$/.test(x.url))) e.push(`${at}的链接要以 https:// 开头`);
			if (typeof x.order !== 'number' || !Number.isFinite(x.order)) e.push(`${at}的排序要是数字`);
		} else e.push(`不认识的列表：${name}`);
	});
	return e;
}

// 把 content.json 摊平成 { 路径: {zh, en} }；数组项按 id / name 记，没有才用序号，挪动顺序不会串标
const isL = (v) => v && typeof v === 'object' && !Array.isArray(v) && 'zh' in v && 'en' in v && Object.keys(v).length === 2;
function flatten(v, path, out) {
	if (isL(v)) out[path] = v;
	else if (Array.isArray(v)) v.forEach((x, i) => flatten(x, `${path}.${typeof x?.id === 'string' ? x.id : typeof x?.name === 'string' ? x.name : i}`, out));
	else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) flatten(x, path ? `${path}.${k}` : k, out);
	return out;
}

export function staleDiff(before, after, prev = []) {
	const a = flatten(before, '', {});
	const b = flatten(after, '', {});
	const out = new Set();
	for (const p of prev) if (b[p] && (!a[p] || a[p].en === b[p].en)) out.add(p);
	for (const [p, v] of Object.entries(b)) {
		const o = a[p];
		if (!o) continue;
		if (o.en !== v.en) out.delete(p);
		else if (o.zh !== v.zh) out.add(p);
	}
	return [...out].sort();
}

// 这段文字里有没有子集字体还没收录的字（有才需要重跑 subset-fonts.py）
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}\p{M}]/u;
export function missingChars(text, charset) {
	const miss = new Set();
	for (const ch of text) if (VISIBLE.test(ch) && !charset.has(ch)) miss.add(ch);
	return [...miss];
}
