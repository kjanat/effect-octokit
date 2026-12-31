import { defineConfig } from 'tsdown';

export default defineConfig({
	entry: {
		index: 'src/index.ts',
		actions: 'src/actions.ts',
		app: 'src/app.ts',
		auth: 'src/auth.ts',
		checks: 'src/checks.ts',
		enterprise: 'src/enterprise.ts',
		etag: 'src/etag.ts',
		files: 'src/files.ts',
		graphql: 'src/graphql.ts',
		'middleware/lambda': 'src/middleware/lambda.ts',
		'middleware/node': 'src/middleware/node.ts',
		'middleware/web': 'src/middleware/web.ts',
		oauth: 'src/oauth.ts',
		oidc: 'src/oidc.ts',
		reads: 'src/reads/index.ts',
		refs: 'src/refs.ts',
		rest: 'src/rest.ts',
		'rest/actions': 'src/rest/actions.ts',
		'rest/checks': 'src/rest/checks.ts',
		'rest/git': 'src/rest/git.ts',
		'rest/pulls': 'src/rest/pulls.ts',
		'rest/repos': 'src/rest/repos.ts',
		'rest/webhooks': 'src/rest/webhooks.ts',
		transport: 'src/transport.ts',
		webhooks: 'src/webhooks.ts',
	},
	tsconfig: 'tsconfig.build.json',
	format: 'esm',
	platform: 'neutral',
	deps: { alwaysBundle: ['ply'] },
	inputOptions: { resolve: { conditionNames: ['bun', 'import', 'default'] } },
	plugins: [
		{
			name: 'pure-effect-functions',
			transform(code, id, meta) {
				if (!id.endsWith('.ts') || !code.includes('Effect.fn')) return;
				const { body } = this.parse(code, { lang: 'ts' });
				const importsEffect = body.some(
					(node) =>
						node.type === 'ImportDeclaration' &&
						node.source.value === 'effect' &&
						node.specifiers.some(
							(spec) =>
								spec.type === 'ImportSpecifier' &&
								spec.imported.type === 'Identifier' &&
								spec.imported.name === 'Effect' &&
								spec.local.name === 'Effect',
						),
				);
				if (!importsEffect) return;
				const text = meta.magicString;
				if (!text) this.error('Missing Rolldown MagicString');
				for (const node of body) {
					const declaration = node.type === 'ExportNamedDeclaration' ? node.declaration : node;
					if (declaration?.type !== 'VariableDeclaration' || declaration.kind !== 'const') continue;
					for (const { init } of declaration.declarations) {
						if (
							init?.type !== 'CallExpression' ||
							(init.arguments[0]?.type !== 'FunctionExpression' &&
								init.arguments[0]?.type !== 'ArrowFunctionExpression')
						)
							continue;
						// Effect.fn(name)(body) needs the annotation on the outer call.
						const { callee } = init;
						const curried = callee.type === 'CallExpression';
						if (
							curried &&
							(callee.arguments.length !== 1 ||
								callee.arguments[0]?.type !== 'Literal' ||
								typeof callee.arguments[0].value !== 'string')
						)
							continue;
						const factory = curried ? callee.callee : callee;
						if (
							factory.type !== 'MemberExpression' ||
							factory.computed ||
							factory.object.type !== 'Identifier' ||
							factory.object.name !== 'Effect'
						)
							continue;
						if (factory.property.name === 'fn' || (!curried && factory.property.name === 'fnUntraced'))
							text.prependLeft(init.start, '/* @__PURE__ */ ');
					}
				}
				if (text.hasChanged()) return { code: text };
			},
		},
	],
	outputOptions: {
		codeSplitting: {
			groups: [
				{ name: 'git-transport', test: /node_modules\/ply\// },
				{ name: 'diagnostic', test: /http\/diagnostic\.ts$/ },
			],
		},
	},
	target: 'es2022',
	dts: { generator: 'tsrs' },
	exports: true,
	fixedExtension: true,
	sourcemap: true,
	clean: true,
});
