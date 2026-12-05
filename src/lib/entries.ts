// 作品 / 日志共用的排序与日期格式（全部按 UTC 取日期，构建结果与机器时区无关）
interface Dated {
	id: string;
	data: { date: Date };
}

/** 新的在前；同一天按 id 排，保证顺序稳定 */
export const byDateDesc = (a: Dated, b: Dated) =>
	b.data.date.getTime() - a.data.date.getTime() || a.id.localeCompare(b.id);

export const pad2 = (n: number) => String(n).padStart(2, '0');

export const dateParts = (d: Date) => ({
	y: String(d.getUTCFullYear()),
	m: pad2(d.getUTCMonth() + 1),
	d: pad2(d.getUTCDate()),
});

/** 12.05 */
export const fmtMonthDay = (date: Date) => {
	const { m, d } = dateParts(date);
	return `${m}.${d}`;
};

/** 2026-12-05（给 <time datetime>） */
export const isoDay = (date: Date) => date.toISOString().slice(0, 10);

/** 按时间先后编号：最早的是 No.01 */
export const numbered = <T extends Dated>(sortedDesc: T[]) =>
	sortedDesc.map((entry, i) => ({ entry, no: sortedDesc.length - i }));
