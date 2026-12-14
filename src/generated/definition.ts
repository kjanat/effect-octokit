export interface Definition {
	readonly $ref?: string;
	readonly type?: string;
	readonly format?: string;
	readonly nullable?: boolean;
	readonly enum?: readonly (string | number | boolean | null)[];
	readonly properties?: Record<string, Definition>;
	readonly required?: readonly string[];
	readonly additionalProperties?: boolean | Definition;
	readonly items?: Definition;
	readonly oneOf?: Definition[];
	readonly anyOf?: Definition[];
	readonly allOf?: Definition[];
}
