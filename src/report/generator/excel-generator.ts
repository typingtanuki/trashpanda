import path from 'node:path';

import { type Row, Workbook, type Worksheet } from 'exceljs';

import { AbstractGenerator, type HTMLColor, type TableCell } from './abstract-generator';
import { ensureFolderForFile } from '../../utils/fs';

export class ExcelGenerator extends AbstractGenerator {
  private _workbook: Workbook | null = null;
  private _sheet: Worksheet | null = null;
  private _row: number = 1;
  private _lastSection: string = '';

  constructor(
    output: string,
    private readonly defaultToTypes: boolean,
  ) {
    super(path.resolve(output), 1);
  }

  private workbook(): Workbook {
    if (!this._workbook) {
      throw new Error('File needs to be open');
    }
    return this._workbook;
  }

  private sheet(): Worksheet {
    this.workbook();
    if (!this._sheet) {
      return this.newSheet();
    }
    return this._sheet;
  }

  protected extension(): string {
    return 'xlsx';
  }

  private row(): Partial<Row> {
    return this.sheet().getRow(this._row);
  }

  private setRow(...values: string[]): void {
    this.row().values = values;
    this._row++;
  }

  private newSheet(): Worksheet {
    const workbook = this.workbook();

    if (this._row === 1 && this._sheet) {
      return this._sheet;
    }

    this._row = 1;

    this._sheet = workbook.addWorksheet();
    return this._sheet;
  }

  openFile(): void {
    this._workbook = new Workbook();
  }

  async closeFile(): Promise<void> {
    if (!this._workbook) {
      throw new Error('File needs to be open');
    }
    this._workbook.eachSheet((sheet) => {
      (sheet.columns || []).forEach((column) => {
        if (!column.eachCell) {
          return;
        }
        column.eachCell({ includeEmpty: true }, (cell) => {
          if (cell.isMerged) {
            return;
          }

          if (!cell.font?.size) {
            cell.font = Object.assign(cell.font || {}, { size: 10 });
          }
          if (!cell.font?.name) {
            cell.font = Object.assign(cell.font || {}, { name: 'Arial' });
          }
        });
      });
    });

    ensureFolderForFile(this.outFile);
    await this._workbook.xlsx.writeFile(this.outFile);
  }

  pageBreak(): void {
    this.newSheet();
  }

  bold(value: string): string {
    return value;
  }

  italic(value: string): string {
    return value;
  }

  monospace(value: string, _multi?: boolean, _format?: string): string {
    return value;
  }

  fontColor(value: string, _color: HTMLColor): string {
    return value;
  }

  formatSection(name: string, _depth: number): void {
    let shortName: string;
    let printTitle: boolean = false;
    if (name.split('/').length > 2) {
      shortName = name.split('/')[2] + ' API';
    } else if (name === '/') {
      shortName = 'Root API';
    } else if (name === 'API list') {
      shortName = name;
    } else if (this.defaultToTypes) {
      shortName = 'Types';
      printTitle = name !== 'types';
    } else {
      shortName = name;
    }

    if (shortName.length > 31) {
      const start = shortName.slice(0, 14);
      const end = shortName.slice(-15);
      shortName = `${start}…${end}`;
      printTitle = true;
    }

    if (shortName !== this._lastSection) {
      const sheetNames: Set<string> = new Set<string>();
      for (const sheet of this.workbook().worksheets) {
        sheetNames.add(formatName(sheet.name));
      }

      let index = 1;
      let newName = shortName;
      while (sheetNames.has(newName)) {
        newName = `${shortName}~${index}`;
        index++;
        printTitle = true;
      }
      shortName = newName;
    }

    if (shortName !== this._lastSection) {
      this._lastSection = shortName;
      const sheet = this.newSheet();
      sheet.name = formatName(shortName);
    }

    if (printTitle) {
      this.tableRow();
      this.tableHeader({ value: name });
    }
  }

  break(): void {
    this.setRow();
  }

  linkTo(name: string, _anchor: string): string {
    return name;
  }

  linkFrom(name: string, _anchor: string): string {
    return name;
  }

  escapeCurly(
    value: string | undefined,
    _preventEscape: boolean | undefined,
  ): string {
    return value || '';
  }

  singleCellTable(value: string): void {
    this.tableRow({ value });
  }

  startTable(..._columns: string[]): void {
    // Nothing to do
  }

  tableHeader(...headers: TableCell[]): void {
    this.tableRow(
      ...headers.map((header: TableCell): TableCell => {
        return {
          ...header,
          header: true,
        };
      }),
    );
  }

  cellName(row: number, col: number): string {
    const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    if (col > alpha.length) {
      throw new Error('Unsupported, column too far');
    }
    return `${alpha[col - 1]}${row}`;
  }

  tableRow(...values: TableCell[]): void {
    let index = 1;
    for (const value of values) {
      index = this.formatCell(value, index);
    }

    this._row++;
  }

  private formatCell(value: TableCell, pastIndex: number): number {
    let index = pastIndex;
    let cell = this.sheet().getCell(this.cellName(this._row, index));
    while (cell.isMerged) {
      index++;
      cell = this.sheet().getCell(this.cellName(this._row, index));
    }

    if (value.span) {
      const currentCell = this.cellName(this._row, index);
      const targetCell = this.cellName(this._row, index + value.span - 1);

      this.sheet().unMergeCells(`${currentCell}`);
      this.sheet().mergeCells(`${currentCell}:${targetCell}`);
    }

    if (value.header) {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFCCCCCC' },
      };

      const font = cell.font || {};
      font.bold = true;
      cell.font = font;
    }

    if (value.bgcolor) {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: value.bgcolor.replace('#', 'FF') },
      };
    }

    if (value.value.startsWith('>>>IMAGE:')) {
      const imageId = this.workbook().addImage({
        filename: value.value.split('>>>IMAGE:')[1],
        extension: 'png',
      });

      const width = 1280 / 4;
      const height = 960 / 4;
      this.sheet().addImage(imageId, {
        tl: { col: index - 1, row: this._row - 1 },
        ext: { width, height },
      });
      this.sheet().getRow(this._row).height = height;
    } else if (/^\d+$/.test(value.value.trim())) {
      cell.value = Number.parseInt(value.value);
    } else if (/^\d+(\.\d+)?$/.test(value.value.trim())) {
      cell.value = Number.parseFloat(value.value);
    } else {
      cell.value = `${value.value}`.trim();
    }

    index++;
    return index;
  }

  endTable(): void {
    this.setRow();
  }

  writeLine(line: string): void {
    this.singleCellTable(line);
  }
}

function formatName(name: string): string {
  return name.replaceAll('/', '|');
}
