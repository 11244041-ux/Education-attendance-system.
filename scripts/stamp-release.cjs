#!/usr/bin/env node
// Gives every release its own file addresses so browsers load the new files at once.
// Run after changing any web file:   node scripts/stamp-release.cjs
// Check without writing (used by the tests):   node scripts/stamp-release.cjs --check
'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.join(__dirname, '..');
const assets = ['styles.css', 'preferences.js', 'i18n.js', 'app.js', 'catalog.js', 'submodules.js', 'workspace.js', 'integration/portal-frame.js'];
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const neutral = html => html.replace(/\?v=[\w.-]+/g, '?v=').replace(/(<meta name="tcms-release" content=")[^"]*/, '$1');

const html = read('index.html');
const hash = crypto.createHash('sha256');
for (const file of assets) hash.update(file + '\0' + read(file) + '\0');
hash.update(neutral(html));
const release = hash.digest('hex').slice(0, 12);

let stamped = html;
for (const file of assets) {
  const pattern = new RegExp('(["\'])' + file.replace(/[.]/g, '\\.') + '(\\?v=[\\w.-]+)?(["\'])', 'g');
  stamped = stamped.replace(pattern, (m, open, version, close) => open + file + '?v=' + release + close);
}
stamped = stamped.replace(/(<meta name="tcms-release" content=")[^"]*/, '$1' + release);
const manifest = JSON.stringify({ release }) + '\n';

if (process.argv.includes('--check')) {
  const current = fs.existsSync(path.join(root, 'version.json')) ? read('version.json') : '';
  if (stamped !== html || current !== manifest) {
    console.error('Release stamp is out of date. Run: node scripts/stamp-release.cjs');
    process.exit(1);
  }
  console.log('Release stamp ' + release + ' matches the web files.');
} else {
  fs.writeFileSync(path.join(root, 'index.html'), stamped);
  fs.writeFileSync(path.join(root, 'version.json'), manifest);
  console.log('Stamped release ' + release + '.');
}
