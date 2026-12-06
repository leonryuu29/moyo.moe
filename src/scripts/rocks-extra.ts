// on the rocks, phase 2 (round 11): red-blue waltz + bar piano.
// Loaded by the home page only inside the mood, so day/night never download it.
// Built on its own by scripts/build-extra.mjs into /rocks-extra.js and added as a module <script> by the home page,
// so Vite wraps nothing in its preload helper. No imports: the home page leaves its sound helpers on window.moyoSnd.
type Snd = { DORIAN: number[]; bass: (c: AudioContext, f: number, t: number) => void; live: () => AudioContext | null; pluck: (f: number, when?: number, gain?: number) => void };
const { DORIAN, bass, live, pluck } = (window as unknown as { moyoSnd: Snd }).moyoSnd;

const amb = document.querySelector<HTMLElement>('[data-rocks-amb]');
const say = (t?: string) => { if (t) dispatchEvent(new CustomEvent('moyo:say', { detail: t })); };
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ── Waltz: tap Betelgeuse (red) and Rigel (blue), either order, within 4 s ──
const box = document.querySelector<HTMLElement>('[data-waltz]');
let prev = '';
let at = 0;
// An original 3/4 accompaniment, bass on 1 and chord on 2 and 3: Dm9 | G13 | Dm9 | (D) — about 4.6 s
const BARS = [[73.42, [174.61, 220, 261.63, 329.63]], [98, [174.61, 246.94, 329.63, 392]], [73.42, [174.61, 220, 261.63, 329.63]], [73.42, [220, 293.66, 349.23, 440]]] as const;
const music = () => {
	const c = live();
	if (!c) return;
	const t0 = c.currentTime + 0.05;
	BARS.forEach(([root, ch], bar) => {
		bass(c, root, t0 + bar * 1.2);
		if (bar < 3) for (const beat of [1, 2]) ch.forEach((f, k) => pluck(f, 0.05 + bar * 1.2 + beat * 0.4 + k * 0.015, 0.05));
	});
};
// they meet up in the nebula: right of the line bubble, above her face
const fly = (dot: Element, from: DOMRect, home: DOMRect, phase: number) => {
	const b = box!.getBoundingClientRect();
	const cx = b.width * 0.55;
	const cy = b.height * 0.3;
	const pt = (r: DOMRect) => `${r.left + r.width / 2 - b.left}px ${r.top + r.height / 2 - b.top}px`;
	const frames: Keyframe[] = [{ translate: pt(from), opacity: 0 }, { translate: pt(from), opacity: 1, offset: 0.06 }];
	// one and three-quarter turns around the stage centre; brightest where the two pass closest
	for (let i = 0; i <= 16; i++) {
		const a = phase + (i / 16) * Math.PI * 3.5;
		const r = 40 + 14 * Math.cos(i * 0.9);
		frames.push({ translate: `${cx + r * Math.cos(a)}px ${cy + r * 0.6 * Math.sin(a)}px`, opacity: i === 8 ? 1 : 0.82, offset: 0.16 + (i / 16) * 0.68 });
	}
	frames.push({ translate: pt(home), opacity: 0 });
	dot.animate(frames, { duration: 4600, easing: 'ease-in-out' });
};
addEventListener('moyo:star', (e) => {
	const k = (e as CustomEvent<string>).detail;
	const t = performance.now();
	const go = k !== prev && t - at < 4000;
	prev = k;
	at = t;
	if (!go || !box || box.hasAttribute('data-on')) return;
	prev = '';
	box.dataset.on = '';
	say(box.dataset.line);
	music();
	const star = (s: string) => document.querySelector(`[data-o="${s}"]`)!.getBoundingClientRect();
	const [red, blue] = box.children;
	if (!calm.matches) {
		const [bg, rg] = [star('betelgeuse'), star('rigel')];
		fly(red, bg, bg, 0);
		fly(blue, rg, rg, Math.PI);
	} else {
		// reduced motion: no flight, the two stars just flash together
		for (const s of ['betelgeuse', 'rigel']) {
			const g = document.querySelector(`[data-o="${s}"]`)!;
			g.classList.remove('ping');
			g.getBoundingClientRect();
			g.classList.add('ping');
		}
	}
	setTimeout(() => box.removeAttribute('data-on'), 5000);
});

// ── Bar piano: unlocked by the four-beat jam; D minor pentatonic, cannot play a wrong note ──
const piano = document.querySelector<HTMLElement>('[data-piano]');
const KEYS = [DORIAN[0], DORIAN[2], DORIAN[3], DORIAN[4], DORIAN[6]].map((f) => f * 2);
const open = () => { if (piano) piano.hidden = false; return piano; };
try { if (sessionStorage.getItem('moyo-piano')) open(); } catch {}
addEventListener('moyo:jam', () => {
	try { sessionStorage.setItem('moyo-piano', '1'); } catch {}
	if (!piano?.hidden) return;
	open()?.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
	// let the jam line finish first
	setTimeout(() => say(piano?.dataset.line), 2600);
});
let sb = 0;
let sr = 0;
piano?.addEventListener('click', (e) => {
	const b = (e.target as Element).closest<HTMLElement>('button');
	if (!b) return;
	const i = Number(b.dataset.k);
	pluck(KEYS[i], 0, 0.1);
	const c = live();
	if (c && i !== 2) bass(c, KEYS[i] / 4, c.currentTime + 0.02);
	// low keys: blue steps in; high keys: red steps in; middle: both go home
	if (i < 2) sb = Math.min(sb + 1, 4);
	else if (i > 2) sr = Math.min(sr + 1, 4);
	else sb = sr = 0;
	amb?.style.setProperty('--sb', String(sb));
	amb?.style.setProperty('--sr', String(sr));
});
