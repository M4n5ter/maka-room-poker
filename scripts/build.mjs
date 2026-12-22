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
const UI_BUILD_DIR = path.join(DIST, 'ui-build');
const HOST_OUT = path.join(DIST, 'room.host.js');
const UI_OUT = path.join(DIST, 'room.ui.js');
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

// Standalone JSX-to-JS compiler used only when the native maka UI compiler is unavailable.
// Handles uppercase component tags without colliding with TypeScript generic parameters.
function transformJsxToCreateElement(source) {
  const n = source.length;
  let out = '';
  let i = 0;

  function isIdentStart(ch) {
    return (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z') || ch === '_' || ch === '$';
  }
  function isIdentChar(ch) {
    return isIdentStart(ch) || (ch >= '0' && ch <= '9');
  }
  function isUpper(ch) {
    return ch >= 'A' && ch <= 'Z';
  }
  function skipWs() {
    while (i < n && /\s/.test(source[i])) i++;
  }

  function prevNonWsChar(str) {
    for (let k = str.length - 1; k >= 0; k--) {
      const ch = str[k];
      if (!/\s/.test(ch)) return ch;
    }
    return '';
  }

  function prevWord(str) {
    let end = str.length - 1;
    while (end >= 0 && /\s/.test(str[end])) end--;
    let start = end;
    while (start >= 0 && isIdentChar(str[start])) start--;
    return str.slice(start + 1, end + 1);
  }

  function canStartJsx(acc) {
    const ch = prevNonWsChar(acc);
    if (!ch) return true;
    if ('(=,:?[&|!{;'.includes(ch)) return true;
    if (ch === '>' && acc.trimEnd().endsWith('=>')) return true;
    const w = prevWord(acc);
    return w === 'return' || w === 'case' || w === 'default';
  }

  function consumeString(quote) {
    let s = quote;
    i++;
    while (i < n) {
      const ch = source[i];
      s += ch;
      i++;
      if (ch === '\\' && i < n) {
        s += source[i];
        i++;
        continue;
      }
      if (ch === quote) break;
    }
    return s;
  }

  function consumeTemplate() {
    let s = '`';
    i++;
    while (i < n) {
      const ch = source[i];
      if (ch === '\\' && i + 1 < n) {
        s += ch + source[i + 1];
        i += 2;
        continue;
      }
      if (ch === '$' && source[i + 1] === '{') {
        s += '${';
        i += 2;
        s += parseExpressionUntil('}');
        s += '}';
        continue;
      }
      s += ch;
      i++;
      if (ch === '`') break;
    }
    return s;
  }

  function consumeLineComment() {
    let s = '';
    while (i < n && source[i] !== '\n') {
      s += source[i++];
    }
    return s;
  }

  function consumeBlockComment() {
    let s = '/*';
    i += 2;
    while (i < n) {
      if (source[i] === '*' && source[i + 1] === '/') {
        s += '*/';
        i += 2;
        break;
      }
      s += source[i++];
    }
    return s;
  }

  function parseExpressionUntil(closingChar) {
    let acc = '';
    let braceDepth = 0;
    let parenDepth = 0;
    let bracketDepth = 0;
    while (i < n) {
      const ch = source[i];
      if (ch === '"' || ch === "'") {
        acc += consumeString(ch);
        continue;
      }
      if (ch === '`') {
        acc += consumeTemplate();
        continue;
      }
      if (ch === '/' && source[i + 1] === '/') {
        acc += consumeLineComment();
        continue;
      }
      if (ch === '/' && source[i + 1] === '*') {
        acc += consumeBlockComment();
        continue;
      }
      if (ch === '{') {
        braceDepth++;
        acc += ch;
        i++;
        continue;
      }
      if (ch === '}') {
        if (closingChar === '}' && braceDepth === 0) {
          i++;
          return acc;
        }
        braceDepth--;
        acc += ch;
        i++;
        continue;
      }
      if (ch === '(') {
        parenDepth++;
        acc += ch;
        i++;
        continue;
      }
      if (ch === ')') {
        parenDepth--;
        acc += ch;
        i++;
        continue;
      }
      if (ch === '[') {
        bracketDepth++;
        acc += ch;
        i++;
        continue;
      }
      if (ch === ']') {
        bracketDepth--;
        acc += ch;
        i++;
        continue;
      }
      if (ch === '<' && isUpper(source[i + 1] ?? '') && canStartJsx(acc)) {
        acc += parseJsxElement();
        continue;
      }
      acc += ch;
      i++;
    }
    return acc;
  }

  function parseJsxElement() {
    i++; // '<'
    let tag = '';
    while (i < n && (isIdentChar(source[i]) || source[i] === '.')) {
      tag += source[i++];
    }

    const propEntries = [];
    while (i < n) {
      skipWs();
      if (source[i] === '/' && source[i + 1] === '>') {
        i += 2;
        const propsObj = propEntries.length > 0 ? `{ ${propEntries.join(', ')} }` : 'null';
        return `__nsh_h(${tag}, ${propsObj})`;
      }
      if (source[i] === '>') {
        i++;
        break;
      }
      if (source[i] === '{' && source.slice(i, i + 4) === '{...') {
        i += 4;
        const spreadExpr = parseExpressionUntil('}');
        propEntries.push(`...${spreadExpr.trim()}`);
        continue;
      }
      let attrName = '';
      while (i < n && (isIdentChar(source[i]) || source[i] === '-')) {
        attrName += source[i++];
      }
      if (!attrName) {
        throw new Error(`Unexpected token in JSX <${tag}> near: ${source.slice(i, i + 30)}`);
      }
      skipWs();
      let attrVal = 'true';
      if (source[i] === '=') {
        i++;
        skipWs();
        if (source[i] === '"' || source[i] === "'") {
          attrVal = consumeString(source[i]);
        } else if (source[i] === '{') {
          i++;
          attrVal = parseExpressionUntil('}').trim();
        } else {
          throw new Error(`Invalid JSX attribute value for ${attrName} in <${tag}>`);
        }
      }
      const keyStr = attrName.includes('-') ? JSON.stringify(attrName) : attrName;
      propEntries.push(`${keyStr}: ${attrVal}`);
    }

    const children = [];
    while (i < n) {
      if (source[i] === '<' && source[i + 1] === '/') {
        i += 2;
        let closeTag = '';
        while (i < n && source[i] !== '>') {
          closeTag += source[i++];
        }
        i++; // '>'
        if (closeTag.trim() !== tag) {
          throw new Error(`Mismatched JSX closing tag: expected </${tag}>, got </${closeTag.trim()}>`);
        }
        break;
      }
      if (source[i] === '<' && isUpper(source[i + 1] ?? '')) {
        children.push(parseJsxElement());
        continue;
      }
      if (source[i] === '{') {
        i++;
        const expr = parseExpressionUntil('}').trim();
        if (expr && !(expr.startsWith('/*') && expr.endsWith('*/'))) {
          children.push(expr);
        }
        continue;
      }
      let textChunk = '';
      while (i < n && source[i] !== '<' && source[i] !== '{') {
        textChunk += source[i++];
      }
      const normalized = textChunk.replace(/\s+/g, ' ');
      if (normalized.trim().length > 0) {
        children.push(JSON.stringify(normalized.trim()));
      }
    }

    const propsObj = propEntries.length > 0 ? `{ ${propEntries.join(', ')} }` : 'null';
    if (children.length === 0) {
      return `__nsh_h(${tag}, ${propsObj})`;
    }
    return `__nsh_h(${tag}, ${propsObj}, ${children.join(', ')})`;
  }

  while (i < n) {
    const ch = source[i];
    if (ch === '"' || ch === "'") {
      out += consumeString(ch);
      continue;
    }
    if (ch === '`') {
      out += consumeTemplate();
      continue;
    }
    if (ch === '/' && source[i + 1] === '/') {
      out += consumeLineComment();
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      out += consumeBlockComment();
      continue;
    }
    if (ch === '<' && isUpper(source[i + 1] ?? '') && canStartJsx(out)) {
      out += parseJsxElement();
      continue;
    }
    out += ch;
    i++;
  }

  return out;
}

function buildHostBundle() {
  const parts = [
    '// Self-contained Maka Room Space Host bundle (generated by scripts/build.mjs)',
    compileTsFragment('src/engine/cards.ts'),
    compileTsFragment('src/engine/evaluator.ts'),
    compileTsFragment('src/engine/pots.ts'),
    compileTsFragment('src/engine/datagram.ts'),
    compileTsFragment('src/engine/table.ts'),
    compileTsFragment('src/room.host.ts', true),
    'export {',
    '  cardToIndex, indexToCard, createSeededRng, createShuffledDeck,',
    '  HAND_CATEGORIES, evaluateBestHand, compareHands,',
    '  buildSidePots, settlePots,',
    '  CHIP_DRAG_DATAGRAM_VERSION, CHIP_DRAG_DATAGRAM_BYTES, encodeChipDragDatagram, decodeChipDragDatagram,',
    '  createInitialTableState, getTurnToken, sitDown, standUp, rebuy, startHand, applyBettingAction, projectForSeat,',
    '};',
    '',
  ];
  const bundled = parts.join('\n');
  fs.writeFileSync(HOST_OUT, bundled, 'utf8');
  execFileSync(process.execPath, ['--check', HOST_OUT], { stdio: 'inherit' });
  return HOST_OUT;
}

function buildUiBundle(makaBin) {
  if (makaBin) {
    const raw = execFileSync(
      makaBin,
      ['application', 'build-ui', '--entry', path.join(ROOT, 'src/room.ui.tsx'), '--output', UI_BUILD_DIR],
      { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
    );
    const uiManifest = JSON.parse(raw);
    const compiledPath = path.isAbsolute(uiManifest.module)
      ? uiManifest.module
      : path.resolve(ROOT, uiManifest.module);
    fs.copyFileSync(compiledPath, UI_OUT);
    execFileSync(process.execPath, ['--check', UI_OUT], { stdio: 'inherit' });
    return { mode: 'native (maka application build-ui)', path: UI_OUT };
  }

  const rawUi = fs.readFileSync(path.join(ROOT, 'src/room.ui.tsx'), 'utf8');
  const jsxConverted = transformJsxToCreateElement(rawUi);
  const strippedUi = stripTypeScriptTypes(jsxConverted, { mode: 'strip' });

  let nshImport = '';
  const uiBody = stripLocalImports(
    strippedUi.replace(/^import\s+[\s\S]*?from\s+['"]nsh['"];?\n?/m, (m) => {
      nshImport = m.trim();
      return '';
    }),
  ).trim();

  const bundled = [
    '// Self-contained Maka Room Space UI bundle (standalone fallback generated by scripts/build.mjs)',
    nshImport || "import { Canvas, Text, View, cleanup, computed, effect, locale as nshLocale, mount, signal } from 'nsh';",
    '',
    'function __nsh_h(type, props, ...children) {',
    '  const flat = children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false);',
    '  const merged = props ? { ...props } : {};',
    '  if (flat.length === 1) merged.children = flat[0];',
    '  else if (flat.length > 1) merged.children = flat;',
    '  return typeof type === "function" ? type(merged) : { type, props: merged };',
    '}',
    '',
    compileTsFragment('src/engine/datagram.ts'),
    compileTsFragment('src/i18n.ts'),
    compileTsFragment('src/ui/table-canvas.ts'),
    '// --- src/room.ui.tsx ---',
    uiBody,
    '',
  ].join('\n');

  fs.writeFileSync(UI_OUT, bundled, 'utf8');
  execFileSync(process.execPath, ['--check', UI_OUT], { stdio: 'inherit' });
  return { mode: 'standalone fallback (no maka CLI on PATH)', path: UI_OUT };
}

function copyTree(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir)) {
    if (entry.startsWith('.')) continue;
    const src = path.join(srcDir, entry);
    const dst = path.join(dstDir, entry);
    const stat = fs.lstatSync(src);
    if (stat.isSymbolicLink()) {
      throw new Error(`Symlinks are not allowed in plugin packages: ${src}`);
    }
    if (stat.isDirectory()) {
      copyTree(src, dst);
    } else if (stat.isFile()) {
      fs.copyFileSync(src, dst);
    }
  }
}

function collectFiles(baseDir, currentDir = baseDir, acc = []) {
  for (const entry of fs.readdirSync(currentDir)) {
    const full = path.join(currentDir, entry);
    const stat = fs.lstatSync(full);
    if (stat.isDirectory()) {
      collectFiles(baseDir, full, acc);
    } else if (stat.isFile()) {
      const rel = path.relative(baseDir, full).split(path.sep).join('/');
      acc.push({ rel, full });
    }
  }
  // Exact JS UTF-16 code-unit order, matching platform/packages/src/lib.rs content_digest().
  acc.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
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
  const entries = collectFiles(pkgDir);
  const rawFiles = entries.map(({ rel, full }) => ({
    path: rel,
    content: fs.readFileSync(full),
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

function main() {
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

  console.log('2. Building room UI bundle -> dist/room.ui.js');
  const uiRes = buildUiBundle(makaBin);
  console.log(`   dist/room.ui.js: ${fs.statSync(UI_OUT).size.toLocaleString()} bytes [${uiRes.mode}]`);

  console.log('3. Assembling plugin package directory...');
  fs.mkdirSync(path.join(PKG_DIR, 'dist'), { recursive: true });
  fs.copyFileSync(HOST_OUT, path.join(PKG_DIR, 'dist', 'room.host.js'));
  fs.copyFileSync(UI_OUT, path.join(PKG_DIR, 'dist', 'room.ui.js'));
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
      const rel = space[field];
      if (!rel || !fs.existsSync(path.join(PKG_DIR, rel))) {
        throw new Error(`Room space "${space.id}" is missing declared ${field}: ${rel}`);
      }
    }
  }

  console.log('4. Exporting plugin.maka-plugin archive...');
  if (makaBin && process.env.MAKA_STANDALONE_PACK !== '1') {
    execFileSync(makaBin, ['application', 'export-package', '--package', PKG_DIR, '--output', BUNDLE_OUT], {
      cwd: ROOT,
      stdio: 'inherit',
    });
  } else {
    const packed = packStandaloneBundle(PKG_DIR, BUNDLE_OUT);
    console.log(`   packed ${packed.fileCount} files (digest ${packed.digest})`);
  }

  const bundleSize = fs.statSync(BUNDLE_OUT).size;
  console.log(`   dist/plugin.maka-plugin: ${bundleSize.toLocaleString()} bytes`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
