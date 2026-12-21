import { clock, type Track } from '../data/music';
import { readVolume, VOLUME, type VolumeWindow } from './volume';

const dock = document.querySelector<HTMLElement>('[data-radio]')!;
const tracks: Track[] = JSON.parse(dock.dataset.radio!);
const lang = document.documentElement.lang === 'en' ? 'en' : 'zh';
const message = document.querySelectorAll<HTMLElement>('[data-radio-status]');
const report = (error = '') => message.forEach((node) => { node.textContent = error; });
const all = <T extends HTMLElement>(name: string) => document.querySelectorAll<T>(`[data-r-${name}]`);
const seeks = all<HTMLInputElement>('seek');
const volumes = all<HTMLInputElement>('volume');
const audio = new Audio();
const session = navigator.mediaSession;
const KEY = 'moyo-radio';
// Once a visitor has pressed play, music stays on across pages and visits until they pause it themselves.
const ON = 'moyo-radio-on';
const remember = (on: boolean) => { try { localStorage.setItem(ON, on ? '1' : '0'); } catch {} };
const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
audio.preload = 'none';

let index = 0;
let position = 0;
let leaving = false;
let savedAt = 0;
let attempt = 0;
const duration = () => Number.isFinite(audio.duration) ? audio.duration : tracks[index].duration;

function restore() {
	index = position = 0;
	try {
		const stored = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
		const found = tracks.findIndex(({ id }) => id === stored?.id);
		if (stored?.v === 1 && found >= 0 && Number.isFinite(stored.time) && stored.time >= 0) {
			index = found;
			position = Math.min(stored.time, tracks[index].duration);
			if (position === tracks[index].duration) position = 0;
		}
	} catch {}
}

function store() {
	if (leaving) return;
	savedAt = Date.now();
	try { sessionStorage.setItem(KEY, JSON.stringify({ v: 1, id: tracks[index].id, time: position })); } catch {}
}

function render() {
	const track = tracks[index];
	const paused = audio.paused;
	dock.toggleAttribute('data-playing', !paused);
	all('title').forEach((el) => { el.textContent = track.title[lang]; });
	all('meta').forEach((el) => { el.textContent = `${track.title.ja} · ${track.bpm} BPM · ${track.key}`; });
	all('time').forEach((el) => { el.textContent = clock(position); });
	const length = duration();
	all('progress').forEach((el) => { el.style.transform = `translateX(${100 * (position / length - 1)}%)`; });
	all('play').forEach((el) => {
		el.textContent = paused ? '▶' : 'Ⅱ';
		el.setAttribute('aria-label', el.dataset[paused ? 'play' : 'pause']!);
	});
	all('track').forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.rTrack === track.id)));
	seeks.forEach((el) => {
		el.max = String(length);
		el.value = String(position);
	});
	if (session) session.playbackState = paused ? 'paused' : 'playing';
}

function select(next: number) {
	attempt++;
	audio.pause();
	audio.removeAttribute('src');
	audio.load();
	index = next;
	position = 0;
	report();
	store();
	render();
}

function seek(time: number) {
	position = Math.min(Math.max(0, time), duration());
	if (audio.readyState) audio.currentTime = position;
	store();
	render();
}

function play(auto = false) {
	if (leaving) return;
	const track = tracks[index];
	const request = ++attempt;
	report();
	if (position >= duration() || audio.ended) seek(0);
	if (audio.error || !audio.hasAttribute('src')) audio.src = track.file;
	// Assign the source only after explicit play, including in Data Saver.
	if (saveData) audio.preload = 'none';
	if (session && typeof MediaMetadata === 'function') {
		session.metadata = new MediaMetadata({ title: track.title[lang], artist: track.credit, album: dock.dataset.album });
	}
	// Remember the visitor's intent right away: the play promise can settle after they have already left the page.
	remember(true);
	audio.play().catch(() => {
		if (leaving || request !== attempt) return;
		// Browsers block sound before the first interaction: resume on the visitor's first tap or key instead.
		if (auto) for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { if (audio.paused) play(); }, { once: true });
		else { remember(false); report(dock.dataset.error); }
	});
}

function step(delta: number) {
	const playing = !audio.paused;
	select((index + delta + tracks.length) % tracks.length);
	if (playing) play();
}

restore();
audio.addEventListener('loadedmetadata', () => seek(position));
audio.addEventListener('timeupdate', () => {
	if (leaving || !audio.readyState || audio.seeking) return;
	position = audio.currentTime;
	if (Date.now() - savedAt >= 1000) store();
	render();
});
audio.addEventListener('play', render);
audio.addEventListener('pause', () => { if (!leaving) { store(); render(); } });
// radio style: when a track ends, the next one starts and the playlist loops
audio.addEventListener('ended', () => { select((index + 1) % tracks.length); play(); });
audio.addEventListener('error', () => { if (!leaving && audio.hasAttribute('src')) report(dock.dataset.error); });

const stop = () => { remember(false); audio.pause(); };
all('play').forEach((el) => { el.onclick = () => audio.paused ? play() : stop(); });
all('back').forEach((el) => { el.onclick = () => step(-1); });
all('next').forEach((el) => { el.onclick = () => step(1); });
all<HTMLButtonElement>('track').forEach((el) => {
	el.disabled = false;
	el.onclick = () => {
		const next = tracks.findIndex(({ id }) => id === el.dataset.rTrack);
		if (next !== index) select(next);
		play();
	};
});
seeks.forEach((el) => { el.oninput = () => seek(el.valueAsNumber); });
const setVolume = (value: number) => {
	audio.volume = value;
	audio.muted = value === 0;
	const master = (window as VolumeWindow).moyoGain;
	if (master) master.gain.value = value;
	volumes.forEach((el) => { el.value = String(value); });
};
volumes.forEach((el) => {
	el.oninput = () => {
		setVolume(el.valueAsNumber);
		try { localStorage.setItem(VOLUME, el.value); } catch {}
	};
});
window.addEventListener('storage', (event) => {
	if (event.key === VOLUME || event.key === null) setVolume(readVolume());
});

if (session) {
	const actions: Partial<Record<MediaSessionAction, MediaSessionActionHandler>> = {
		play: () => play(), pause: stop, nexttrack: () => step(1), previoustrack: () => step(-1),
		seekto: ({ seekTime }) => { if (Number.isFinite(seekTime)) seek(seekTime!); },
	};
	for (const [action, handler] of Object.entries(actions)) {
		try { session.setActionHandler(action as MediaSessionAction, handler); } catch {}
	}
}

addEventListener('pagehide', () => {
	if (audio.readyState && !audio.seeking) position = audio.currentTime;
	store();
	leaving = true;
	attempt++;
	audio.pause();
	audio.removeAttribute('src');
	audio.load();
	if (session) {
		session.metadata = null;
		session.playbackState = 'none';
	}
});
addEventListener('pageshow', (event) => {
	if (!event.persisted && !leaving) return;
	restore();
	leaving = false;
	setVolume(readVolume());
	render();
});

setVolume(readVolume());
render();
document.documentElement.classList.add('radio-ready');
try { if (localStorage.getItem(ON) === '1') play(true); } catch {}
