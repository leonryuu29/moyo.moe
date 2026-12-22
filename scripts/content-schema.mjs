// 校验 src/data/content.json：编辑器保存前和 npm run build 前都会跑。
// 返回错误数组（中文），空数组表示通过。
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const KINDS = new Set(['edu', 'work', 'mile']);
const CONST = new Set(['codex', 'machina', 'lyra', 'ludus']);
const EV = new Set(['github', 'bili', 'cert', 'site', 'wip']);
const IDX = new Set(['bili', 'github', 'wip']);

export function validateMusic(tracks, publicDir) {
	if (!Array.isArray(tracks)) return ['music.json must be an array'];
	const ids = new Set();
	const files = new Set();
	const errors = [];
	const text = (value) => typeof value === 'string' && value.trim().length > 0;
	const positive = (value) => Number.isFinite(value) && value > 0;
	for (const [i, track] of tracks.entries()) {
		const at = (field) => errors.push(`music.json [${i}] invalid or duplicate ${field}`);
		if (!track || typeof track !== 'object' || Array.isArray(track)) { at('track'); continue; }
		if (typeof track.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(track.id) || ids.has(track.id)) at('id');
		ids.add(track.id);
		if (!['zh', 'en', 'ja'].every((lang) => text(track.title?.[lang]))) at('title');
		if (!['zh', 'en'].every((lang) => text(track.note?.[lang]))) at('note');
		for (const key of ['key', 'licence', 'credit']) if (!text(track[key])) at(key);
		for (const key of ['duration', 'bpm']) if (!positive(track[key])) at(key);
		if (typeof track.file !== 'string' || !/^\/music\/[a-z0-9]+(?:-[a-z0-9]+)*\.opus$/.test(track.file) || files.has(track.file)) {
			at('file');
		} else if (publicDir && !statSync(join(publicDir, track.file), { throwIfNoEntry: false })?.isFile()) {
			at(`file (missing ${track.file})`);
		}
		files.add(track.file);
	}
	return errors;
}

// v3.5 star slips: src/data/fortunes.json. Every card has a unique id, a rarity and zh + en text;
// each rarity needs at least one card so a weighted draw always lands on something.
export const RARITIES = ['N', 'R', 'SR', 'SSR'];
export function validateFortunes(data) {
	if (!data || typeof data !== 'object' || Array.isArray(data)) return ['fortunes.json must be an object'];
	const errors = [];
	const text = (value) => typeof value === 'string' && value.trim().length > 0;
	const ids = new Set();
	const seen = new Set();
	if (!Array.isArray(data.cards) || !data.cards.length) errors.push('fortunes.json cards must be a non-empty array');
	for (const [i, card] of (Array.isArray(data.cards) ? data.cards : []).entries()) {
		const at = (field) => errors.push(`fortunes.json cards[${i}] invalid or duplicate ${field}`);
		if (!card || typeof card !== 'object' || Array.isArray(card)) { at('card'); continue; }
		if (typeof card.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(card.id) || ids.has(card.id)) at('id');
		ids.add(card.id);
		if (!RARITIES.includes(card.rarity)) at('rarity (N / R / SR / SSR)');
		seen.add(card.rarity);
		for (const lang of ['zh', 'en']) if (!text(card[lang])) at(lang);
	}
	for (const r of RARITIES) if (Array.isArray(data.cards) && !seen.has(r)) errors.push(`fortunes.json needs at least one ${r} card`);
	if (!Array.isArray(data.rocks) || !data.rocks.length) errors.push('fortunes.json rocks must be a non-empty array');
	for (const [i, slip] of (Array.isArray(data.rocks) ? data.rocks : []).entries()) {
		if (!text(slip?.zh) || !text(slip?.en)) errors.push(`fortunes.json rocks[${i}] needs zh and en text`);
	}
	return errors;
}

// v3.5 daily scene: id, picture (with -480 / -960 variants next to it), zh/en/ja title and zh/en caption
export function validateDaily(daily, publicDir) {
	const scenes = daily?.scenes;
	if (!Array.isArray(scenes) || !scenes.length) return ['daily.json: scenes must be a non-empty array'];
	const ids = new Set();
	const errors = [];
	const text = (value) => typeof value === 'string' && value.trim().length > 0;
	const found = (path) => !publicDir || statSync(join(publicDir, path), { throwIfNoEntry: false })?.isFile();
	for (const [i, scene] of scenes.entries()) {
		const at = (field) => errors.push(`daily.json scenes[${i}] invalid or duplicate ${field}`);
		if (!scene || typeof scene !== 'object' || Array.isArray(scene)) { at('scene'); continue; }
		if (typeof scene.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(scene.id) || ids.has(scene.id)) at('id');
		ids.add(scene.id);
		if (!['zh', 'en', 'ja'].every((lang) => text(scene.title?.[lang]))) at('title');
		if (!['zh', 'en'].every((lang) => text(scene.caption?.[lang]))) at('caption');
		if (typeof scene.file !== 'string' || !/^\/scenes\/[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/.test(scene.file)) { at('file'); continue; }
		for (const path of [scene.file, scene.file.replace(/\.webp$/, '-480.webp'), scene.file.replace(/\.webp$/, '-960.webp')]) {
			if (!found(path)) at(`file (missing ${path})`);
		}
	}
	return errors;
}

export function validateContent(c, publicDir) {
	const errs = [];
	const at = (p, m) => errs.push(`${p}：${m}`);
	const isL = (v) => v && typeof v === 'object' && !Array.isArray(v) && 'zh' in v && 'en' in v;
	const L = (v, p) => {
		if (!isL(v)) return at(p, '应该是 { zh, en } 双语文字');
		if (typeof v.zh !== 'string' || !v.zh.trim()) at(p, '中文为空');
		if (typeof v.en !== 'string' || !v.en.trim()) at(p, '英文为空');
	};
	const str = (v, p) => { if (typeof v !== 'string' || !v.trim()) at(p, '不能为空'); };
	const url = (v, p) => {
		if (typeof v !== 'string' || !/^(https:\/\/|\/)/.test(v)) return at(p, '链接要以 https:// 或 / 开头');
		if (v.startsWith('/') && !v.includes('#') && publicDir && /\.\w+$/.test(v) && !existsSync(join(publicDir, v))) at(p, `public 里找不到 ${v}`);
	};
	const arr = (v, p) => { if (!Array.isArray(v)) { at(p, '应该是列表'); return []; } return v; };
	const tag = (v, p) => (typeof v === 'string' ? str(v, p) : L(v, p));

	if (!c || typeof c !== 'object') return ['content.json 不是一个对象'];
	L(c.profile?.tagline, '名片 · 签名');
	arr(c.profile?.facts, '名片 · 条目').forEach((f, i) => { L(f.k, `名片条目 ${i + 1} · 项目`); L(f.v, `名片条目 ${i + 1} · 内容`); });
	arr(c.profile?.languages, '语言').forEach((l, i) => { L(l.name, `语言 ${i + 1} · 名称`); L(l.level, `语言 ${i + 1} · 水平`); });
	str(c.nowUpdated, '最近 · 更新于');
	arr(c.now, '最近').forEach((n, i) => { L(n.label, `最近 ${i + 1} · 标签`); L(n.text, `最近 ${i + 1} · 内容`); });
	arr(c.story, '成长年表').forEach((s, i) => {
		const p = `年表 ${i + 1}`;
		str(s.when, `${p} · 时间`);
		if (!KINDS.has(s.kind)) at(`${p} · 类型`, '只能是 edu / work / mile');
		L(s.title, `${p} · 标题`);
		if (s.note !== undefined) L(s.note, `${p} · 备注`);
	});
	arr(c.oshi, '推し').forEach((o, i) => {
		const p = `推し ${i + 1}`;
		str(o.name, `${p} · 名字`); L(o.sub, `${p} · 说明`);
		// 图片可选：要放就头像、大图、宽高、出处一起填
		if (o.img !== undefined || o.avatar !== undefined) {
			url(o.avatar, `${p} · 头像`); url(o.img, `${p} · 大图`); str(o.credit, `${p} · 图片出处`);
			if (!(o.w > 0 && o.h > 0)) at(p, '大图宽高要是正数');
		}
	});
	arr(c.traits, '属性').forEach((t, i) => {
		const p = `属性 ${i + 1}`;
		str(t.id, `${p} · ID`); L(t.title, `${p} · 标题`); L(t.note, `${p} · 说明`);
		arr(t.tags, `${p} · 标签`).forEach((x, j) => tag(x, `${p} · 标签 ${j + 1}`));
	});
	arr(c.album, '相册').forEach((a, i) => {
		const p = `相册 ${i + 1}`;
		url(a.src, `${p} · 图片`); L(a.title, `${p} · 标题`); L(a.meta, `${p} · 副标题`);
		if (!(a.w > 0 && a.h > 0)) at(p, '宽高要是正数');
	});
	const ids = new Set();
	const perConst = {};
	arr(c.skills, '能力星图').forEach((s, i) => {
		const p = `星图 ${i + 1}（${s.id ?? '?'}）`;
		str(s.id, `${p} · ID`);
		if (ids.has(s.id)) at(p, 'ID 重复'); ids.add(s.id);
		if (!CONST.has(s.c)) at(`${p} · 星座`, '只能是 codex / machina / lyra / ludus');
		perConst[s.c] = (perConst[s.c] ?? 0) + 1;
		if (![1, 2, 3, 4].includes(s.mag)) at(`${p} · 星等`, '只能是 1–4');
		str(s.short, `${p} · 短名`); L(s.name, `${p} · 名称`); L(s.note, `${p} · 说明`);
		arr(s.evidence, `${p} · 证据`).forEach((e, j) => {
			if (!EV.has(e.kind)) at(`${p} · 证据 ${j + 1}`, '类型只能是 github / bili / cert / site / wip');
			L(e.title, `${p} · 证据 ${j + 1} · 标题`);
			if (e.url !== undefined) url(e.url, `${p} · 证据 ${j + 1} · 链接`);
		});
	});
	for (const [k, n] of Object.entries(perConst)) if (n > 6) at(`星座 ${k}`, `最多 6 颗星，现在 ${n} 颗`);
	for (const key of ['artIndex', 'hardcoreIndex']) {
		arr(c[key], key === 'artIndex' ? '作品 · B站' : '作品 · GitHub').forEach((it, i) => {
			const p = `${key === 'artIndex' ? '作品 · B站' : '作品 · GitHub'} ${i + 1}`;
			if (!IDX.has(it.kind)) at(`${p} · 类型`, '只能是 bili / github / wip');
			L(it.title, `${p} · 标题`); L(it.meta, `${p} · 副标题`); url(it.url, `${p} · 链接`);
			if (it.img !== undefined) url(it.img, `${p} · 图片`);
		});
	}
	// 隐私底线：不允许出现手机号样式的数字和明文邮箱
	const raw = JSON.stringify(c);
	if (/\b1[3-9]\d{9}\b/.test(raw)) errs.push('内容里像是有手机号，不能公开');
	if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(raw)) errs.push('内容里有邮箱地址：邮箱只能由「复制邮箱」按钮在浏览器里拼出来');
	return errs;
}
