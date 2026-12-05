// GET /api/status → 运维面板：线上站点现在能不能打开 + 最近一次发布 / 体检 / 依赖更新的结果
// GitHub 部分可选：需要 GH_TOKEN（加密 Secret，细粒度 token，只给 moyo.moe 仓库的 Actions: Read）和 GH_REPO（如 leonryuu29/moyo.moe）

const json = (body) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json; charset=utf-8' } });
const WORKFLOWS = { 'deploy.yml': '发布', 'health.yml': '线上体检', 'deps.yml': '依赖更新' };

export const onRequestGet = async ({ env }) => {
	const out = { site: null, runs: null };

	const t0 = Date.now();
	try {
		const r = await fetch('https://moyo.moe/', { headers: { 'user-agent': 'moyo-admin' }, redirect: 'manual', signal: AbortSignal.timeout(10000) });
		out.site = { ok: r.status === 200, status: r.status, ms: Date.now() - t0 };
	} catch (e) {
		out.site = { ok: false, status: 0, ms: Date.now() - t0, error: e.message };
	}

	if (env.GH_TOKEN && /^[\w.-]+\/[\w.-]+$/.test(env.GH_REPO ?? '')) {
		try {
			const r = await fetch(`https://api.github.com/repos/${env.GH_REPO}/actions/runs?per_page=40`, {
				headers: { authorization: `Bearer ${env.GH_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'moyo-admin', 'x-github-api-version': '2022-11-28' },
			});
			if (!r.ok) throw new Error(`GitHub 返回 ${r.status}`);
			const { workflow_runs: runs = [] } = await r.json();
			out.runs = Object.entries(WORKFLOWS).map(([file, label]) => {
				const run = runs.find((x) => String(x.path ?? '').endsWith(file));
				return run
					? { label, status: run.status, conclusion: run.conclusion, at: run.updated_at, title: run.display_title, url: run.html_url }
					: { label, status: 'none' };
			});
		} catch (e) {
			out.runs = { error: e.message };
		}
	}
	return json(out);
};
