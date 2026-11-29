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
			description: 'Use Octokit with Effect and explore the adapter.',
			favicon: '/brand/mark.svg',
			logo: { src: './public/brand/mark.svg' },
			social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/kjanat/effect-octokit' }],
			customCss: ['./src/styles/docs.css'],
			components: {
				Head: './src/components/Head.astro',
			},
			sidebar: [
				{ label: 'Make a request', slug: 'guide/start' },
				{ label: 'Apps, authentication and PR checks', slug: 'guide/native-workflows' },
				{ label: 'Read multiple pages', slug: 'guide/pagination' },
				{ label: 'Handle a failed request', slug: 'guide/failures' },
				{ label: 'Find an endpoint', slug: 'guide/upstream/rest' },
				{
					label: 'Reference',
					collapsed: true,
					items: [
						{ label: 'Client packages', slug: 'guide/upstream/profiles' },
						{ label: 'Webhooks', slug: 'guide/upstream/webhook-events' },
						{ label: 'Enterprise endpoints', slug: 'guide/upstream/enterprise' },
						{ label: 'Route differences', slug: 'guide/upstream/rest/routes' },
					],
				},
				{
					label: 'Adapter',
					collapsed: true,
					items: [
						{ label: 'API', slug: 'guide/public-api' },
						{ label: 'Compatibility', slug: 'guide/compatibility' },
						{ label: 'Source layout', slug: 'architecture' },
						{ label: 'Design and test notes', slug: 'guide/roadmap' },
						{ label: 'Upstream experiments', slug: 'guide/upstream/observations' },
						{ label: 'Refresh the reference', slug: 'tools' },
					],
				},
			],
		}),
	],
});
