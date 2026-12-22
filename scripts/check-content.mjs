// 构建前校验 content.json（npm run build 的 prebuild 会跑）。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateContent, validateDaily, validateFortunes, validateMusic } from './content-schema.mjs';

const file = fileURLToPath(new URL('../src/data/content.json', import.meta.url));
const pub = fileURLToPath(new URL('../public/', import.meta.url));
let c;
try {
	c = JSON.parse(readFileSync(file, 'utf8'));
} catch (e) {
	console.error(`✗ content.json 不是合法 JSON：${e.message}`);
	process.exit(1);
}
const music = JSON.parse(readFileSync(new URL('../src/data/music.json', import.meta.url), 'utf8'));
const fortunes = JSON.parse(readFileSync(new URL('../src/data/fortunes.json', import.meta.url), 'utf8'));
const daily = JSON.parse(readFileSync(new URL('../src/data/daily.json', import.meta.url), 'utf8'));
const errs = [...validateContent(c, pub), ...validateMusic(music, pub), ...validateFortunes(fortunes), ...validateDaily(daily, pub)];
if (errs.length) {
	console.error(`✗ content.json 有 ${errs.length} 处问题：`);
	for (const e of errs) console.error(`  - ${e}`);
	process.exit(1);
}
console.log('✓ content.json 校验通过');
