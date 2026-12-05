// build 前检查：src/ 里出现的每个字符都必须已在子集字体里（scripts/font-charset.txt）。
// 缺字说明改了文案却没重跑 `python scripts/subset-fonts.py <字体源目录>`。
import { readFileSync, readdirSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const EXT = new Set(['.astro', '.md', '.mdx', '.ts', '.js', '.json', '.css']);
// 与 subset-fonts.py 的 isprintable() 口径对齐：字母、数字、标点、符号、组合记号
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}\p{M}]/u;

const charset = new Set(readFileSync(join(root, 'scripts', 'font-charset.txt'), 'utf8'));

function* walk(dir) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, entry.name);
		if (entry.isDirectory()) yield* walk(p);
		else if (EXT.has(extname(entry.name))) yield p;
	}
}

const missing = new Map(); // char -> first file
for (const file of walk(join(root, 'src'))) {
	for (const ch of readFileSync(file, 'utf8')) {
		if (VISIBLE.test(ch) && !charset.has(ch) && !missing.has(ch)) {
			missing.set(ch, relative(root, file));
		}
	}
}

if (missing.size > 0) {
	console.error(`\n✗ 子集字体缺少 ${missing.size} 个字符：`);
	for (const [ch, file] of missing) console.error(`  ${ch}  (U+${ch.codePointAt(0).toString(16).toUpperCase()})  ${file}`);
	console.error('\n请重跑：python scripts/subset-fonts.py <字体源目录>，再提交 public/fonts 与 scripts/font-charset.txt\n');
	process.exit(1);
}
console.log(`✓ 字体覆盖检查通过（${charset.size} 字）`);
