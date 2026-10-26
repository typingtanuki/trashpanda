import type { ReferenceDescription } from "./reference-description";

export enum TypeType {
	Array = "array",
	Boolean = "boolean",
	Object = "object",
	Number = "number",
	String = "string",
	Integer = "integer",
	Unknown = "unknown",
}

export enum TypeFormat {
	Base64 = "base64",
	DateTime = "date-time",
	Password = "password",
	Email = "email",
	Url = "url",
	Uuid = "uuid",
}

export interface TypeDescription {
	type?: TypeType;
	format?: TypeFormat | string;
	pattern?: string;
	nullable?: boolean;
	allOf?: Array<TypeDescription | ReferenceDescription>;
	anyOf?: Array<TypeDescription | ReferenceDescription>;
	oneOf?: Array<TypeDescription | ReferenceDescription>;
	items?: TypeDescription | ReferenceDescription;

	enum?: unknown[];

	minimum?: number;
	minLength?: number;
	minItems?: number;

	maximum?: number;
	maxLength?: number;
	maxItems?: number;

	additionalProperties?: boolean | TypeDescription | ReferenceDescription;
	propertyNames?: TypeDescription | ReferenceDescription;
	properties?: Record<string, TypeDescription | ReferenceDescription>;

	content?: Record<string, TypeDescription | ReferenceDescription>;
}

export interface MediaTypeDescription {
	content?: Record<string, TypeDescription | ReferenceDescription | undefined>;
}
