// Volume zero is mute. The SFX opt-in is stored independently.
export const VOLUME = 'moyo-volume';
export type VolumeWindow = Window & { moyoGain?: GainNode };

export function readVolume() {
	try {
		const value = Number(localStorage.getItem(VOLUME) ?? 1);
		if (value >= 0 && value <= 1) return value;
	} catch {}
	return 1;
}
