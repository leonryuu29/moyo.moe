// moyo 管理台：npm run studio（或双击 studio.cmd）→ 浏览器里管日志、作品、最近更新、链接、文案，并一键发布。
// 只监听本机 127.0.0.1；写操作要自定义头 + 同源；保存前校验，失败不落盘；出现新字才重跑字体子集。
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateContent } from './content-schema.mjs';
import { KINDS, isSlug, missingChars, parseEntry, serializeEntry, staleDiff, validateEntry, validateList } from './studio-lib.mjs';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const PAGE = fileURLToPath(new URL('./studio.html', import.meta.url));
export const PUBLISH_PATHS = ['src/content', 'src/data', 'public/fonts', 'scripts/font-charset.txt'];
const LISTS = { updates: 'src/content/updates.json', links: 'src/content/links.json' };

const writeAtomic = (file, text) => { writeFileSync(`${file}.tmp`, text); renameSync(`${file}.tmp`, file); };
const readJson = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; } };

export function createStudio({ root = REPO, publicDir = join(root, 'public'), fonts = true } = {}) {
	const P = (...p) => join(root, ...p);
	const STALE = P('src/data/i18n-stale.json');
	const readStale = () => readJson(STALE, []);
	const writeStale = (list) => writeAtomic(STALE, `${JSON.stringify(list, null, '\t')}\n`);

	const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });

	// 只有出现子集字体里没有的新字，才重跑 subset-fonts.py（平时保存秒存）
	function ensureFonts(text) {
		if (!fonts) return { ok: true, msg: '跳过' };
		const charset = new Set(readFileSync(P('scripts/font-charset.txt'), 'utf8'));
		const miss = missingChars(text, charset);
		if (!miss.length) return { ok: true, msg: '没有新字，字体不用动' };
		for (const py of ['python', 'py', 'python3']) {
			const r = spawnSync(py, ['-X', 'utf8', 'scripts/subset-fonts.py'], { cwd: root, encoding: 'utf8' });
			if (r.error) continue;
			return r.status === 0 ? { ok: true, msg: `新收录 ${miss.length} 个字` } : { ok: false, msg: (r.stderr || r.stdout).trim().slice(-400) };
		}
		return { ok: false, msg: '没找到 Python，字体没更新：请手动运行 python scripts/subset-fonts.py' };
	}

	const entryDir = (kind) => P('src/content', kind);
	function listEntries(kind) {
		return readdirSync(entryDir(kind)).filter((f) => f.endsWith('.md')).map((f) => {
			const { data, body } = parseEntry(readFileSync(join(entryDir(kind), f), 'utf8'));
			return { slug: f.slice(0, -3), data, body };
		}).sort((a, b) => String(b.data.date).localeCompare(String(a.data.date)) || a.slug.localeCompare(b.slug));
	}
	function trash(file, name) {
		mkdirSync(P('.studio-trash'), { recursive: true });
		renameSync(file, P('.studio-trash', `${new Date().toISOString().replace(/[:.]/g, '-')}-${name}`));
	}

	// 发布：一次只跑一个，分 4 步，网页轮询进度
	let job = null;
	function changedFiles() {
		const r = git('status', '--porcelain', '-uall', '--', ...PUBLISH_PATHS);
		if (r.status !== 0) return { files: [], error: (r.stderr || '不是 git 仓库').trim() };
		const files = r.stdout.split('\n').filter(Boolean).map((l) => ({ status: l.slice(0, 2).trim(), path: l.slice(3).replace(/^"|"$/g, '') }));
		return { files };
	}
	function run(cmd, args) {
		return new Promise((resolve) => {
			// npm 在 Windows 上是 .cmd，要走 shell；git 直接跑，参数不经 shell 转义
			const p = spawn(cmd, args, { cwd: root, shell: cmd === 'npm' && process.platform === 'win32' });
			let log = '';
			p.stdout.on('data', (d) => { log += d; });
			p.stderr.on('data', (d) => { log += d; });
			p.on('error', (e) => resolve({ ok: false, log: String(e) }));
			p.on('close', (code) => resolve({ ok: code === 0, log }));
		});
	}
	async function publish(message) {
		const steps = [
			['同步远端', () => run('git', ['pull', '--ff-only'])],
			['构建与检查', async () => { const b = await run('npm', ['run', 'build']); return b.ok ? run('npm', ['run', 'verify']) : b; }],
			['提交内容', async () => { const a = await run('git', ['add', '-A', '--', ...PUBLISH_PATHS]); return a.ok ? run('git', ['commit', '-m', message, '--', ...PUBLISH_PATHS]) : a; }],
			['推送上线', () => run('git', ['push'])],
		];
		for (let i = 0; i < steps.length; i++) {
			job.step = i;
			const r = await steps[i][1]();
			job.log = r.log.slice(-4000);
			if (!r.ok) { job.running = false; job.ok = false; job.error = steps[i][0]; return; }
		}
		job.step = steps.length; job.running = false; job.ok = true;
	}

	const server = createServer((req, res) => {
		const port = server.address()?.port;
		const ORIGIN = `http://127.0.0.1:${port}`;
		const send = (code, body, type = 'application/json; charset=utf-8') => {
			res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
			res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
		};
		// 只接受发给本机这个端口的请求（挡住 DNS 重绑定）
		if (req.headers.host !== `127.0.0.1:${port}`) return send(403, 'forbidden', 'text/plain; charset=utf-8');
		const url = new URL(req.url ?? '/', ORIGIN);
		const parts = url.pathname.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return '\0'; } });
		const write = req.method !== 'GET';
		// 自定义头 + 同源检查：别的网站没法替你提交
		if (write && (req.headers['x-studio'] !== '1' || (req.headers.origin && req.headers.origin !== ORIGIN))) return send(403, 'forbidden', 'text/plain; charset=utf-8');

		const withBody = (fn) => {
			let raw = '';
			req.setEncoding('utf8');
			req.on('data', (d) => { raw += d; if (raw.length > 2_000_000) req.destroy(); });
			req.on('end', () => {
				let body = null;
				if (raw) { try { body = JSON.parse(raw); } catch { return send(400, { errors: ['提交的不是合法 JSON'] }); } }
				try { fn(body); } catch (e) { send(500, { errors: [String(e.message ?? e)] }); }
			});
		};

		const [a, b, c] = parts;
		if (req.method === 'GET' && parts.length === 0) return send(200, readFileSync(PAGE), 'text/html; charset=utf-8');

		if (a === 'content' && parts.length === 1) {
			if (req.method === 'GET') return send(200, readFileSync(P('src/data/content.json')));
			if (req.method === 'POST') return withBody((next) => {
				const errors = validateContent(next, publicDir);
				if (errors.length) return send(422, { errors });
				const before = readJson(P('src/data/content.json'), {});
				const text = `${JSON.stringify(next, null, '\t')}\n`;
				writeAtomic(P('src/data/content.json'), text);
				const stale = staleDiff(before, next, readStale());
				writeStale(stale);
				send(200, { ok: true, stale, fonts: ensureFonts(text) });
			});
		}

		if (a === 'api' && b === 'stale' && parts.length === 2) {
			if (req.method === 'GET') return send(200, readStale());
			if (req.method === 'PUT') return withBody((list) => {
				if (!Array.isArray(list) || !list.every((x) => typeof x === 'string')) return send(422, { errors: ['格式不对'] });
				writeStale([...new Set(list)].sort());
				send(200, { ok: true });
			});
		}

		if (a === 'api' && b === 'entries' && c !== undefined) {
			if (!KINDS[c]) return send(404, { errors: ['没有这个板块'] });
			if (parts.length === 3 && req.method === 'GET') return send(200, listEntries(c));
			const slug = parts[3];
			if (parts.length !== 4) return send(404, { errors: ['not found'] });
			if (!isSlug(slug)) return send(400, { errors: ['文件名只能用小写英文、数字和短横线，且不能以短横线开头或结尾'] });
			const file = join(entryDir(c), `${slug}.md`);
			if (req.method === 'DELETE') {
				if (!existsSync(file)) return send(404, { errors: ['找不到这篇'] });
				trash(file, `${c}-${slug}.md`);
				return send(200, { ok: true });
			}
			if (req.method === 'PUT') return withBody((p) => {
				if (!p || typeof p !== 'object') return send(400, { errors: ['内容格式不对'] });
				const errors = validateEntry(c, p.data, p.body);
				if (errors.length) return send(422, { errors });
				const exists = existsSync(file);
				if (p.create && exists) return send(409, { errors: [`已经有叫 ${slug} 的文件了，换个名字`] });
				if (!p.create && !exists) return send(404, { errors: ['找不到这篇，可能已被删除'] });
				let target = file;
				if (p.rename !== undefined && p.rename !== slug) {
					if (!isSlug(p.rename)) return send(400, { errors: ['新文件名只能用小写英文、数字和短横线'] });
					target = join(entryDir(c), `${p.rename}.md`);
					if (existsSync(target)) return send(409, { errors: [`已经有叫 ${p.rename} 的文件了`] });
				}
				const text = serializeEntry(c, p.data, p.body);
				writeAtomic(target, text);
				if (target !== file && exists) unlinkSync(file);
				send(200, { ok: true, slug: target === file ? slug : p.rename, fonts: ensureFonts(text) });
			});
		}

		if (a === 'api' && b === 'lists' && parts.length === 3) {
			if (!LISTS[c]) return send(404, { errors: ['没有这个列表'] });
			if (req.method === 'GET') return send(200, readFileSync(P(LISTS[c])));
			if (req.method === 'PUT') return withBody((list) => {
				const errors = validateList(c, list);
				if (errors.length) return send(422, { errors });
				// 与原文件同样的一行一条格式，diff 好读
				const row = (x) => `\t{ ${Object.entries(x).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')} }`;
				const text = `[\n${list.map(row).join(',\n')}\n]\n`;
				writeAtomic(P(LISTS[c]), text);
				send(200, { ok: true, fonts: ensureFonts(text) });
			});
		}

		if (a === 'api' && b === 'publish') {
			if (c === 'preview' && req.method === 'GET') {
				const branch = git('rev-parse', '--abbrev-ref', 'HEAD').stdout?.trim() || '';
				const drafts = ['logs', 'works'].flatMap((k) => listEntries(k).filter((e) => e.data.draft).map((e) => ({ kind: k, slug: e.slug, title: e.data.title })));
				return send(200, { branch, ...changedFiles(), drafts });
			}
			if (c === 'status' && req.method === 'GET') return send(200, job ?? { running: false });
			if (parts.length === 2 && req.method === 'POST') return withBody((p) => {
				if (job?.running) return send(409, { errors: ['上一次发布还没跑完'] });
				const message = typeof p?.message === 'string' ? p.message.trim() : '';
				if (!message) return send(422, { errors: ['写一句提交说明'] });
				const branch = git('rev-parse', '--abbrev-ref', 'HEAD').stdout?.trim();
				if (branch !== 'master') return send(409, { errors: [`现在在 ${branch || '未知'} 分支上，只能在 master 上发布`] });
				if (!changedFiles().files.length) return send(409, { errors: ['没有要发布的改动'] });
				job = { running: true, ok: null, step: 0, log: '', error: null };
				publish(message);
				send(202, { ok: true });
			});
		}

		send(404, { errors: ['not found'] });
	});
	return server;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
	const PORT = Number(process.env.STUDIO_PORT ?? 4400);
	const ORIGIN = `http://127.0.0.1:${PORT}`;
	createStudio().listen(PORT, '127.0.0.1', () => {
		console.log(`✎ moyo 管理台：${ORIGIN}  （Ctrl+C 退出）`);
		console.log('  另开一个终端运行 npm run dev 可以实时预览网站。');
		if (!process.env.STUDIO_NO_OPEN) {
			const cmd = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', ORIGIN]] : process.platform === 'darwin' ? ['open', [ORIGIN]] : ['xdg-open', [ORIGIN]];
			spawn(cmd[0], cmd[1], { stdio: 'ignore', detached: true }).unref();
		}
	});
}
