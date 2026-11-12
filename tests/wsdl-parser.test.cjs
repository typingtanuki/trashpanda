const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { loadWsdl } = require("../dist/wsdl/wsdl-parser.js");

const typesWsdl = `<?xml version="1.0"?>
<wsdl:definitions xmlns:wsdl="http://schemas.xmlsoap.org/wsdl/"
 xmlns:tns="https://example.test/types" targetNamespace="https://example.test/types">
 <wsdl:message name="GetItemRequest"><wsdl:part name="id" type="xsd:string" xmlns:xsd="http://www.w3.org/2001/XMLSchema"/></wsdl:message>
 <wsdl:message name="GetItemResponse"><wsdl:part name="item" type="xsd:string" xmlns:xsd="http://www.w3.org/2001/XMLSchema"/></wsdl:message>
 <wsdl:portType name="CatalogPortType"><wsdl:operation name="GetItem"><wsdl:input message="tns:GetItemRequest"/><wsdl:output message="tns:GetItemResponse"/></wsdl:operation></wsdl:portType>
</wsdl:definitions>`;

const serviceWsdl = `<?xml version="1.0"?>
<wsdl:definitions xmlns:wsdl="http://schemas.xmlsoap.org/wsdl/"
 xmlns:soap="http://schemas.xmlsoap.org/wsdl/soap/"
 xmlns:svc="https://example.test/service" xmlns:types="https://example.test/types"
 targetNamespace="https://example.test/service">
 <wsdl:import namespace="https://example.test/types" location="types.wsdl"/>
 <wsdl:binding name="CatalogBinding" type="types:CatalogPortType">
  <soap:binding transport="http://schemas.xmlsoap.org/soap/http" style="document"/>
  <wsdl:operation name="GetItem"><soap:operation soapAction="urn:GetItem"/><wsdl:input/><wsdl:output/></wsdl:operation>
 </wsdl:binding>
 <wsdl:service name="CatalogService"><wsdl:port name="CatalogPort" binding="svc:CatalogBinding">
  <soap:address location="https://api.example.test/catalog"/>
 </wsdl:port></wsdl:service>
</wsdl:definitions>`;

test("WSDL 1.1 imports produce deterministic SOAP operation metadata", async () => {
	const directory = await fs.mkdtemp(
		path.join(os.tmpdir(), "trashpanda-wsdl-"),
	);
	try {
		await fs.writeFile(path.join(directory, "service.wsdl"), serviceWsdl);
		await fs.writeFile(path.join(directory, "types.wsdl"), typesWsdl);
		const definition = await loadWsdl(path.join(directory, "service.wsdl"));
		assert.equal(definition.version, "1.1");
		assert.deepEqual(definition.targetNamespaces, [
			"https://example.test/service",
			"https://example.test/types",
		]);
		assert.deepEqual(definition.operations, [
			{
				serviceName: "CatalogService",
				portName: "CatalogPort",
				endpoint: "https://api.example.test/catalog",
				bindingName: "CatalogBinding",
				portTypeName: "CatalogPortType",
				operationName: "GetItem",
				soapVersion: "1.1",
				soapAction: "urn:GetItem",
				style: "document",
				inputMessage: "https://example.test/types#GetItemRequest",
				inputParts: [
					{
						name: "id",
						type: "http://www.w3.org/2001/XMLSchema#string",
					},
				],
				outputMessage: "https://example.test/types#GetItemResponse",
				outputParts: [
					{
						name: "item",
						type: "http://www.w3.org/2001/XMLSchema#string",
					},
				],
			},
		]);
	} finally {
		await fs.rm(directory, { recursive: true, force: true });
	}
});

test("WSDL imports cannot escape the source directory", async () => {
	const directory = await fs.mkdtemp(
		path.join(os.tmpdir(), "trashpanda-wsdl-"),
	);
	const nested = path.join(directory, "nested");
	await fs.mkdir(nested);
	try {
		await fs.writeFile(
			path.join(nested, "service.wsdl"),
			serviceWsdl.replace('location="types.wsdl"', 'location="../types.wsdl"'),
		);
		await assert.rejects(
			loadWsdl(path.join(nested, "service.wsdl")),
			/WSDL imports must remain under the source directory/,
		);
		const outside = path.join(directory, "outside.wsdl");
		const linkedImport = path.join(nested, "types-link.wsdl");
		await fs.writeFile(outside, typesWsdl);
		await fs.symlink(outside, linkedImport);
		await fs.writeFile(
			path.join(nested, "service.wsdl"),
			serviceWsdl.replace(
				'location="types.wsdl"',
				'location="types-link.wsdl"',
			),
		);
		await assert.rejects(
			loadWsdl(path.join(nested, "service.wsdl")),
			/WSDL imports must remain under the source directory/,
		);
	} finally {
		await fs.rm(directory, { recursive: true, force: true });
	}
});

test("WSDL imports reject cross-origin HTTP locations before fetching them", async () => {
	const server = http.createServer((_request, response) => {
		response.writeHead(200, { "content-type": "text/xml" });
		response.end(
			serviceWsdl.replace(
				'location="types.wsdl"',
				'location="http://example.invalid/types.wsdl"',
			),
		);
	});
	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const { port } = server.address();
		await assert.rejects(
			loadWsdl(`http://127.0.0.1:${port}/service.wsdl`),
			/WSDL imports must remain on the source origin/,
		);
	} finally {
		await new Promise((resolve) => server.close(resolve));
	}
});

test("WSDL parser rejects DTDs and unsupported WSDL 2.0", async () => {
	const directory = await fs.mkdtemp(
		path.join(os.tmpdir(), "trashpanda-wsdl-"),
	);
	try {
		const dtdPath = path.join(directory, "dtd.wsdl");
		await fs.writeFile(
			dtdPath,
			`<!DOCTYPE definitions [<!ENTITY x "unsafe">]>${serviceWsdl}`,
		);
		await assert.rejects(loadWsdl(dtdPath), /document types are not supported/);
		const wsdl20Path = path.join(directory, "wsdl20.wsdl");
		await fs.writeFile(
			wsdl20Path,
			'<description xmlns="http://www.w3.org/ns/wsdl" targetNamespace="urn:test"/>',
		);
		await assert.rejects(loadWsdl(wsdl20Path), /WSDL 2.0 is not supported/);
	} finally {
		await fs.rm(directory, { recursive: true, force: true });
	}
});
