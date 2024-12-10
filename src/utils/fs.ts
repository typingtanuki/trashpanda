import * as fs from 'node:fs';
// eslint-disable-next-line unicorn/import-style
import * as path from 'node:path';

/**
 * Make sure the given folder exists
 *
 * @param folder The path to the folder
 */
export function ensureFolder(folder: string): void {
  if (fs.existsSync(folder)) {
    return;
  }
  fs.mkdirSync(folder, { recursive: true });
}

/**
 * Make sure the given folder exists for a given file
 *
 * @param file The path to the file
 */
export function ensureFolderForFile(file: string): void {
  const folder = path.dirname(file);
  ensureFolder(folder);
}

/**
 * Copy an entire folder from the source to the destination
 * @param source The path from which to copy
 * @param destination The path into which to past
 */
export function copyFolder(source: string, destination: string): void {
  ensureFolderForFile(destination);
  fs.cpSync(source, destination, { recursive: true });
}
