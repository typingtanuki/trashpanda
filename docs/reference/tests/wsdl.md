# WSDL definition parsing

The WSDL loader supports WSDL 1.1 and extracts SOAP 1.1/1.2 service ports, endpoint addresses, binding and operation names, SOAP actions/styles, and input/output message-part references. WSDL 2.0 is rejected explicitly. The loader supplies deterministic operation metadata to SOAP request generation; it does not itself issue requests.

Import handling is bounded and restricted: local imports must resolve under the root WSDL directory (including after symlink resolution); remote imports must remain on the root URL's HTTP(S) origin; redirects and other URI schemes are rejected. DTDs are not accepted. Each document is limited to 5 MiB, the import graph to 16 documents, XML nesting to 64 levels, and the XML tree to 100,000 elements.
