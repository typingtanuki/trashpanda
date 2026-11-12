import type { TrackingValue } from "../generators/possible-values";

const FILE_DISCLOSURE_SIGNATURES: Array<[string, RegExp]> = [
	["Unix passwd entry", /(?:^|\n)[^:\n]+:[^:\n]*:[0-9]+:0:/],
	["Windows INI section", /^\s*\[(?:extensions|fonts|mci|files)\]\s*$/im],
	["private key material", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
	["AWS access key identifier", /\bAKIA[0-9A-Z]{16}\b/],
];

export function inspectFilePathObservation(
	body: TrackingValue<unknown>,
	responseText: string,
	enabled: boolean,
): string | undefined {
	if (!enabled || body.reasonOfInterest !== "File path traversal") {
		return undefined;
	}
	const signature = FILE_DISCLOSURE_SIGNATURES.find(([, pattern]) =>
		pattern.test(responseText),
	);
	return signature
		? `File-path probe response contains a ${signature[0]} signature; review manually`
		: undefined;
}
