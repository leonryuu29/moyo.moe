"""把中文字体子集化成站内实际用到的字符，输出到 public/fonts/。

用法（改了文案后重跑一次）：
    python scripts/subset-fonts.py [字体源目录，默认 art-drafts/font-src]

字体源目录里需要（均为 SIL OFL 1.1，可商用）：
    LXGWWenKai-Regular.ttf          https://github.com/lxgw/LxgwWenKai/releases
    ResourceHanRoundedCN-Bold.ttf   https://github.com/CyanoHao/Resource-Han-Rounded/releases
    ResourceHanRoundedCN-Heavy.ttf  （同上，RHR-CN-*.7z 内）

依赖：pip install fonttools brotli
"""

from __future__ import annotations

import sys
from pathlib import Path

from fontTools import subset

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'fonts'

JOBS = [
	('LXGWWenKai-Regular.ttf', 'moyo-hand-400.woff2'),
	('ResourceHanRoundedCN-Bold.ttf', 'moyo-round-700.woff2'),
	('ResourceHanRoundedCN-Heavy.ttf', 'moyo-round-900.woff2'),
]

# 常备字符：ASCII、常用中日文标点与符号，保证后续小改文案不至于立刻缺字
BASE = ''.join(chr(c) for c in range(0x20, 0x7F))
BASE += '，。、；：？！…—～·「」『』（）《》〈〉【】“”‘’☆★♪♡→←↑↓・ー〜'


def collect_text() -> set[str]:
	chars: set[str] = set(BASE)
	for path in (ROOT / 'src').rglob('*'):
		if path.suffix in {'.astro', '.md', '.mdx', '.ts', '.js', '.json', '.css'}:
			chars.update(path.read_text(encoding='utf-8'))
	return {c for c in chars if c.isprintable() and c.strip()} | {' '}


def main() -> None:
	# 不给参数时用本地字体源目录 art-drafts/font-src/（已 gitignore）
	src_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'art-drafts' / 'font-src'
	if not src_dir.is_dir():
		sys.exit(f'找不到字体源目录：{src_dir}（见文件开头的下载地址）')
	text = ''.join(sorted(collect_text()))
	OUT.mkdir(parents=True, exist_ok=True)

	opts = subset.Options()
	opts.flavor = 'woff2'
	opts.layout_features = ['*']
	opts.name_IDs = ['*']
	opts.notdef_outline = True
	opts.hinting = False

	for src_name, out_name in JOBS:
		font = subset.load_font(str(src_dir / src_name), opts)
		sub = subset.Subsetter(opts)
		sub.populate(text=text)
		sub.subset(font)
		out = OUT / out_name
		subset.save_font(font, str(out), opts)
		print(f'{out_name}: {out.stat().st_size / 1024:.1f} KB')
	# 字符清单：scripts/check-fonts.mjs 在每次 build 前据此检查是否漏跑子集化
	(ROOT / 'scripts' / 'font-charset.txt').write_text(text, encoding='utf-8')
	print(f'{len(text)} chars')


if __name__ == '__main__':
	main()
