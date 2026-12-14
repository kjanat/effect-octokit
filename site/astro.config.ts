import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import { repositoryDocs } from './scripts/repository-docs.ts';

const base = (process.env.DOCS_BASE || '/').replace(/\/?$/, '/');
export default defineConfig({
	site: process.env.DOCS_ORIGIN || 'https://effect-octokit.kjanat.dev',
	base,
	integrations: [
		repositoryDocs(base),
		starlight({
			title: 'effect-octokit',
			description: 'Use GitHub’s REST and GraphQL APIs with Effect.',
			favicon: '/brand/mark.svg',
			logo: { src: './public/brand/mark.svg' },
			social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/kjanat/effect-octokit' }],
			customCss: ['./src/styles/docs.css'],
			components: {
				Head: './src/components/Head.astro',
			},
			sidebar: [
				{ label: 'Guides', slug: 'guide' },
				{
					label: 'Get started',
					items: [
						{ label: 'Make your first request', slug: 'guide/start' },
						{ label: 'Authenticate requests', slug: 'guide/authentication' },
						{ label: 'Handle failures and retries', slug: 'guide/failures' },
					],
				},
				{
					label: 'Read data',
					items: [
						{ label: 'Stream REST pages', slug: 'guide/pagination' },
						{ label: 'Poll with ETags', slug: 'guide/conditional-requests' },
						{ label: 'Query GraphQL', slug: 'guide/graphql' },
						{ label: 'Batch concurrent reads', slug: 'guide/reads' },
					],
				},
				{
					label: 'Automate repositories',
					items: [
						{ label: 'Wait for pull request checks', slug: 'guide/checks' },
						{ label: 'Update text files', slug: 'guide/files' },
						{ label: 'Receive webhooks', slug: 'guide/webhooks' },
						{ label: 'Verify Actions OIDC tokens', slug: 'guide/oidc' },
					],
				},
				{
					label: 'Connect applications',
					items: [
						{ label: 'Use a GitHub App', slug: 'guide/apps' },
						{ label: 'Sign in with OAuth', slug: 'guide/oauth' },
						{ label: 'Connect to GitHub Enterprise', slug: 'guide/enterprise' },
						{ label: 'Use Cloudflare Workers', slug: 'guide/workers' },
					],
				},
				{
					label: 'Reference',
					items: [
						{ label: 'Client API', slug: 'guide/public-api' },
						{ label: 'REST operations', slug: 'guide/upstream/rest' },
					],
				},
			],
		}),
	],
});
