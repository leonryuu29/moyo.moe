// 拨星：用 Karplus-Strong 在浏览器里现算一小段尼龙弦拨音，不加载任何音频文件。
// 默认静音；只有访客点了「♪」开关之后，点星星才会发声。AudioContext 在第一次拨弦（用户点击）时才创建。

const KEY = 'moyo-sound';
let ctx: AudioContext | null = null;
const cache = new Map<number, AudioBuffer>();

// D Dorian（D E F G A B C），从 D3 到 A5
export const DORIAN = [146.83, 164.81, 174.61, 196.0, 220.0, 246.94, 261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25, 587.33, 659.25, 698.46, 783.99, 880.0];

export const soundOn = (): boolean => {
	try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
};

export const setSound = (on: boolean) => {
	try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {}
	if (!on) ctx?.suspend();
	window.dispatchEvent(new CustomEvent('moyo:sound', { detail: on }));
};

const string = (c: AudioContext, f: number): AudioBuffer => {
	const hit = cache.get(f);
	if (hit) return hit;
	const sr = c.sampleRate;
	const n = Math.floor(sr * 1.8);
	const b = c.createBuffer(1, n, sr);
	const d = b.getChannelData(0);
	const p = Math.max(2, Math.round(sr / f));
	const ring = new Float32Array(p);
	// 先把白噪声磨圆一点，听起来像指肚拨的尼龙弦而不是钢弦
	let prev = 0;
	for (let i = 0; i < p; i++) { prev = (prev + (Math.random() * 2 - 1)) / 2; ring[i] = prev; }
	const decay = f > 500 ? 0.9985 : 0.997;
	let k = 0;
	for (let i = 0; i < n; i++) {
		const next = (k + 1) % p;
		const v = ring[k];
		d[i] = v;
		ring[k] = decay * 0.5 * (v + ring[next]);
		k = next;
	}
	// 头尾各做一点淡入淡出，避免爆音
	const fade = Math.floor(sr * 0.004);
	for (let i = 0; i < fade; i++) d[i] *= i / fade;
	const tail = Math.floor(sr * 0.3);
	for (let i = 0; i < tail; i++) d[n - 1 - i] *= i / tail;
	cache.set(f, b);
	return b;
};

/** 拨一下弦；when 为相对现在的秒数。静音时什么也不做。 */
export const pluck = (f: number, when = 0, gain = 0.11) => {
	if (!soundOn()) return;
	try {
		ctx ??= new AudioContext();
		if (ctx.state === 'suspended') void ctx.resume();
		const src = ctx.createBufferSource();
		src.buffer = string(ctx, f);
		const g = ctx.createGain();
		g.gain.value = Math.min(gain, 0.12);
		src.connect(g).connect(ctx.destination);
		src.start(ctx.currentTime + when);
	} catch {}
};

/**
 * 按一条音高曲线唱一个长音（CeVIO 音高条试听用）：三角波 + 柔和包络。
 * cents 是均匀采样的音分偏移（相对 base），dur 秒。静音时什么也不做。
 */
export const glide = (base: number, cents: number[], dur = 1.6, gain = 0.08) => {
	if (!soundOn() || !cents.length) return;
	try {
		ctx ??= new AudioContext();
		if (ctx.state === 'suspended') void ctx.resume();
		const t0 = ctx.currentTime + 0.02;
		const osc = ctx.createOscillator();
		osc.type = 'triangle';
		const curve = new Float32Array(cents.map((c) => base * 2 ** (c / 1200)));
		osc.frequency.setValueCurveAtTime(curve, t0, dur);
		const lp = ctx.createBiquadFilter();
		lp.type = 'lowpass';
		lp.frequency.value = 1800;
		const g = ctx.createGain();
		const peak = Math.min(gain, 0.12);
		g.gain.setValueAtTime(0, t0);
		g.gain.linearRampToValueAtTime(peak, t0 + 0.06);
		g.gain.setValueAtTime(peak, t0 + dur - 0.25);
		g.gain.linearRampToValueAtTime(0, t0 + dur);
		osc.connect(lp).connect(g).connect(ctx.destination);
		osc.start(t0);
		osc.stop(t0 + dur + 0.05);
	} catch {}
};

// 切到后台就挂起，回来时等下一次拨弦再恢复
document.addEventListener('visibilitychange', () => { if (document.hidden) ctx?.suspend(); });

/** 页面上所有 [data-sound-toggle] 按钮共用一个开关状态 */
export const bindSoundToggles = () => {
	const btns = [...document.querySelectorAll<HTMLButtonElement>('[data-sound-toggle]')];
	const sync = () => {
		const on = soundOn();
		document.documentElement.toggleAttribute('data-sound', on);
		for (const b of btns) {
			b.setAttribute('aria-pressed', String(on));
			const label = b.querySelector('[data-sound-label]');
			if (label) label.textContent = (on ? b.dataset.on : b.dataset.off) ?? '';
		}
	};
	for (const b of btns) {
		if (b.dataset.bound) continue;
		b.dataset.bound = '1';
		b.addEventListener('click', () => {
			const on = !soundOn();
			setSound(on);
			if (on) pluck(DORIAN[7], 0, 0.1);
		});
	}
	window.addEventListener('moyo:sound', sync);
	sync();
};
