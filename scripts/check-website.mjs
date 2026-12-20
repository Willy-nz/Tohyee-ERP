import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const websiteDir = path.resolve('website');

function walk(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walk(full));
    else if (entry.name.endsWith('.html')) results.push(full);
  }
  return results;
}

const htmlFiles = walk(websiteDir);
assert.ok(htmlFiles.length >= 9, `Expected at least 9 HTML pages, found ${htmlFiles.length}`);

const attrRe = /(?:href|src|srcset)="([^"]+)"/g;
const errors = [];

for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  const relFile = path.relative(websiteDir, file);
  assert.ok(!html.includes('demo.html'), `${relFile} still references removed demo.html`);
  assert.ok(!html.includes('farm-demo.html'), `${relFile} still references removed farm-demo.html`);

  let match;
  while ((match = attrRe.exec(html)) !== null) {
    const raw = match[1].trim();
    if (!raw || raw.startsWith('#') || raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('mailto:')) {
      continue;
    }
    const clean = raw.split(/[?#]/)[0];
    if (!clean) continue;
    const target = clean.endsWith('/')
      ? path.resolve(path.dirname(file), clean, 'index.html')
      : path.resolve(path.dirname(file), clean);
    if (!fs.existsSync(target)) {
      errors.push(`${relFile} -> missing local target: ${raw}`);
    }
  }
}

if (errors.length > 0) {
  console.error('Website check failed:\n' + errors.join('\n'));
  process.exit(1);
}

console.log(`PASS: checked ${htmlFiles.length} HTML pages, all local links and assets verified.`);
