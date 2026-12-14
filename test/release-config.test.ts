import { expect, test } from 'bun:test';
import config from '../.github/beepboop.json';

test('release keys bind the tag producer and both observed destinations to the correct jobs', async () => {
	const main = config.streams.main;
	const observer = main.workflows['observe-release'];
	expect(observer.needs).toEqual(['release']);
	expect(observer.publications).toEqual([...main.mustPublish, 'pkg:github/kjanat/effect-octokit']);
	const producer = main.release.workflow;
	const workflow = async (file: string) => Bun.YAML.parse(await Bun.file(`.github/workflows/${file}`).text());
	expect(await workflow(producer.file)).toMatchObject({
		jobs: {
			[producer.setup.job]: {
				steps: expect.arrayContaining([
					expect.objectContaining({ with: expect.objectContaining({ operation: 'release' }) }),
				]),
			},
		},
	});
	const observed = await workflow(observer.file);
	const begin = expect.objectContaining({ with: expect.objectContaining({ operation: 'observe-release' }) });
	expect(observed).toMatchObject({
		on: { push: { tags: ['v*'] }, workflow_dispatch: expect.anything() },
		jobs: {
			package: { steps: expect.arrayContaining([begin]) },
			publish: {
				environment: { name: 'npm' },
				steps: expect.arrayContaining([
					begin,
					expect.objectContaining({
						uses: 'kjanat/beepboop/actions/publish@v1',
						if: expect.stringContaining("steps.registry.outputs.status == '404'"),
					}),
				]),
			},
			release: {
				needs: ['package', 'publish'],
				steps: expect.arrayContaining([
					begin,
					expect.objectContaining({ run: 'bash tools/verify-provenance.sh' }),
					expect.objectContaining({
						uses: 'kjanat/beepboop/actions/token@v1',
						with: expect.objectContaining({
							purpose: expect.stringContaining(
								"case(github.event_name == 'push', 'publish-tagged-release', '')",
							),
						}),
					}),
					expect.objectContaining({ run: 'bash tools/reconcile-release.sh' }),
				]),
			},
		},
	});
});
