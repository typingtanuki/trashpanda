import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SaxesParser, type SaxesTagNS } from "saxes";

const WSDL11 = "http://schemas.xmlsoap.org/wsdl/";
const WSDL20 = "http://www.w3.org/ns/wsdl";
const SOAP11 = "http://schemas.xmlsoap.org/wsdl/soap/";
const SOAP12 = "http://schemas.xmlsoap.org/wsdl/soap12/";
const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const MAX_IMPORTS = 16;
const MAX_XML_DEPTH = 64;
const MAX_XML_NODES = 100_000;

interface XmlNode {
	local: string;
	uri: string;
	attributes: Record<string, string>;
	namespaces: Record<string, string>;
	children: XmlNode[];
}

interface WsdlDocument {
	root: XmlNode;
	targetNamespace: string;
}

export interface WsdlMessagePart {
	name: string;
	element?: string;
	type?: string;
}

export interface WsdlOperation {
	serviceName: string;
	portName: string;
	endpoint: string;
	bindingName: string;
	portTypeName: string;
	operationName: string;
	soapVersion: "1.1" | "1.2";
	soapAction?: string;
	style: "document" | "rpc";
	inputMessage?: string;
	inputParts: WsdlMessagePart[];
	outputMessage?: string;
	outputParts: WsdlMessagePart[];
}

export interface WsdlDefinition {
	version: "1.1";
	targetNamespaces: string[];
	operations: WsdlOperation[];
}

function parseXml(xml: string, source: string): XmlNode {
	if (Buffer.byteLength(xml, "utf8") > MAX_DOCUMENT_BYTES) {
		throw new Error(
			`WSDL document exceeds ${MAX_DOCUMENT_BYTES} bytes: ${source}`,
		);
	}

	const parser = new SaxesParser({ xmlns: true, fileName: source });
	const stack: XmlNode[] = [];
	let root: XmlNode | undefined;
	let nodeCount = 0;
	parser.on("doctype", () => {
		throw new Error(`WSDL document types are not supported: ${source}`);
	});
	parser.on("opentag", (tag: SaxesTagNS) => {
		nodeCount++;
		if (nodeCount > MAX_XML_NODES) {
			throw new Error(
				`WSDL document contains too many XML elements: ${source}`,
			);
		}
		if (stack.length >= MAX_XML_DEPTH) {
			throw new Error(`WSDL document exceeds the XML depth limit: ${source}`);
		}
		const attributes = Object.fromEntries(
			Object.entries(tag.attributes).map(([name, value]) => [
				name,
				value.value,
			]),
		);
		const node: XmlNode = {
			local: tag.local,
			uri: tag.uri,
			attributes,
			namespaces: {
				...(stack[stack.length - 1]?.namespaces ?? {}),
				...tag.ns,
			},
			children: [],
		};
		if (stack.length > 0) {
			stack[stack.length - 1].children.push(node);
		} else {
			root = node;
		}
		stack.push(node);
	});
	parser.on("closetag", () => {
		stack.pop();
	});
	parser.write(xml).close();
	if (!root) throw new Error(`WSDL document is empty: ${source}`);
	if (root.uri === WSDL20) {
		throw new Error("WSDL 2.0 is not supported; provide a WSDL 1.1 document");
	}
	if (root.uri !== WSDL11 || root.local !== "definitions") {
		throw new Error(`Expected a WSDL 1.1 definitions document: ${source}`);
	}
	return root;
}

function child(node: XmlNode, uri: string, local: string): XmlNode | undefined {
	return node.children.find(
		(entry) => entry.uri === uri && entry.local === local,
	);
}

function children(node: XmlNode, uri: string, local: string): XmlNode[] {
	return node.children.filter(
		(entry) => entry.uri === uri && entry.local === local,
	);
}

function qname(node: XmlNode, value: string | undefined): string | undefined {
	if (!value) return undefined;
	const parts = value.split(":");
	if (parts.length > 2 || parts.some((part) => part.length === 0)) {
		throw new Error(`Invalid QName in WSDL: ${value}`);
	}
	const namespace =
		parts.length === 2 ? node.namespaces[parts[0]] : node.namespaces[""];
	if (parts.length === 2 && !namespace) {
		throw new Error(`Unbound namespace prefix in WSDL QName: ${value}`);
	}
	return `${namespace ?? ""}#${parts[parts.length - 1]}`;
}

function locationKey(source: string): string {
	if (/^https?:\/\//i.test(source)) return new URL(source).href;
	if (/^[a-z][a-z0-9+.-]*:/i.test(source)) {
		throw new Error("WSDL source must be a local path or HTTP(S) URL");
	}
	return path.resolve(source);
}

function insideDirectory(root: string, target: string): boolean {
	const relative = path.relative(root, target);
	return (
		relative === "" ||
		(!relative.startsWith(`..${path.sep}`) &&
			relative !== ".." &&
			!path.isAbsolute(relative))
	);
}

async function readLocalFile(
	source: string,
	rootDirectory: string,
): Promise<string> {
	const absolutePath = await fs.realpath(source);
	if (!insideDirectory(rootDirectory, absolutePath)) {
		throw new Error("WSDL imports must remain under the source directory");
	}
	const stats = await fs.stat(absolutePath);
	if (!stats.isFile()) throw new Error(`WSDL source is not a file: ${source}`);
	if (stats.size > MAX_DOCUMENT_BYTES) {
		throw new Error(
			`WSDL document exceeds ${MAX_DOCUMENT_BYTES} bytes: ${source}`,
		);
	}
	return fs.readFile(absolutePath, "utf8");
}

async function readRemoteFile(source: string): Promise<string> {
	const url = new URL(source);
	if (url.username || url.password) {
		throw new Error("WSDL source URLs must not contain embedded credentials");
	}
	const response = await fetch(url, {
		redirect: "manual",
		signal: AbortSignal.timeout(10_000),
	});
	if (response.status >= 300 && response.status < 400) {
		throw new Error(`WSDL redirects are not followed: ${url.origin}`);
	}
	if (!response.ok || !response.body) {
		throw new Error(`Could not load WSDL (${response.status}): ${url.origin}`);
	}
	const contentLength = Number(response.headers.get("content-length"));
	if (Number.isFinite(contentLength) && contentLength > MAX_DOCUMENT_BYTES) {
		await response.body.cancel();
		throw new Error(
			`WSDL document exceeds ${MAX_DOCUMENT_BYTES} bytes: ${url.origin}`,
		);
	}
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > MAX_DOCUMENT_BYTES) {
			await reader.cancel();
			throw new Error(
				`WSDL document exceeds ${MAX_DOCUMENT_BYTES} bytes: ${url.origin}`,
			);
		}
		chunks.push(value);
	}
	return new TextDecoder().decode(Buffer.concat(chunks));
}

function resolveImport(
	currentSource: string,
	location: string,
	rootSource: string,
): string {
	if (!location || location.includes("\\")) {
		throw new Error("WSDL imports require a non-empty URI location");
	}
	if (rootSource.startsWith("http://") || rootSource.startsWith("https://")) {
		const rootUrl = new URL(rootSource);
		const importUrl = new URL(location, currentSource);
		if (
			!["http:", "https:"].includes(importUrl.protocol) ||
			importUrl.origin !== rootUrl.origin ||
			importUrl.username.length > 0 ||
			importUrl.password.length > 0
		) {
			throw new Error("WSDL imports must remain on the source origin");
		}
		return importUrl.href;
	}
	if (location.startsWith("file:")) {
		const targetPath = path.resolve(fileURLToPath(location));
		const rootDirectory = path.dirname(path.resolve(rootSource));
		if (!insideDirectory(rootDirectory, targetPath)) {
			throw new Error("WSDL imports must remain under the source directory");
		}
		return targetPath;
	}
	if (/^[a-z][a-z0-9+.-]*:/i.test(location)) {
		throw new Error("WSDL imports must use local paths or same-origin HTTP(S)");
	}
	const targetPath = path.resolve(
		path.dirname(path.resolve(currentSource)),
		location,
	);
	const rootDirectory = path.dirname(path.resolve(rootSource));
	if (!insideDirectory(rootDirectory, targetPath)) {
		throw new Error("WSDL imports must remain under the source directory");
	}
	return targetPath;
}

async function loadDocuments(source: string): Promise<WsdlDocument[]> {
	let rootSource = locationKey(source);
	const rootIsRemote =
		rootSource.startsWith("http://") || rootSource.startsWith("https://");
	let rootDirectory = "";
	if (!rootIsRemote) {
		rootSource = await fs.realpath(rootSource);
		rootDirectory = path.dirname(rootSource);
	}
	const pending = [rootSource];
	const expectedNamespaces = new Map<string, string>();
	const loaded = new Map<string, WsdlDocument>();
	while (pending.length > 0) {
		const currentSource = pending.shift();
		if (!currentSource || loaded.has(currentSource)) continue;
		if (loaded.size >= MAX_IMPORTS) {
			throw new Error(`WSDL import graph exceeds ${MAX_IMPORTS} documents`);
		}
		const xml = rootIsRemote
			? await readRemoteFile(currentSource)
			: await readLocalFile(currentSource, rootDirectory);
		const root = parseXml(xml, currentSource);
		const targetNamespace = root.attributes.targetNamespace;
		if (!targetNamespace) {
			throw new Error(
				`WSDL definitions are missing targetNamespace: ${currentSource}`,
			);
		}
		const expectedNamespace = expectedNamespaces.get(currentSource);
		if (expectedNamespace && expectedNamespace !== targetNamespace) {
			throw new Error(
				`WSDL import namespace mismatch for ${currentSource}: expected ${expectedNamespace}`,
			);
		}
		loaded.set(currentSource, { root, targetNamespace });
		for (const imported of children(root, WSDL11, "import")) {
			const location = imported.attributes.location;
			const namespace = imported.attributes.namespace;
			if (!location || !namespace) {
				throw new Error(
					"WSDL imports require namespace and location attributes",
				);
			}
			const target = resolveImport(currentSource, location, rootSource);
			const loadedImport = loaded.get(target);
			if (loadedImport && loadedImport.targetNamespace !== namespace) {
				throw new Error(`WSDL import namespace mismatch for ${target}`);
			}
			const previousNamespace = expectedNamespaces.get(target);
			if (previousNamespace && previousNamespace !== namespace) {
				throw new Error(`Conflicting WSDL import namespaces for ${target}`);
			}
			expectedNamespaces.set(target, namespace);
			if (!loaded.has(target) && !pending.includes(target))
				pending.push(target);
		}
	}
	return [...loaded.values()];
}

function named(document: WsdlDocument, local: string): Map<string, XmlNode> {
	return new Map(
		children(document.root, WSDL11, local)
			.filter((node) => !!node.attributes.name)
			.map((node) => [
				`${document.targetNamespace}#${node.attributes.name}`,
				node,
			]),
	);
}

function messageParts(
	messageRef: string | undefined,
	messages: Map<string, XmlNode>,
): WsdlMessagePart[] {
	if (!messageRef) return [];
	const message = messages.get(messageRef);
	if (!message)
		throw new Error(`WSDL references an unknown message: ${messageRef}`);
	return children(message, WSDL11, "part").map((part) => ({
		name: part.attributes.name ?? "",
		...(part.attributes.element
			? { element: qname(part, part.attributes.element) }
			: {}),
		...(part.attributes.type
			? { type: qname(part, part.attributes.type) }
			: {}),
	}));
}

function operationMessage(
	operation: XmlNode,
	which: "input" | "output",
	messages: Map<string, XmlNode>,
): { message?: string; parts: WsdlMessagePart[] } {
	const messageNode = child(operation, WSDL11, which);
	const reference = qname(
		messageNode ?? operation,
		messageNode?.attributes.message,
	);
	if (!reference) return { parts: [] };
	if (!messages.has(reference)) {
		throw new Error(`WSDL references an unknown message: ${reference}`);
	}
	return { message: reference, parts: messageParts(reference, messages) };
}

export async function loadWsdl(source: string): Promise<WsdlDefinition> {
	const documents = await loadDocuments(source);
	const targetNamespaces = [
		...new Set(documents.map(({ targetNamespace }) => targetNamespace)),
	].sort();
	const messages = new Map<string, XmlNode>();
	const portTypes = new Map<string, XmlNode>();
	const bindings = new Map<string, XmlNode>();
	const services: XmlNode[] = [];

	for (const document of documents) {
		for (const [key, value] of named(document, "message"))
			messages.set(key, value);
		for (const [key, value] of named(document, "portType"))
			portTypes.set(key, value);
		for (const [key, value] of named(document, "binding"))
			bindings.set(key, value);
		services.push(...children(document.root, WSDL11, "service"));
	}

	const operations: WsdlOperation[] = [];
	for (const service of services) {
		for (const port of children(service, WSDL11, "port")) {
			const bindingRef = qname(port, port.attributes.binding);
			if (!bindingRef)
				throw new Error("WSDL service port is missing its binding QName");
			const binding = bindings.get(bindingRef);
			if (!binding)
				throw new Error(`WSDL references an unknown binding: ${bindingRef}`);
			const soapBinding =
				child(binding, SOAP11, "binding") ?? child(binding, SOAP12, "binding");
			if (!soapBinding) continue;
			const soapVersion = soapBinding.uri === SOAP12 ? "1.2" : "1.1";
			const address =
				child(port, SOAP11, "address") ?? child(port, SOAP12, "address");
			if (!address?.attributes.location) {
				throw new Error(
					`SOAP port ${port.attributes.name ?? ""} is missing soap:address`,
				);
			}
			const portTypeRef = qname(binding, binding.attributes.type);
			if (!portTypeRef)
				throw new Error("WSDL binding is missing its portType QName");
			const portType = portTypes.get(portTypeRef);
			if (!portType)
				throw new Error(`WSDL references an unknown portType: ${portTypeRef}`);
			const defaultStyle =
				soapBinding.attributes.style === "rpc" ? "rpc" : "document";
			for (const bindingOperation of children(binding, WSDL11, "operation")) {
				const name = bindingOperation.attributes.name;
				if (!name)
					throw new Error("WSDL binding operation is missing its name");
				const portOperation = children(portType, WSDL11, "operation").find(
					(entry) => entry.attributes.name === name,
				);
				if (!portOperation) {
					throw new Error(
						`WSDL binding operation has no portType operation: ${name}`,
					);
				}
				const soapOperation =
					child(bindingOperation, SOAP11, "operation") ??
					child(bindingOperation, SOAP12, "operation");
				const input = operationMessage(portOperation, "input", messages);
				const output = operationMessage(portOperation, "output", messages);
				operations.push({
					serviceName: service.attributes.name ?? "",
					portName: port.attributes.name ?? "",
					endpoint: address.attributes.location,
					bindingName: binding.attributes.name ?? "",
					portTypeName: portType.attributes.name ?? "",
					operationName: name,
					soapVersion,
					...(soapOperation?.attributes.soapAction
						? { soapAction: soapOperation.attributes.soapAction }
						: {}),
					style:
						soapOperation?.attributes.style === "rpc" ? "rpc" : defaultStyle,
					...(input.message ? { inputMessage: input.message } : {}),
					inputParts: input.parts,
					...(output.message ? { outputMessage: output.message } : {}),
					outputParts: output.parts,
				});
			}
		}
	}
	if (operations.length === 0) {
		throw new Error(
			"WSDL contains no supported SOAP 1.1/1.2 service operations",
		);
	}
	operations.sort((first, second) =>
		[first.serviceName, first.portName, first.operationName, first.soapVersion]
			.join("\0")
			.localeCompare(
				[
					second.serviceName,
					second.portName,
					second.operationName,
					second.soapVersion,
				].join("\0"),
			),
	);
	return { version: "1.1", targetNamespaces, operations };
}
