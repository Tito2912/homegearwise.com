/* eslint-disable no-console */
'use strict';

/**
 * Patches <html lang="en"> in Next.js static export output.
 * Replaces the bash+perl postbuild.sh script — works on all platforms (Windows, macOS, Linux).
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const OUT_DIR = path.resolve(__dirname, '..', 'out');

function patchLang(filePath) {
  const rel = path.relative(OUT_DIR, filePath).replace(/\\/g, '/');
  let lang = 'en';
  if (rel.startsWith('fr/') || rel === 'fr') lang = 'fr';
  else if (rel.startsWith('es/') || rel === 'es') lang = 'es';
  else if (rel.startsWith('de/') || rel === 'de') lang = 'de';

  if (lang === 'en') return; // already correct

  const content = fs.readFileSync(filePath, 'utf8');
  const patched = content.replace(/(<html\b[^>]*\blang=")[^"]*(")/i, `$1${lang}$2`);
  if (patched !== content) fs.writeFileSync(filePath, patched, 'utf8');
}

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith('.html')) { patchLang(full); addCsp(full); }
  }
}

// Règle de sécurité par page : seuls les scripts intégrés présents à la construction sont autorisés, par empreinte.
function addCsp(filePath) {
  const html = fs.readFileSync(filePath, 'utf8');
  const hashes = new Set();
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/\bsrc=/.test(m[1]) || /type="application\/(ld\+)?json"/.test(m[1]) || !m[2]) continue;
    hashes.add("'sha256-" + crypto.createHash('sha256').update(m[2], 'utf8').digest('base64') + "'");
  }
  const charset = html.match(/<meta charset="utf-8"\s*\/?>/i);
  if (!charset || html.indexOf(charset[0]) > html.indexOf('<script')) throw new Error('postbuild: charset introuvable avant les scripts dans ' + filePath);
  const csp = "script-src 'self' " + [...hashes].join(' ') + ' https://www.googletagmanager.com';
  fs.writeFileSync(filePath, html.replace(charset[0], () => charset[0] + '<meta http-equiv="Content-Security-Policy" content="' + csp + '"/>'), 'utf8');
}

walk(OUT_DIR);
console.log('postbuild: patched <html lang> in exported HTML');
