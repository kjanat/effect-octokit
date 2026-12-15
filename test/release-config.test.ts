import { expect, test } from 'bun:test';
import config from '../.github/beepboop.json';

test('Beepboop dispatches the GitHub release after the observed npm publication', async () => {
	const main = config.streams.main;
	const observer = main.workflows['observe-release'];
	expect(observer.needs).toEqual(['release']);
	expect(observer.publications).toEqual(main.mustPublish);
	const release = main.workflows['github-release'];
	expect(release.needs).toEqual(['observe-release']);
	expect(release.publications).toEqual(['pkg:github/kjanat/effect-octokit']);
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
						if: "github.event_name == 'push'",
					}),
				]),
			},
		},
	});
	expect(await workflow(release.file)).toMatchObject({
		on: { workflow_dispatch: expect.anything() },
		jobs: {
			release: {
				steps: expect.arrayContaining([
					expect.objectContaining({ with: expect.objectContaining({ operation: 'github-release' }) }),
					expect.objectContaining({ uses: 'kjanat/beepboop/actions/upload-release-assets@v1' }),
					expect.objectContaining({ uses: 'kjanat/beepboop/actions/publish-release@v1' }),
				]),
			},
		},
	});
});
