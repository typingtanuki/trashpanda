import { isIP } from "node:net";
import * as tls from "node:tls";

const TLS_TIMEOUT_MS = 5000;

export interface TlsPostureResult {
	endpoint: string;
	supported: boolean;
	hostname: string;
	port: number;
	servername?: string;
	protocol?: string;
	cipher?: string;
	certificate?: {
		subject: string;
		issuer: string;
		validFrom?: string;
		validTo?: string;
		fingerprint256?: string;
	};
	chainTrusted?: boolean;
	hostnameValid?: boolean;
	authorizationError?: string;
	issues: string[];
}

function subjectName(subject: tls.PeerCertificate["subject"]): string {
	if (!subject) return "unavailable";
	return Object.entries(subject)
		.map(
			([key, value]) =>
				`${key}=${Array.isArray(value) ? value.join(",") : value}`,
		)
		.join(", ");
}

function makeResult(endpoint: string, supported: boolean): TlsPostureResult {
	const url = new URL(endpoint);
	return {
		endpoint: url.origin,
		supported,
		hostname: url.hostname,
		port: Number(url.port || (url.protocol === "https:" ? 443 : 80)),
		issues: [],
	};
}

export async function inspectTls(endpoint: string): Promise<TlsPostureResult> {
	const url = new URL(endpoint);
	if (url.protocol !== "https:") {
		const result = makeResult(endpoint, false);
		result.issues.push("TLS inspection requires an HTTPS endpoint");
		return result;
	}
	const result = makeResult(endpoint, true);
	const hostname = url.hostname;
	const servername = isIP(hostname) ? undefined : hostname;
	if (servername) result.servername = servername;

	try {
		await new Promise<void>((resolve, reject) => {
			let settled = false;
			const socket = tls.connect({
				host: hostname,
				port: result.port,
				servername,
				rejectUnauthorized: false,
			});
			const timer = setTimeout(
				() => socket.destroy(new Error("TLS handshake timed out")),
				TLS_TIMEOUT_MS,
			);
			const fail = (error: Error) => {
				if (settled) return;
				settled = true;
				clearTimeout(timer);
				socket.destroy();
				reject(error);
			};
			socket.on("error", fail);
			socket.once("secureConnect", () => {
				if (settled) return;
				settled = true;
				clearTimeout(timer);
				const peer = socket.getPeerCertificate(true);
				result.protocol = socket.getProtocol() ?? undefined;
				result.cipher =
					socket.getCipher()?.standardName ?? socket.getCipher()?.name;
				if (peer && Object.keys(peer).length > 0) {
					result.certificate = {
						subject: subjectName(peer.subject),
						issuer: subjectName(peer.issuer),
						validFrom: peer.valid_from,
						validTo: peer.valid_to,
						fingerprint256: peer.fingerprint256,
					};
					const identityError = tls.checkServerIdentity(hostname, peer);
					result.hostnameValid = !identityError;
					if (identityError) {
						result.issues.push(
							`Certificate hostname mismatch: ${identityError.message}`,
						);
					}
					const now = Date.now();
					if (peer.valid_from && Date.parse(peer.valid_from) > now) {
						result.issues.push("Certificate is not yet valid");
					}
					if (peer.valid_to && Date.parse(peer.valid_to) < now) {
						result.issues.push("Certificate has expired");
					}
				} else {
					result.issues.push("TLS peer did not provide a certificate");
				}
				result.chainTrusted = socket.authorized;
				if (!socket.authorized) {
					result.authorizationError = String(
						socket.authorizationError ??
							"certificate chain verification failed",
					);
					result.issues.push(
						`Certificate chain is not trusted: ${result.authorizationError}`,
					);
				}
				if (result.protocol === "TLSv1" || result.protocol === "TLSv1.1") {
					result.issues.push(`Negotiated obsolete protocol ${result.protocol}`);
				}
				if (
					result.cipher &&
					/NULL|EXPORT|RC4|3DES|DES-CBC/i.test(result.cipher)
				) {
					result.issues.push(`Negotiated weak cipher ${result.cipher}`);
				}
				socket.end();
				resolve();
			});
		});
	} catch (error) {
		result.issues.push(
			`TLS connection failed: ${error instanceof Error ? error.message : String(error)}`,
		);
	}
	return result;
}
