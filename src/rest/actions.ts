import { components, operations, routes } from '../generated/rest/actions.ts';
import { makeOperation } from './operation.ts';

export { routes };
export const operation = makeOperation(routes, operations, components);
