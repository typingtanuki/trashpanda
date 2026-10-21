import { confirm } from '@inquirer/prompts';

import { ApiManager } from './api-manager';
import { Reporter } from './report/reporter';
import { BarType, CliManager } from './utils/cli-manager';
import { interactiveConfiguration } from './utils/configurator';
import { shuffle } from './utils/list';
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
  const testBar = CliManager.makeBar(0, 'Tests', BarType.COUNT);
  const failBar = CliManager.makeBar(0, 'Failures', BarType.COUNT);

  try {
    const apiList = [...apis.apis];
    shuffle(apiList);
    for (const api of apiList) {
      apiBar?.increment();
      testBar?.ping();
      failBar?.ping();

      if (config.hasAuth && Date.now() - tokenCreationTime > 60 * 1000) {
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
      testBar?.setTotal(allTestsCount);
      failBar?.setTotal(allTestsCount);

      let apiNames: string[] = Object.keys(tests);
      apiNames.sort();

      let hasFailure = false;
      for (const apiName of apiNames) {
        const methods: string[] = Object.keys(tests[apiName]);
        methods.sort();

        const testsFailures = await runTestsForApi(
          apiBar,
          testBar,
          failBar,
          tests,
          methods,
          apiName,
          config,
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
    testBar?.stop();
    failBar?.stop();
    apiBar?.stop();
  }

  CliManager.log(`APIs: ${apis.apis.length}`);
  CliManager.log(`Tests: ${allTestsCount}`);
  CliManager.log(`Failures: ${allFailuresCount}`);
  process.exitCode = allFailuresCount > 0 ? 1 : 0;
}

const args = process.argv.slice(2);

trash(args).catch((error) => {
  CliManager.error(error);
  process.exitCode = 1;
});
