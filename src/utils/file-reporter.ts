import * as fs from 'node:fs';
// eslint-disable-next-line unicorn/import-style
import * as path from 'node:path';

export class FileReporter {
  private static projectName: string = '';

  static init(projectName: string): void {
    FileReporter.projectName = projectName;
    fs.writeFileSync(FileReporter.fileName(), '');
  }

  static append(data: string): void {
    fs.appendFileSync(FileReporter.fileName(), data);
  }

  private static fileName(): string {
    if (FileReporter.projectName === '') {
      throw new Error('File reported is not initialized');
    }
    return path.resolve(`trashpanda-${FileReporter.projectName}.txt`);
  }
}
