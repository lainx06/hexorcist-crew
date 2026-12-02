import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// ── helpers ────────────────────────────────────────────────────────────────

const REQUIRED_FIELDS = [
  'name', 'version', 'displayName', 'description', 'author',
  'license', 'tags', 'agents', 'skills', 'mcpServers', 'crons', 'contributes',
];

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico',
  '.woff', '.woff2', '.ttf', '.eot', '.otf',
  '.zip', '.gz', '.tar', '.bin', '.exe', '.dll', '.so', '.node',
]);

const BANNED_WORD_RE = /\b(safe|secure|guaranteed|certified|real-time|first|unique|shortest)\b/i;

// ── check functions (exported for unit / property tests) ──────────────────

export function checkRequiredFields(manifest) {
  const missing = REQUIRED_FIELDS.filter(f => !(f in manifest));
  return { ok: missing.length === 0, missing };
}

export function checkSemver(version) {
  return { ok: /^\d+\.\d+\.\d+$/.test(version) };
}

export function checkFilePaths(manifest, appRoot) {
  const missing = [];

  for (const p of (manifest.agents ?? [])) {
    const abs = path.resolve(appRoot, p);
    if (!fs.existsSync(abs)) missing.push(p);
  }

  for (const p of (manifest.skills ?? [])) {
    const abs = path.resolve(appRoot, p);
    if (!fs.existsSync(abs)) missing.push(p);
  }

  for (const cron of (manifest.crons ?? [])) {
    if (cron.agent) {
      const abs = path.resolve(appRoot, 'agents', cron.agent + '.json');
      if (!fs.existsSync(abs)) missing.push('agents/' + cron.agent + '.json');
    }
  }

  return { ok: missing.length === 0, missing };
}

export function checkCronExpr(expr) {
  if (typeof expr !== 'string') return { ok: false };
  const tokens = expr.trim().split(/\s+/).filter(Boolean);
  return { ok: tokens.length === 5 };
}
export function checkAutoSend(manifest) {
  const bad = [];
  for (const cmd of (manifest?.contributes?.commands ?? [])) {
    if (cmd.autoSend === true && !cmd.argument) {
      bad.push(cmd.id ?? '(unknown)');
    }
  }
  return { ok: bad.length === 0, bad };
}

export function checkBannedWords(appRoot) {
  const violations = [];

  // Build the skip set (absolute paths / prefixes)
  const skipFiles = new Set([
    path.resolve(appRoot, 'scripts', 'validate.mjs'),
    path.resolve(appRoot, 'scripts', 'validate.test.mjs'),
    path.resolve(appRoot, 'hexorcist-root.txt'),
    path.resolve(appRoot, 'watch.json'),
    path.resolve(appRoot, '.env'),
  ]);
  const skipPrefixes = [
    path.resolve(appRoot, '.kiro') + path.sep,
    path.resolve(appRoot, 'node_modules') + path.sep,
    path.resolve(appRoot, 'dist') + path.sep,
    path.resolve(appRoot, '.git') + path.sep,
  ];

  function shouldSkip(absPath) {
    if (skipFiles.has(absPath)) return true;
    for (const prefix of skipPrefixes) {
      if (absPath.startsWith(prefix)) return true;
    }
    return false;
  }

  function isBinary(filePath) {
    return BINARY_EXTENSIONS.has(path.extname(filePath).toLowerCase());
  }

  function scanDir(dir) {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const abs = path.join(dir, entry.name);
      if (shouldSkip(abs + (entry.isDirectory() ? path.sep : ''))) continue;
      if (shouldSkip(abs)) continue;
      if (entry.isDirectory()) {
        scanDir(abs);
      } else if (entry.isFile() && !isBinary(abs)) {
        scanFile(abs);
      }
    }
  }

  function scanFile(absPath) {
    let text;
    try { text = fs.readFileSync(absPath, 'utf8'); } catch { return; }
    const lines = text.split(/\r?\n/);
    lines.forEach((line, i) => {
      if (BANNED_WORD_RE.test(line)) {
        violations.push({ file: absPath, lineNum: i + 1, line: line.trim() });
      }
      if (line.includes('C:\\Users')) {
        violations.push({ file: absPath, lineNum: i + 1, line: line.trim() });
      }
    });
  }

  scanDir(appRoot);
  return { ok: violations.length === 0, violations };
}

// ── main runner ────────────────────────────────────────────────────────────
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.dirname(__dirname);  // scripts/ -> repo root

let allOk = true;

function report(label, result) {
  if (result.ok) {
    console.log(`  ✓ ${label}`);
  } else {
    console.error(`  ✗ ${label}`);
    allOk = false;
  }
}

// Read app.json
let manifest;
try {
  manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, 'app.json'), 'utf8'));
} catch (e) {
  console.error('✗ Could not read app.json:', e.message);
  process.exit(1);
}

console.log('hexorcist-watch validator');
console.log('');

// 1. Required fields
const rf = checkRequiredFields(manifest);
report('Required fields', rf);
if (!rf.ok) console.error('    Missing:', rf.missing.join(', '));

// 2. Semver
const sv = checkSemver(manifest.version);
report(`Semver (${manifest.version})`, sv);

// 3. File paths
const fp = checkFilePaths(manifest, repoRoot);
report('File paths', fp);
if (!fp.ok) console.error('    Missing:', fp.missing.join(', '));

// 4. Cron expressions
let cronOk = true;
for (const cron of (manifest.crons ?? [])) {
  const ce = checkCronExpr(cron.cron_expr);
  if (!ce.ok) {
    console.error(`  ✗ Cron expr "${cron.name}": "${cron.cron_expr}" does not have 5 fields`);
    cronOk = false;
    allOk = false;
  }
}
if (cronOk) console.log('  ✓ Cron expressions');

// 5. Banned words
const bw = checkBannedWords(repoRoot);
report('Banned words / C:\\Users paths', bw);
if (!bw.ok) {
  for (const v of bw.violations) {
    console.error(`    ${v.file}:${v.lineNum}: ${v.line}`);
  }
}

// 6. autoSend requires argument
const as = checkAutoSend(manifest);
report('autoSend commands have argument', as);
if (!as.ok) console.error('    Commands missing argument:', as.bad.join(', '));

console.log('');
if (allOk) {
  console.log('All checks passed.');
  process.exit(0);
} else {
  console.error('One or more checks failed.');
  process.exit(1);
}
}
