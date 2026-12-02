import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  checkRequiredFields,
  checkSemver,
  checkFilePaths,
  checkCronExpr,
  checkBannedWords,
  checkAutoSend,
} from './validate.mjs';

// ── checkRequiredFields ────────────────────────────────────────────────────

const ALL_FIELDS = {
  name: 'x', version: '0.1.0', displayName: 'X', description: 'x',
  author: 'x', license: 'MIT', tags: [], agents: [], skills: [],
  mcpServers: {}, crons: [], contributes: {},
};

test('checkRequiredFields: all fields present → ok', () => {
  assert.equal(checkRequiredFields(ALL_FIELDS).ok, true);
});

for (const field of Object.keys(ALL_FIELDS)) {
  test(`checkRequiredFields: missing ${field} → fail`, () => {
    const m = { ...ALL_FIELDS };
    delete m[field];
    const r = checkRequiredFields(m);
    assert.equal(r.ok, false);
    assert.ok(r.missing.includes(field));
  });
}

// ── checkSemver ────────────────────────────────────────────────────────────

test('checkSemver: 1.0.0 → ok', () => assert.equal(checkSemver('1.0.0').ok, true));
test('checkSemver: 0.1.0 → ok', () => assert.equal(checkSemver('0.1.0').ok, true));
test('checkSemver: 10.20.30 → ok', () => assert.equal(checkSemver('10.20.30').ok, true));
test('checkSemver: 1.0 → fail', () => assert.equal(checkSemver('1.0').ok, false));
test('checkSemver: v1.0.0 → fail', () => assert.equal(checkSemver('v1.0.0').ok, false));
test('checkSemver: 1.0.0-beta → fail', () => assert.equal(checkSemver('1.0.0-beta').ok, false));
test('checkSemver: empty string → fail', () => assert.equal(checkSemver('').ok, false));

// ── checkFilePaths ─────────────────────────────────────────────────────────

test('checkFilePaths: all paths exist → ok', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hvtest-'));
  // Create agents/foo.json and skills/bar
  fs.mkdirSync(path.join(dir, 'agents'));
  fs.writeFileSync(path.join(dir, 'agents', 'foo.json'), '{}');
  fs.mkdirSync(path.join(dir, 'skills', 'bar'), { recursive: true });
  const manifest = {
    agents: ['agents/foo.json'],
    skills: ['skills/bar'],
    crons: [{ agent: 'foo' }],
  };
  assert.equal(checkFilePaths(manifest, dir).ok, true);
  fs.rmSync(dir, { recursive: true });
});

test('checkFilePaths: missing agent path → fail', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hvtest-'));
  const manifest = {
    agents: ['agents/missing.json'],
    skills: [],
    crons: [],
  };
  const r = checkFilePaths(manifest, dir);
  assert.equal(r.ok, false);
  assert.ok(r.missing.length > 0);
  fs.rmSync(dir, { recursive: true });
});

// ── checkCronExpr ──────────────────────────────────────────────────────────

test('checkCronExpr: 5-field → ok', () => assert.equal(checkCronExpr('0 2 * * *').ok, true));
test('checkCronExpr: 3-field → fail', () => assert.equal(checkCronExpr('0 2 *').ok, false));
test('checkCronExpr: 6-field → fail', () => assert.equal(checkCronExpr('0 2 * * * extra').ok, false));
test('checkCronExpr: empty → fail', () => assert.equal(checkCronExpr('').ok, false));

// ── checkBannedWords ───────────────────────────────────────────────────────

test('checkBannedWords: banned word as whole word → violation', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hvtest-'));
  fs.writeFileSync(path.join(dir, 'test.md'), 'This software is safe to use.\n');
  const r = checkBannedWords(dir);
  assert.equal(r.ok, false);
  assert.ok(r.violations.length > 0);
  fs.rmSync(dir, { recursive: true });
});

test('checkBannedWords: banned word as substring (unsafe) → no violation', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hvtest-'));
  fs.writeFileSync(path.join(dir, 'test.md'), 'This is an unsafe operation.\n');
  const r = checkBannedWords(dir);
  assert.equal(r.ok, true, 'unsafe should not trigger the word-boundary match for "safe"');
  fs.rmSync(dir, { recursive: true });
});

test('checkBannedWords: mixed-case banned word → violation', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hvtest-'));
  fs.writeFileSync(path.join(dir, 'test.md'), 'This is SECURE.\n');
  const r = checkBannedWords(dir);
  assert.equal(r.ok, false);
  fs.rmSync(dir, { recursive: true });
});

test('checkBannedWords: C:\\Users path → violation', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hvtest-'));
  fs.writeFileSync(path.join(dir, 'test.md'), 'Path: C:\\Users\\someone\\file.txt\n');
  const r = checkBannedWords(dir);
  assert.equal(r.ok, false);
  fs.rmSync(dir, { recursive: true });
});

test('checkBannedWords: clean file → ok', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hvtest-'));
  fs.writeFileSync(path.join(dir, 'test.md'), 'No violations here.\n');
  const r = checkBannedWords(dir);
  assert.equal(r.ok, true);
  fs.rmSync(dir, { recursive: true });
});


// ── checkAutoSend ──────────────────────────────────────────────────────────

test('checkAutoSend: no autoSend commands -> ok', () => {
  const manifest = {
    contributes: {
      commands: [
        { id: 'cmd-a', title: 'A', prompt: 'Do A.' },
        { id: 'cmd-b', title: 'B', prompt: 'Do B.', argument: { kind: 'text' } },
      ],
    },
  };
  assert.equal(checkAutoSend(manifest).ok, true);
});

test('checkAutoSend: autoSend with argument -> ok', () => {
  const manifest = {
    contributes: {
      commands: [
        { id: 'cmd-c', title: 'C', prompt: 'Do {argument}.', autoSend: true, argument: { kind: 'text' } },
      ],
    },
  };
  assert.equal(checkAutoSend(manifest).ok, true);
});

test('checkAutoSend: autoSend without argument -> fail, reports id', () => {
  const manifest = {
    contributes: {
      commands: [
        { id: 'check-crosswalk', title: 'Check crosswalk', prompt: 'Run check.', autoSend: true },
      ],
    },
  };
  const r = checkAutoSend(manifest);
  assert.equal(r.ok, false);
  assert.ok(r.bad.includes('check-crosswalk'));
});
// ══════════════════════════════════════════════════════════════════════════
// PROPERTY-BASED TESTS (fast-check + node:test)
// Each property runs with numRuns: 100

// ── checkAutoSend ──────────────────────────────────────────────────────────

test('checkAutoSend: no autoSend commands -> ok', () => {
  const manifest = {
    contributes: {
      commands: [
        { id: 'cmd-a', title: 'A', prompt: 'Do A.' },
        { id: 'cmd-b', title: 'B', prompt: 'Do B.', argument: { kind: 'text' } },
      ],
    },
  };
  assert.equal(checkAutoSend(manifest).ok, true);
});

test('checkAutoSend: autoSend with argument -> ok', () => {
  const manifest = {
    contributes: {
      commands: [
        { id: 'cmd-c', title: 'C', prompt: 'Do {argument}.', autoSend: true, argument: { kind: 'text' } },
      ],
    },
  };
  assert.equal(checkAutoSend(manifest).ok, true);
});

test('checkAutoSend: autoSend without argument -> fail, reports id', () => {
  const manifest = {
    contributes: {
      commands: [
        { id: 'check-crosswalk', title: 'Check crosswalk', prompt: 'Run check.', autoSend: true },
      ],
    },
  };
  const r = checkAutoSend(manifest);
  assert.equal(r.ok, false);
  assert.ok(r.bad.includes('check-crosswalk'));
});
// ══════════════════════════════════════════════════════════════════════════

import fc from 'fast-check';

// Helper: the twelve required field names
const REQUIRED_FIELD_NAMES = [
  'name', 'version', 'displayName', 'description', 'author',
  'license', 'tags', 'agents', 'skills', 'mcpServers', 'crons', 'contributes',
];

// Placeholder tests will be filled in by tasks 8.2–8.7
// (This section establishes the import and constant; individual properties follow.)

// Feature: hexorcist-watch, Property 1: Required-field completeness
// For any app.json object, the validator passes iff all 12 required fields are present.
test('Property 1: required-field completeness', () => {
  fc.assert(
    fc.property(
      fc.subarray(REQUIRED_FIELD_NAMES, { minLength: 0, maxLength: REQUIRED_FIELD_NAMES.length }),
      (presentFields) => {
        const manifest = Object.fromEntries(presentFields.map(f => [f, 'x']));
        const result = checkRequiredFields(manifest);
        const hasAll = REQUIRED_FIELD_NAMES.every(f => f in manifest);
        return result.ok === hasAll;
      }
    ),
    { numRuns: 100 }
  );
});

// Feature: hexorcist-watch, Property 2: Semver validity
// checkSemver passes iff the string matches ^\d+\.\d+\.\d+$
test('Property 2: semver validity', () => {
  fc.assert(
    fc.property(fc.string(), (s) => {
      const result = checkSemver(s);
      const expected = /^\d+\.\d+\.\d+$/.test(s);
      return result.ok === expected;
    }),
    { numRuns: 100 }
  );
});

// Feature: hexorcist-watch, Property 3: Path existence check
// checkFilePaths passes iff every referenced path exists on disk.
test('Property 3: path existence check', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hvprop-'));
  fs.mkdirSync(path.join(dir, 'agents'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'skills'), { recursive: true });

  try {
    fc.assert(
      fc.property(
        fc.array(fc.boolean(), { minLength: 1, maxLength: 5 }),
        (existFlags) => {
          // Create or clean files for each flag
          const agentPaths = existFlags.map((exists, i) => {
            const rel = `agents/agent${i}.json`;
            const abs = path.join(dir, rel);
            if (exists) {
              fs.writeFileSync(abs, '{}');
            } else {
              try { fs.unlinkSync(abs); } catch (_) {}
            }
            return rel;
          });
          const manifest = { agents: agentPaths, skills: [], crons: [] };
          const result = checkFilePaths(manifest, dir);
          const allExist = existFlags.every(Boolean);
          return result.ok === allExist;
        }
      ),
      { numRuns: 100 }
    );
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});

// Feature: hexorcist-watch, Property 4: Cron expression field count
// checkCronExpr passes iff splitting on whitespace yields exactly 5 tokens.
test('Property 4: cron expression field count', () => {
  fc.assert(
    fc.property(
      fc.array(fc.stringMatching(/^[^\s]+$/), { minLength: 1, maxLength: 8 }),
      (tokens) => {
        const expr = tokens.join(' ');
        const result = checkCronExpr(expr);
        return result.ok === (tokens.length === 5);
      }
    ),
    { numRuns: 100 }
  );
});

// Feature: hexorcist-watch, Property 5: Banned-word word-boundary detection
// The scanner reports a violation iff the banned word appears at a word boundary.
test('Property 5: banned-word word-boundary detection', () => {
  const bannedWords = ['safe', 'secure', 'guaranteed', 'certified', 'unique', 'shortest'];
  fc.assert(
    fc.property(
      fc.constantFrom(...bannedWords),
      fc.boolean(), // true = word boundary (violation expected), false = substring only
      fc.string({ minLength: 1, maxLength: 10, unit: 'grapheme' }).filter(s => /^[a-z]+$/.test(s)),
      (word, asWholeWord, prefix) => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hvprop-'));
        try {
          const content = asWholeWord
            ? `start ${word} end\n`               // word boundary → violation
            : `start ${prefix}${word}${prefix} end\n`; // embedded → no violation
          fs.writeFileSync(path.join(dir, 'test.md'), content);
          const r = checkBannedWords(dir);
          if (asWholeWord) {
            return r.ok === false; // expected: violation
          } else {
            // Only a non-violation if the prefix makes it not a word boundary
            // (prefix is lowercase letters so it extends the word)
            return r.ok === true;
          }
        } finally {
          fs.rmSync(dir, { recursive: true });
        }
      }
    ),
    { numRuns: 100 }
  );
});

// Feature: hexorcist-watch, Property 6: Exclusion-list skip
// The scanner never reports violations for excluded paths, regardless of content.
test('Property 6: exclusion-list skip', () => {
  const excludedRelPaths = [
    'scripts/validate.mjs',
    'scripts/validate.test.mjs',
    '.kiro/some-spec.md',
    'node_modules/some-pkg/README.md',
    'dist/bundle.js',
    '.git/COMMIT_EDITMSG',
  ];
  fc.assert(
    fc.property(
      fc.constantFrom(...excludedRelPaths),
      fc.constantFrom('safe', 'secure', 'guaranteed', 'certified', 'unique', 'shortest'),
      (relPath, bannedWord) => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hvprop-'));
        try {
          const absPath = path.join(dir, relPath);
          fs.mkdirSync(path.dirname(absPath), { recursive: true });
          fs.writeFileSync(absPath, `This is ${bannedWord} and also C:\\Users\\test\n`);
          const r = checkBannedWords(dir);
          return r.ok === true; // excluded file must never trigger a violation
        } finally {
          fs.rmSync(dir, { recursive: true });
        }
      }
    ),
    { numRuns: 100 }
  );
});
