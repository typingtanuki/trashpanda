import type { TrackingValue } from "../generators/possible-values";

const signatures: Record<string, RegExp> = {
	"SQL Injection":
		/SQLSTATE\[|SQL syntax|database query failed|syntax error at or near|ORA-\d{5}|SQL Server.*error/i,
	"NoSQL Injection":
		/MongoServerError|MongoError|BSONTypeError|unknown operator/i,
	"Command Injection":
		/sh: .*not found|command not found|syntax error near unexpected token|\/bin\/(?:ba)?sh:/i,
	"Script Injection":
		/template(?: compilation| syntax)? error|undefined variable|unexpected token.*template|expression evaluation error/i,
	"Template Injection":
		/template(?: compilation| syntax)? error|undefined variable|expression evaluation error/i,
};

export function inspectInjectionObservation(
	body: TrackingValue<unknown>,
	responseText: string,
	enabled: boolean,
): string | undefined {
	if (!enabled) return undefined;
	const reason = body.reasonOfInterest;
	if (!reason) return undefined;

	const signature = signatures[reason];
	if (signature?.test(responseText)) {
		return `${reason} probe response contains a recognizable backend error signature. This is an informational heuristic, not proof that the payload executed or that the endpoint is exploitable.`;
	}
	return undefined;
}
