import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PKG_DIR = path.join(DIST, 'pkg');
const WEB_DIR = path.join(ROOT, 'web');
const HOST_OUT = path.join(DIST, 'room.host.js');
const WEB_HTML_OUT = path.join(WEB_DIR, 'index.html');
const BUNDLE_OUT = path.join(DIST, 'plugin.maka-plugin');
const MAX_MANIFEST_BYTES = 1024 * 1024;

function findMakaBin() {
  if (process.env.MAKA_BIN) {
    return process.env.MAKA_BIN;
  }
  try {
    const found = execFileSync('which', ['maka'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return found || null;
  } catch {
    return null;
  }
}

function stripLocalImports(source) {
  return source
    .replace(/^import\s+type\s+[\s\S]*?from\s+['"]\.[^'"]+['"];?\n?/gm, '')
    .replace(/^import\s+[\s\S]*?from\s+['"]\.[^'"]+['"];?\n?/gm, '');
}

function stripExportKeywords(source) {
  return source
    .replace(/^export\s+default\s+/gm, 'const __default_export = ')
    .replace(/^export\s+(?=(?:const|let|var|class|function|async\s+function)\b)/gm, '');
}

function compileTsFragment(relPath, keepExports = false) {
  const fullPath = path.join(ROOT, relPath);
  const raw = fs.readFileSync(fullPath, 'utf8');
  const stripped = stripTypeScriptTypes(raw, { mode: 'strip' });
  const withoutLocalImports = stripLocalImports(stripped);
  const cleaned = keepExports ? withoutLocalImports : stripExportKeywords(withoutLocalImports);
  return `// --- ${relPath} ---\n${cleaned.trim()}\n`;
}

function buildHostBundle() {
  const parts = [
    compileTsFragment('src/engine/cards.ts', false),
    compileTsFragment('src/engine/evaluator.ts', false),
    compileTsFragment('src/engine/pots.ts', false),
    compileTsFragment('src/engine/datagram.ts', false),
    compileTsFragment('src/engine/bot.ts', false),
    compileTsFragment('src/engine/table.ts', false),
    compileTsFragment('src/room.host.ts', true),
  ];

  const output = [
    '// Built by scripts/build.mjs — Maka Texas Hold\'em Room Space Host (v0.2.0)',
    ...parts,
    '',
    'export { CHIP_DRAG_DATAGRAM_BYTES, CHIP_DRAG_DATAGRAM_VERSION, encodeChipDragDatagram, decodeChipDragDatagram, evaluateBestHand, compareHands, buildSidePots, settlePots };',
    '',
  ].join('\n');

  fs.mkdirSync(DIST, { recursive: true });
  fs.writeFileSync(HOST_OUT, output, 'utf8');
}

function buildWebViewHtml() {
  const css = fs.readFileSync(path.join(ROOT, 'src/web/styles.css'), 'utf8');
  const jsParts = [
    compileTsFragment('src/engine/datagram.ts', false),
    compileTsFragment('src/i18n.ts', false),
    compileTsFragment('src/web/math3d.ts', false),
    compileTsFragment('src/web/meshes.ts', false),
    compileTsFragment('src/web/ragdoll.ts', false),
    compileTsFragment('src/web/gl-renderer.ts', false),
    compileTsFragment('src/web/bridge.ts', false),
    compileTsFragment('src/web/app.ts', false),
  ];

  // Wrap in an IIFE so the offline WebView document runs cleanly without module CORS or external CDN fetches.
  const bundledJs = [
    '(function () {',
    '  "use strict";',
    ...jsParts,
    '})();',
  ]
    .join('\n')
    .replace(/<\/script>/gi, '<\\/script>');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <title>Maka Texas Hold'em — 2.5D Ragdoll Poker</title>
  <style>
${css}
  </style>
</head>
<body>
  <div id="app"></div>
  <script>
${bundledJs}
  </script>
</body>
</html>
`;

  fs.mkdirSync(WEB_DIR, { recursive: true });
  fs.writeFileSync(WEB_HTML_OUT, html, 'utf8');
}

function copyTree(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyTree(srcPath, dstPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function collectFiles(rootDir, currentDir = rootDir, acc = []) {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(rootDir, fullPath, acc);
    } else if (entry.isFile()) {
      const relPath = path.relative(rootDir, fullPath).split(path.sep).join('/');
      acc.push({ relPath, fullPath });
    }
  }
  return acc;
}

// Mirrors platform/packages/src/lib.rs content_digest():
// SHA-256 over UTF-16-sorted entries of u64_be(path.byteLen) || path_utf8 || u64_be(content.byteLen) || content.
export function computePackageDigest(files) {
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const hash = crypto.createHash('sha256');
  const lenBuf = Buffer.alloc(8);
  for (const file of sorted) {
    const pathBytes = Buffer.from(file.path, 'utf8');
    const contentBytes = Buffer.isBuffer(file.content)
      ? file.content
      : Buffer.from(file.content, 'base64');
    lenBuf.writeBigUInt64BE(BigInt(pathBytes.length));
    hash.update(lenBuf);
    hash.update(pathBytes);
    lenBuf.writeBigUInt64BE(BigInt(contentBytes.length));
    hash.update(lenBuf);
    hash.update(contentBytes);
  }
  return `sha256-${hash.digest('hex')}`;
}

function packStandaloneBundle(pkgDir, outPath) {
  const entries = collectFiles(pkgDir).sort((a, b) => (a.relPath < b.relPath ? -1 : a.relPath > b.relPath ? 1 : 0));
  const rawFiles = entries.map(({ relPath, fullPath }) => ({
    path: relPath,
    content: fs.readFileSync(fullPath),
  }));
  const digest = computePackageDigest(rawFiles);
  const files = rawFiles.map((f) => ({
    path: f.path,
    content: f.content.toString('base64'),
  }));
  const payload = {
    schemaVersion: 1,
    digest,
    files,
  };
  fs.writeFileSync(outPath, JSON.stringify(payload), 'utf8');
  return { fileCount: files.length, digest };
}

export function main() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(PKG_DIR, { recursive: true });

  const pkgJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const manifestRaw = fs.readFileSync(path.join(ROOT, 'maka.extension.json'), 'utf8');
  const manifest = JSON.parse(manifestRaw);

  if (manifest.version !== pkgJson.version) {
    throw new Error(`Version mismatch: maka.extension.json (${manifest.version}) != package.json (${pkgJson.version})`);
  }
  const manifestBytes = Buffer.byteLength(manifestRaw, 'utf8');
  if (manifestBytes > MAX_MANIFEST_BYTES) {
    throw new Error(`maka.extension.json exceeds 1 MiB limit (${manifestBytes} bytes)`);
  }

  const makaBin = findMakaBin();

  console.log('1. Building room host bundle -> dist/room.host.js');
  buildHostBundle();
  console.log(`   dist/room.host.js: ${fs.statSync(HOST_OUT).size.toLocaleString()} bytes`);

  console.log('2. Building self-contained offline 2.5D WebView bundle -> web/index.html');
  buildWebViewHtml();
  console.log(`   web/index.html: ${fs.statSync(WEB_HTML_OUT).size.toLocaleString()} bytes [offline-webview]`);

  console.log('3. Assembling plugin package directory...');
  fs.mkdirSync(path.join(PKG_DIR, 'dist'), { recursive: true });
  fs.mkdirSync(path.join(PKG_DIR, 'web'), { recursive: true });
  fs.copyFileSync(HOST_OUT, path.join(PKG_DIR, 'dist', 'room.host.js'));
  fs.copyFileSync(WEB_HTML_OUT, path.join(PKG_DIR, 'web', 'index.html'));
  fs.writeFileSync(path.join(PKG_DIR, 'maka.extension.json'), JSON.stringify(manifest), 'utf8');

  for (const skillDir of manifest.skills ?? []) {
    const srcSkill = path.join(ROOT, skillDir);
    if (!fs.existsSync(path.join(srcSkill, 'SKILL.md'))) {
      throw new Error(`Skill directory ${skillDir} is missing SKILL.md`);
    }
    copyTree(srcSkill, path.join(PKG_DIR, skillDir));
  }

  for (const space of manifest.roomSpaces ?? []) {
    for (const field of ['hostEntry', 'uiEntry']) {
      const target = path.join(PKG_DIR, space[field]);
      if (!fs.existsSync(target)) {
        throw new Error(`Room space "${space.id}" ${field} missing: ${space[field]}`);
      }
    }
  }

  console.log('4. Exporting plugin.maka-plugin archive...');
  let packedByMaka = false;
  if (makaBin && process.env.MAKA_STANDALONE_PACK !== '1') {
    try {
      execFileSync(makaBin, ['application', 'export-package', '--package', PKG_DIR, '--output', BUNDLE_OUT], {
        cwd: ROOT,
        stdio: 'inherit',
      });
      packedByMaka = true;
    } catch {
      console.log('   maka export-package unavailable; falling back to Rust-compatible standalone packer.');
    }
  }
  if (!packedByMaka) {
    const packed = packStandaloneBundle(PKG_DIR, BUNDLE_OUT);
    console.log(`   packed ${packed.fileCount} files (digest ${packed.digest})`);
  }

  const bundleSize = fs.statSync(BUNDLE_OUT).size;
  console.log(`   dist/plugin.maka-plugin: ${bundleSize.toLocaleString()} bytes`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
