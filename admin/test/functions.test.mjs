// node --test admin/test —— 登录校验、中间件、统计接口（全部用本地生成的密钥和假的 fetch，不连外网）
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { verifyAccess, _resetCertCache } from '../functions/_lib/access.js';
import { onRequest } from '../functions/_middleware.js';
import { onRequestGet as stats } from '../functions/api/stats.js';

const TEAM = 'https://moyo-test.cloudflareaccess.com';
const AUD = 'aud-123';
const ADMIN = 'owner@example.com';
const ENV = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAIL: ADMIN };

const b64url = (buf) => Buffer.from(buf).toString('base64url');
const { privateKey, publicKey } = await crypto.subtle.generateKey(
	{ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const other = await crypto.subtle.generateKey(
	{ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', publicKey)), kid: 'k1', alg: 'RS256' };
const certFetch = async (url) => {
	assert.equal(url, `${TEAM}/cdn-cgi/access/certs`);
	return new Response(JSON.stringify({ keys: [jwk] }));
};

const sign = async (payload, { key = privateKey, kid = 'k1', alg = 'RS256' } = {}) => {
	const h = b64url(JSON.stringify({ alg, kid, typ: 'JWT' }));
	const p = b64url(JSON.stringify(payload));
	const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${h}.${p}`));
	return `${h}.${p}.${b64url(sig)}`;
};
const now = Date.now();
const good = () => ({ aud: [AUD], email: ADMIN, exp: Math.floor(now / 1000) + 600, iat: Math.floor(now / 1000), iss: TEAM });
const req = (token, path = '/') => new Request(`https://admin.moyo.moe${path}`, { headers: token ? { 'cf-access-jwt-assertion': token } : {} });
const check = (token, env = ENV) => verifyAccess(req(token), env, { fetchImpl: certFetch, now });

beforeEach(() => _resetCertCache());

test('合法凭证通过', async () => {
	assert.deepEqual(await check(await sign(good())), { email: ADMIN });
});
test('邮箱大小写不敏感', async () => {
	assert.ok((await check(await sign({ ...good(), email: 'Owner@Example.com' }))).email);
});
test('ADMIN_EMAIL 可写多个，逗号分隔', async () => {
	const env = { ...ENV, ADMIN_EMAIL: ' other@example.com , Owner@Example.com ' };
	assert.deepEqual(await check(await sign(good()), env), { email: ADMIN });
	assert.equal((await check(await sign({ ...good(), email: 'x@example.com' }), env)).error, 'not-admin');
	assert.equal((await check(await sign(good()), { ...ENV, ADMIN_EMAIL: ' , ' })).error, 'not-configured');
});
test('缺配置一律拒绝', async () => {
	const t = await sign(good());
	assert.equal((await check(t, {})).error, 'not-configured');
	assert.equal((await check(t, { ...ENV, ACCESS_AUD: '' })).error, 'not-configured');
	assert.equal((await check(t, { ...ENV, ACCESS_TEAM_DOMAIN: 'https://evil.example.com' })).error, 'not-configured');
});
test('各种坏凭证都被拒绝', async () => {
	assert.equal((await check(null)).error, 'no-token');
	assert.equal((await check('abc')).error, 'bad-token');
	assert.equal((await check(await sign({ ...good(), email: 'someone@else.com' }))).error, 'not-admin');
	assert.equal((await check(await sign({ ...good(), aud: ['other'] }))).error, 'wrong-audience');
	assert.equal((await check(await sign({ ...good(), exp: Math.floor(now / 1000) - 1 }))).error, 'expired');
	assert.equal((await check(await sign({ ...good(), iss: 'https://x.cloudflareaccess.com' }))).error, 'wrong-issuer');
	assert.equal((await check(await sign(good(), { key: other.privateKey }))).error, 'bad-signature');
	assert.equal((await check(await sign(good(), { kid: 'nope' }))).error, 'unknown-key');
	assert.equal((await check(await sign(good(), { alg: 'none' }))).error, 'bad-alg');
	// 篡改载荷但保留原签名
	const t = (await sign(good())).split('.');
	t[1] = b64url(JSON.stringify({ ...good(), email: ADMIN, exp: 9999999999 }));
	assert.equal((await check(t.join('.'))).error, 'bad-signature');
});

test('中间件：没有凭证返回 403 且带安全头，不调用后续处理', async () => {
	let called = false;
	const res = await onRequest({ request: req(null), env: ENV, data: {}, next: async () => { called = true; return new Response('secret'); } });
	assert.equal(res.status, 403);
	assert.equal(called, false);
	assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'none'/);
	assert.equal(res.headers.get('cache-control'), 'no-store');
	assert.doesNotMatch(await res.text(), /secret/);
});
test('中间件：robots.txt 公开且禁止收录', async () => {
	const res = await onRequest({ request: req(null, '/robots.txt'), env: {}, data: {}, next: async () => new Response('x') });
	assert.equal(res.status, 200);
	assert.match(await res.text(), /Disallow: \//);
});

test('统计接口：缺设置时列出缺哪几个，不发请求', async () => {
	const res = await stats({ request: req(null, '/api/stats'), env: {} });
	assert.equal(res.status, 503);
	assert.deepEqual((await res.json()).setup, ['CF_ACCOUNT_ID', 'CF_SITE_TAG', 'CF_ANALYTICS_TOKEN']);
});
test('统计接口：组装查询、整理结果、出错时不泄露 token', async (t) => {
	const env = { CF_ACCOUNT_ID: 'acc', CF_SITE_TAG: 'site', CF_ANALYTICS_TOKEN: 'tok-SECRET' };
	const real = globalThis.fetch;
	t.after(() => { globalThis.fetch = real; });
	let sent;
	globalThis.fetch = async (url, init) => {
		sent = { url, init, body: JSON.parse(init.body) };
		return new Response(JSON.stringify({ data: { viewer: { accounts: [{
			series: [{ count: 5, sum: { visits: 3 }, dimensions: { date: '2026-12-05' } }],
			previous: [{ count: 4, sum: { visits: 2 } }],
			pages: [{ count: 5, dimensions: { requestPath: '/' } }],
			referers: [], countries: [{ count: 5, dimensions: { countryName: 'DE' } }],
			devices: [{ count: 5, dimensions: { deviceType: 'desktop' } }], browsers: [],
		}] } } }));
	};
	const res = await stats({ request: req(null, '/api/stats?days=30'), env });
	const body = await res.json();
	assert.equal(res.status, 200);
	assert.equal(sent.url, 'https://api.cloudflare.com/client/v4/graphql');
	assert.equal(sent.init.headers.authorization, 'Bearer tok-SECRET');
	assert.equal(sent.body.variables.account, 'acc');
	assert.deepEqual(sent.body.variables.filter.AND[1], { siteTag: 'site' });
	assert.equal(body.days, 30);
	assert.deepEqual(body.series, [{ date: '2026-12-05', views: 5, visits: 3 }]);
	assert.deepEqual(body.previous, { views: 4, visits: 2 });
	assert.deepEqual(body.pages, [{ name: '/', count: 5 }]);

	globalThis.fetch = async () => new Response(JSON.stringify({ errors: [{ message: 'unknown field x' }] }), { status: 200 });
	const bad = await stats({ request: req(null, '/api/stats?days=999'), env });
	const text = await bad.text();
	assert.equal(bad.status, 502);
	assert.match(text, /unknown field x/);
	assert.doesNotMatch(text, /tok-SECRET/);
});
