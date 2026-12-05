// 文案编辑器：npm run studio → 浏览器里改 src/data/content.json。
// 只监听本机 127.0.0.1；保存时先校验，再写文件，再自动重跑字体子集（新字不会变方块）。
// 改完后用 npm run dev 预览，满意了再提交推送。
import { spawnSync, spawn } from 'node:child_process';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { validateContent } from './content-schema.mjs';

const FILE = fileURLToPath(new URL('../src/data/content.json', import.meta.url));
const PUB = fileURLToPath(new URL('../public/', import.meta.url));
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const PAGE = fileURLToPath(new URL('./studio.html', import.meta.url));
const PORT = Number(process.env.STUDIO_PORT ?? 4400);
const ORIGIN = `http://127.0.0.1:${PORT}`;

const send = (res, code, type, body) => {
	res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
	res.end(body);
};

function subsetFonts() {
	for (const py of ['python', 'py', 'python3']) {
		const r = spawnSync(py, ['-X', 'utf8', 'scripts/subset-fonts.py'], { cwd: ROOT, encoding: 'utf8' });
		if (r.error) continue;
		return r.status === 0 ? { ok: true, msg: r.stdout.trim().split('\n').pop() } : { ok: false, msg: (r.stderr || r.stdout).trim().slice(-400) };
	}
	return { ok: false, msg: '没找到 Python，字体没更新：请手动运行 python scripts/subset-fonts.py' };
}

const server = createServer((req, res) => {
	// 只接受发给本机这个端口的请求（挡住 DNS 重绑定）
	if (req.headers.host !== `127.0.0.1:${PORT}`) return send(res, 403, 'text/plain; charset=utf-8', 'forbidden');
	const path = new URL(req.url ?? '/', ORIGIN).pathname;
	if (req.method === 'GET' && path === '/') return send(res, 200, 'text/html; charset=utf-8', readFileSync(PAGE));
	if (req.method === 'GET' && path === '/content') return send(res, 200, 'application/json; charset=utf-8', readFileSync(FILE));
	if (req.method === 'POST' && path === '/content') {
		// 自定义头 + 同源检查：别的网站没法替你提交
		if (req.headers['x-studio'] !== '1' || (req.headers.origin && req.headers.origin !== ORIGIN)) return send(res, 403, 'text/plain; charset=utf-8', 'forbidden');
		let body = '';
		req.setEncoding('utf8');
		req.on('data', (d) => { body += d; if (body.length > 2_000_000) req.destroy(); });
		req.on('end', () => {
			let c;
			try { c = JSON.parse(body); } catch { return send(res, 400, 'application/json; charset=utf-8', JSON.stringify({ errors: ['提交的不是合法 JSON'] })); }
			const errors = validateContent(c, PUB);
			if (errors.length) return send(res, 422, 'application/json; charset=utf-8', JSON.stringify({ errors }));
			const tmp = `${FILE}.tmp`;
			writeFileSync(tmp, `${JSON.stringify(c, null, '\t')}\n`);
			renameSync(tmp, FILE);
			const fonts = subsetFonts();
			send(res, 200, 'application/json; charset=utf-8', JSON.stringify({ ok: true, fonts }));
		});
		return;
	}
	send(res, 404, 'text/plain; charset=utf-8', 'not found');
});

server.listen(PORT, '127.0.0.1', () => {
	console.log(`✎ 文案编辑器：${ORIGIN}  （Ctrl+C 退出）`);
	console.log('  另开一个终端运行 npm run dev 可以实时预览网站。');
	if (!process.env.STUDIO_NO_OPEN) {
		const cmd = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', ORIGIN]] : process.platform === 'darwin' ? ['open', [ORIGIN]] : ['xdg-open', [ORIGIN]];
		spawn(cmd[0], cmd[1], { stdio: 'ignore', detached: true }).unref();
	}
});
