import { confirm } from '@inquirer/prompts';
import { ApiManager } from './api-manager';

import { BarType, CliManager } from './utils/cli-manager';
import { Reporter } from './report/reporter';
import { interactiveConfiguration } from './utils/configurator';
import { getToken } from './utils/rest-token';
import { runTestsForApi } from './utils/test-runner';

const logo: string = `
    _      _
   | \\    / |
   |^ \\__/ ^|
  / ###  ### \\    .-. .-. .-. .-. . . .-. .-. . . .-. .-. 
 /## o ## o ##\\    |  |(  |-| \`-. |-| |-' |-| |\\| |  )|-| 
/ ############ \\   '  ' ' \` ' \`-' ' \` '   \` ' ' \` \`-' \` ' 
 \\__        __/
    \\__/\\__/
       ##

`;

async function trash(args: string[]): Promise<void> {
  console.log(logo);

  const { config, projectName } = await interactiveConfiguration();

  const apiManager = new ApiManager(config);
  const apis = await apiManager.scanApis(args);

  const start = await confirm({
    message: 'Start ?',
    default: true,
  });
  if (!start) {
    return;
  }

  let tokenCreationTime = 0;

  let allTestsCount = 0;
  let allFailuresCount = 0;

  const apiBar = CliManager.makeBar(apis.apis.length, 'APIs', BarType.COUNT);
  const bar = CliManager.makeBar(0, 'Tests', BarType.COUNT);
  const failBar = CliManager.makeBar(0, 'Failures', BarType.COUNT);

  try {
    for (const api of apis.apis) {
      apiBar?.increment();
      bar?.ping();
      failBar?.ping();

      if (config.hasAuth && Date.now() - tokenCreationTime > 10 * 60 * 1000) {
        config.token = await getToken(config);
        tokenCreationTime = Date.now();
      }

      const tests = apiManager.prepare({
        ...apis,
        apis: [api],
      });

      const allTests = Object.values(tests).flatMap((t) =>
        Object.values(t).flat(),
      );
      allTestsCount += allTests.length;
      bar?.setTotal(allTestsCount);
      failBar?.setTotal(allTestsCount);

      const apiNames: string[] = Object.keys(tests);
      apiNames.sort();

      let hasFailure = false;
      for (const apiName of apiNames) {
        const methods: string[] = Object.keys(tests[apiName]);
        methods.sort();

        const testsFailures = await runTestsForApi(
          bar,
          failBar,
          tests,
          methods,
          apiName,
        );
        allFailuresCount += testsFailures;
        hasFailure = hasFailure || testsFailures > 0;
      }

      if (hasFailure) {
        const reporter = new Reporter(projectName, tests);
        await reporter.makeReport();
      }
    }
  } finally {
    bar?.stop();
    failBar?.stop();
    apiBar?.stop();
  }

  CliManager.log(`APIs: ${apis.apis.length}`);
  CliManager.log(`Tests: ${allTestsCount}`);
  CliManager.log(`Failures: ${allFailuresCount}`);
  process.exit(0);
}

const args = process.argv.slice(2);

trash(args).catch((error) => CliManager.error(error));
