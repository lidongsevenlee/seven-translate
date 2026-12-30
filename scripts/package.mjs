import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rename, copyFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

execFileSync(process.execPath, ['scripts/icons.mjs']);
const root = resolve('extension');
const read = (path) => readFile(resolve(root, path), 'utf8');
const manifest = JSON.parse(await read('manifest.json'));
assert.equal(manifest.version, JSON.parse(await readFile('package.json', 'utf8')).version);
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.host_permissions, undefined);
const files = [
  'manifest.json',
  'worker.js',
  'layout.js',
  'reader.js',
  'dock.js',
  'mark.js',
  'tabs.js',
  'config.js',
  'connections.js',
  'ai.js',
  'cache.js',
  'ui.js',
  'base.css',
  'options.html',
  'options.css',
  'options.js',
  'popup.html',
  'popup.css',
  'popup.js',
  'panel.html',
  'panel.css',
  'panel.js',
  'privacy.html',
  'assets/mark.svg',
  ...Object.values(manifest.icons),
];
for (const path of files) {
  if (path.endsWith('.js')) execFileSync(process.execPath, ['--check', path], { cwd: root });
  if (path.endsWith('.html')) {
    const html = await read(path);
    for (const [, ref] of html.matchAll(/(?:href|src)="([^"#]+)"/g))
      assert.ok(files.includes(ref.split('?')[0]), ref);
  }
}
await mkdir('dist', { recursive: true });
const dest = resolve('dist/seven-translate-' + manifest.version + '.zip');
const tmp = dest + '.' + process.pid + '.zip';
execFileSync('zip', ['-X', '-q', tmp, ...files], { cwd: root });
execFileSync('unzip', ['-t', tmp]);
assert.deepEqual(
  execFileSync('unzip', ['-Z1', tmp], { encoding: 'utf8' }).trim().split('\n').sort(),
  files.sort(),
);
await rename(tmp, dest);
// Keep the standalone policy self-contained when it is hosted outside the extension.
const icon = Buffer.from(await read('assets/mark.svg')).toString('base64');
await writeFile(
  'store/privacy.html',
  (await read('privacy.html')).replace(
    /href="assets\/mark\.svg(?:\?[^"]*)?"/,
    'href="data:image/svg+xml;base64,' + icon + '"',
  ),
);
await copyFile('extension/assets/128.png', 'store/icon-128.png');
console.log('Verified ' + files.length + ' files · ' + dest);
