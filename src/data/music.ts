export interface Track {
	id: string;
	title: { zh: string; en: string; ja: string };
	note: { zh: string; en: string };
	duration: number;
	file: string;
	bpm: number;
	key: string;
	licence: string;
	credit: string;
}

export const clock = (seconds: number) =>
	Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
