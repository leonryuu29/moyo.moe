// on the rocks phase 2: bundle src/scripts/rocks-extra.ts on its own into public/rocks-extra.js (gitignored).
// The home page adds it as a module <script> only inside the mood, so it never touches the day/night first screen
// and Vite never wraps it in its ~1.5 KB modulepreload helper.
import { build } from 'rolldown';

for (const name of ['rocks-extra', 'player']) {
	await build({
		input: `src/scripts/${name}.ts`,
		output: { file: `public/${name}.js`, format: 'esm', minify: true },
		logLevel: 'warn',
	});
}
