import { expect, test } from 'bun:test';
import { Schema } from 'effect';
import config from '../.github/beepboop.json';

test('Beepboop starts the npm publication on the release tag, then the GitHub release', async () => {
	const main = config.streams.main;
	const publish = main.workflows['publish-release'];
	expect(publish.ref).toBe('refs/tags/v*');
	expect(publish.needs).toEqual(['release']);
	expect(publish.publications).toEqual(main.mustPublish);
	const release = main.workflows['github-release'];
	expect(release.releaseAssets).toEqual(publish.publications);
	expect(release.needs).toEqual(['publish-release']);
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
	const publishing = await workflow(publish.file);
	const begin = expect.objectContaining({ with: expect.objectContaining({ operation: 'publish-release' }) });
	expect(publishing).not.toHaveProperty('on.push');
	expect(publishing).not.toMatchObject({
		jobs: {
			publish: { steps: expect.arrayContaining([expect.objectContaining({ if: expect.anything() })]) },
		},
	});
	expect(publishing).toMatchObject({
		jobs: {
			package: { steps: expect.arrayContaining([begin]) },
			publish: {
				environment: { name: 'npm' },
				steps: expect.arrayContaining([
					begin,
					expect.objectContaining({ uses: 'kjanat/beepboop/actions/publish@v1' }),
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
					expect.objectContaining({ uses: 'kjanat/beepboop/actions/publish-release@v1' }),
				]),
			},
		},
	});
});

test('publication refuses a replaced or missing annotated tag after packaging', async () => {
	const workflow = Bun.YAML.parse(await Bun.file('.github/workflows/release.yml').text());
	const { jobs } = Schema.decodeUnknownSync(
		Schema.Struct({
			jobs: Schema.Struct({
				package: Schema.Struct({ outputs: Schema.Struct({ 'tag-object': Schema.String }) }),
				publish: Schema.Struct({
					steps: Schema.Array(
						Schema.Struct({
							uses: Schema.optional(Schema.String),
							run: Schema.optional(Schema.String),
							env: Schema.optional(Schema.Struct({ EXPECTED_TAG: Schema.optional(Schema.String) })),
						}),
					),
				}),
			}),
		}),
	)(workflow);
	const steps = jobs.publish.steps;
	const publish = steps.findIndex((step) => step.uses === 'kjanat/beepboop/actions/publish@v1');
	const check = steps[publish - 1];
	if (!check?.run) throw new Error('Missing pre-publication tag check');
	expect(check.env?.EXPECTED_TAG).toContain('needs.package.outputs.tag-object');
	expect(jobs.package.outputs['tag-object']).toContain('steps.tag.outputs.object');
	const expected = 'a'.repeat(40);
	for (const current of [expected, 'b'.repeat(40), '']) {
		const proc = Bun.spawn(['bash', '-euo', 'pipefail', '-c', `gh() { echo "$CURRENT"; }\n${check.run}`], {
			env: {
				EXPECTED_TAG: expected,
				CURRENT: current,
				GITHUB_REPOSITORY: 'example/test',
				BEEPBOOP_RELEASE_TAG: 'v1.0.0',
			},
			stdout: 'pipe',
		});
		expect(await proc.exited).toBe(current === expected ? 0 : 1);
	}
});
