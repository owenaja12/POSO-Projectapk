import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const gradlePath = resolve(process.argv[2] || 'android/app/build.gradle');
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const match = version.match(/^(\d+)\.(\d+)\.(\d+)$/);
if (!match) throw new Error(`Unsupported Android release version: ${version}`);

const major = Number(match[1]);
const minor = Number(match[2]);
const patch = Number(match[3]);
const versionCode = major * 10000 + minor * 100 + patch;
if (!Number.isSafeInteger(versionCode) || versionCode < 1) {
  throw new Error(`Invalid Android version code for ${version}`);
}

let gradle = await readFile(gradlePath, 'utf8');
const codeMatches = gradle.match(/versionCode\s+\d+/g) || [];
const nameMatches = gradle.match(/versionName\s+["'][^"']+["']/g) || [];
if (codeMatches.length !== 1 || nameMatches.length !== 1) {
  throw new Error(`Could not uniquely locate Android version fields in ${gradlePath}`);
}
gradle = gradle
  .replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
  .replace(/versionName\s+["'][^"']+["']/, `versionName "${version}"`);
await writeFile(gradlePath, gradle);
console.log(`Set Android versionName=${version} versionCode=${versionCode}`);
