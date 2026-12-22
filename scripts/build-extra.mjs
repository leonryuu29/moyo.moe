// Lazy modules built on their own by rolldown, outside Vite, so Vite never wraps them in its ~1.5 KB modulepreload helper:
// - on the rocks phase 2: src/scripts/rocks-extra.ts → public/rocks-extra.js (the home page adds it only inside the mood)
// - v3.4 sound effects: src/scripts/sfx.ts → public/sfx.js (SiteLayout adds it only once sound is switched on)
// - v3.5 star cards: src/scripts/cards.ts → public/cards.js (home.ts adds it when idle or on the first touch of the slip)
// All outputs are gitignored and never referenced from a page's HTML.
import { build } from 'rolldown';

for (const name of ['rocks-extra', 'sfx', 'player', 'cards']) {
	await build({
		input: `src/scripts/${name}.ts`,
		output: { file: `public/${name}.js`, format: 'esm', minify: true },
		logLevel: 'warn',
	});
}
