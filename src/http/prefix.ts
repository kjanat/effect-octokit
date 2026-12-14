// Decorators can drop decoder properties. Associate truncated JSON diagnostics with the response.
export const messages = new WeakMap<object, string>();
