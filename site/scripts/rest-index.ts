export function restIndex(operations: Readonly<Record<string, string>>, base: string) {
	const groups = new Map<string, string[]>();
	for (const [id, route] of Object.entries(operations)) {
		const group = id.split('/')[0];
		const rows = groups.get(group) ?? [];
		rows.push(`| \`${id}\` | \`${route}\` |`);
		groups.set(group, rows);
	}
	const pages = new Map<string, string>();
	const contents = ['## Browse by resource', ''];
	for (const group of [...groups.keys()].sort()) {
		const rows = groups.get(group) ?? [];
		const slug = `guide/upstream/rest/${group}`;
		contents.push(`- [${group}](${base}${slug}/) (${rows.length})`);
		pages.set(
			slug,
			[
				`[All REST operations](${base}guide/upstream/rest/)`,
				'',
				'Use the operation ID with `operation` or the route with `github.request`.',
				'',
				'| Operation ID | Route |',
				'| --- | --- |',
				...rows.sort(),
			].join('\n'),
		);
	}
	return { pages, contents: contents.join('\n') };
}
