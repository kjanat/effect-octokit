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
				{ label: 'Make a request', slug: 'guide/start' },
				{ label: 'Apps, authentication and PR checks', slug: 'guide/native-workflows' },
				{ label: 'Read multiple pages', slug: 'guide/pagination' },
				{ label: 'Handle a failed request', slug: 'guide/failures' },
				{ label: 'REST operations', slug: 'guide/upstream/rest' },
				{
					label: 'SDK',
					collapsed: true,
					items: [
						{ label: 'API', slug: 'guide/public-api' },
						{ label: 'Feature coverage', slug: 'guide/compatibility' },
						{ label: 'Source layout', slug: 'architecture' },
						{ label: 'Development tools', slug: 'tools' },
					],
				},
			],
		}),
	],
});
