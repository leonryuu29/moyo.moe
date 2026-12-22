// moyo 管理台测试：node --test scripts/studio.test.mjs（npm run check 会跑）
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { isSlug, parseEntry, serializeEntry, staleDiff, validateEntry, validateList } from './studio-lib.mjs';
import { createStudio } from './studio.mjs';

const REPO = fileURLToPath(new URL('../', import.meta.url));

describe('studio-lib', () => {
	test('parse → serialize round trip keeps fields and body', () => {
		const src = readFileSync(join(REPO, 'src/content/works/yukari-pet.md'), 'utf8');
		const { data, body } = parseEntry(src);
		assert.equal(data.title, '结月缘桌宠');
		assert.deepEqual(data.tags, ['Electron', 'Three.js', 'VRM', '桌宠']);
		const again = parseEntry(serializeEntry('works', data, body));
		assert.deepEqual(again.data, data);
		assert.equal(again.body.trim(), body.trim());
	});

	test('saving an untouched entry is byte-identical (no noisy diffs)', () => {
		for (const kind of ['logs', 'works']) {
			for (const f of readdirSync(join(REPO, 'src/content', kind))) {
				const src = readFileSync(join(REPO, 'src/content', kind, f), 'utf8').replace(/\r\n/g, '\n');
				const { data, body } = parseEntry(src);
				assert.equal(serializeEntry(kind, data, body), src, `${kind}/${f}`);
			}
		}
	});

	test('dates serialize as YYYY-MM-DD and draft only when true', () => {
		const text = serializeEntry('logs', { title: 'T', tag: 'SITE', date: '2026-12-08', draft: false }, 'hi');
		assert.match(text, /^date: 2026-12-08$/m);
		assert.doesNotMatch(text, /draft/);
		assert.match(serializeEntry('logs', { title: 'T', tag: 'SITE', date: '2026-12-08', draft: true }, ''), /^draft: true$/m);
	});

	test('titles with colons and quotes survive', () => {
		const data = { title: '建站手记：「on the rocks」: 冰块 # 1', tag: 'SITE', date: '2026-12-08' };
		assert.equal(parseEntry(serializeEntry('logs', data, 'x')).data.title, data.title);
	});

	test('validateEntry', () => {
		assert.deepEqual(validateEntry('logs', { title: 'a', tag: 'SITE', date: '2026-12-08' }, 'b'), []);
		assert.ok(validateEntry('logs', { title: '', tag: 'SITE', date: '2026-12-08' }, '').length);
		assert.ok(validateEntry('logs', { title: 'a', tag: '', date: '2026-12-08' }, '').length);
		assert.ok(validateEntry('logs', { title: 'a', tag: 'X', date: 'not a date' }, '').length);
		assert.ok(validateEntry('logs', { title: 'a', tag: 'X', date: '2026-02-31' }, '').length, 'no rollover dates');
		assert.ok(validateEntry('works', { title: 'a', date: '2026-12-08', tags: [] }, '').length, 'works need status');
		assert.ok(validateEntry('works', { title: 'a', status: 's', date: '2026-12-08', tags: 'x' }, '').length, 'tags must be a list');
		assert.ok(validateEntry('logs', { title: 'a', tag: 'X', date: '2026-12-08', draft: 'yes' }, '').length);
	});

	test('validateList', () => {
		assert.deepEqual(validateList('updates', [{ id: 'u1', date: '2026-12-08T10:00:00Z', text: 'x' }]), []);
		assert.ok(validateList('updates', [{ id: 'u1', date: '2026-12-08', text: 'x' }, { id: 'u1', date: '2026-12-08', text: 'y' }]).length, 'duplicate id');
		assert.ok(validateList('updates', [{ id: 'u1', date: 'nope', text: 'x' }]).length);
		assert.ok(validateList('links', [{ id: 'g', label: 'G', meta: 'm', url: 'http://x', order: 1 }]).length, 'https only');
		assert.deepEqual(validateList('links', [{ id: 'g', label: 'G', meta: 'm', url: 'https://x.y', order: 1 }]), []);
		assert.ok(validateList('links', [{ id: 'g', label: 'G', meta: 'm', order: '1' }]).length, 'order is a number');
	});

	test('isSlug', () => {
		for (const ok of ['a', 'on-the-rocks', 'r11-notes']) assert.ok(isSlug(ok), ok);
		for (const bad of ['', '../x', 'A', 'a b', '-a', 'a-', 'a/b', 'a.md', '中文']) assert.ok(!isSlug(bad), bad);
	});

	test('staleDiff: zh changed + en unchanged → stale; en edited → cleared', () => {
		const base = { profile: { tagline: { zh: '甲', en: 'A' } }, oshi: [{ name: 'Yukari', sub: { zh: '乙', en: 'B' } }] };
		const zhOnly = structuredClone(base);
		zhOnly.profile.tagline.zh = '甲2';
		zhOnly.oshi[0].sub.zh = '乙2';
		const s1 = staleDiff(base, zhOnly, []);
		assert.deepEqual(s1, ['oshi.Yukari.sub', 'profile.tagline']);
		const enFixed = structuredClone(zhOnly);
		enFixed.profile.tagline.en = 'A2';
		assert.deepEqual(staleDiff(zhOnly, enFixed, s1), ['oshi.Yukari.sub']);
		// reordering items keyed by name/id must not move the flag to another item
		const moved = structuredClone(enFixed);
		moved.oshi.unshift({ name: 'Ryu', sub: { zh: '丙', en: 'C' } });
		assert.deepEqual(staleDiff(enFixed, moved, ['oshi.Yukari.sub']), ['oshi.Yukari.sub']);
		// a field that disappears drops its flag
		const gone = structuredClone(moved);
		gone.oshi = gone.oshi.filter((o) => o.name !== 'Yukari');
		assert.deepEqual(staleDiff(moved, gone, ['oshi.Yukari.sub']), []);
	});
});

describe('studio server', () => {
	let root, server, base;
	const H = { 'content-type': 'application/json', 'x-studio': '1' };
	const call = (path, init = {}) => fetch(base + path, init);
	const json = async (path, init) => { const r = await call(path, init); return { status: r.status, body: await r.json().catch(() => null) }; };

	before(async () => {
		root = mkdtempSync(join(tmpdir(), 'moyo-studio-'));
		cpSync(join(REPO, 'src/content'), join(root, 'src/content'), { recursive: true });
		cpSync(join(REPO, 'src/data'), join(root, 'src/data'), { recursive: true });
		server = createStudio({ root, publicDir: join(REPO, 'public'), fonts: false, port: 0 });
		await new Promise((r) => server.listen(0, '127.0.0.1', r));
		const { port } = server.address();
		server.studioPort = port;
		base = `http://127.0.0.1:${port}`;
	});
	after(() => { server.close(); rmSync(root, { recursive: true, force: true }); });

	test('lists logs and works', async () => {
		const { status, body } = await json('/api/entries/logs');
		assert.equal(status, 200);
		assert.ok(body.some((e) => e.slug === 'build-notes' && e.data.title));
		assert.equal((await json('/api/entries/nope')).status, 404);
	});

	test('create → edit → delete a log (delete goes to trash)', async () => {
		const data = { title: '测试日志', tag: 'TEST', date: '2026-12-08', draft: true };
		let r = await json('/api/entries/logs/test-post', { method: 'PUT', headers: H, body: JSON.stringify({ data, body: '正文', create: true }) });
		assert.equal(r.status, 200, JSON.stringify(r.body));
		const file = join(root, 'src/content/logs/test-post.md');
		assert.match(readFileSync(file, 'utf8'), /title: 测试日志/);
		r = await json('/api/entries/logs/test-post', { method: 'PUT', headers: H, body: JSON.stringify({ data, body: 'x', create: true }) });
		assert.equal(r.status, 409, 'create on an existing slug is refused');
		r = await json('/api/entries/logs/test-post', { method: 'PUT', headers: H, body: JSON.stringify({ data: { ...data, title: '改过' }, body: '新正文' }) });
		assert.equal(r.status, 200);
		assert.match(readFileSync(file, 'utf8'), /新正文/);
		r = await json('/api/entries/logs/test-post', { method: 'DELETE', headers: H });
		assert.equal(r.status, 200);
		assert.ok(!existsSync(file));
		assert.ok(existsSync(join(root, '.studio-trash')), 'deleted file kept in trash');
	});

	test('rename moves the file', async () => {
		const data = { title: 'R', tag: 'T', date: '2026-12-08' };
		await json('/api/entries/logs/old-name', { method: 'PUT', headers: H, body: JSON.stringify({ data, body: 'b', create: true }) });
		const r = await json('/api/entries/logs/old-name', { method: 'PUT', headers: H, body: JSON.stringify({ data, body: 'b', rename: 'new-name' }) });
		assert.equal(r.status, 200);
		assert.ok(!existsSync(join(root, 'src/content/logs/old-name.md')));
		assert.ok(existsSync(join(root, 'src/content/logs/new-name.md')));
	});

	test('invalid entries and slugs are refused without writing', async () => {
		let r = await json('/api/entries/logs/bad', { method: 'PUT', headers: H, body: JSON.stringify({ data: { title: '', tag: 'T', date: 'x' }, body: '', create: true }) });
		assert.equal(r.status, 422);
		assert.ok(r.body.errors.length);
		assert.ok(!existsSync(join(root, 'src/content/logs/bad.md')));
		r = await json('/api/entries/logs/..%2F..%2Fevil', { method: 'PUT', headers: H, body: JSON.stringify({ data: { title: 'a', tag: 'T', date: '2026-12-08' }, body: '', create: true }) });
		assert.equal(r.status, 400);
		r = await json('/api/entries/logs/build-notes', { method: 'PUT', headers: H, body: JSON.stringify({ data: { title: 'a', tag: 'T', date: '2026-12-08' }, body: '', rename: '../x' }) });
		assert.equal(r.status, 400);
	});

	test('lists: updates and links', async () => {
		const { body: ups } = await json('/api/lists/updates');
		assert.ok(ups.length > 0);
		const next = [{ id: 'u-test', date: '2026-12-08T10:00:00Z', text: '测试' }, ...ups];
		assert.equal((await json('/api/lists/updates', { method: 'PUT', headers: H, body: JSON.stringify(next) })).status, 200);
		assert.equal(JSON.parse(readFileSync(join(root, 'src/content/updates.json'), 'utf8'))[0].id, 'u-test');
		assert.equal((await json('/api/lists/links', { method: 'PUT', headers: H, body: JSON.stringify([{ id: 'x', label: 'X', meta: 'm', url: 'ftp://x', order: 1 }]) })).status, 422);
	});

	test('content save records stale English', async () => {
		const { body: c } = await json('/content');
		c.profile.tagline.zh += '！';
		assert.equal((await json('/content', { method: 'POST', headers: H, body: JSON.stringify(c) })).status, 200);
		const { body: stale } = await json('/api/stale');
		assert.ok(stale.includes('profile.tagline'));
	});

	test('write guards: missing x-studio header, foreign origin, foreign host', async () => {
		const body = JSON.stringify([]);
		assert.equal((await call('/api/lists/links', { method: 'PUT', headers: { 'content-type': 'application/json' }, body })).status, 403);
		assert.equal((await call('/api/lists/links', { method: 'PUT', headers: { ...H, origin: 'https://evil.example' }, body })).status, 403);
		const res = await new Promise((resolve) => {
			import('node:http').then(({ request }) => {
				const req = request({ host: '127.0.0.1', port: server.studioPort, path: '/api/entries/logs', headers: { host: 'evil.example' } }, resolve);
				req.end();
			});
		});
		assert.equal(res.statusCode, 403);
	});

	test('publish preview lists only content paths', async () => {
		const { status, body } = await json('/api/publish/preview');
		assert.equal(status, 200);
		assert.ok(Array.isArray(body.files));
		assert.ok(body.files.every((f) => /^(src\/content|src\/data|public\/fonts|scripts\/font-charset\.txt)/.test(f.path)));
	});
});

describe('fortunes.json (v3.5 star slips)', async () => {
	const { validateFortunes } = await import('./content-schema.mjs');
	const data = JSON.parse(readFileSync(join(REPO, 'src/data/fortunes.json'), 'utf8'));
	test('the shipped cards pass', () => assert.deepEqual(validateFortunes(data), []));
	test('bad rarity, duplicate id and a missing rarity are caught', () => {
		const cards = data.cards.filter((c) => c.rarity !== 'SSR').map((c) => ({ ...c }));
		cards[0].rarity = 'UR';
		cards[1].id = cards[2].id;
		const errors = validateFortunes({ ...data, cards }).join('\n');
		assert.match(errors, /rarity/);
		assert.match(errors, /duplicate id/);
		assert.match(errors, /at least one SSR/);
	});
});
