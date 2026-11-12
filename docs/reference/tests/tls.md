# TLS posture checks

Select the `tls_checks` suite to inspect the configured `api` URL with a direct TLS handshake. The check applies to HTTPS; HTTP URLs are reported as not applicable. It sends SNI for DNS hostnames, does not send an HTTP request, follows no redirects, and has a five-second connection timeout.

The report records the negotiated TLS protocol and cipher, peer certificate subject/issuer, validity dates and SHA-256 fingerprint, hostname match, and system trust-chain result. Expired/not-yet-valid certificates, hostname mismatches, untrusted chains, TLS 1.0/1.1, and commonly weak cipher names are surfaced as observations. The `TLS posture evidence` section is written to the error report.

An untrusted or self-signed certificate is evidence about the configured trust store, not proof that a service is exploitable. Unreachable hosts and failed handshakes are reported explicitly. TLS findings reflect the one negotiated connection; they do not enumerate every protocol/cipher a server may accept or test application-layer TLS behavior.
