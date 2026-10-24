import fs from 'node:fs';
import path from 'node:path';

import { AbstractGenerator, type HTMLColor, type TableCell } from './abstract-generator';
import { ensureFolderForFile } from '../../utils/fs';

export class AsciidocGenerator extends AbstractGenerator {
  private fd = -1;

  constructor(output: string, depth: number) {
    super(path.resolve(output), depth);
  }

  protected extension(): string {
    return 'adoc';
  }

  openFile(): void {
    ensureFolderForFile(this.outFile);
    this.fd = fs.openSync(this.outFile, 'w');
  }

  closeFile(): Promise<void> {
    fs.closeSync(this.fd);
    return Promise.resolve();
  }

  linkTo(name: string, anchor: string): string {
    return '<<' + anchor + ', ' + name + '>>';
  }

  linkFrom(name: string, anchor: string): string {
    return '[[' + anchor + ']]' + name;
  }

  pageBreak(): void {
    this.writeLine('');
    this.writeLine('<<<');
    this.writeLine('');
  }

  bold(value: string): string {
    return '*' + value + '*';
  }

  italic(value: string): string {
    return '_' + value + '_';
  }

  monospace(value: string, multi = false, format?: string): string {
    if (multi) {
      let header = 'source';
      if (format) {
        header = header + ',' + format;
      }
      return '\n[' + header + ']\n----\n' + value + '\n----\n';
    }
    return '`' + value + '`';
  }

  fontColor(value: string, color: HTMLColor): string {
    return '[' + color + ']#' + value + '#';
  }

  formatSection(name: string, depth: number): void {
    this.writeLine('='.repeat(depth) + ' ' + this.escapeCurly(name, true));
    this.writeLine('');
  }

  break(): void {
    this.writeLine('');
    this.writeLine("'''");
    this.writeLine('');
  }

  escapeCurly(
    value: string | undefined,
    preventEscape: boolean | undefined,
  ): string {
    if (!value) {
      return '';
    }
    if (preventEscape) {
      return value;
    }
    return value.replace(/{/g, String.raw`\{`).replace(/}/g, String.raw`\}`);
  }

  singleCellTable(value: string): void {
    this.startTable('~');
    this.tableRow({
      value: value,
      style: 'b',
    });
    this.endTable();
  }

  startTable(...columns: string[]): void {
    this.writeLine('[cols="' + columns.join(',') + '"]');
    this.writeLine('|===');
  }

  tableHeader(...headers: TableCell[]): void {
    this.tableRow(
      ...headers.map((h) => {
        return <TableCell>{
          ...h,
          header: true,
        };
      }),
    );
  }

  tableRow(...values: TableCell[]): void {
    const cells: TableCell[] = [];
    for (const cell of values) {
      cells.push(cell);
    }
    let row = '';
    for (const cell of cells) {
      row = this.formatCell(cell, row);
    }
    this.writeLine(row.trim());
    this.writeLine('');
  }

  private formatCell(cell: TableCell, row: string): string {
    let out = row;
    const bgcolor: string = cell.bgcolor || '!';
    if (cell.value.startsWith('>>>IMAGE:')) {
      const width = 1280 / 4;
      const height = 960 / 4;

      const filename = cell.value.split('>>>IMAGE:')[1];
      return out + `a|image::${filename}[,${width},${height}]\r\n`;
    } else {
      if (cell.align) {
        out = out + cell.align;
      }
      if (cell.span) {
        out = out + String(cell.span);
        out = out + '+';
      }
      if (cell.style) {
        out = out + cell.style;
      }

      return (
        out +
        (cell.header ? 'h|' : '|') +
        '{set:cellbgcolor:' +
        bgcolor +
        '}' +
        this.escapeCurly(cell.value, cell.preventEscape) +
        '\r\n'
      );
    }
  }

  endTable(): void {
    this.writeLine('|===');
  }

  writeLine(line: string): void {
    fs.writeSync(this.fd, line + '\r\n');
  }
}
