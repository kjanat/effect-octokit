import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import { repositoryDocs } from './scripts/repository-docs.mjs';

const base = (process.env.DOCS_BASE || '/').replace(/\/?$/, '/');
export default defineConfig({
	site: process.env.DOCS_ORIGIN || 'https://kjanat.github.io',
	base,
	integrations: [
		repositoryDocs(base),
		starlight({
			title: 'effect-octokit',
			description: 'The Effect-native Octokit architecture and API reference.',
			favicon: '/brand/mark.svg',
			logo: { src: './public/brand/mark.svg' },
			social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/kjanat/effect-octokit' }],
			customCss: ['./src/styles/docs.css'],
			sidebar: [
				{ label: 'Guide', items: ['guide/public-api', 'guide/roadmap', 'architecture', 'test', 'tools'] },
				{ label: 'Octokit bindings', items: [{ autogenerate: { directory: 'architecture/octokit' } }] },
				{ label: 'Effect behavior', items: [{ autogenerate: { directory: 'architecture/effect' } }] },
				{
					label: 'Upstream research',
					items: [
						'guide/upstream',
						'guide/upstream/profiles',
						'guide/upstream/observations',
						'guide/upstream/webhook-events',
					],
				},
				{
					label: 'REST catalogue',
					collapsed: true,
					items: [{ autogenerate: { directory: 'guide/upstream/rest' } }],
				},
				{
					label: 'Enterprise catalogue',
					collapsed: true,
					items: [{ autogenerate: { directory: 'guide/upstream/enterprise' } }],
				},
				{ label: 'Acceptance criteria', items: [{ autogenerate: { directory: 'test' } }] },
			],
		}),
	],
});
