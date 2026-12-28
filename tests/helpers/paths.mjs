import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const cwd = process.cwd();
export const APP_ROOT = fs.existsSync(path.join(cwd, 'index.html'))
  ? cwd
  : path.join(cwd, 'tsugi-jp');

if (!fs.existsSync(path.join(APP_ROOT, 'index.html'))) {
  throw new Error(`Could not locate Tsugi index.html at ${cwd} or ${path.join(cwd, 'tsugi-jp')}`);
}

export function appPath(...segments) {
  return path.join(APP_ROOT, ...segments);
}

export function appImportURL(...segments) {
  return pathToFileURL(appPath(...segments)).href;
}

export function readAppJSON(...segments) {
  return JSON.parse(fs.readFileSync(appPath(...segments), 'utf8'));
}
