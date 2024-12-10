export type HTMLColor =
  | 'white'
  | 'silver'
  | 'gray'
  | 'black'
  | 'red'
  | 'maroon'
  | 'yellow'
  | 'olive'
  | 'lime'
  | 'green'
  | 'aqua'
  | 'teal'
  | 'blue'
  | 'navy'
  | 'fuchsia'
  | 'purple';

export interface TableCell {
  value: string;
  style?: string;
  span?: number;
  header?: boolean;
  preventEscape?: boolean;
  bgcolor?: string;
  align?: '^' | '<' | '>';
}

export abstract class AbstractGenerator {
  readonly outFile: string;

  protected constructor(
    outFile: string,
    readonly depth: number,
  ) {
    if (outFile.endsWith(this.extension())) {
      throw new Error(`Double extension for ${outFile}`);
    }
    this.outFile = outFile + '.' + this.extension();
  }

  protected abstract extension(): string;

  abstract linkTo(name: string, anchor: string): string;

  abstract linkFrom(name: string, anchor: string): string;

  abstract openFile(): void;

  abstract closeFile(): Promise<void>;

  abstract pageBreak(): void;

  abstract bold(value: string): string;

  abstract italic(value: string): string;

  abstract monospace(value: string, multi?: boolean, format?: string): string;

  abstract fontColor(value: string, color: HTMLColor): string;

  abstract formatSection(name: string, depth: number): void;

  abstract break(): void;

  abstract escapeCurly(
    value: string | undefined,
    preventEscape: boolean | undefined,
  ): string;

  abstract singleCellTable(value: string): void;

  abstract startTable(...columns: string[]): void;

  abstract tableHeader(...headers: TableCell[]): void;

  abstract tableRow(...values: TableCell[]): void;

  abstract endTable(): void;

  abstract writeLine(line: string): void;

  formatDuration(duration: number): string {
    const seconds = Math.floor(duration / 1000);
    if (duration < 1000) {
      return String(duration) + 'ms';
    }
    if (seconds < 60) {
      return (
        String(seconds) + 's ' + this.formatDuration(duration - seconds * 1000)
      );
    }

    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) {
      return (
        String(minutes) +
        'min ' +
        this.formatDuration(duration - minutes * 60 * 1000)
      );
    }

    const hours = Math.floor(minutes / 60);
    return (
      String(hours) +
      'h ' +
      this.formatDuration(duration - hours * 60 * 60 * 1000)
    );
  }
}
