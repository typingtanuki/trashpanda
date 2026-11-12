# SOAP API checks

SOAP scanning uses WSDL 1.1 documents and SOAP 1.1 or SOAP 1.2 HTTP bindings. WSDL parsing limits, import rules, and unsupported versions are documented in [WSDL definition parsing](wsdl.md).

Request generation uses WSDL message-part/global-element names and simple scalar sample values; it does not synthesize nested XSD complex-type content. Operations requiring structured input can return a SOAP Fault and need a caller-provided operation-specific payload before they can be meaningfully exercised.

Configure `protocol: "soap"`, a WSDL source in `wsdl`, the configured target base URL in `api`, and an explicit non-empty list of selected `soapOperations`. Each selector uses the exact `service.port.operation` name shown by the WSDL. TrashPanda executes only selected operations, with at most 20 selected operations and two requests per operation: one generated SOAP invocation and one malformed-envelope rejection probe. The valid invocation may change target state; select only operations authorized for testing in an isolated environment.

SOAP requests use the WSDL endpoint, binding version, and SOAP action. Endpoints must share the configured API URL's origin; redirects fail closed. Requests have a 10-second timeout, response bodies are read up to 1 MiB, and no DTD or external-entity resolution is performed. The malformed probe is expected to receive HTTP 4xx/5xx or a SOAP Fault; a successful acceptance is reported as a failure. SOAP Faults and non-2xx valid-operation responses are reported.

Example configuration:

```json
{
	"protocol": "soap",
	"wsdl": "./service.wsdl",
	"soapOperations": ["Catalog.CatalogPort.GetItem"],
	"api": "https://api.example.test/",
	"hasAuth": false,
	"user": "",
	"password": "",
	"loginEndpoint": "",
	"loginPayload": "",
	"skip": [],
	"match": [],
	"suites": []
}
```
