import { Octokit } from '@octokit/core';
import { fromOctokit } from '../../src/index.ts';
import { bindGraphql } from '../../src/octokit/graphql/index.ts';
import { expectEffect } from './assertions.ts';

const core = new Octokit();
const graphql = bindGraphql(core);
expectEffect(graphql<{ viewer: { login: string } }>('{ viewer { login } }'));
// @ts-expect-error Core does not install the pagination plugin.
graphql.paginate('{ viewer { login } }');
const facade = fromOctokit(core);
expectEffect(facade.graphql<{ viewer: { login: string } }>('{ viewer { login } }'));
// @ts-expect-error Core does not install the pagination plugin.
facade.graphql.paginate('{ viewer { login } }');

const coreWithUnrelatedProperty = {
	graphql: Object.assign(new Octokit().graphql, { paginate: 'metadata' }),
};
const facadeWithUnrelatedProperty = fromOctokit(coreWithUnrelatedProperty);
// @ts-expect-error An unrelated property cannot provide the pagination plugin.
facadeWithUnrelatedProperty.graphql.paginate('{ viewer { login } }');
