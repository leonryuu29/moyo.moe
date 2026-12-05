// Cloudflare Access 登录凭证校验（第二道门）。
// 第一道门是 Cloudflare Access 本身：没通过邮箱验证码登录的人根本到不了这里。
// 这里再验一次 Access 签发的 JWT（签名、受众、过期时间、签发方、邮箱），
// 这样即使有人绕到 *.pages.dev 地址、或 Access 规则被误删，也拿不到任何东西——缺配置时一律拒绝。

const b64urlToBytes = (s) => {
	const b64 = s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=');
	const bin = atob(b64);
	const out = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
	return out;
};
const decodeJson = (part) => JSON.parse(new TextDecoder().decode(b64urlToBytes(part)));

let certCache = { url: '', at: 0, keys: [] };

/** 取 Access 的公钥（缓存 10 分钟；fetchImpl 便于测试注入） */
const getKeys = async (team, fetchImpl, now) => {
	const url = `${team}/cdn-cgi/access/certs`;
	if (certCache.url === url && now - certCache.at < 600_000 && certCache.keys.length) return certCache.keys;
	const r = await fetchImpl(url);
	if (!r.ok) throw new Error(`certs ${r.status}`);
	const { keys } = await r.json();
	certCache = { url, at: now, keys: Array.isArray(keys) ? keys : [] };
	return certCache.keys;
};

/**
 * 校验请求里的 Access JWT。成功返回 { email }，失败返回 { error }。
 * env 需要：ACCESS_TEAM_DOMAIN（如 https://xxx.cloudflareaccess.com）、ACCESS_AUD、ADMIN_EMAIL（可用英文逗号写多个）
 */
export const verifyAccess = async (request, env, { fetchImpl = fetch, now = Date.now() } = {}) => {
	const team = String(env.ACCESS_TEAM_DOMAIN ?? '').replace(/\/+$/, '');
	const aud = String(env.ACCESS_AUD ?? '');
	const admins = String(env.ADMIN_EMAIL ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
	if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/i.test(team) || !aud || !admins.length) return { error: 'not-configured' };

	const token = request.headers.get('cf-access-jwt-assertion');
	if (!token) return { error: 'no-token' };
	const parts = token.split('.');
	if (parts.length !== 3) return { error: 'bad-token' };

	let header, payload;
	try {
		header = decodeJson(parts[0]);
		payload = decodeJson(parts[1]);
	} catch {
		return { error: 'bad-token' };
	}
	if (header.alg !== 'RS256' || !header.kid) return { error: 'bad-alg' };

	let keys;
	try {
		keys = await getKeys(team, fetchImpl, now);
	} catch {
		return { error: 'certs-unavailable' };
	}
	const jwk = keys.find((k) => k.kid === header.kid);
	if (!jwk) return { error: 'unknown-key' };

	const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
	const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlToBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
	if (!ok) return { error: 'bad-signature' };

	const sec = Math.floor(now / 1000);
	const auds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
	if (!auds.includes(aud)) return { error: 'wrong-audience' };
	if (typeof payload.exp !== 'number' || payload.exp < sec) return { error: 'expired' };
	if (typeof payload.nbf === 'number' && payload.nbf > sec + 60) return { error: 'not-yet-valid' };
	if (payload.iss !== team) return { error: 'wrong-issuer' };
	if (!admins.includes(String(payload.email ?? '').trim().toLowerCase())) return { error: 'not-admin' };
	return { email: payload.email };
};

/** 测试用：清空公钥缓存 */
export const _resetCertCache = () => { certCache = { url: '', at: 0, keys: [] }; };
