const resourceNames: Readonly<Record<string, string>> = {
	'api-insights': 'API insights',
	apps: 'GitHub Apps',
	actions: 'GitHub Actions',
	gitignore: 'Gitignore templates',
	meta: 'API metadata',
	migrations: 'Repository migrations',
	oidc: 'OpenID Connect (OIDC)',
	orgs: 'Organizations',
	pulls: 'Pull requests',
	repos: 'Repositories',
};

function resourceName(group: string) {
	return resourceNames[group] ?? group.charAt(0).toUpperCase() + group.slice(1).replaceAll('-', ' ');
}

export function restIndex(operations: Readonly<Record<string, string>>, base: string) {
	const groups = new Map<string, string[]>();
	for (const [id, route] of Object.entries(operations)) {
		const group = id.split('/')[0];
		const rows = groups.get(group) ?? [];
		rows.push(`| \`${id}\` | \`${route}\` |`);
		groups.set(group, rows);
	}
	const pages = new Map<string, { title: string; body: string }>();
	const contents = ['## Browse by resource', ''];
	for (const [group, rows] of [...groups].sort(([a], [b]) =>
		resourceName(a).localeCompare(resourceName(b)),
	)) {
		const slug = `guide/upstream/rest/${group}`;
		const name = resourceName(group);
		contents.push(`- [${name}](${base}${slug}/) (${rows.length})`);
		pages.set(slug, {
			title: `${name} REST operations`,
			body: [
				`[All REST resources](${base}guide/upstream/rest/) · [Make a request](${base}guide/start/) · [Stream pages](${base}guide/pagination/)`,
				'',
				'Pass the full route, including the HTTP method, to `github.request`. Supply path values such as `owner` in the second argument. TypeScript infers the parameters and response from the route.',
				'',
				'For runtime validation, import `operation` from `@kjanat/effect-octokit/rest` and call `operation(id).execute(params)` with the operation ID from the first column.',
				'',
				'| Operation ID | Route |',
				'| --- | --- |',
				...rows.sort(),
			].join('\n'),
		});
	}
	return { pages, contents: contents.join('\n') };
}
