import { Bar, CliManager } from './cli-manager';
import ansiColors from 'ansi-colors';
import { ApiResponseDetails, Test, TestsForApi } from './types';

export async function runTestsForApi(
  bar: Bar | null,
  failBar: Bar | null,
  tests: TestsForApi,
  methods: string[],
  api: string,
): Promise<number> {
  let totalFailedTests = 0;
  for (const method of methods) {
    let success = true;
    let totalTests = 0;
    let failedTests = 0;

    for (const test of tests[api][method]) {
      bar?.ping();
      failBar?.ping();

      bar?.increment();
      totalTests++;

      const response: ApiResponseDetails = await test.executor();
      if (response.cause) {
        handleTestError(failBar, test, response);
        success = false;
        failedTests++;
        totalFailedTests++;
      }
    }
    CliManager.log(
      `${success ? ansiColors.green.bold('✓') : ansiColors.red.bold('☓')} ${ansiColors.yellow.bold(method.toUpperCase().padEnd('DELETE'.length, ' '))} ${api} ${failedTests}/${totalTests}`,
    );
  }
  return totalFailedTests;
}

function handleTestError(
  failBar: Bar | null,
  test: Test,
  response: ApiResponseDetails,
): void {
  const authType =
    test.api.securityHeaders.length > 0 ? 'Secured' : 'Unsecured';
  const expected = test.expectSuccess ? 'Access' : 'Reject';

  const testName = `${test.api.method.toUpperCase()} ${test.api.path} (${authType}) ${test.name}=${expected}`;

  test.errors.push({
    testName,
    test,
    response,
  });

  failBar?.increment();
}
