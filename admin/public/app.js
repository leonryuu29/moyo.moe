// moyo 后台前端：零依赖，图表直接画 SVG。所有来自接口的文字都用 textContent 写入，不拼 HTML。

const $ = (s, root = document) => root.querySelector(s);
const SVGNS = 'http://www.w3.org/2000/svg';
const nf = new Intl.NumberFormat('zh-CN');
const fmt = (n) => (n >= 10000 ? `${(n / 10000).toFixed(n >= 100000 ? 0 : 1)} 万` : nf.format(n));
const KEY = 'moyo-admin-days';

const el = (tag, attrs = {}, text) => {
	const n = tag.startsWith('svg:') ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
	for (const [k, v] of Object.entries(attrs)) {
		// CSP 禁止 style 属性；走 CSSOM 是允许的
		if (k === 'style') n.style.cssText = v;
		else n.setAttribute(k, v);
	}
	if (text != null) n.textContent = text;
	return n;
};

// ── 状态 ──
let days = 7;
try { const d = Number(localStorage.getItem(KEY)); if ([7, 30, 90].includes(d)) days = d; } catch {}
let lastStats = null;
const main = $('[data-main]');
const tip = $('[data-tip]');

// ── 提示框 ──
const showTip = (x, y, title, rows) => {
	tip.replaceChildren(el('b', {}, title));
	for (const [label, value, cls] of rows) {
		const line = el('div');
		if (cls) line.append(el('span', { class: 'k', style: `background:var(--${cls})` }));
		line.append(`${label} ${value}`);
		tip.append(line);
	}
	tip.hidden = false;
	const r = tip.getBoundingClientRect();
	const left = Math.min(Math.max(8, x + 14), innerWidth - r.width - 8);
	const top = y - r.height - 12 < 8 ? y + 16 : y - r.height - 12;
	tip.style.left = `${left}px`;
	tip.style.top = `${top}px`;
};
const hideTip = () => { tip.hidden = true; };

// ── 数据整理 ──
const fillDays = (series, from, n) => {
	const map = new Map(series.map((s) => [s.date, s]));
	const out = [];
	const start = new Date(`${from}T00:00:00Z`);
	for (let i = 0; i < n; i++) {
		const d = new Date(start.getTime() + i * 864e5).toISOString().slice(0, 10);
		const s = map.get(d);
		out.push({ date: d, views: s?.views ?? 0, visits: s?.visits ?? 0 });
	}
	return out;
};
// 纵轴 4 格，每格取 1/2/5×10ⁿ 的整数，刻度读起来干净（0 / 50 / 100 …）
const niceMax = (v) => {
	const raw = Math.max(1, v / 4);
	const p = 10 ** Math.floor(Math.log10(raw));
	const step = [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw);
	return step * 4;
};
const shortDate = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

// ── 折线图：浏览量（带淡色面积）+ 访客，同一个纵轴（单位都是「次」） ──
const drawTrend = (rows) => {
	const box = $('[data-chart="trend"]');
	box.replaceChildren();
	if (!rows.length || rows.every((r) => !r.views)) {
		box.append(el('p', { class: 'empty' }, '这段时间还没有访问记录。'));
		return;
	}
	const W = Math.max(300, box.clientWidth);
	const H = 240;
	const pad = { l: 40, r: 56, t: 12, b: 28 };
	const iw = W - pad.l - pad.r;
	const ih = H - pad.t - pad.b;
	const max = niceMax(Math.max(...rows.map((r) => r.views)));
	const x = (i) => pad.l + (rows.length === 1 ? iw / 2 : (i / (rows.length - 1)) * iw);
	const y = (v) => pad.t + ih - (v / max) * ih;

	const svg = el('svg:svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', tabindex: '0', 'aria-label': `每天的浏览量与访客折线图，共 ${rows.length} 天。用左右方向键逐日查看。` });
	for (let k = 0; k <= 4; k++) {
		const v = (max / 4) * k;
		svg.append(el('svg:line', { class: 'grid-line', x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v) }));
		svg.append(el('svg:text', { class: 'axis-text', x: pad.l - 8, y: y(v) + 4, 'text-anchor': 'end' }, fmt(Math.round(v))));
	}
	const step = Math.ceil(rows.length / Math.max(2, Math.floor(iw / 64)));
	rows.forEach((r, i) => {
		if (i % step === 0 || i === rows.length - 1) {
			if (i !== rows.length - 1 && rows.length - 1 - i < step * 0.6) return; // 避免最后两个日期挤在一起
			svg.append(el('svg:text', { class: 'axis-text', x: x(i), y: H - 8, 'text-anchor': 'middle' }, shortDate(r.date)));
		}
	});
	const path = (key) => rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(r[key]).toFixed(1)}`).join('');
	svg.append(el('svg:path', { class: 'area', d: `${path('views')}L${x(rows.length - 1)},${y(0)}L${x(0)},${y(0)}Z` }));
	svg.append(el('svg:path', { class: 'line l1', d: path('views') }));
	svg.append(el('svg:path', { class: 'line l2', d: path('visits') }));

	// 只在线尾标数字；两个数字太近时不硬挤，交给图例和悬停提示
	const last = rows[rows.length - 1];
	const y1 = y(last.views);
	const y2 = y(last.visits);
	svg.append(el('svg:circle', { class: 'dot d1', cx: x(rows.length - 1), cy: y1, r: 4 }));
	svg.append(el('svg:circle', { class: 'dot d2', cx: x(rows.length - 1), cy: y2, r: 4 }));
	if (Math.abs(y1 - y2) >= 15) {
		svg.append(el('svg:text', { class: 'end-label', x: x(rows.length - 1) + 9, y: y1 + 4 }, fmt(last.views)));
		svg.append(el('svg:text', { class: 'end-label', x: x(rows.length - 1) + 9, y: y2 + 4 }, fmt(last.visits)));
	} else {
		svg.append(el('svg:text', { class: 'end-label', x: x(rows.length - 1) + 9, y: Math.min(y1, y2) + 4 }, fmt(last.views)));
	}

	// 悬停 / 触摸 / 键盘：十字线 + 提示框
	const cross = el('svg:line', { class: 'cross', y1: pad.t, y2: pad.t + ih, visibility: 'hidden' });
	const h1 = el('svg:circle', { class: 'dot d1', r: 4, visibility: 'hidden' });
	const h2 = el('svg:circle', { class: 'dot d2', r: 4, visibility: 'hidden' });
	svg.append(cross, h1, h2);
	let cur = -1;
	const focus = (i, cx, cy) => {
		cur = i;
		const r = rows[i];
		for (const [n, attrs] of [[cross, { x1: x(i), x2: x(i) }], [h1, { cx: x(i), cy: y(r.views) }], [h2, { cx: x(i), cy: y(r.visits) }]]) {
			for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
			n.setAttribute('visibility', 'visible');
		}
		const sr = svg.getBoundingClientRect();
		const scale = sr.width / W;
		showTip(cx ?? sr.left + x(i) * scale, cy ?? sr.top + y(r.views) * scale, r.date, [['浏览量', fmt(r.views), 's1'], ['访客', fmt(r.visits), 's2']]);
	};
	const blur = () => { cur = -1; hideTip(); for (const n of [cross, h1, h2]) n.setAttribute('visibility', 'hidden'); };
	svg.addEventListener('pointermove', (e) => {
		const sr = svg.getBoundingClientRect();
		const px = ((e.clientX - sr.left) / sr.width) * W;
		const i = Math.round(((px - pad.l) / iw) * (rows.length - 1));
		focus(Math.min(rows.length - 1, Math.max(0, i)), e.clientX, e.clientY);
	});
	svg.addEventListener('pointerleave', blur);
	svg.addEventListener('blur', blur);
	svg.addEventListener('keydown', (e) => {
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
		e.preventDefault();
		focus(Math.min(rows.length - 1, Math.max(0, (cur < 0 ? rows.length : cur) + (e.key === 'ArrowLeft' ? -1 : 1))));
	});
	box.append(svg);
};

const drawTrendTable = (rows) => {
	const host = $('[data-table="trend"]');
	const wrap = el('div', { class: 'scroll' });
	const t = el('table');
	const head = el('tr');
	for (const h of ['日期', '浏览量', '访客']) head.append(el('th', { scope: 'col' }, h));
	t.append(head);
	for (const r of [...rows].reverse()) {
		const tr = el('tr');
		tr.append(el('td', {}, r.date), el('td', {}, nf.format(r.views)), el('td', {}, nf.format(r.visits)));
		t.append(tr);
	}
	wrap.append(t);
	host.replaceChildren(wrap);
};

// ── 横向条形（同一个颜色：这些分类没有先后之分，颜色不承载信息） ──
const DEVICE = { desktop: '电脑', mobile: '手机', tablet: '平板' };
let regionNames = null;
try { regionNames = new Intl.DisplayNames(['zh-CN'], { type: 'region' }); } catch {}
const region = (code) => {
	if (!/^[A-Z]{2}$/.test(code ?? '')) return code;
	try { return `${regionNames?.of(code) ?? code}（${code}）`; } catch { return code; }
};
const drawBars = (key, items, opts = {}) => {
	const host = $(`[data-bars="${key}"]`);
	host.replaceChildren();
	if (opts.title) host.append(el('p', { class: 'sub' }, opts.title));
	if (!items?.length) { host.append(el('p', { class: 'empty' }, '暂无数据')); return; }
	const max = Math.max(...items.map((i) => i.count));
	const total = items.reduce((s, i) => s + i.count, 0);
	const ul = el('ul', { class: 'bars' });
	for (const it of items) {
		const name = opts.rename ? opts.rename(it.name) : it.name;
		const li = el('li', { class: 'bar-row', tabindex: '0' });
		li.append(el('span', { class: `bar-name${name ? '' : ' blank'}`, title: name || '（空白）' }, name || '（空白）'));
		li.append(el('span', { class: 'bar-value' }, nf.format(it.count)));
		const track = el('span', { class: 'bar-track' });
		track.append(el('span', { class: 'bar-fill', style: `display:block;width:${Math.max(0.5, (it.count / max) * 100)}%` }));
		li.append(track);
		const show = (e) => {
			const r = li.getBoundingClientRect();
			showTip(e?.clientX ?? r.left + 20, e?.clientY ?? r.top, name || '（空白）', [['浏览量', nf.format(it.count)], ['占这张表', `${((it.count / total) * 100).toFixed(1)}%`]]);
		};
		li.addEventListener('pointermove', show);
		li.addEventListener('pointerleave', hideTip);
		li.addEventListener('focus', () => show());
		li.addEventListener('blur', hideTip);
		ul.append(li);
	}
	host.append(ul);
};

// ── 概览数字 ──
const setDelta = (key, now, before) => {
	const host = $(`[data-delta="${key}"]`);
	host.replaceChildren();
	if (!before) { host.textContent = `上一个 ${days} 天没有数据`; return; }
	const pct = ((now - before) / before) * 100;
	const up = pct >= 0;
	host.append(el('span', { class: up ? 'up' : 'down' }, `${up ? '▲' : '▼'} ${Math.abs(pct).toFixed(0)}%`), ` 对比前 ${days} 天`);
};

const renderStats = (s) => {
	lastStats = s;
	const rows = fillDays(s.series, s.from, s.days);
	const visits = rows.reduce((a, r) => a + r.visits, 0);
	const views = rows.reduce((a, r) => a + r.views, 0);
	$('[data-fig="visits"]').textContent = fmt(visits);
	$('[data-fig="views"]').textContent = fmt(views);
	$('[data-fig="depth"]').textContent = visits ? (views / visits).toFixed(1) : '–';
	$('[data-fig="today"]').textContent = fmt(rows[rows.length - 1]?.visits ?? 0);
	setDelta('visits', visits, s.previous.visits);
	setDelta('views', views, s.previous.views);
	drawTrend(rows);
	drawTrendTable(rows);
	drawBars('pages', s.pages);
	drawBars('referers', s.referers);
	drawBars('countries', s.countries, { rename: region });
	drawBars('devices', s.devices, { title: '设备', rename: (n) => DEVICE[n] ?? n });
	drawBars('browsers', s.browsers, { title: '浏览器' });
};

// ── 未配置 / 出错时的说明 ──
const SETUP_TEXT = {
	CF_ACCOUNT_ID: 'Cloudflare 账号 ID',
	CF_SITE_TAG: 'Web Analytics 站点标签（site tag）',
	CF_ANALYTICS_TOKEN: '只读统计 token（加密）',
};
const showNotice = (title, lines) => {
	const n = $('[data-notice]');
	n.replaceChildren(el('h2', {}, title));
	if (lines?.length) {
		const ol = el('ol');
		for (const l of lines) ol.append(el('li', {}, l));
		n.append(ol);
	}
	n.hidden = false;
};

// ── 载入 ──
const load = async () => {
	main.classList.add('loading'); // 保留上一次的图，只是变淡，不闪骨架屏
	$('[data-meta]').textContent = '更新中…';
	$('[data-notice]').hidden = true;
	try {
		const r = await fetch(`/api/stats?days=${days}`, { cache: 'no-store' });
		const s = await r.json();
		if (s.setup) {
			showNotice('统计还没接上：Pages 项目里还缺这几个设置', s.setup.map((k) => `${k} — ${SETUP_TEXT[k] ?? ''}`));
			$('[data-meta]').textContent = '等待配置';
		} else if (s.error) {
			showNotice('统计接口出错了', [s.error]);
			$('[data-meta]').textContent = '出错';
		} else {
			renderStats(s);
			$('[data-meta]').textContent = `${s.from} – ${s.to}（UTC）· ${new Date(s.generatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })} 更新`;
		}
	} catch (e) {
		showNotice('载入失败', [String(e.message ?? e)]);
		$('[data-meta]').textContent = '出错';
	} finally {
		main.classList.remove('loading');
	}
};

const CONCLUSION = { success: ['ok', '✓ 成功'], failure: ['fail', '✗ 失败'], cancelled: ['pending', '– 已取消'], skipped: ['pending', '– 跳过'] };
const loadOps = async () => {
	const ul = $('[data-ops]');
	try {
		const s = await (await fetch('/api/status', { cache: 'no-store' })).json();
		ul.replaceChildren();
		const site = el('li');
		site.append(
			el('span', { class: 'what' }, '主站'),
			el('span', { class: `state ${s.site?.ok ? 'ok' : 'fail'}` }, s.site?.ok ? '✓ 正常' : `✗ 异常（${s.site?.status || '连不上'}）`),
			el('span', { class: 'muted' }, `首页响应 ${s.site?.ms ?? '–'} ms`),
		);
		ul.append(site);
		if (!s.runs) {
			ul.append(el('li', { class: 'muted' }, '发布 / 体检 / 依赖更新的状态：设置 GH_TOKEN 和 GH_REPO 后显示。'));
		} else if (s.runs.error) {
			ul.append(el('li', { class: 'muted' }, `读取 GitHub 失败：${s.runs.error}`));
		} else {
			for (const run of s.runs) {
				const li = el('li');
				li.append(el('span', { class: 'what' }, run.label));
				if (run.status === 'none') { li.append(el('span', { class: 'muted' }, '最近没有运行记录')); ul.append(li); continue; }
				const [cls, text] = run.status !== 'completed' ? ['pending', '… 进行中'] : CONCLUSION[run.conclusion] ?? ['pending', run.conclusion];
				li.append(el('span', { class: `state ${cls}` }, text));
				li.append(el('span', { class: 'muted' }, new Date(run.at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })));
				if (/^https:\/\/github\.com\//.test(run.url)) li.append(el('a', { href: run.url, target: '_blank', rel: 'noopener noreferrer' }, '详情'));
				ul.append(li);
			}
		}
	} catch (e) {
		ul.replaceChildren(el('li', { class: 'muted' }, `运维状态读取失败：${e.message}`));
	}
};

// ── 交互 ──
const syncFilters = () => {
	for (const b of document.querySelectorAll('[data-days]')) b.setAttribute('aria-pressed', String(Number(b.dataset.days) === days));
};
for (const b of document.querySelectorAll('[data-days]')) {
	b.addEventListener('click', () => {
		const d = Number(b.dataset.days);
		if (d === days) return;
		days = d;
		try { localStorage.setItem(KEY, String(d)); } catch {}
		syncFilters();
		load();
	});
}
let resizeT;
addEventListener('resize', () => {
	clearTimeout(resizeT);
	resizeT = setTimeout(() => { if (lastStats) drawTrend(fillDays(lastStats.series, lastStats.from, lastStats.days)); }, 150);
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(); loadOps(); } });

syncFilters();
load();
loadOps();
