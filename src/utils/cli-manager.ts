import * as colors from 'ansi-colors';
import { Bar as CliBar, MultiBar, Presets } from 'cli-progress';

import { safeStringify } from './safe-stringify';

const MAX_LINE_WIDTH = 110;

export interface Bar {
  update(message: string): void;

  increment(): void;

  increment(count: number): void;

  start(): void;

  stop(): void;

  incrementTotal(): void;

  setTotal(total: number): void;

  setValue(value: number): void;

  ping(): void;
}

export enum BarType {
  COUNT,
  FILE_SIZE,
}

const DEFAULT_PRINTER = (message: string) => {
  console.log(message);
};

export class BarHandler implements Bar {
  private bar: CliBar | null = null;

  private readonly message;
  private chunk = '';
  private count = 0;

  private pingChar: string = '|';
  private readonly pingChars: string = '|/-\\';
  private lastPing: number = 0;

  private isStopped = true;

  constructor(
    private manager: MultiBar,
    private total: number,
    message: string,
    private barType: BarType,
  ) {
    this.message = message;
    this.start();
  }

  ping(): void {
    if (this.isStopped) {
      return;
    }
    if (!this.bar) {
      return;
    }

    const now = Date.now();
    if (now - this.lastPing < 100) {
      return;
    }
    this.lastPing = now;

    const index =
      (this.pingChars.indexOf(this.pingChar) + 1) % this.pingChars.length;
    this.pingChar = this.pingChars[index];

    this.bar.update({
      message: `${this.message} ${this.chunk} ${this.pingChar}`,
    });
  }

  start(): void {
    if (!this.isStopped) {
      return;
    }

    if (CliManager.noBars) {
      this.isStopped = true;
      return;
    }

    this.isStopped = false;

    let format: string;
    switch (this.barType) {
      case BarType.COUNT:
        format = CliManager.DEFAULT_FORMAT;
        break;
      case BarType.FILE_SIZE:
        format = CliManager.FILE_SIZE_FORMAT;
        break;
      default:
        throw new Error('Unknown bar type');
    }

    this.bar = this.manager.create(
      this.total,
      0,
      {},
      {
        format: format,
      },
    );
    this.bar.update(0, {
      message: this.message,
      valueFile: 0,
      totalFile: fileSize(this.total),
    });
  }

  stop(): void {
    this.isStopped = true;

    if (this.bar) {
      this.bar.stop();
      this.manager.remove(this.bar);
      this.bar = null;
    }
  }

  update(chunk: string): void {
    if (this.isStopped) {
      return;
    }
    if (!this.bar) {
      return;
    }

    this.chunk = chunk;
    this.bar.update({ message: `${this.message} ${this.chunk}` });
  }

  increment(count = 1): void {
    if (this.isStopped) {
      return;
    }
    if (!this.bar) {
      return;
    }

    this.count += count;
    this.bar.update(this.count);
    this.bar.update({ valueFile: fileSize(this.count) });
  }

  incrementTotal(count = 1): void {
    if (this.isStopped) {
      return;
    }
    if (!this.bar) {
      return;
    }

    this.total += count;
    this.bar.setTotal(this.total);
  }

  setTotal(total: number): void {
    if (this.isStopped) {
      return;
    }
    if (!this.bar) {
      return;
    }

    this.total = total;
    this.bar.setTotal(this.total);
  }

  setValue(value: number): void {
    if (this.isStopped) {
      return;
    }
    if (!this.bar) {
      return;
    }

    this.count = value;
    this.bar.update(this.count);
    this.bar.update({ valueFile: fileSize(this.count) });
  }
}

export class CliManager {
  static readonly DEFAULT_FORMAT: string = ` ${colors.blue(
    '{bar}',
  )} | {message} | {percentage}% - {duration_formatted} | {value}/{total}`;

  static readonly FILE_SIZE_FORMAT: string = ` ${colors.blue(
    '{bar}',
  )} | {message} | {percentage}% - {duration_formatted} | {valueFile}/{totalFile}`;

  // eslint-disable-next-line sonarjs/public-static-readonly
  public static noBars: boolean = false;
  private static bar: MultiBar | null = null;

  static makeBar(total: number, message: string, barType: BarType): Bar | null {
    if (CliManager.noBars) {
      return null;
    }
    return new BarHandler(CliManager.getBar(), total, message, barType);
  }

  static log(body: unknown): void {
    CliManager.doLog('', body);
  }

  static debug(body: unknown): void {
    CliManager.doLog(colors.grey.italic('debug: '), body);
  }

  static warn(body: unknown): void {
    CliManager.doLog(
      CliManager.time() + ' ' + colors.yellow.bold('WARN: '),
      body,
    );
  }

  static error(body: unknown): void {
    if (body instanceof Error) {
      console.error(body);
    }
    CliManager.doLog(
      CliManager.time() + ' ' + colors.red.bold('ERROR: '),
      body,
    );
  }

  private static doLog(prefix: string, body: unknown): void {
    let printer: (message: string) => void = DEFAULT_PRINTER;
    if (CliManager.bar) {
      printer = (message: string) => {
        CliManager.getBar().log(message + '\n');
        CliManager.getBar().update();
      };
    }

    let strBody = String(body);
    if (strBody === '[object Object]') {
      strBody = safeStringify(body, null, 2);
    }

    const message = strBody.split('\n').map((line: string): string[] => {
      const out: string[] = [];
      let buffer = '';
      for (const char of line) {
        buffer += char;
        if (buffer.length + prefix.length > MAX_LINE_WIDTH) {
          out.push(buffer);
          buffer = '';
        }
      }
      if (buffer.length > 0) {
        out.push(buffer);
      }
      return out;
    });

    for (const line of message) {
      for (const bunch of line) {
        printer(prefix + bunch);
      }
    }
  }

  private static time(): string {
    const now = new Date();
    return `${pad(now.getHours(), ' ', 2)}:${pad(now.getMinutes(), '0', 2)}:${pad(now.getSeconds(), '0', 2)}`;
  }

  private static getBar(): MultiBar {
    if (CliManager.noBars) {
      return null as any as MultiBar;
    }

    if (!CliManager.bar) {
      CliManager.bar = new MultiBar(
        {
          clearOnComplete: true,
          hideCursor: true,
          format: CliManager.DEFAULT_FORMAT,
        },
        Presets.shades_grey,
      );
    }
    return CliManager.bar;
  }
}

function fileSize(bytes: number): string {
  if (bytes === 0) {
    return '0 Bytes';
  }

  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];

  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return `${Number.parseFloat((bytes / Math.pow(k, i)).toFixed(3))} ${sizes[i]}`;
}

function pad(value: number, pad: string, length: number): string {
  let out = String(value);
  while (out.length < length) {
    out = pad + out;
  }
  return out;
}
