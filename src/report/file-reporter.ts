import { AsciidocGenerator } from './generator/asciidoc-generator';
import { AbstractGenerator } from './generator/abstract-generator';
import { Api } from '../utils/api';
import { ApiResponseDetails, ErrorInfo, TestsForApi } from '../utils/types';
import { TrackingValue } from '../generators/possible-values';

interface TableSettings {
  showGrid: boolean;
  firstColumnHeader: boolean;
}

export class FileReporter {
  private generators: AbstractGenerator[] = [];

  constructor(private readonly projectName: string) {}

  open(): void {
    for (const generator of this.generators) {
      generator.openFile();
    }
  }

  async close(): Promise<void> {
    for (const generator of this.generators) {
      await generator.closeFile();
    }
  }

  title(title: string): void {
    for (const generator of this.generators) {
      generator.formatSection(title, 1);
    }
  }

  section(section: string, anchor?: string): void {
    for (const generator of this.generators) {
      if (anchor) {
        generator.linkFrom('', anchor);
      }
      generator.formatSection(section, 2);
    }
  }

  subSection(section: string, anchor?: string): void {
    for (const generator of this.generators) {
      if (anchor) {
        generator.linkFrom('', anchor);
      }
      generator.writeLine(section);
    }
  }

  monospace(block: string): void {
    for (const generator of this.generators) {
      generator.writeLine(generator.monospace(block));
    }
  }

  table(data: string[][], settings: TableSettings): void {
    for (const generator of this.generators) {
      generator.startTable();
      for (const line of Object.entries(data)) {
        const header = line[0];
        const value = line[1];
        generator.tableRow(
          {
            value: header,
            header: settings.firstColumnHeader,
          },
          {
            value: formatValue(value),
            header: false,
          },
        );
      }
      generator.endTable();
    }
  }

  private async makeGeneratorForCounter(api: string): Promise<void> {
    await this.close();
    const simpleApi = api.replaceAll('/', '_').replaceAll('\\', '_');
    this.generators = [
      new AsciidocGenerator(`trashpanda-${this.projectName}-${simpleApi}`, 1),
      // new ExcelGenerator(`trashpanda-${this.projectName}-${simpleApi}`, false),
    ];
    this.open();
  }

  async format(tests: TestsForApi): Promise<void> {
    this.title(`TrashPanda's Report for ${this.projectName}`);

    const totalErrors = Object.values(tests).flatMap((api) =>
      Object.values(api).flat(),
    ).length;

    let i = 0;

    for (const [api, methodInfo] of Object.entries(tests)) {
      await this.makeGeneratorForCounter(api);
      for (const [method, allTests] of Object.entries(methodInfo)) {
        if (allTests.flatMap((t) => t.errors).length === 0) {
          continue;
        }
        this.section(`${method.toUpperCase()} ${api}`);
        for (const test of allTests) {
          for (const error of test.errors) {
            i++;
            this.formatError(error, i, totalErrors);
          }
        }
      }
    }

    await this.close();
  }

  formatError(error: ErrorInfo, i: number, totalErrors: number): void {
    const { testName, test, response } = error;
    this.subSection(`${i}/${totalErrors} ${testName}`, `issue-${i}`);
    if (response.cause) {
      this.monospace(response.cause);
    }
    this.table(
      [
        ['url', response.url],
        ['headers', JSON.stringify(response.headers)],
        ['body', JSON.stringify(response.body)],
        [
          'path param.',
          purgeLongStrings(error.test.api.resolvedPathParameters),
        ],
        [
          'query param.',
          purgeLongStrings(error.test.api.resolvedQueryParameters),
        ],
        ['status', `${response.status} ${response.statusText}`],
        ['response', response.responseText],
      ],
      { showGrid: true, firstColumnHeader: true },
    );
    this.monospace(`${makeCommand(test.api, response)}`);
  }
}

function makeCommand(api: Api, response: ApiResponseDetails): string {
  let args = '';
  for (const header of Object.entries(response.headers)) {
    args += ` -H '${header[0]}:${header[1]}'`;
  }
  if (response.body) {
    const escape = String.raw`\'`;
    args += ` -d '${JSON.stringify(response.body.value).replaceAll("'", escape)}'`;
  }
  return `curl -X '${api.method.toUpperCase()}' ${args} '${response.url}'`;
}

function purgeLongStrings(data: {
  [id: string]: TrackingValue<unknown>;
}): string {
  const out: { [id: string]: TrackingValue<unknown> } = {};
  for (const [key, value] of Object.entries(data)) {
    if (typeof value.value !== 'string') {
      out[key] = value;
    }

    let v: string = value.value as string;
    if (v.length > 20) {
      v = v.slice(0, 10) + '[...]' + v.slice(-5);
    }
    out[key] = {
      ...value,
      value: v,
    };
  }
  return JSON.stringify(out, null, 2);
}

function formatValue(value: unknown): string {
  const strValue = String(value);
  if (strValue === '[object Object]') {
    return JSON.stringify(true);
  }
  return strValue;
}
