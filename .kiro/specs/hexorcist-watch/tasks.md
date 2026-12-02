# Implementation Plan: hexorcist-watch

## Overview

Create the hexorcist-watch Kiro Crew App Kit package. The package wires the Hexorcist MCP server into Crew via an app manifest, an agent, a skill, a launcher script, two Command Bar commands, and a nightly cron job. A validation script enforces structural correctness. No build step is required; the app is pure configuration and scripts.

Tasks are ordered so each step is independently verifiable. Required tasks 1–7 come first, then the manual acceptance step (Requirement 9), then the optional UI page (Requirement 8).

---

## Tasks

- [x] 1. Bootstrap the repository
  - [x] 1.1 Create `package.json`
    - `name`: `"hexorcist-watch"`, `version`: `"0.1.0"`, `type`: `"module"`
    - `scripts`: `{ "test": "node scripts/validate.mjs", "test:props": "node --test scripts/validate.test.mjs" }`
    - `devDependencies`: `{ "fast-check": "^3.0.0" }`
    - _Requirements: 7.1_

  - [x] 1.2 Create `LICENSE` and `.gitignore`
    - `LICENSE`: MIT license text, copyright holder `lainx06`, current year
    - `.gitignore`: exclude `node_modules/`, `dist/`, `watch.json`, `.env`, `hexorcist-root.txt`
    - _Requirements: 6.1, 6.2, 4.3_

- [x] 2. Create the app manifest
  - [x] 2.1 Create `app.json`
    - Top-level fields: `name` `"hexorcist-watch"`, `version` `"0.1.0"`, `displayName` `"Hexorcist Watch"`, `description` `"Check ATmega328P firmware with Hexorcist's seeded gremlins from Kiro Crew."`, `author` `"lainx06"`, `license` `"MIT"`, `tags` `["firmware", "testing", "embedded"]`
    - `platform.os`: `["windows", "macos", "linux"]` — if Crew rejects `"windows"` during Requirement 9, fall back to `["macos", "linux"]` and document the limitation
    - `permissions`: `{ "cron": true }`
    - `agents`: `["agents/gremlin-watch.json"]`
    - `skills`: `["skills/hexorcist-check"]`
    - `mcpServers.hexorcist`: `{ "command": "node", "args": ["scripts/start-hexorcist.mjs"], "env": {} }`
    - `crons`: one entry — `name` `"nightly-gremlins"`, `cron_expr` `"0 2 * * *"`, `enabled` `false`, `agent` `"gremlin-watch"`, `message`: `"Read watch.json. For each entry where enabled is true, extract only the check-tool keys (example, fixed, hex, pins, rules, gremlins, runs, seed, runMs) — never pass enabled, name, _comment, or _comment_* keys — then call the hexorcist check tool once per entry. Post one line per entry: <name or path> — <VERDICT>. Use the Verdict word exactly as returned by the tool."`
    - `contributes.commands`: two entries:
      - `{ "id": "check-firmware", "title": "Check firmware with Hexorcist", "prompt": "Ask me which bundled example (crosswalk, garage, or heartbeat) or .hex file path to check, then run the hexorcist check tool and report the full result." }`
      - `{ "id": "check-crosswalk", "title": "Check the crosswalk example", "prompt": "Use the hexorcist check tool to check the crosswalk example (buggy build). Report the full result including verdict, try count, run count, and move counts exactly as returned by the tool.", "autoSend": true }`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.9_

- [x] 3. Create the MCP launcher script
  - [x] 3.1 Create `scripts/start-hexorcist.mjs`
    - ES module; must run on Windows without a shell wrapper
    - Resolve Hexorcist root directory in order:
      1. `process.env.HEXORCIST_ROOT` (via `path.resolve`)
      2. `hexorcist-root.txt` in the app root directory (located via `import.meta.url`), read as a single trimmed line
    - If neither source yields a valid directory path, write one diagnostic line to `os.tmpdir()/hexorcist-watch.log` and `process.exit(1)`
    - Locate the `tsx` entry point: try `<root>/node_modules/tsx/dist/cli.mjs` first; if missing, read `<root>/node_modules/tsx/package.json` → `bin` field (string or object with `tsx` key) and resolve the relative path from `node_modules/tsx/`
    - If the entry point `<root>/mcp/bin.ts` or the resolved `tsx` path does not exist, log and exit 1
    - Spawn: `process.execPath [tsx, "--no-deprecation", "<root>/mcp/bin.ts"]` with `cwd: root`, `stdio: "inherit"`, `env: { ...process.env, INIT_CWD: root }`
    - Forward child exit code: `child.on("exit", c => process.exit(c === null ? 1 : c))`
    - On spawn error: log and exit 1
    - _Requirements: 1.4, 1.8_

- [x] 4. Create the agent and skill
  - [x] 4.1 Create `agents/gremlin-watch.json`
    - Fields: `name` `"gremlin-watch"`, `model` `"auto"`, `description` `"Runs Hexorcist firmware checks on demand and on the nightly schedule."`, `prompt` (see below), `tools` `["@kirocrew-core", "hexorcist"]`
    - `prompt`: `"You are a firmware test agent. You use only the Hexorcist MCP server's tools — 'capabilities' and 'check' — to produce verdicts. You must never compute, guess, or summarise a verdict yourself. The only valid verdicts are the three strings returned by the check tool: BROKE, HELD, and COULDN'T TELL. Report them exactly as the tool returns them. Before any check in a session, call the capabilities tool once to confirm the available gremlins and rule forms."`
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 4.2 Create `skills/hexorcist-check/SKILL.md`
    - YAML frontmatter: `name: hexorcist-check`, `description` (brief), `triggers: [hexorcist, firmware, gremlin, hex]`, `always: false`
    - Section: **Before any check in a session** — call `capabilities` once per session before any `check` call
    - Section: **Calling the check tool** — either `example` (+ optional `fixed: true`) or all three of `hex`, `pins`, `rules`; optional fields `gremlins`, `runs`, `seed`, `runMs`
    - Section: **Keys passed to check** — the nine allowed keys: `example`, `fixed`, `hex`, `pins`, `rules`, `gremlins`, `runs`, `seed`, `runMs`; explicitly list forbidden keys: `enabled`, `name`, `_comment`, any `_comment_*` key; note that the check schema uses `additionalProperties: false`; bundled example ids: `crosswalk`, `garage`, `heartbeat`
    - Section: **Verdict: BROKE** — report verdict word, violated rule text, try number and total run count, moves before and after, seed value, reduced move list if present
    - Section: **Verdict: HELD** — report verdict word and the tool's exact sentence (always ends with `"Not a proof."`)
    - Section: **Verdict: COULDN'T TELL** — report verdict word and the tool's reason verbatim
    - Section: **Constraints** — the three verdict words are `BROKE`, `HELD`, `COULDN'T TELL`; no other verdict string is valid; never invent, infer, or paraphrase a verdict
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [x] 5. Create data files
  - [x] 5.1 Create `watch.example.json`
    - Array with three entries:
      1. `{ "enabled": true, "example": "crosswalk" }` — buggy build, expected to BROKE
      2. `{ "enabled": true, "example": "crosswalk", "fixed": true }` — fixed build, expected to HELD
      3. Template entry with `"enabled": false`, `"_comment"` explaining purpose, plus `"hex"`, `"_comment_hex"`, `"pins"`, `"_comment_pins"`, `"rules"`, `"_comment_rules"`, `"gremlins"`, `"_comment_gremlins"`, `"runs"`, `"_comment_runs"`, `"_comment_seed"` (no `seed` key — `_comment_seed` only, explaining that omitting uses the built-in seed)
    - _Requirements: 4.1, 4.2_

- [x] 6. Create the validation script
  - [x] 6.1 Create `scripts/validate.mjs`
    - ES module; no external dependencies (Node.js built-ins only)
    - Implements five checks as pure functions that the main runner calls in order:
      1. **checkRequiredFields(manifest)**: verify all of `name`, `version`, `displayName`, `description`, `author`, `license`, `tags`, `agents`, `skills`, `mcpServers`, `crons`, `contributes` are present
      2. **checkSemver(version)**: accept if and only if the string matches `/^\d+\.\d+\.\d+$/`
      3. **checkFilePaths(manifest, appRoot)**: resolve and verify existence of paths in `agents[]`, `skills[]`, and `crons[*].agent` (resolved to `<agent>.json`); do NOT check `contributes.commands`
      4. **checkCronExpr(expr)**: accept if and only if splitting on whitespace yields exactly five non-empty tokens
      5. **checkBannedWords(appRoot)**: walk text files under `appRoot`; skip `scripts/validate.mjs`, `hexorcist-root.txt`, `watch.json`, `.env`, anything under `.kiro/`, `node_modules/`, `dist/`, `.git/`; for each file, scan each line for banned words using word-boundary regex `\b(safe|secure|guaranteed|certified|real-time|first|unique|shortest)\b` (case-insensitive); also check for `C:\Users` substrings; on violation, report filename and offending line and collect all violations
    - Main runner: read `app.json`, run all checks, print pass/fail summary, exit 0 on all pass, exit 1 on any failure
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7_

  - [x] 6.2 Write unit tests for `validate.mjs` checks
    - Use `node:test` only; create `scripts/validate.test.mjs`
    - `checkRequiredFields`: one test with all fields present (pass), one test per missing field (fail each)
    - `checkSemver`: valid strings `1.0.0`, `0.1.0`, `10.20.30` (pass); invalid `1.0`, `v1.0.0`, `1.0.0-beta`, empty string (fail each)
    - `checkFilePaths`: manifest pointing to real paths (pass), manifest with one non-existent path (fail)
    - `checkCronExpr`: 3-field string (fail), 5-field string (pass), 6-field string (fail), empty string (fail)
    - `checkBannedWords`: string containing a banned word as an exact word (fail), banned word as substring of a longer word e.g. `"unsafe"` (pass), mixed-case banned word (fail)
    - _Requirements: 7.2, 7.3, 7.4, 7.5, 7.6_

- [x] 7. Checkpoint — run `npm test`
  - Ensure `node scripts/validate.mjs` exits 0 and reports all checks passed.
  - If any check fails, fix the referenced file before proceeding.

- [x] 8. Write property-based tests
  - [x] 8.1 Create `scripts/validate.test.mjs` (property tests section)
    - Use `node:test` as the runner and `fast-check` as the PBT library; no other test frameworks
    - Each property uses `fc.assert(fc.property(...), { numRuns: 100 })`
    - Tag each test with a comment: `// Feature: hexorcist-watch, Property N: <property text>`

  - [x] 8.2 Write property test for required-field completeness (Property 1)
    - Generate objects with arbitrary subsets of the twelve required fields; assert the check passes if and only if all twelve are present
    - `// Feature: hexorcist-watch, Property 1: Required-field completeness`
    - **Validates: Requirements 7.2**

  - [x] 8.3 Write property test for semver validity (Property 2)
    - Generate arbitrary strings via `fc.string()`; assert the check passes if and only if the string matches `^\d+\.\d+\.\d+$`
    - `// Feature: hexorcist-watch, Property 2: Semver validity`
    - **Validates: Requirements 7.3**

  - [x] 8.4 Write property test for path existence (Property 3)
    - Generate sets of path strings where a random subset exists on disk (use `fs.mkdtempSync` / temp files in test setup); assert the check passes if and only if every path in the set exists
    - `// Feature: hexorcist-watch, Property 3: Path existence check`
    - **Validates: Requirements 1.3, 7.4**

  - [x] 8.5 Write property test for cron expression field count (Property 4)
    - Generate strings with 1–8 whitespace-separated tokens via `fc.array(fc.string({ minLength: 1 }), { minLength: 1, maxLength: 8 }).map(a => a.join(" "))`; assert pass if and only if token count === 5
    - `// Feature: hexorcist-watch, Property 4: Cron expression field count`
    - **Validates: Requirements 7.5**

  - [x] 8.6 Write property test for banned-word word-boundary detection (Property 5)
    - Generate strings embedding banned words as whole words (e.g. surrounded by spaces) and as substrings of longer words (e.g. prefixed/suffixed with letters); assert a violation is reported if and only if the banned word appears at a word boundary
    - `// Feature: hexorcist-watch, Property 5: Banned-word word-boundary detection`
    - **Validates: Requirements 7.6**

  - [x] 8.7 Write property test for exclusion-list skip (Property 6)
    - Generate excluded paths (`scripts/validate.mjs`, paths under `.kiro/`, `node_modules/`, `dist/`, `.git/`) with injected banned words as content; assert no violations are reported for any excluded path
    - `// Feature: hexorcist-watch, Property 6: Exclusion-list skip`
    - **Validates: Requirements 7.6**

- [x] 9. Create README.md
  - [x] 9.1 Write `README.md`
    - **What and why**: what hexorcist-watch does; why it exists (Crew lists powers but does not load them yet)
    - **Requirements**: Kiro Crew, Node.js 18 or later, local Hexorcist clone with `npm ci` completed
    - **Configuration**: how to supply `HEXORCIST_ROOT` — (a) set the env var before launching Crew, or (b) create `hexorcist-root.txt` in the app root with the absolute path on a single line; fallback: add the server manually in Crew under Customize → MCP Servers → Add Custom (name `hexorcist`, command `node`, args `[<root>/node_modules/tsx/dist/cli.mjs, --no-deprecation, <root>/mcp/bin.ts]`, env `INIT_CWD=<root>`)
    - **Installation**: install via dashboard (Install from local path) and via gateway REST API; how to enable the app
    - **Commands**: describe `check-firmware` (interactive prompt) and `check-crosswalk` (auto-sends, checks buggy crosswalk)
    - **Nightly schedule**: how to enable the `nightly-gremlins` cron job; that `watch.json` is a copy of `watch.example.json`; each field of the custom entry format (`hex`, `pins`, `rules`, `gremlins`, `runs`, `seed`); that disabled entries are skipped
    - **Verdicts**: define all three; state that HELD always includes the sentence ending `"Not a proof."`
    - **Limits**: emulation is not equivalent to running on a physical board; HELD is not a proof of correctness
    - **Example output**: crosswalk buggy → `BROKE, try 4 of 24, 8 moves → 3`; crosswalk fixed → `HELD` with the full tool sentence `"No violation found in 24 emulated runs of this gremlin set. Not a proof."`
    - **Footer**: `Built with Kiro for Kiroween 2026`
    - Do not use any of these words: safe, secure, guaranteed, certified, real-time, first, unique, shortest, nor any board-maker brand names
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9_

- [x] 10. Checkpoint — final pre-acceptance check
  - Run `npm test` and confirm exit 0.
  - Verify that every file listed in `app.json` (`agents/gremlin-watch.json`, `skills/hexorcist-check/`, `scripts/start-hexorcist.mjs`) exists on disk.
  - Confirm `watch.example.json`, `LICENSE`, `.gitignore`, and `README.md` are present.
  - Ensure all tests pass; ask the user if questions arise.

- [x] 11. Manual acceptance in Crew (Requirement 9)
  - This task is a manual verification checklist, not automated code. Complete after all code tasks pass.
  - [x] 11.1 Install and enable the app
    - Install hexorcist-watch in Kiro Crew on Windows via the dashboard (Install from local path). Confirm no errors.
    - Enable the app. Confirm no errors.
    - Record which MCP path was used (launcher `scripts/start-hexorcist.mjs` vs manual Add Custom entry) in the README example output section.
    - If Crew rejects `platform.os` containing `"windows"`, update `app.json` to `["macos", "linux"]` and document the limitation in the README.
    - _Requirements: 9.1_

  - [x] 11.2 Verify crosswalk buggy verdict
    - Run the `check-crosswalk` Command Bar command.
    - Expected response: Verdict `BROKE`, try 4 of 24, 8 moves → 3, and the seed value — wording exactly as returned by the `check` tool.
    - Capture a screenshot.
    - _Requirements: 9.2, 9.4_

  - [x] 11.3 Verify crosswalk fixed verdict
    - Ask the agent to check the fixed crosswalk build (use `check-firmware` with `crosswalk` as target, or instruct the agent directly with `fixed: true`).
    - Expected response: Verdict `HELD` and the tool's exact sentence `"No violation found in 24 emulated runs of this gremlin set. Not a proof."`.
    - Capture a screenshot.
    - _Requirements: 9.3, 9.4_

  - [x] 11.4 Add screenshots to README
    - Insert the two screenshots captured above into the README example output section.
    - _Requirements: 9.4, 5.7_

- [ ] 12. Optional: implement UI page (Requirement 8)
  - **This task is optional. Attempt only after tasks 1–11 are complete and the deadline allows.**
  - [~] 12.1 Declare the UI page in `app.json`
    - Add a `ui.pages` entry with a `route`, `label`, and `icon`.
    - Add a `setup.onInstall` build step.
    - Add `dist/` to `.gitignore` if not already present.
    - _Requirements: 8.1, 8.2, 8.3_

  - [ ]* 12.2 Build the UI page with `@kirocrew/app-sdk`
    - Scaffold the page component, wire it to recent check results, and add the build command to the README.
    - _Requirements: 8.2, 8.3_

---

## Notes

- Task 12.2 (UI page build) is optional and can be skipped.
- Task 11 (Manual Acceptance) is a manual step — no coding agent can complete it. The developer must run it in a live Crew environment on Windows.
- Task 12 (UI Page) is optional and deferred until after all required tasks and manual acceptance are complete.
- The `check` tool must never be modified to fix acceptance failures (Requirement 9.5).
- Each task references specific requirements for traceability.
- Property tests (8.2–8.7) are grouped in `scripts/validate.test.mjs` and run with `npm run test:props`.
- Unit tests (6.2) are also placed in `scripts/validate.test.mjs` using `node:test` sections.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["2.1", "3.1", "4.1", "4.2", "5.1"] },
    { "id": 2, "tasks": ["6.1"] },
    { "id": 3, "tasks": ["6.2", "8.1"] },
    { "id": 4, "tasks": ["8.2", "8.3", "8.4", "8.5", "8.6", "8.7"] },
    { "id": 5, "tasks": ["9.1"] },
    { "id": 6, "tasks": ["11.1"] },
    { "id": 7, "tasks": ["11.2", "11.3"] },
    { "id": 8, "tasks": ["11.4"] },
    { "id": 9, "tasks": ["12.1"] },
    { "id": 10, "tasks": ["12.2"] }
  ]
}
```
