const assert = require("node:assert/strict");
const test = require("node:test");
const http = require("node:http");
const fs = require("node:fs/promises");
const os = require("node:os");
const { parseConfiguration } = require("../dist/utils/configurator.js");
const path = require("node:path");
const { SoapManager } = require("../dist/soap/soap-manager.js");

const wsdl = `<?xml version="1.0"?>
<wsdl:definitions xmlns:wsdl="http://schemas.xmlsoap.org/wsdl/"
 xmlns:soap="http://schemas.xmlsoap.org/wsdl/soap/"
 xmlns:tns="https://example.test/catalog" targetNamespace="https://example.test/catalog">
 <wsdl:message name="GetItemRequest"><wsdl:part name="parameters" element="tns:GetItemRequest"/></wsdl:message>
 <wsdl:message name="GetItemResponse"><wsdl:part name="item" type="xsd:string" xmlns:xsd="http://www.w3.org/2001/XMLSchema"/></wsdl:message>
 <wsdl:portType name="CatalogPortType"><wsdl:operation name="GetItem"><wsdl:input message="tns:GetItemRequest"/><wsdl:output message="tns:GetItemResponse"/></wsdl:operation></wsdl:portType>
 <wsdl:binding name="CatalogBinding" type="tns:CatalogPortType"><soap:binding style="document" transport="http://schemas.xmlsoap.org/soap/http"/><wsdl:operation name="GetItem"><soap:operation soapAction="urn:GetItem"/></wsdl:operation></wsdl:binding>
 <wsdl:service name="Catalog"><wsdl:port name="CatalogPort" binding="tns:CatalogBinding"><soap:address location="ENDPOINT"/></wsdl:port></wsdl:service>
</wsdl:definitions>`;

test("SOAP configuration requires explicit operation consent", () => {
	const configuration = {
		protocol: "soap",
		wsdl: "./service.wsdl",
		api: "https://api.example.test/",
		hasAuth: false,
		user: "",
		password: "",
		loginEndpoint: "",
		loginPayload: "",
		skip: [],
		match: [],
		suites: [],
	};
	assert.throws(
		() => parseConfiguration(configuration),
		/Select SOAP operations explicitly/,
	);
	assert.equal(
		parseConfiguration({
			...configuration,
			soapOperations: ["Catalog.CatalogPort.GetItem"],
		}).soapOperations.length,
		1,
	);
});

test("selected SOAP operation sends bounded valid and malformed API probes", async () => {
	const requests = [];
	const server = http.createServer(async (request, response) => {
		const chunks = [];
		for await (const chunk of request) chunks.push(chunk);
		requests.push({
			headers: request.headers,
			body: Buffer.concat(chunks).toString("utf8"),
		});
		if (requests.at(-1).body.includes("</soap:Envelope>")) {
			response.writeHead(200, { "content-type": "text/xml" });
			response.end("x".repeat(1024 * 1024 + 256));
		} else {
			response.writeHead(400, { "content-type": "text/xml" });
			response.end("<soap:Fault/>");
		}
	});
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	const endpoint = `http://127.0.0.1:${server.address().port}/soap`;
	const directory = await fs.mkdtemp(
		path.join(os.tmpdir(), "trashpanda-soap-"),
	);
	const wsdlPath = path.join(directory, "service.wsdl");
	await fs.writeFile(wsdlPath, wsdl.replace("ENDPOINT", endpoint));
	try {
		const manager = new SoapManager({
			protocol: "soap",
			wsdl: wsdlPath,
			soapOperations: ["Catalog.CatalogPort.GetItem"],
			api: endpoint,
			hasAuth: false,
			user: "",
			password: "",
			loginEndpoint: "",
			loginPayload: "",
			skip: [],
			match: [],
			suites: [],
		});
		const apiInfo = await manager.scanApis([]);
		assert.equal(apiInfo.apis.length, 1);
		const tests = Object.values(manager.prepare(apiInfo)).flatMap((group) =>
			Object.values(group).flat(),
		);
		assert.equal(tests.length, 2);
		const valid = await tests[0].executor("");
		assert.equal(valid.cause, null);
		assert.equal(requests[0].headers.soapaction, '"urn:GetItem"');
		assert.match(requests[0].body, /<part0:GetItemRequest/);
		assert.equal(valid.responseText.length, 1024 * 1024);
		const malformed = await tests[1].executor("");
		assert.equal(malformed.cause, null);
		assert.equal(requests.length, 2);
		assert.equal(requests[1].body, "<soap:Envelope><soap:Body><");
	} finally {
		await new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
		await fs.rm(directory, { recursive: true, force: true });
	}
});
