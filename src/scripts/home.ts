// One entry wires up the homepage sections after Astro renders their data hooks.
import { DORIAN, bass, bindSoundToggles, clink, jam, live, pluck, soundOn } from './sound';
type Theme = 'day' | 'night';
const root = document.documentElement;
const mq = window.matchMedia('(prefers-color-scheme: dark)');
const current = (): Theme => {
	const t = root.dataset.theme;
	return t === 'day' || t === 'night' ? t : mq.matches ? 'night' : 'day';
};

// Portrait per theme: current one gets src now (preloaded in head → cache hit); the other on toggle hover/focus or switch
const loadPortrait = (t: Theme) => {
	const img = document.querySelector<HTMLImageElement>(`[data-portrait="${t}"]`);
	if (img && !img.getAttribute('src') && img.dataset.src) img.src = img.dataset.src;
};
loadPortrait(current());
new MutationObserver(() => loadPortrait(current())).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
const themeToggle = document.getElementById('theme-toggle');
const warmOther = () => loadPortrait(current() === 'day' ? 'night' : 'day');
for (const ev of ['pointerenter', 'focus', 'pointerdown']) themeToggle?.addEventListener(ev, warmOther, { once: true });

// 今日星签：按访客本地日期确定性选择
const fortuneBox = document.querySelector<HTMLElement>('[data-fortunes]');
const plainFortunes: string[] = JSON.parse(fortuneBox?.dataset.fortunes ?? '[]');
const rocksFortunes: string[] = JSON.parse(fortuneBox?.dataset.rocksFortunes ?? '[]');
let fortunes = plainFortunes;
const now = new Date();
const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);
const f = document.querySelector('[data-fortune]');
const fd = document.querySelector('[data-fortune-date]');
let fi = ((day * 7) % fortunes.length + fortunes.length) % fortunes.length;
const plainFi = fi;
const fno = document.querySelector('[data-fortune-no]');
const showFortune = () => {
	if (f && fortunes.length) f.textContent = fortunes[fi];
	if (fno) fno.textContent = `No.${String(fi + 1).padStart(2, '0')} / ${fortunes.length}`;
};
showFortune();
if (fd) fd.textContent = `${now.getMonth() + 1}.${String(now.getDate()).padStart(2, '0')}`;
const flip = () => {
	f?.classList.remove('flip');
	void (f as HTMLElement | null)?.offsetWidth;
	f?.classList.add('flip');
};
// 换一签：按顺序翻到下一句，纸签轻轻抬一下
document.querySelector('[data-fortune-again]')?.addEventListener('click', () => {
	if (!fortunes.length) return;
	fi = (fi + 1) % fortunes.length;
	showFortune();
	flip();
});
// on the rocks: cheers swaps in tonight's slip; leaving the mood puts the star slip back
const fTitle = document.querySelector<HTMLElement>('[data-fortune-title]');
const slipMode = (rocks: boolean) => {
	if (!fortuneBox || (fortuneBox.dataset.fortuneMode === 'rocks') === rocks) return;
	if (rocks) fortuneBox.dataset.fortuneMode = 'rocks';
	else delete fortuneBox.dataset.fortuneMode;
	fortunes = rocks ? rocksFortunes : plainFortunes;
	fi = rocks ? (day % fortunes.length + fortunes.length) % fortunes.length : plainFi;
	if (fTitle) fTitle.textContent = (rocks ? fTitle.dataset.rocks : fTitle.dataset.plain) ?? '';
	showFortune();
	flip();
};
const cheers = document.querySelector<HTMLElement>('[data-cheers]');
cheers?.addEventListener('click', () => {
	if (fortuneBox?.dataset.fortuneMode === 'rocks') { fi = (fi + 1) % fortunes.length; showFortune(); flip(); }
	else slipMode(true);
	clink();
	cheers.classList.remove('is-clinking');
	void cheers.offsetWidth;
	cheers.classList.add('is-clinking');
});
new MutationObserver(() => { if (root.dataset.mood !== 'rocks') slipMode(false); })
	.observe(root, { attributes: true, attributeFilter: ['data-mood'] });

// 真实月相：按访客当天的日期算，夜空里画出这一天的月亮
const SYN = 29.530588853;
const age = (((now.getTime() / 864e5 - Date.UTC(2000, 0, 6, 18, 14) / 864e5) % SYN) + SYN) % SYN;
const phase = age / SYN;
const MOONS = root.lang === 'en'
	? ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent']
	: ['新月', '蛾眉月', '上弦月', '盈凸月', '满月', '亏凸月', '下弦月', '残月'];
const moonName = MOONS[Math.floor(phase * 8 + 0.5) % 8];
const mn = document.querySelector('[data-moon-name]');
if (mn) mn.textContent = `· ${moonName}`;
const moon = document.querySelector<SVGElement>('[data-moon]');
const lit = document.querySelector('[data-moon-lit]');
if (moon && lit) {
	const R = 20;
	const k = Math.cos(2 * Math.PI * phase);
	const rx = (Math.abs(k) * R).toFixed(2);
	const waxing = phase < 0.5;
	const limb = waxing ? `M0,${-R} A${R},${R} 0 0 1 0,${R}` : `M0,${-R} A${R},${R} 0 0 0 0,${R}`;
	const sweep = waxing ? (k > 0 ? 0 : 1) : (k > 0 ? 1 : 0);
	lit.setAttribute('d', `${limb} A${rx},${R} 0 0 ${sweep} 0,${-R} Z`);
	moon.removeAttribute('hidden');
	moon.setAttribute('aria-label', moonName);
}

// 点击立绘：台词便签 + 符号粒子
const en = root.lang === 'en';
const lines: Record<Theme, string[]> = en
	? {
			day: ["Welcome to moyo's picture book!", 'Writing code today, or tuning a song first?', 'I collect stars even in daylight.', 'The desktop me is growing up too.'],
			night: ['Shh, the stars are whispering.', "Look, that's Orion's belt.", 'The desktop me can talk now, since v0.4.', 'Stay a little longer before goodnight.'],
		}
	: {
			day: ['欢迎来到 moyo 的绘本！', '今天先写代码，还是先调一段歌？', '白天也要偷偷收集星星。', '桌面上的我也在慢慢长大哦。'],
			night: ['嘘——星星在说悄悄话。', '你看，那是猎户座的腰带。', 'v0.4 的桌宠版我，已经会开口说话了。', '晚安之前，再看一会儿星空吧。'],
		};
// 按访客当地时间的问候（每次打开页面，第一次点她时说）
const hour = now.getHours();
const timely = en
	? hour < 5 ? "It's this late and you're still up?" : hour < 10 ? "Good morning! Let's do our best today." : ''
	: hour < 5 ? '都这么晚了，还不睡吗？' : hour < 10 ? '早上好！今天也一起加油吧。' : '';
const poke5 = en ? 'Poke me again and my bunny ears will puff up!' : '再戳下去，兔耳朵要炸毛了！';
const poke10 = en ? 'Fine, fine. Head pat certified ✓' : '好啦好啦，摸头认证 ✓';
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
const stage = document.querySelector<HTMLElement>('[data-stage]');
const bubble = document.querySelector<HTMLElement>('[data-bubble]');
const glass = document.querySelector<HTMLElement>('[data-rocks-glass]');
const glyphBox = document.querySelector<HTMLElement>('[data-glyphs]');
const GLYPHS = ['✦', '♪', '☆', '✦'];
const burst = (ev: MouseEvent) => {
	if (!stage || !glyphBox || reduce.matches) return;
	const r = stage.getBoundingClientRect();
	const x = ev.clientX ? ev.clientX - r.left : r.width / 2;
	const y = ev.clientY ? ev.clientY - r.top : r.height / 2;
	// 连点时最多保留 12 颗，旧的直接删掉
	while (glyphBox.childElementCount > 8) glyphBox.firstElementChild?.remove();
	for (let i = 0; i < 4; i++) {
		const g = document.createElement('i');
		g.textContent = GLYPHS[i];
		g.style.cssText = `left:${x}px;top:${y}px;--dx:${(i - 1.5) * 22}px;--dl:${i * 60}ms`;
		glyphBox.append(g);
		// animationend 不一定触发（被打断、标签页切走），定时兜底删除，防止粒子越堆越多
		const kill = () => g.remove();
		g.addEventListener('animationend', kill, { once: true });
		g.addEventListener('animationcancel', kill, { once: true });
		window.setTimeout(kill, 1400);
	}
};
let last = -1;
let hideTimer: number | undefined;
const say = (text: string, ms = 3600) => {
	if (!bubble) return;
	bubble.textContent = text;
	bubble.hidden = false;
	bubble.classList.remove('pop');
	void bubble.offsetWidth;
	bubble.classList.add('pop');
	clearTimeout(hideTimer);
	hideTimer = window.setTimeout(() => { bubble.hidden = true; }, ms);
};
const replay = (el: Element, cls: string) => {
	el.classList.remove(cls);
	void (el as HTMLElement).getBoundingClientRect();
	el.classList.add(cls);
};

// 拨星：打开声音后，点猎户座的星星会拨出 D Dorian 的音；按顺序点腰带三星会弹一段琶音
const NOTE: Record<string, number> = {
	meissa: DORIAN[15], betelgeuse: DORIAN[4], bellatrix: DORIAN[10], alnitak: DORIAN[7],
	alnilam: DORIAN[9], mintaka: DORIAN[11], saiph: DORIAN[0], rigel: DORIAN[5],
};
const orionGroups = [...document.querySelectorAll<SVGGElement>('[data-o]')];
const belt: string[] = [];
let beltAt = 0;
const hitStar = (ev: MouseEvent): SVGGElement | null => {
	if (!ev.clientX && !ev.clientY) return null;
	let best: SVGGElement | null = null;
	let bestD = 26;
	for (const g of orionGroups) {
		const r = g.getBoundingClientRect();
		const d = Math.hypot(ev.clientX - (r.left + r.width / 2), ev.clientY - (r.top + r.height / 2));
		if (d < bestD) { bestD = d; best = g; }
	}
	return best;
};
const playBelt = () => {
	[DORIAN[7], DORIAN[9], DORIAN[11], DORIAN[13], DORIAN[15]].forEach((n, i) => pluck(n, i * 0.13, 0.1));
	for (const g of orionGroups) if (/^(alnitak|alnilam|mintaka)$/.test(g.dataset.o ?? '')) replay(g, 'ping');
	if (current() === 'night') window.setTimeout(shoot, 500);
	else say(en ? 'No meteors in daylight. Try again tonight?' : '白天看不到流星，晚上再来试试？');
};

let pokes = 0;
let pokeAt = 0;
let greeted = false;
if (stage && bubble) {
	stage.addEventListener('click', (ev) => {
		const g = hitStar(ev);
		const key = g?.dataset.o;
		// in the rocks night, Betelgeuse and Rigel answer even when muted (the waltz lives in rocks-extra)
		const duet = root.dataset.mood === 'rocks' && (key === 'betelgeuse' || key === 'rigel');
		if (g && key && duet) window.dispatchEvent(new CustomEvent('moyo:star', { detail: key }));
		if (soundOn() || duet) {
			if (g && key) {
				pluck(NOTE[key]);
				replay(g, 'ping');
				const t = performance.now();
				if (t - beltAt > 4000) belt.length = 0;
				beltAt = t;
				belt.push(key);
				const seq = belt.slice(-3).join();
				if (seq === 'alnitak,alnilam,mintaka' || seq === 'mintaka,alnilam,alnitak') { belt.length = 0; window.setTimeout(playBelt, 260); }
				return;
			}
		}
		burst(ev);
		const t = performance.now();
		pokes = t - pokeAt < 1500 ? pokes + 1 : 1;
		pokeAt = t;
		if (pokes === 5 || pokes === 10) {
			if (!reduce.matches) replay(stage, 'shake');
			say(pokes === 5 ? poke5 : poke10);
			if (pokes === 10) pokes = 0;
			return;
		}
		if (!greeted && timely) { greeted = true; say(timely); return; }
		greeted = true;
		const pool: string[] = root.dataset.mood === 'rocks' && glass ? JSON.parse(glass.dataset.lines ?? '[]') : lines[current()];
		let i = Math.floor(Math.random() * pool.length);
		if (i === last) i = (i + 1) % pool.length;
		last = i;
		say(pool[i]);
	});
}
bindSoundToggles();

// on the rocks: the glass. Tap = more ice (the melt clock lives in SiteLayout);
// with sound on, four even taps near 150 BPM start a four-bar walking bass + JAM SESSION neon
const neon = document.querySelector<HTMLElement>('[data-rocks-neon]');
const taps: number[] = [];
let jamming = 0;
glass?.addEventListener('click', () => {
	if (!reduce.matches) glass.animate([{ translate: '0 -5px' }, { translate: '0 2px' }, { translate: '0 0' }], { duration: 320, easing: 'ease-out' });
	if (!soundOn()) return;
	if (!jamming) clink();
	const t = performance.now();
	if (taps.length && t - taps[taps.length - 1] > 800) taps.length = 0;
	taps.push(t);
	if (taps.length < 4 || jamming) return;
	const gaps = taps.slice(-4).map((v, i, a) => (i ? v - a[i - 1] : 0)).slice(1);
	taps.length = 0;
	const even = gaps.every((g) => g >= 300 && g <= 520) && Math.max(...gaps) - Math.min(...gaps) <= 150;
	if (!even) return say(glass.dataset.miss ?? '');
	const len = jam();
	if (!len || !neon) return;
	neon.dataset.jam = '';
	say(glass.dataset.jamLine ?? '');
	window.dispatchEvent(new Event('moyo:jam'));
	jamming = window.setTimeout(() => { delete neon.dataset.jam; jamming = 0; }, len * 1000 + 200);
});
// phase 2 (waltz + bar piano) is a separate chunk, fetched only once the night goes on the rocks
window.addEventListener('moyo:say', (e) => say((e as CustomEvent<string>).detail, 4200));
let extra = false;
const loadExtra = () => {
	if (extra || root.dataset.mood !== 'rocks') return;
	extra = true;
	(window as unknown as { moyoSnd: object }).moyoSnd = { DORIAN, bass, live, pluck };
	const js = document.createElement('script');
	js.type = 'module';
	js.src = '/rocks-extra.js';
	js.onerror = () => { extra = false; js.remove(); };
	document.head.append(js);
};
loadExtra();
new MutationObserver(loadExtra).observe(root, { attributes: true, attributeFilter: ['data-mood'] });
window.addEventListener('moyo:ice', (e) => {
	if ((e as CustomEvent<number>).detail === 4 && glass) say(glass.dataset.meltLine ?? '', 8000);
});
// coaster card's cheers button (in SiteLayout) rings here, where the sound module already is
window.addEventListener('moyo:cheers', () => {
	clink();
	[0, 2, 4, 6, 8].forEach((n, i) => pluck(DORIAN[n], 0.12 + i * 0.07, 0.07));
});

// 流星：只在几个时刻划过一次，平时静止（空闲零开销）
const meteor = document.querySelector<HTMLElement>('[data-meteor]');
let busy = false;
const shoot = () => {
	if (!meteor || busy || reduce.matches || document.hidden || current() !== 'night') return;
	busy = true;
	meteor.style.setProperty('--my', `${8 + Math.random() * 22}vh`);
	meteor.style.setProperty('--mx', `${30 + Math.random() * 50}vw`);
	meteor.classList.add('is-flying');
	meteor.addEventListener('animationend', () => { meteor.classList.remove('is-flying'); busy = false; }, { once: true });
};
window.addEventListener('moyo:meteor', shoot);
window.setTimeout(shoot, 2500);
// v3.2: an occasional meteor every 28–45 s (shoot() skips day, hidden tabs and reduced motion)
const again = () => window.setTimeout(() => { shoot(); again(); }, 28e3 + Math.random() * 17e3);
again();
new MutationObserver(() => { if (current() === 'night') window.setTimeout(shoot, 700); })
	.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
// 立绘滚出视口时暂停猎户座闪烁和星尘
if (stage && 'IntersectionObserver' in window) {
	new IntersectionObserver(([e]) => stage.classList.toggle('is-offscreen', !e.isIntersecting)).observe(stage);
}
// 彩蛋 B2：点一下「百代」印章 → 舞台卡
const seal = document.querySelector<HTMLButtonElement>('[data-seal]');
const card = document.querySelector<HTMLDialogElement>('[data-stagecard]');
seal?.addEventListener('click', () => {
	seal.classList.remove('is-stamped');
	void seal.offsetWidth;
	seal.classList.add('is-stamped');
	if (card && !card.open) {
		card.showModal();
		if (soundOn()) [0, 4, 7, 11].forEach((n, i) => pluck(DORIAN[n], i * 0.11, 0.09));
	}
});
card?.addEventListener('click', (e) => { if (e.target === card) card.close(); });

// 彩蛋：双击夜空空白处许个愿
document.querySelector('[data-hero]')?.addEventListener('dblclick', (ev) => {
	if ((ev.target as HTMLElement).closest('a, button')) return;
	shoot();
});
