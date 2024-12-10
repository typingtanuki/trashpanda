import {
  checkbox,
  confirm,
  input,
  password as inputPassword,
} from '@inquirer/prompts';
import path from 'node:path';
import fs from 'node:fs';
import { FileReporter } from './file-reporter';

export enum TestCategories {
  statuses = 'statuses',
  large_payloads = 'large_payloads',
  xlarge_payloads = 'xlarge_payloads',
}

export interface TrashPandaConfiguration {
  swagger: string;
  api: string;
  user: string;
  password: string;
  hasAuth: boolean;
  loginEndpoint: string;
  loginPayload: string;
  token: string;
  skip: string[];
  extra: TestCategories[];
}

export async function interactiveConfiguration(): Promise<{
  config: TrashPandaConfiguration;
  projectName: string;
}> {
  let defaults: TrashPandaConfiguration = {
    swagger: '',
    api: '',
    user: '',
    password: '',
    token: '',
    hasAuth: true,
    loginEndpoint: '',
    loginPayload: '',
    skip: [],
    extra: [],
  };

  let projectName: string = '';
  while (projectName.length === 0) {
    projectName = (
      await input({
        message: 'Project name',
      })
    )
      .replaceAll(' ', '')
      .trim();
  }

  let configFile = path.join('.', `trashpanda-${projectName}.json`);

  if (fs.existsSync(configFile)) {
    const load = await confirm({
      message: 'Load existing configuration ?',
      default: true,
    });

    if (load) {
      defaults = JSON.parse(
        fs.readFileSync(configFile, 'utf-8'),
      ) as TrashPandaConfiguration;
      defaults.extra = defaults.extra || [];
      defaults.skip = defaults.skip || [];
    }
  }

  const swagger = await input({
    message: 'URL or path to the swagger definition:',
    default: blankToUndefined(defaults.swagger),
  });
  const api = await input({
    message: 'URL to the running API:',
    default: blankToUndefined(defaults.api),
  });

  const hasAuth = await confirm({
    message: 'Has auth ?',
    default: defaults.hasAuth,
  });

  let loginEndpoint = defaults.loginEndpoint;
  let loginPayload = defaults.loginPayload;
  let user = defaults.user;
  let password = defaults.password;
  if (hasAuth) {
    user = await input({
      message: 'User name:',
      default: blankToUndefined(defaults.user),
    });
    password = await inputPassword({
      message: 'Password: (blank for reuse)',
    });

    loginEndpoint = await input({
      message: 'Login endpoint:',
      default: blankToUndefined(defaults.loginEndpoint),
    });
    loginPayload = await input({
      message: 'Login payload:',
      default: blankToUndefined(defaults.loginPayload),
    });
  }

  const skip = await input({
    message: 'APIs to skip (; as delimiter):',
    default: blankToUndefined((defaults.skip ?? []).join(';')),
  });

  const extra = await checkbox({
    message: 'Select a package manager',
    choices: [
      {
        name: 'API statuses',
        value: TestCategories.statuses,
        checked: defaults.extra.includes(TestCategories.statuses),
      },
      {
        name: 'Large payloads',
        value: TestCategories.large_payloads,
        checked: defaults.extra.includes(TestCategories.large_payloads),
      },
      {
        name: 'XLarge payloads',
        value: TestCategories.xlarge_payloads,
        checked: defaults.extra.includes(TestCategories.xlarge_payloads),
      },
    ],
  });

  const save = await confirm({
    message: 'Save configuration ?',
    default: false,
  });

  const response: TrashPandaConfiguration = {
    swagger,
    api,
    user,
    password: blankToUndefined(password) ?? defaults.password,
    token: defaults.token,
    hasAuth,
    loginEndpoint,
    loginPayload,
    skip: skip.split(';'),
    extra,
  };

  if (save) {
    fs.writeFileSync(configFile, JSON.stringify(response, null, 4));
  }

  FileReporter.init(projectName);

  return {
    projectName,
    config: response,
  };
}

function blankToUndefined(value: string): string | undefined {
  if (value === '') {
    return undefined;
  }
  return value;
}
