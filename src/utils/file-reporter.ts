import * as fs from 'node:fs';
// eslint-disable-next-line unicorn/import-style
import * as path from 'node:path';

export class FileReporter {
    static restReporter: FileReporter;
    static errorReporter: FileReporter;

    constructor(private readonly projectName: string) {
        fs.writeFileSync(this.fileName(), '');
    }

    append(data: string): void {
        fs.appendFileSync(this.fileName(), data);
    }

    private fileName(): string {
        return path.resolve(`trashpanda-${this.projectName}.txt`);
    }
}
