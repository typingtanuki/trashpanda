import fs from "node:fs";
import path from "node:path";

import {
	checkbox,
	confirm,
	input,
	password as inputPassword,
} from "@inquirer/prompts";

import { FileReporter } from "./file-reporter";
import { safeStringify } from "./safe-stringify";
import { z } from "zod";

export enum TestSuites {
	statuses = "statuses",
	large_payloads = "large_payloads",
	xlarge_payloads = "xlarge_payloads",
	performance = "performance",
	side_injection = "side_injection",
	advanced_strings = "advanced_strings",
	malformed_requests = "malformed_requests",
}

const configurationSchema = z.object({
	swagger: z.string().min(1),
	api: z
		.string()
		.url()
		.refine(
			(value) => ["http:", "https:"].includes(new URL(value).protocol),
			"must use HTTP or HTTPS",
		),
	user: z.string(),
	password: z.string(),
	hasAuth: z.boolean(),
	loginEndpoint: z.string(),
	loginPayload: z.string(),
	skip: z.array(z.string()),
	match: z.array(z.string()),
	suites: z.array(z.nativeEnum(TestSuites)),
});

export function parseConfiguration(value: unknown): TrashPandaConfiguration {
	return configurationSchema.parse(value);
}

export function configurationForSaving(
	configuration: TrashPandaConfiguration,
): TrashPandaConfiguration {
	return { ...configuration, password: "" };
}

export interface TrashPandaConfiguration {
	swagger: string;
	api: string;
	user: string;
	password: string;
	hasAuth: boolean;
	loginEndpoint: string;
	loginPayload: string;
	skip: string[];
	match: string[];
	suites: TestSuites[];
}

export async function interactiveConfiguration(): Promise<{
	config: TrashPandaConfiguration;
	projectName: string;
}> {
	let defaults: TrashPandaConfiguration = {
		swagger: "",
		api: "",
		user: "",
		password: "",
		hasAuth: true,
		loginEndpoint: "",
		loginPayload: "",
		skip: [],
		match: [],
		suites: [],
	};

	let projectName: string = "";
	while (projectName.length === 0) {
		projectName = (
			await input({
				message: "Project name",
			})
		)
			.replaceAll(" ", "")
			.trim();
	}

	if (!/^[\w-]+$/.test(projectName)) {
		throw new Error(
			"Project name may contain only letters, numbers, underscores, and hyphens",
		);
	}

	const configFile = path.join(".", `trashpanda-${projectName}.json`);

	if (fs.existsSync(configFile)) {
		const load = await confirm({
			message: "Load existing configuration ?",
			default: true,
		});

		if (load) {
			defaults = parseConfiguration(
				JSON.parse(fs.readFileSync(configFile, "utf-8")),
			);
			defaults.suites = defaults.suites || [];
			defaults.skip = defaults.skip || [];
		}
	}

	const swagger = await input({
		message: "URL or path to the swagger definition:",
		default: blankToUndefined(defaults.swagger),
	});
	const api = await input({
		message: "URL to the running API:",
		default: blankToUndefined(defaults.api),
	});

	const hasAuth = await confirm({
		message: "Has auth ?",
		default: defaults.hasAuth,
	});

	let loginEndpoint = defaults.loginEndpoint;
	let loginPayload = defaults.loginPayload;
	let user = defaults.user;
	let password = defaults.password;
	if (hasAuth) {
		user = await input({
			message: "User name:",
			default: blankToUndefined(defaults.user),
		});
		password = await inputPassword({
			message: "Password: (blank for reuse)",
		});

		loginEndpoint = await input({
			message: "Login endpoint:",
			default: blankToUndefined(defaults.loginEndpoint),
		});
		loginPayload = await input({
			message: "Login payload:",
			default: blankToUndefined(defaults.loginPayload),
		});
	}

	const skip = await input({
		message: "APIs to skip (; as delimiter):",
		default: blankToUndefined((defaults.skip ?? []).join(";")),
	});

	const match = await input({
		message: "APIs to match (; as delimiter):",
		default: blankToUndefined((defaults.match ?? []).join(";")),
	});

	const suites = await checkbox({
		message: "Select tests suites",
		choices: [
			{
				name: "API statuses",
				value: TestSuites.statuses,
				checked: defaults.suites.includes(TestSuites.statuses),
			},
			{
				name: "Performance",
				value: TestSuites.performance,
				checked: defaults.suites.includes(TestSuites.performance),
			},
			{
				name: "Side Injection",
				value: TestSuites.side_injection,
				checked: defaults.suites.includes(TestSuites.side_injection),
			},
			{
				name: "Advanced String Tests",
				value: TestSuites.advanced_strings,
				checked: defaults.suites.includes(TestSuites.advanced_strings),
			},
			{
				name: "Large payloads",
				value: TestSuites.large_payloads,
				checked: defaults.suites.includes(TestSuites.large_payloads),
			},
			{
				name: "XLarge payloads",
				value: TestSuites.xlarge_payloads,
				checked: defaults.suites.includes(TestSuites.xlarge_payloads),
			},
			{
				name: "Malformed Requests",
				value: TestSuites.malformed_requests,
				checked: defaults.suites.includes(TestSuites.malformed_requests),
			},
		],
	});

	const save = await confirm({
		message: "Save configuration ?",
		default: false,
	});

	const response: TrashPandaConfiguration = {
		swagger,
		api,
		user,
		password: blankToUndefined(password) ?? defaults.password,
		hasAuth,
		loginEndpoint,
		loginPayload,
		skip: skip.split(";"),
		match: match.split(";"),
		suites: suites,
	};

	if (save) {
		fs.writeFileSync(
			configFile,
			safeStringify(configurationForSaving(response), null, 4),
		);
	}

	FileReporter.restReporter = new FileReporter(`${projectName}-rest`);
	FileReporter.errorReporter = new FileReporter(`${projectName}-errors`);

	return {
		projectName,
		config: response,
	};
}

function blankToUndefined(value: string): string | undefined {
	if (value === "") {
		return undefined;
	}
	return value;
}
