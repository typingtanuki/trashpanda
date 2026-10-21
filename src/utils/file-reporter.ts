import * as fs from 'node:fs';
// eslint-disable-next-line unicorn/import-style
import * as path from 'node:path';

export class FileReporter {
    private static _restReporter: FileReporter;
    private static _errorReporter: FileReporter;

    static get restReporter(): FileReporter {
        return this._restReporter;
    }

    static set restReporter(restReporter: FileReporter) {
        this._restReporter = restReporter;
    }

    static get errorReporter(): FileReporter {
        return this._errorReporter;
    }

    static set errorReporter(errorReporter: FileReporter) {
        this._errorReporter = errorReporter;
    }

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
