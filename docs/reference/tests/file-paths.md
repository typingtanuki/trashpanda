# File-path traversal checks

The opt-in `rest_file_path` suite adds six bounded traversal strings only to schema fields or parameters whose names contain `file`, `path`, `directory`, `folder`, or `document`. It runs these probes only for GET, HEAD, and OPTIONS operations; it does not send them to state-changing methods. A response containing a recognizable Unix passwd entry, Windows INI section, private-key header, or AWS access-key identifier is flagged for manual review. These signatures are indicators, not proof that the endpoint exposed a file.

This suite does not enumerate common filesystem paths or directories. Upload validation checks are unsupported: TrashPanda currently accepts only `application/json` request bodies, not multipart uploads. API schemas must expose a relevant file/path input for traversal probes to apply.
