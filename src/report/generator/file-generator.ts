import type { AbstractGenerator, HTMLColor, TableCell } from './abstract-generator';

export abstract class FileGenerator {
  protected constructor(private readonly generator: AbstractGenerator) {}

  protected get outFile(): string {
    return this.generator.outFile;
  }

  protected get depth(): number {
    return this.generator.depth;
  }

  abstract process(): Promise<string | null>;

  protected linkTo(name: string, anchor: string): string {
    return this.generator.linkTo(name, anchor);
  }

  protected linkFrom(name: string, anchor: string): string {
    return this.generator.linkFrom(name, anchor);
  }

  protected openFile(): void {
    this.generator.openFile();
  }

  protected closeFile(): Promise<void> {
    return this.generator.closeFile();
  }

  protected pageBreak(): void {
    this.generator.pageBreak();
  }

  protected bold(value: string): string {
    return this.generator.bold(value);
  }

  protected italic(value: string): string {
    return this.generator.italic(value);
  }

  protected monospace(value: string, multi?: boolean, format?: string): string {
    return this.generator.monospace(value, multi, format);
  }

  protected fontColor(value: string, color: HTMLColor): string {
    return this.generator.fontColor(value, color);
  }

  protected formatSection(name: string, depth: number): void {
    this.generator.formatSection(name, depth);
  }

  protected break(): void {
    this.generator.break();
  }

  protected singleCellTable(value: string): void {
    this.generator.singleCellTable(value);
  }

  protected startTable(...columns: string[]): void {
    this.generator.startTable(...columns);
  }

  protected tableHeader(...headers: TableCell[]): void {
    this.generator.tableHeader(...headers);
  }

  protected tableRow(...values: TableCell[]): void {
    this.generator.tableRow(...values);
  }

  protected endTable(): void {
    this.generator.endTable();
  }

  protected writeLine(line: string): void {
    this.generator.writeLine(line);
  }

  protected formatDuration(duration: number): string {
    return this.generator.formatDuration(duration);
  }
}
