import { randomUUID } from "node:crypto";
import { confirm } from "@inquirer/prompts";
import fs from "node:fs";
import path from "node:path";

import { ApiManager } from "./api-manager";
import { GraphQLManager } from "./graphql/graphql-manager";
import { SoapManager } from "./soap/soap-manager";
import { PostmanManager } from "./postman/postman-manager";
import { Reporter } from "./report/reporter";
import { BarType, CliManager } from "./utils/cli-manager";
import {
	interactiveConfiguration,
	parseConfiguration,
	promptRestAuthorizationUsers,
	promptRestRoleScopeCredentials,
	TestSuites,
	type TrashPandaConfiguration,
} from "./utils/configurator";
import { FileReporter } from "./utils/file-reporter";
import { shuffle } from "./utils/list";
import { runTestsForApi } from "./utils/test-runner";
import { inspectTls } from "./security/tls-check";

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

	const cliArgs = args.filter((arg) => arg !== "--");
	const configIndex = cliArgs.indexOf("--config");
	let config: TrashPandaConfiguration;
	let projectName: string;
	let apiArgs = cliArgs;
	if (configIndex >= 0) {
		const configFile = cliArgs[configIndex + 1];
		if (!configFile) throw new Error("--config requires a JSON file path");
		const configPath = path.resolve(configFile);
		config = await promptRestRoleScopeCredentials(
			await promptRestAuthorizationUsers(
				parseConfiguration(JSON.parse(fs.readFileSync(configPath, "utf8"))),
			),
		);
		projectName = path.basename(configPath, path.extname(configPath));
		CliManager.noBars = true;
		apiArgs = cliArgs.filter(
			(_, index) => index !== configIndex && index !== configIndex + 1,
		);
	} else {
		({ config, projectName } = await interactiveConfiguration());
	}

	projectName = `${projectName}-${randomUUID()}`;
	FileReporter.restReporter = new FileReporter(`${projectName}-rest`);
	FileReporter.errorReporter = new FileReporter(`${projectName}-errors`);

	const apiManager =
		config.protocol === "graphql"
			? new GraphQLManager(config)
			: config.protocol === "soap"
				? new SoapManager(config)
				: config.protocol === "postman"
					? new PostmanManager(config)
					: new ApiManager(config);
	const apis = await apiManager.scanApis(apiArgs);

	if (
		configIndex < 0 &&
		!(await confirm({ message: "Start ?", default: true }))
	) {
		return;
	}
	if (config.suites.includes(TestSuites.tls_checks)) {
		const tlsResult = await inspectTls(config.api);
		FileReporter.errorReporter.append(
			`TLS posture evidence:\n${JSON.stringify(tlsResult, null, 2)}\n\n`,
		);
		if (tlsResult.protocol) {
			CliManager.log(
				`TLS ${tlsResult.endpoint}: ${tlsResult.protocol}, ${tlsResult.cipher ?? "cipher unavailable"}, certificate ${tlsResult.chainTrusted ? "trusted" : "not trusted"}`,
			);
		} else {
			CliManager.warn(`TLS ${tlsResult.endpoint}: no negotiated TLS session`);
		}
		for (const issue of tlsResult.issues) {
			CliManager.warn(`TLS observation: ${issue}`);
		}
	}

	let tokenCreationTime = 0;

	let allTestsCount = 0;
	let allFailuresCount = 0;

	const apiBar = CliManager.makeBar(apis.apis.length, "APIs", BarType.COUNT);
	const testBar = CliManager.makeBar(0, "Tests", BarType.COUNT);
	const failBar = CliManager.makeBar(0, "Failures", BarType.COUNT);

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

			const apiNames: string[] = Object.keys(tests);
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
