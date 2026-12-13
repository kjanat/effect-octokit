import { defineConfig } from 'tsdown';

export default defineConfig({
	entry: {
		index: 'src/index.ts',
		checks: 'src/octokit/checks.ts',
		reads: 'src/reads/index.ts',
		auth: 'src/octokit/auth/index-public.ts',
		actions: 'src/octokit/actions.ts',
		types: 'src/octokit/types.ts',
		app: 'src/octokit/apps/index.ts',
		oauth: 'src/octokit/oauth/index.ts',
		webhooks: 'src/octokit/webhooks/index.ts',
		plugins: 'src/octokit/plugins/index.ts',
		standalone: 'src/octokit/standalone.ts',
		'middleware/node': 'src/octokit/middleware/node.ts',
		'middleware/web': 'src/octokit/middleware/web.ts',
		'middleware/lambda': 'src/octokit/middleware/lambda.ts',
	},
	tsconfig: 'tsconfig.build.json',
	format: 'esm',
	platform: 'neutral',
	target: 'es2022',
	dts: { generator: 'tsrs' },
	exports: true,
	fixedExtension: true,
	sourcemap: true,
	clean: true,
});
