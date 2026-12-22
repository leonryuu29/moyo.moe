// v3.5 star cards: three draws per local day, four rarities, a collection book, and the on-the-rocks slip.
// Built on its own by scripts/build-extra.mjs into /cards.js. home.ts adds it when the page is idle or on the
// first touch of the slip; a click that lands before this runs waits in window.moyoCardQ and is replayed here.
// Saved in localStorage['moyo-cards'] as { d: local day, n: draws today, l: last card id, g: collected ids }.

type Rarity = 'N' | 'R' | 'SR' | 'SSR';
type Card = { id: string; r: Rarity; t: string };
type Save = { d: number; n: number; l?: string; g: string[] };
type Win = { moyoCardQ?: Element; moyoSfx?: (name: string, rarity?: string) => void };

const DRAWS = 3;
const KEY = 'moyo-cards';
const w = window as unknown as Win;
const root = document.documentElement;
const box = document.querySelector<HTMLElement>('[data-fortunes]');

if (box && !box.dataset.ready) {
	box.dataset.ready = '';
	const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s) as T;
	const cards: Card[] = JSON.parse(box.dataset.fortunes ?? '[]');
	const rocks: string[] = JSON.parse(box.dataset.rocksFortunes ?? '[]');
	const slip = $('[data-slip]');
	const front = $('[data-face-front]');
	const back = $('[data-face-back]');
	const text = $('[data-fortune]');
	const tag = $('[data-slip-tag]');
	const no = $('[data-fortune-no]');
	const btn = $('[data-fortune-again]');
	const title = $('[data-fortune-title]');
	const book = $<HTMLDialogElement>('[data-card-book]');

	const now = new Date();
	// local calendar day: the counter resets at the visitor's own midnight
	const today = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 6e4) / 864e5); };
	const read = (): Save => {
		let s: Save | null = null;
		try { s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch {}
		if (!s || !Array.isArray(s.g)) s = { d: 0, n: 0, g: [] };
		if (s.d !== today()) { s.d = today(); s.n = 0; delete s.l; }
		return s;
	};
	let s = read();
	let rocksAt = -1;

	const flip = () => {
		slip.classList.remove('flip');
		void slip.offsetWidth;
		slip.classList.add('flip');
	};
	// c = a card face up, t = tonight's rocks slip, neither = face down
	const show = (c?: Card, t?: string) => {
		const up = !!(c || t);
		slip.dataset.face = up ? 'front' : 'back';
		front.setAttribute('aria-hidden', String(!up));
		back.setAttribute('aria-hidden', String(up));
		if (c) slip.dataset.rarity = c.r;
		else delete slip.dataset.rarity;
		tag.textContent = c ? c.r : '';
		if (up) text.textContent = c ? c.t : t!;
		no.textContent = c ? `No.${String(cards.indexOf(c) + 1).padStart(2, '0')} / ${cards.length}` : '';
	};
	const render = () => {
		const left = DRAWS - s.n;
		btn.setAttribute('aria-disabled', String(left < 1));
		btn.textContent = left < 1 ? btn.dataset.spent! : `${btn.dataset.draw} · ${left}`;
		if (rocksAt < 0) show(cards.find((c) => c.id === s.l));
	};
	const mode = (on: boolean) => {
		if (on) box.dataset.fortuneMode = 'rocks';
		else { delete box.dataset.fortuneMode; rocksAt = -1; }
		title.textContent = (on ? title.dataset.rocks : title.dataset.plain) ?? '';
	};

	const draw = () => {
		s = read();
		if (s.n >= DRAWS) return render();
		// odds: N 60 · R 28 · SR 10 · SSR 2 (percent), then any card of that rarity
		const x = Math.random() * 100;
		const r: Rarity = x < 60 ? 'N' : x < 88 ? 'R' : x < 98 ? 'SR' : 'SSR';
		const pool = cards.filter((c) => c.r === r);
		const c = pool[Math.floor(Math.random() * pool.length)] ?? cards[0];
		const fresh = !s.g.includes(c.id);
		if (fresh) s.g.push(c.id);
		s.n++;
		s.l = c.id;
		try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
		mode(false);
		render();
		slip.toggleAttribute('data-new', fresh);
		flip();
		w.moyoSfx?.('draw', r.toLowerCase());
	};
	const cheer = () => {
		rocksAt = rocksAt < 0 ? today() % rocks.length : (rocksAt + 1) % rocks.length;
		mode(true);
		slip.removeAttribute('data-new');
		show(undefined, rocks[rocksAt]);
		flip();
	};
	const open = () => {
		s = read();
		let got = 0;
		[...book.querySelectorAll<HTMLElement>('[data-id]')].forEach((li, i) => {
			const has = s.g.includes(li.dataset.id!);
			got += +has;
			li.toggleAttribute('data-got', has);
			li.querySelector('[data-t]')!.textContent = has ? cards[i].t : book.dataset.none!;
		});
		$('[data-book-count]').textContent = `${got} / ${cards.length}`;
		book.showModal();
	};
	const act = (el: Element | null | undefined) => {
		if (el?.closest('[data-fortune-again]')) draw();
		else if (el?.closest('[data-cheers]')) cheer();
		else if (el?.closest('[data-card-book-open]')) open();
	};

	$('[data-fortune-date]').textContent = `${now.getMonth() + 1}.${String(now.getDate()).padStart(2, '0')}`;
	render();
	box.addEventListener('click', (e) => act(e.target as Element));
	book.addEventListener('click', (e) => { if (e.target === book) book.close(); });
	// leaving the rocks mood puts the star slip back
	new MutationObserver(() => { if (root.dataset.mood !== 'rocks' && rocksAt >= 0) { mode(false); render(); } })
		.observe(root, { attributes: true, attributeFilter: ['data-mood'] });
	act(w.moyoCardQ);
	delete w.moyoCardQ;
}
