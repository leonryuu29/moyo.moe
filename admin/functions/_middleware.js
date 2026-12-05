// 所有请求（页面、脚本、接口）都先过这里：Access 凭证不对就 403，什么都不给。
import { verifyAccess } from './_lib/access.js';

const SECURITY = {
	'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
	'X-Frame-Options': 'DENY',
	'X-Content-Type-Options': 'nosniff',
	'Referrer-Policy': 'no-referrer',
	'X-Robots-Tag': 'noindex, nofollow',
	'Cache-Control': 'no-store',
	'Cross-Origin-Opener-Policy': 'same-origin',
	'Cross-Origin-Resource-Policy': 'same-origin',
	'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
	'Strict-Transport-Security': 'max-age=15552000',
};

const withHeaders = (res) => {
	const r = new Response(res.body, res);
	for (const [k, v] of Object.entries(SECURITY)) r.headers.set(k, v);
	return r;
};

export const onRequest = async ({ request, env, next, data }) => {
	const url = new URL(request.url);
	if (url.pathname === '/robots.txt') return withHeaders(new Response('User-agent: *\nDisallow: /\n', { headers: { 'content-type': 'text/plain' } }));

	const who = await verifyAccess(request, env);
	if (who.error) {
		const msg = who.error === 'not-configured'
			? '后台还没配置好登录（Access），暂时谁都进不来。'
			: '这里只对站长开放。';
		return withHeaders(new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>moyo 后台</title><p style="font:16px system-ui;margin:3rem auto;max-width:28rem;text-align:center">${msg}</p>`, {
			status: 403,
			headers: { 'content-type': 'text/html; charset=utf-8' },
		}));
	}
	data.email = who.email;
	if (request.method !== 'GET' && request.method !== 'HEAD') return withHeaders(new Response('method not allowed', { status: 405 }));
	return withHeaders(await next());
};
