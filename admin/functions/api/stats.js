// GET /api/stats?days=7|30|90 → 访客统计（Cloudflare Web Analytics，GraphQL 只读查询）
// 需要：CF_ACCOUNT_ID、CF_SITE_TAG（普通变量），CF_ANALYTICS_TOKEN（加密 Secret，权限仅 Account Analytics: Read）

const GQL = 'https://api.cloudflare.com/client/v4/graphql';
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

const QUERY = `query Stats($account: String!, $filter: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject, $prev: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject) {
  viewer {
    accounts(filter: { accountTag: $account }) {
      series: rumPageloadEventsAdaptiveGroups(limit: 1000, filter: $filter, orderBy: [date_ASC]) { count sum { visits } dimensions { date } }
      previous: rumPageloadEventsAdaptiveGroups(limit: 1, filter: $prev) { count sum { visits } }
      pages: rumPageloadEventsAdaptiveGroups(limit: 12, filter: $filter, orderBy: [count_DESC]) { count dimensions { requestPath } }
      referers: rumPageloadEventsAdaptiveGroups(limit: 12, filter: $filter, orderBy: [count_DESC]) { count dimensions { refererHost } }
      countries: rumPageloadEventsAdaptiveGroups(limit: 12, filter: $filter, orderBy: [count_DESC]) { count dimensions { countryName } }
      devices: rumPageloadEventsAdaptiveGroups(limit: 6, filter: $filter, orderBy: [count_DESC]) { count dimensions { deviceType } }
      browsers: rumPageloadEventsAdaptiveGroups(limit: 8, filter: $filter, orderBy: [count_DESC]) { count dimensions { userAgentBrowser } }
    }
  }
}`;

const list = (rows, key) => (rows ?? []).map((r) => ({ name: r.dimensions?.[key] ?? '', count: r.count ?? 0 }));

export const onRequestGet = async ({ request, env }) => {
	const missing = ['CF_ACCOUNT_ID', 'CF_SITE_TAG', 'CF_ANALYTICS_TOKEN'].filter((k) => !env[k]);
	if (missing.length) return json({ setup: missing }, 503);

	const days = [7, 30, 90].includes(Number(new URL(request.url).searchParams.get('days'))) ? Number(new URL(request.url).searchParams.get('days')) : 7;
	const now = new Date();
	// 以 UTC 天为单位：区间 = 今天往前 days 天（含今天）
	const startDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1)));
	const prevStart = new Date(startDay.getTime() - days * 864e5);
	const range = (from, to) => ({ AND: [{ datetime_geq: from.toISOString(), datetime_lt: to.toISOString() }, { siteTag: env.CF_SITE_TAG }, { bot: 0 }] });

	let r;
	try {
		r = await fetch(GQL, {
			method: 'POST',
			headers: { authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}`, 'content-type': 'application/json' },
			body: JSON.stringify({ query: QUERY, variables: { account: env.CF_ACCOUNT_ID, filter: range(startDay, now), prev: range(prevStart, startDay) } }),
		});
	} catch (e) {
		return json({ error: `连不上 Cloudflare 统计接口：${e.message}` }, 502);
	}
	const body = await r.json().catch(() => null);
	if (!r.ok || !body || body.errors?.length) {
		// 只回传错误信息本身，绝不回传 token 或请求头
		return json({ error: (body?.errors ?? []).map((e) => e.message).join('；') || `统计接口返回 ${r.status}` }, 502);
	}
	const a = body.data?.viewer?.accounts?.[0];
	if (!a) return json({ error: '统计接口没有返回这个账号的数据（账号 ID 不对，或 token 没有这个账号的读取权限）' }, 502);

	const series = (a.series ?? []).map((g) => ({ date: g.dimensions.date, views: g.count ?? 0, visits: g.sum?.visits ?? 0 }));
	const prev = a.previous?.[0];
	return json({
		days,
		from: startDay.toISOString().slice(0, 10),
		to: now.toISOString().slice(0, 10),
		generatedAt: now.toISOString(),
		series,
		previous: prev ? { views: prev.count ?? 0, visits: prev.sum?.visits ?? 0 } : { views: 0, visits: 0 },
		pages: list(a.pages, 'requestPath'),
		referers: list(a.referers, 'refererHost'),
		countries: list(a.countries, 'countryName'),
		devices: list(a.devices, 'deviceType'),
		browsers: list(a.browsers, 'userAgentBrowser'),
	});
};
