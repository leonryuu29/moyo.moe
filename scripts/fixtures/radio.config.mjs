import { fileURLToPath } from 'node:url';
import config from '../../astro.config.mjs';

// Build the real routes against a test manifest without altering source or dist/.
export default {
	...config,
	vite: {
		plugins: [{
			name: 'night-radio-fixture',
			enforce: 'pre',
			resolveId(source) {
				if (source === '../data/music.json') return fileURLToPath(new URL('./radio.json', import.meta.url));
			},
		}],
	},
};
