import { graphql as upstreamGraphql, withCustomRequest as upstreamWithCustomRequest } from '@octokit/graphql';
import { request as upstreamRequest } from '@octokit/request';
import type { RequestInterface } from '@octokit/types';
import { type Request, rawRequest, wrapRequest } from './client/index.js';
import { type Graphql, wrapGraphql } from './graphql/index.js';

export { endpoint } from '@octokit/endpoint';
export { GraphqlResponseError } from '@octokit/graphql';

/** The standalone Octokit request function, deferred into an Effect. */
export const request: Request = wrapRequest(upstreamRequest);

/** The standalone Octokit GraphQL function, deferred into an Effect. */
export const graphql: Graphql = wrapGraphql(upstreamGraphql);

/** Construct a GraphQL adapter using a raw or Effect-adapted request function. */
export const withCustomRequest = (customRequest: RequestInterface | Request): Graphql =>
	wrapGraphql(
		upstreamWithCustomRequest(rawRequest in customRequest ? customRequest[rawRequest] : customRequest),
	);
