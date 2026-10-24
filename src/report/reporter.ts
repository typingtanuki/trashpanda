import { FileReporter } from './file-reporter';
import type { TestsForApi } from '../utils/types';

export class Reporter {
  constructor(
    private readonly projectName: string,
    private readonly tests: TestsForApi,
  ) {}

  async makeReport(): Promise<void> {
    const fileReporter = new FileReporter(this.projectName);
    await fileReporter.format(this.tests);
  }
}
