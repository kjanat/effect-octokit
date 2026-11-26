import { Octokit } from '@octokit/core';
import { fromOctokit } from '../../src/index.ts';
import { bindGraphql } from '../../src/octokit/graphql/index.ts';

const core = new Octokit();
const graphql = bindGraphql(core);
graphql<{ viewer: { login: string } }>('{ viewer { login } }');
// @ts-expect-error Core does not install the pagination plugin.
graphql.paginate('{ viewer { login } }');
const facade = fromOctokit(core);
facade.graphql<{ viewer: { login: string } }>('{ viewer { login } }');
// @ts-expect-error Core does not install the pagination plugin.
facade.graphql.paginate('{ viewer { login } }');
