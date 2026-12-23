#!/usr/bin/env node
/**
 * Sync app version from the single source of truth (version.json) into:
 *   - package.json (version)
 *   - package-lock.json (version & packages[""].version)
 *   - mac_app/Resources/Info.plist (CFBundleShortVersionString & CFBundleVersion)
 *
 * Usage:
 *   node scripts/sync_version.mjs          # apply updates
 *   node scripts/sync_version.mjs --check  # verify only (non-zero if out of sync)
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const checkOnly = process.argv.includes('--check');

const versionFile = path.join(rootDir, 'version.json');
const versionMeta = JSON.parse(fs.readFileSync(versionFile, 'utf8'));
const { version, build } = versionMeta;

if (typeof version !== 'string' || !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error(`Invalid version in version.json: ${JSON.stringify(version)}`);
  process.exit(1);
}
if (!Number.isInteger(build) || build < 1) {
  console.error(`Invalid build number in version.json: ${JSON.stringify(build)}`);
  process.exit(1);
}

const buildStr = String(build);
const drifted = [];

function updateFile(relPath, transform) {
  const fullPath = path.join(rootDir, relPath);
  if (!fs.existsSync(fullPath)) return;
  const original = fs.readFileSync(fullPath, 'utf8');
  const next = transform(original);
  if (next !== original) {
    drifted.push(relPath);
    if (!checkOnly) {
      fs.writeFileSync(fullPath, next, 'utf8');
      console.log(`Synced ${relPath} -> ${version} (build ${buildStr})`);
    }
  }
}

function replacePlistValue(xml, key, value) {
  const re = new RegExp(`(<key>${key}<\\/key>\\s*<string>)[^<]*(<\\/string>)`);
  if (!re.test(xml)) {
    throw new Error(`Missing plist key ${key}`);
  }
  return xml.replace(re, `$1${value}$2`);
}

updateFile('package.json', (raw) => {
  const pkg = JSON.parse(raw);
  if (pkg.version === version) return raw;
  pkg.version = version;
  return JSON.stringify(pkg, null, 2) + '\n';
});

updateFile('package-lock.json', (raw) => {
  const lock = JSON.parse(raw);
  let changed = false;
  if (lock.version !== version) {
    lock.version = version;
    changed = true;
  }
  if (lock.packages && lock.packages[''] && lock.packages[''].version !== version) {
    lock.packages[''].version = version;
    changed = true;
  }
  return changed ? JSON.stringify(lock, null, 2) + '\n' : raw;
});

updateFile('mac_app/Resources/Info.plist', (raw) => {
  let next = replacePlistValue(raw, 'CFBundleShortVersionString', version);
  next = replacePlistValue(next, 'CFBundleVersion', buildStr);
  return next;
});

if (checkOnly) {
  if (drifted.length > 0) {
    console.error(`Version drift detected (expected ${version}, build ${buildStr}): ${drifted.join(', ')}`);
    process.exit(1);
  }
  console.log(`Version OK: ${version} (build ${buildStr})`);
} else if (drifted.length === 0) {
  console.log(`Version already in sync: ${version} (build ${buildStr})`);
}
