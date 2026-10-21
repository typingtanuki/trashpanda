# Tutorial: run your first API check

This walkthrough uses the interactive CLI to test a development API.

## 1. Prepare an API definition

Have an OpenAPI/Swagger document describing the operations and schemas to test. The document can be a local file or a URL accepted by Swagger Parser. Start the corresponding API in a safe development or test environment.

## 2. Build and launch

```sh
pnpm install
pnpm build
pnpm trash
```

Enter a project name, the definition location, and the base URL of the running API when prompted. Project names have spaces removed and are used in configuration and report filenames.

## 3. Choose authentication

For an unauthenticated API, answer no to “Has auth?”. For an authenticated API, provide the username, password, login endpoint, and login payload in the format expected by the service. The password prompt is hidden; leaving it blank reuses a saved password, if available.

## 4. Select operations and suites

Enter optional semicolon-separated endpoint substrings to skip or include. Select the desired test suites. Confirm the displayed start prompt to run the generated checks. Positional arguments passed to `pnpm trash -- ...` also select endpoint paths by substring.

## 5. Review output

The CLI displays API, test, and failure counts. On failing APIs it creates report files named from the project name; detailed REST traffic and errors are also written to the project-specific `-rest` and `-errors` files. These outputs can contain credentials, tokens, request bodies, and response data, so protect and remove them appropriately.

Run against a disposable environment when tests may submit valid requests: valid-data checks can cause real application side effects.
