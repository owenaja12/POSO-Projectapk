import { access, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { build } from 'esbuild';

await mkdir('www/assets', { recursive: true });
await copyFile('node_modules/sql.js/dist/sql-wasm.wasm', 'www/assets/sql-wasm.wasm');

const app = JSON.parse(await readFile('package.json', 'utf8'));
const packages = await Promise.all(Object.keys(app.dependencies || {}).map(async name => {
  const dependency = JSON.parse(await readFile(`node_modules/${name}/package.json`, 'utf8'));
  return { name: dependency.name, version: dependency.version, license: dependency.license || 'Not specified' };
}));
const licenses = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING', 'COPYING.md'];
let applicationLicense = null;
for (const filename of licenses) {
  try {
    await access(filename);
    applicationLicense = basename(filename);
    break;
  } catch {}
}
let supportQrisImage = null;
const imageSignatures = {
  png: bytes => bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  jpg: bytes => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  jpeg: bytes => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  webp: bytes => bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP',
};
for (const extension of Object.keys(imageSignatures)) {
  try {
    const bytes = await readFile(`www/assets/support-qris.${extension}`);
    if (imageSignatures[extension](bytes)) {
      supportQrisImage = `assets/support-qris.${extension}`;
      break;
    }
  } catch {}
}
const metadata = {
  version: app.version,
  applicationLicense,
  packages,
  bundledLibraries: [
    { name: 'qrcode-generator', version: '2.0.4', license: 'MIT' },
    { name: 'jsQR', version: '1.4.0', license: 'Apache-2.0' },
  ],
  supportQrisImage,
};
await writeFile('www/js/app-meta.js', `window.POSO_METADATA = ${JSON.stringify(metadata)};\n`);

await build({
  entryPoints: ['src/sqlite.js'],
  outfile: 'www/js/sqlite-init.js',
  bundle: true,
  minify: true,
  platform: 'browser',
  format: 'iife',
  target: ['es2020'],
});
