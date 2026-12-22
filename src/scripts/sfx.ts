// v3.4 sound-effect pack: page turn, stamp, star chime, card draw, soft UI tick.
// Everything is synthesized here with Web Audio; no audio files are loaded.
// Built on its own by scripts/build-extra.mjs into /sfx.js. SiteLayout only adds it as a module <script>
// once the visitor has switched sound on, so a muted visitor never downloads it.
// Only imports the tiny shared volume helper; rolldown inlines it, so /sfx.js stays one self-contained file.

import { readVolume } from './volume';

type Rarity = 'n' | 'r' | 'sr' | 'ssr';
type Name = 'page' | 'stamp' | 'chime' | 'draw' | 'tick';

const on = () => { try { return localStorage.getItem('moyo-sound') === '1'; } catch { return false; } };
let ctx: AudioContext | null = null;
let master: GainNode;
// Volume is read on every sound, so the shared slider on the music player applies at once.
const audio = (): AudioContext | null => {
	if (!on()) return null;
	try {
		if (!ctx) {
			ctx = new AudioContext();
			master = ctx.createGain();
			master.connect(ctx.destination);
		}
		master.gain.value = readVolume();
		if (ctx.state === 'suspended') void ctx.resume();
		return ctx;
	} catch { return null; }
};

const out = (c: AudioContext, gain: number) => {
	const g = c.createGain();
	g.gain.value = Math.min(gain, 0.12);
	g.connect(master);
	return g;
};

/** Filtered noise burst with a shaped envelope. */
const noise = (c: AudioContext, t: number, len: number, type: BiquadFilterType, f0: number, f1: number, gain: number, q = 0.8) => {
	const n = Math.max(1, Math.floor(c.sampleRate * len));
	const b = c.createBuffer(1, n, c.sampleRate);
	const d = b.getChannelData(0);
	for (let i = 0; i < n; i++) {
		const x = i / n;
		d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * x) ** 1.5;
	}
	const s = c.createBufferSource();
	s.buffer = b;
	const fl = c.createBiquadFilter();
	fl.type = type;
	fl.Q.value = q;
	fl.frequency.setValueAtTime(f0, t);
	fl.frequency.exponentialRampToValueAtTime(f1, t + len);
	s.connect(fl).connect(out(c, gain));
	s.start(t);
};

/** Soft bell partial: sine with an exponential tail. */
const bell = (c: AudioContext, t: number, f: number, len: number, gain: number) => {
	const o = c.createOscillator();
	o.frequency.value = f;
	const g = c.createGain();
	g.gain.setValueAtTime(0, t);
	g.gain.linearRampToValueAtTime(gain, t + 0.006);
	g.gain.exponentialRampToValueAtTime(0.0004, t + len);
	o.connect(g).connect(master);
	o.start(t);
	o.stop(t + len + 0.03);
};

// D Dorian, same colour as the star plucks in sound.ts
const SCALE = [587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.51];

const SFX: Record<Name, (c: AudioContext, t: number, rarity?: Rarity) => void> = {
	// paper sliding off the page: a short sweep of band-passed noise, a softer second rustle
	page: (c, t) => {
		noise(c, t, 0.16, 'bandpass', 1800, 4200, 0.05, 0.7);
		noise(c, t + 0.07, 0.12, 'highpass', 3000, 6000, 0.025);
	},
	// rubber stamp on paper: low thump plus a dry paper tap
	stamp: (c, t) => {
		const o = c.createOscillator();
		o.type = 'sine';
		o.frequency.setValueAtTime(150, t);
		o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
		const g = c.createGain();
		g.gain.setValueAtTime(0.11, t);
		g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
		o.connect(g).connect(master);
		o.start(t);
		o.stop(t + 0.18);
		noise(c, t, 0.05, 'lowpass', 2400, 900, 0.06);
	},
	// a star chime: two high bell partials a fifth apart
	chime: (c, t) => {
		const i = Math.floor(Math.random() * 5);
		bell(c, t, SCALE[i + 2], 1.1, 0.035);
		bell(c, t + 0.06, SCALE[i + 4], 0.9, 0.025);
	},
	// card draw: a paper flick, then an arpeggio that climbs higher and lasts longer with rarity
	draw: (c, t, rarity = 'n') => {
		noise(c, t, 0.09, 'bandpass', 2600, 5200, 0.04, 1.2);
		const steps = { n: 1, r: 2, sr: 4, ssr: 6 }[rarity];
		for (let k = 0; k < steps; k++) bell(c, t + 0.1 + k * 0.075, SCALE[k + (rarity === 'ssr' ? 3 : 0)], 0.5 + k * 0.12, 0.03);
		if (rarity === 'ssr') {
			bell(c, t + 0.6, SCALE[8], 1.6, 0.03);
			noise(c, t + 0.55, 0.6, 'highpass', 6000, 9000, 0.015);
		}
	},
	// the quietest possible tick for small buttons
	tick: (c, t) => {
		bell(c, t, 2093, 0.05, 0.018);
	},
};

const play = (name: Name, rarity?: Rarity) => {
	const c = audio();
	if (!c) return;
	try { SFX[name](c, c.currentTime + 0.005, rarity); } catch {}
};

// Delegated hooks on existing UI. Pointerdown for links, so the rustle starts before the page unloads.
const LINK = '.site-nav a, .postcard, .polaroid, .witem, .bookmark, .pager a, a[data-page-link]';
const TICK = '.pill, .mode, .copy-btn, .pitch-btn, .duel-btn';
document.addEventListener('pointerdown', (e) => {
	if (e.button > 0) return;
	const el = e.target as Element;
	if (el.closest(LINK)) play('page');
}, { passive: true });
document.addEventListener('click', (e) => {
	const el = e.target as Element;
	const tagged = el.closest<HTMLElement>('[data-sfx]');
	if (tagged) return play(tagged.dataset.sfx as Name, tagged.dataset.sfxRarity as Rarity | undefined);
	if (el.closest('#theme-toggle, #rocks-toggle')) return play('stamp');
	if (el.closest('[data-fortune-again]')) return play('draw', 'n');
	if (el.closest(TICK)) play('tick');
});
document.addEventListener('visibilitychange', () => { if (document.hidden) void ctx?.suspend(); });

// For later modules (v3.5 card draw): window.moyoSfx('draw', 'ssr')
(window as unknown as { moyoSfx: typeof play }).moyoSfx = play;
