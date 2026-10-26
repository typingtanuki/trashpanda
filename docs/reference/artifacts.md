# Artifacts

REST and error logs are written as `trashpanda-<project>-rest.txt` and `trashpanda-<project>-errors.txt` in the current directory. Failures produce AsciiDoc reports named `trashpanda-<project>-<path>-<counter>.adoc`; the Excel generator exists in code but is not enabled by the report writer. Artifact contents can contain sensitive request and response data.
