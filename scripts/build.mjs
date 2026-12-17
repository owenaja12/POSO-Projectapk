import { mkdir, copyFile } from 'node:fs/promises';
import { build } from 'esbuild';

await mkdir('www/assets', { recursive: true });
await copyFile('node_modules/sql.js/dist/sql-wasm.wasm', 'www/assets/sql-wasm.wasm');
await build({
  entryPoints: ['src/sqlite.js'],
  outfile: 'www/js/sqlite-init.js',
  bundle: true,
  minify: true,
  platform: 'browser',
  format: 'iife',
  target: ['es2020'],
});
