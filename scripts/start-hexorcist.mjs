import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const appDir = path.dirname(fileURLToPath(import.meta.url));
// appDir is scripts/, so app root is one level up
const appRoot = path.dirname(appDir);

function log(msg) {
  try {
    fs.appendFileSync(path.join(os.tmpdir(), 'hexorcist-watch.log'), msg + os.EOL);
  } catch (_) {}
}

function fail(msg) {
  log(msg);
  process.exit(1);
}

// 1. Resolve Hexorcist root: env var (HEXORCIST_ROOT), then hexorcist-root.txt
let root;
if (process.env.HEXORCIST_ROOT) {
  root = path.resolve(process.env.HEXORCIST_ROOT);
} else {
  const txtPath = path.join(appRoot, 'hexorcist-root.txt');
  if (!fs.existsSync(txtPath)) {
    fail('hexorcist-watch: HEXORCIST_ROOT is not set and hexorcist-root.txt not found at ' + txtPath);
  }
  const line = fs.readFileSync(txtPath, 'utf8').trim().split(/\r?\n/)[0].trim();
  if (!line) {
    fail('hexorcist-watch: hexorcist-root.txt is empty');
  }
  root = path.resolve(line);
}

if (!fs.existsSync(root)) {
  fail('hexorcist-watch: Hexorcist root does not exist: ' + root);
}

// 2. Find tsx entry point — try standard path, fall back to package.json bin
let tsx = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');
if (!fs.existsSync(tsx)) {
  try {
    const pkgPath = path.join(root, 'node_modules', 'tsx', 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const bin = pkg.bin;
    const rel = typeof bin === 'string' ? bin : (bin && bin.tsx);
    if (rel) {
      tsx = path.join(path.dirname(pkgPath), rel);
    }
  } catch (_) {}
}

if (!fs.existsSync(tsx)) {
  fail('hexorcist-watch: tsx not found under ' + root + '/node_modules/tsx/');
}

// 3. Check entry point
const entry = path.join(root, 'mcp', 'bin.ts');
if (!fs.existsSync(entry)) {
  fail('hexorcist-watch: Hexorcist MCP entry not found: ' + entry);
}

// 4. Spawn
const env = { ...process.env, INIT_CWD: root };
const child = spawn(process.execPath, [tsx, '--no-deprecation', entry], {
  cwd: root,
  stdio: 'inherit',
  env,
});

child.on('error', (e) => {
  fail('hexorcist-watch: spawn failed: ' + e.message);
});

child.on('exit', (code) => {
  process.exit(code === null ? 1 : code);
});
