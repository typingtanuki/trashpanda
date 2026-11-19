# Artifacts

REST and error logs are written as `trashpanda-<project>-<run-id>-rest.txt` and `trashpanda-<project>-<run-id>-errors.txt` in the current directory. Failures produce AsciiDoc reports named `trashpanda-<project>-<run-id>-<path>-<counter>.adoc`; each invocation gets a unique run ID so artifacts from earlier runs remain distinguishable. The Excel generator exists in code but is not enabled by the report writer. Artifact contents can contain sensitive request and response data.
