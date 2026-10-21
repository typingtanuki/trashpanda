import { AbstractGenerator, TableCell } from './generator/abstract-generator';
import { AsciidocGenerator } from './generator/asciidoc-generator';
import { TrackingValue } from '../generators/possible-values';
import { Api } from '../utils/api';
import { safeStringify } from '../utils/safe-stringify';
import { ApiResponseDetails, ErrorInfo, TestsForApi } from '../utils/types';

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
      generator.writeLine('');
      generator.formatSection(title, 1);
    }
  }

  section(section: string, anchor?: string): void {
    for (const generator of this.generators) {
      generator.writeLine('');
      if (anchor) {
        generator.linkFrom('', anchor);
      }
      generator.formatSection(section, 2);
    }
  }

  subSection(section: string, anchor?: string): void {
    for (const generator of this.generators) {
      generator.writeLine('');
      if (anchor) {
        generator.linkFrom('', anchor);
      }
      generator.formatSection(section, 3);
    }
  }

  line(line: string): void {
    for (const generator of this.generators) {
      generator.writeLine(line);
    }
  }

  monospace(block: string, multiline?: boolean, format?: string): void {
    for (const generator of this.generators) {
      generator.writeLine(generator.monospace(block, multiline, format));
    }
  }

  table(
    header: string[],
    data: Array<
      string | TrackingValue<unknown> | Record<string, TrackingValue<unknown>>
    >[],
    settings: TableSettings,
  ): void {
    for (const generator of this.generators) {
      generator.startTable(...header);
      for (const line of data) {
        let isFirst = true;
        const row: TableCell[] = [];
        for (const cell of line) {
          this.tableCell(cell, row, isFirst, settings, generator);
          isFirst = false;
        }
        generator.tableRow(...row);
      }
      generator.endTable();
    }
  }

  private tableCell(
    cell:
      | string
      | TrackingValue<unknown>
      | Record<string, TrackingValue<unknown>>,
    row: TableCell[],
    isFirst: boolean,
    settings: TableSettings,
    generator: AbstractGenerator,
  ): void {
    let isHeader = settings.firstColumnHeader && isFirst;
    if (!isHeader && isTrackingValue(cell)) {
      row.push({
        value: formatTrackingValue(cell, generator),
        header: false,
        style: 'a',
        preventEscape: true,
      });
    } else if (!isHeader && isTrackingRecord(cell)) {
      row.push({
        value: formatTrackingMap(cell, generator),
        header: false,
        style: 'a',
        preventEscape: true,
      });
    } else if (!isHeader && isValidJson(cell)) {
      row.push({
        value: formatObject(JSON.parse(cell), generator),
        header: false,
        style: 'a',
        preventEscape: true,
      });
    } else {
      row.push({
        value: formatValue(cell),
        header: isHeader,
      });
    }
  }

  private async makeGeneratorForCounter(
    api: string,
    counter: number,
  ): Promise<void> {
    await this.close();
    const simpleApi = api.replaceAll('/', '_').replaceAll('\\', '_');
    const fileName = `trashpanda-${this.projectName}-${simpleApi}-${counter}`;
    this.generators = [
      new AsciidocGenerator(fileName, 1),
      // new ExcelGenerator(fileName, false),
    ];
    this.open();
  }

  // eslint-disable-next-line sonarjs/cognitive-complexity
  async format(tests: TestsForApi): Promise<void> {
    this.title(`TrashPanda's Report for ${this.projectName}`);

    const totalErrors = Object.values(tests).flatMap((api) =>
      Object.values(api).flat(),
    ).length;

    let i = 0;
    for (const [api, methodInfo] of Object.entries(tests)) {
      let repeater = 0;
      await this.makeGeneratorForCounter(api, repeater);
      for (const [method, allTests] of Object.entries(methodInfo)) {
        repeater++;

        if (allTests.flatMap((t) => t.errors).length === 0) {
          continue;
        }
        this.section(`${method.toUpperCase()} ${api}`);
        for (const test of allTests) {
          for (const error of test.errors) {
            if (repeater % 100 === 0) {
              repeater++;
              await this.makeGeneratorForCounter(api, repeater);
            }

            i++;
            this.formatError(error, i, totalErrors);
          }
        }
        this.line('');
      }
    }

    await this.close();
  }

  formatError(error: ErrorInfo, i: number, totalErrors: number): void {
    const { testName, test, response } = error;
    this.subSection(`${i}/${totalErrors} ${testName}`, `issue-${i}`);
    if (response.cause) {
      this.line('');
      this.monospace(response.cause);
      this.line('');
    }
    this.table(
      ['~', '~'],
      [
        ['Url', response.url],
        ['Headers', safeStringify(response.headers)],
        ['Body', response.body],
        ['Path param.', error.test.api.resolvedPathParameters],
        ['Query param.', error.test.api.resolvedQueryParameters],
        ['Status', `${response.status} ${response.statusText}`],
        ['Response', response.responseText],
        ['Response Headers', safeStringify(response.responseHeaders)],
        ['Duration', String(response.duration ?? -1) + 'ms'],
      ],
      { showGrid: true, firstColumnHeader: true },
    );
    this.monospace(makeCurlCommand(test.api, response), true, 'bash');
  }
}

export function makeCurlCommand(api: Api, response: ApiResponseDetails): string {
  let args = '';
  for (const header of Object.entries(response.headers)) {
    args += ` -H '${header[0]}:${header[1]}'`;
  }
  if (response.body) {
    const escape = String.raw`\'`;
    args += ` -d '${safeStringify(response.body.value).replaceAll("'", escape)}'`;
  }
  return `curl -X '${api.method.toUpperCase()}' ${args.trim()} '${response.url.trim()}'`;
}

function purgeLongStrings<T>(data: T): T {
  let str = safeStringify(data);
  str = str.replaceAll(/((?:s\d+g)+)/g, '<long string>');
  return JSON.parse(str) as T;
}

function formatValue(value: unknown): string {
  const strValue = String(value);
  if (strValue === '[object Object]') {
    return safeStringify(true);
  }
  return strValue;
}

function isTrackingValue(value: unknown): value is TrackingValue<unknown> {
  return (value as { pathOfInterest: unknown }).pathOfInterest !== undefined;
}

function isTrackingRecord(
  value: unknown,
): value is Record<string, TrackingValue<unknown>> {
  if (typeof value !== 'object') {
    return false;
  }

  const v = value as Record<string, TrackingValue<unknown>>;
  for (const value of Object.values(v)) {
    if (!isTrackingValue(value)) {
      return false;
    }
  }
  return true;
}

function formatObject(value: unknown, generator: AbstractGenerator): string {
  return generator.monospace(
    safeStringify(purgeLongStrings(value), null, 2),
    true,
    'json',
  );
}

function formatTrackingValue(
  value: TrackingValue<unknown>,
  generator: AbstractGenerator,
): string {
  if (value.pathOfInterest.length > 1 || value.reasonOfInterest.length > 1) {
    return (
      formatObject(value.value, generator) +
      `\nAt: ${value.pathOfInterest}: ${value.reasonOfInterest}`
    );
  }
  return formatObject(value.value, generator);
}

function formatTrackingMap(
  value: Record<string, TrackingValue<unknown>>,
  generator: AbstractGenerator,
): string {
  return Object.entries(value)
    .map((entry) => {
      return entry[0] + ':\n' + formatTrackingValue(entry[1], generator);
    })
    .join('\n\n');
}

function isValidJson(value: unknown): value is string {
  try {
    JSON.parse(value as string);
  } catch {
    return false;
  }
  return true;
}
