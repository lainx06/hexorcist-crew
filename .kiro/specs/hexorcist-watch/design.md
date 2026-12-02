# Design Document

## Overview

hexorcist-watch is a Kiro Crew App Kit package that exposes the Hexorcist gremlin-based firmware checker to Crew agents and users. It wires the Hexorcist MCP server into Crew, defines an agent and skill that use it, supplies two Command Bar shortcuts, and runs a nightly scheduled check against a user-managed watch list.

The app never interprets or summarises a verdict. Every BROKE / HELD / COULDN'T TELL string is passed through verbatim from the `check` tool's JSON response.

### Deadline

December 4, 2:00 pm PT. Requirements 1–7 and 9 are required. Requirement 8 (UI page) is optional and deferred.

---

## Resolution of Open Format Questions

### Question 1 — Can `mcpServers` in `app.json` expand environment variables directly?

**Answer: No — and configSchema injection is also undocumented.**

The manifest reference at **https://kiro.dev/docs/crew/apps/manifest/** describes the `env` field under `mcpServers` as a plain string-to-string object. No variable-interpolation syntax is mentioned. The setup.configSchema section describes the schema shape for user-facing config fields but does not document how or whether Crew injects those values into `mcpServers.args` or `mcpServers.env` at spawn time.

**Resolution:** Neither direct env-var expansion nor configSchema injection is used. Instead, `mcpServers` runs `scripts/start-hexorcist.mjs` — a Node.js launcher that reads `HEXORCIST_ROOT` from the environment or from `hexorcist-root.txt`. This approach works on Windows, requires no undocumented Crew behaviour, and mirrors the existing Hexorcist power launcher pattern. `setup.configSchema` is not used.

### Question 2 — Does `platform.os` support `"windows"`?

**Answer: Undocumented — include all three with a note.**

The manifest reference at **https://kiro.dev/docs/crew/apps/manifest/** (platform section) only shows `["macos", "linux"]` in its example. `"windows"` does not appear in any example. However, the manifest spec also states that unknown fields in `app.json` are preserved during parsing, and the app was verified working on Windows. The app uses `installMode: "server"` (not `"client"`), so no native binary packaging is involved.

**Resolution:** Include `["windows", "macos", "linux"]` to accurately advertise the platforms on which the app has been tested. If Crew rejects the manifest because of the `"windows"` value, fall back to `["macos", "linux"]` and document the limitation. Verify during Requirement 9 acceptance testing.

---

## Architecture

```
hexorcist-watch/           ← workspace root (this repo)
├── app.json               ← Crew App Kit manifest
├── package.json           ← npm package (type: module, scripts.test)
├── README.md
├── LICENSE                ← MIT, author lainx06
├── .gitignore
├── hexorcist-root.txt     ← gitignored; one line: absolute path to Hexorcist repo
├── watch.example.json     ← copy to watch.json and edit
├── agents/
│   └── gremlin-watch.json ← agent definition
├── skills/
│   └── hexorcist-check/
│       └── SKILL.md       ← skill knowledge file
└── scripts/
    ├── start-hexorcist.mjs ← MCP server launcher
    └── validate.mjs        ← npm test target
```

The app has no build step and no runtime server of its own. All firmware execution happens inside the Hexorcist process that Crew spawns from `mcpServers`.

---

## Components and Interfaces

### app.json

The manifest is the single source of truth for Crew. Full annotated design:

```jsonc
{
  "name": "hexorcist-watch",
  "version": "0.1.0",
  "displayName": "Hexorcist Watch",
  "description": "Check ATmega328P firmware with Hexorcist's seeded gremlins from Kiro Crew.",
  "author": "lainx06",
  "license": "MIT",
  "tags": ["firmware", "testing", "embedded"],

  "platform": {
    // "windows" included to advertise verified support; see Question 2 resolution above.
    // Fall back to ["macos", "linux"] if Crew rejects "windows".
    "os": ["windows", "macos", "linux"]
  },

  "permissions": {
    // Required so the nightly-gremlins Cron_Job can be managed by the user.
    "cron": true
  },

  "agents": ["agents/gremlin-watch.json"],
  "skills": ["skills/hexorcist-check"],

  "mcpServers": {
    "hexorcist": {
      "command": "node",
      // Uses node -e to load the launcher via an absolute path computed from os.homedir().
      // mcpServers args are "not app-relative file paths" (https://kiro.dev/docs/crew/apps/manifest/).
      // Crew copies apps to ~/.kiro/crew/apps/<name>/ and spawns servers from an unrelated cwd.
      // Verified on install: bare relative path "scripts/start-hexorcist.mjs" caused exit code 1.
      "args": [
        "-e",
        "const p=require('path'),o=require('os'),u=require('url');import(u.pathToFileURL(p.join(o.homedir(),'.kiro','crew','apps','hexorcist-watch','scripts','start-hexorcist.mjs')).href)"
      ],
      "env": {}
    }
  },

  "crons": [
    {
      "name": "nightly-gremlins",
      "cron_expr": "0 2 * * *",
      "enabled": false,
      "agent": "gremlin-watch",
      "message": "Read watch.json. For each entry where enabled is true, extract only the check-tool keys (example, fixed, hex, pins, rules, gremlins, runs, seed, runMs) — never pass enabled, name, _comment, or _comment_* keys — then call the hexorcist check tool once per entry. Post one line per entry: <name or path> — <VERDICT>. Use the Verdict word exactly as returned by the tool."
    }
  ],

  "contributes": {
    "commands": [
      {
        "id": "check-firmware",
        "title": "Check firmware with Hexorcist",
        // Self-contained prompt: invites input, then runs the check.
        // No argument block used — avoids relying on {argument} interpolation behaviour.
        "prompt": "Ask me which bundled example (crosswalk, garage, or heartbeat) or .hex file path to check, then run the hexorcist check tool and report the full result."
      },
      {
        "id": "check-crosswalk",
        "title": "Check the crosswalk example",
        "prompt": "Use the hexorcist check tool to check the crosswalk example (buggy build). Report the full result including verdict, try count, run count, and move counts exactly as returned by the tool.",
        "_note": "autoSend removed: Crew install rejected autoSend on a command with no argument block."
      }
    ]
  }
}
```

**Notes on commands (updated after Crew install):** Crew rejected `autoSend: true` on `check-crosswalk` with the error "autoSend requires an argument — the host shows the resolved prompt in the argument field before sending, and a command with no argument never reaches that step." Both commands now use self-contained prompts without `autoSend`; the user presses Enter to send. The `{argument}` interpolation syntax is documented in the manifest reference but is not used here.

**Note on `mcpServers.args` path resolution (resolved):** Crew does not resolve args relative to the app install directory — confirmed during Requirement 9 install. The args now use `node -e` with an inline expression that computes the absolute path to `start-hexorcist.mjs` via `os.homedir()`. See manifest docs: https://kiro.dev/docs/crew/apps/manifest/

### agents/gremlin-watch.json

```json
{
  "name": "gremlin-watch",
  "model": "auto",
  "description": "Runs Hexorcist firmware checks on demand and on the nightly schedule.",
  "prompt": "You are a firmware test agent. You use only the Hexorcist MCP server's tools — 'capabilities' and 'check' — to produce verdicts. You must never compute, guess, or summarise a verdict yourself. The only valid verdicts are the three strings returned by the check tool: BROKE, HELD, and COULDN'T TELL. Report them exactly as the tool returns them. Before the first check in any session, call the capabilities tool once to confirm the available gremlins and rule forms.",
  "tools": ["@kirocrew-core", "hexorcist"]
}
```

The `tools` array lists `"@kirocrew-core"` (spawn, learn, task, wait, register hook, send message) and `"hexorcist"` (the MCP server declared in `app.json`).

### scripts/start-hexorcist.mjs

A Node.js launcher (no .sh; must run on Windows). It resolves the Hexorcist root directory from two sources in order:
1. The `HEXORCIST_ROOT` environment variable
2. A gitignored file `hexorcist-root.txt` in the same directory as `app.json`

It then spawns:
```
node <root>/node_modules/tsx/dist/cli.mjs --no-deprecation <root>/mcp/bin.ts
```
with cwd=`<root>`, env `INIT_CWD=<root>`, and stdio inherited. It passes the child's exit code through.

On a missing root or missing file, it writes one diagnostic line to `os.tmpdir()/hexorcist-watch.log` and exits 1.

Logic mirrors the Hexorcist power launcher at `C:\Users\Lain\dev\Hexorcist\power\hexorcist\mcp.json`, but as a `.mjs` file rather than an inline -e script.

The existing power launcher uses this pattern:
- Try HEXORCIST_ROOT env var first (path.resolve)
- Also find tsx via package.json bin if the standard path is missing
- Spawn node with the tsx path, --no-deprecation, and the entry point
- Pass INIT_CWD=root in env
- Forward the exit code

`scripts/start-hexorcist.mjs` replicates this in readable ES module form, adding `hexorcist-root.txt` as a second fallback for the root path (read from the app.json directory, i.e., process.cwd() at spawn time, or `__dirname` equivalent via `import.meta.url`).

**hexorcist-root.txt**: a plain-text file containing a single line: the absolute path to the Hexorcist repo. Listed in `.gitignore`. Provides a local-override alternative to the env var.

Design note: `setup.configSchema` is NOT used. The docs do not show how configSchema values reach the spawned process's environment. Instead, the env var and `hexorcist-root.txt` are documented in the README as the two ways to supply the path.

### skills/hexorcist-check/SKILL.md

**Frontmatter:**

```yaml
---
name: hexorcist-check
description: >
  Instructs the agent how to call the Hexorcist MCP server's check and capabilities
  tools, and how to format each of the three possible verdicts precisely.
triggers:
  - hexorcist
  - firmware
  - gremlin
  - hex
always: false
---
```

**Content outline:**

```markdown
## Hexorcist Check Skill

### Before the first check in a session
Call the `capabilities` tool once. This returns the available rule sentence forms,
gremlin ids, and unmodelled peripherals. Use this information when helping users
construct rule files.

### Calling the check tool
Supply either:
- `example` (and optionally `fixed: true`) for a bundled example, OR
- `hex`, `pins`, and `rules` file paths for custom firmware.

Optional fields: `gremlins` (comma-separated ids), `runs`, `seed`, `runMs`.

### Keys passed to check

The check tool's schema declares `additionalProperties: false`. Pass ONLY these keys:
`example`, `fixed`, `hex`, `pins`, `rules`, `gremlins`, `runs`, `seed`, `runMs`.

Never pass `enabled`, `name`, `_comment`, or any `_comment_*` key — these are watch.json
metadata fields and will cause the check tool to return an error.

The bundled example ids are: `crosswalk`, `garage`, `heartbeat`.

### Verdict: BROKE
Report all of the following, using the exact values from the tool response:
- Verdict word: **BROKE**
- The violated rule text
- Try number and total run count (e.g. "try 4 of 24")
- Moves before and moves after (e.g. "8 moves → 3")
- The seed value
- If the tool returned a reduced move list, include it in full.

### Verdict: HELD
Report:
- Verdict word: **HELD**
- The tool's exact sentence. It always ends with the words "Not a proof."

### Verdict: COULDN'T TELL
Report:
- Verdict word: **COULDN'T TELL**
- The reason returned by the tool, verbatim.

### Constraints
The three verdict words are BROKE, HELD, and COULDN'T TELL.
No other verdict string is valid. Never invent, infer, or paraphrase a verdict.
```

---

## Data Models

### watch.example.json

Three entries. Users copy this file to `watch.json` and edit it. `watch.json` is listed in `.gitignore`. The nightly agent skips any entry where `"enabled"` is `false`.

```jsonc
[
  {
    // Buggy crosswalk build — expected to BROKE on a gremlin run.
    "enabled": true,
    "example": "crosswalk"
  },
  {
    // Fixed crosswalk build — expected to HELD.
    "enabled": true,
    "example": "crosswalk",
    "fixed": true
  },
  {
    // Template for custom firmware. Set enabled to true and fill in your paths/rules.
    "enabled": false,
    "_comment": "Copy and customise this entry for your own firmware. Set enabled to true when ready.",
    "hex": "/path/to/firmware.hex",
    "_comment_hex": "Absolute path to a precompiled ATmega328P .hex file.",
    "pins": "/path/to/pins.json",
    "_comment_pins": "Absolute path to a pin fixture .json file describing the board's GPIO wiring.",
    "rules": "/path/to/rules.txt",
    "_comment_rules": "Absolute path to a plain-text rules file, one rule sentence per line.",
    "gremlins": "",
    "_comment_gremlins": "Optional: comma-separated gremlin ids from capabilities output. Omit for all gremlins.",
    "runs": 24,
    "_comment_runs": "Optional: number of emulated runs per gremlin (default: 24).",
    "_comment_seed": "Optional integer. Omitting seed uses the example's own built-in seed (or the upload default for custom files), so every run repeats identically. Set only if you need a different campaign seed."
  }
]
```

### Hexorcist root resolution (scripts/start-hexorcist.mjs)

At MCP server spawn time, `start-hexorcist.mjs` resolves the Hexorcist root by checking:
1. `process.env.HEXORCIST_ROOT` — set before launching Crew, or in the system environment.
2. The file `hexorcist-root.txt` in the same directory as `app.json` (located via `import.meta.url`). Contains one line: the absolute path to the Hexorcist repo.

If neither source provides a valid directory, the launcher writes one line to `os.tmpdir()/hexorcist-watch.log` and exits 1. Crew surfaces this as an MCP server startup failure.

**Fallback (documented in README):** If the launcher path in `mcpServers.args` does not resolve correctly, the user can add the server by hand in Crew under Customize → MCP Servers → Add Custom:
- Name: `hexorcist`
- Command: `node`
- Args: `[<root>/node_modules/tsx/dist/cli.mjs, --no-deprecation, <root>/mcp/bin.ts]`
- Env: `INIT_CWD=<root>`

The agent's `tools` array references `"hexorcist"`, so either path serves it. Requirement 9 records which path was used.

### package.json

Minimal; uses Node.js built-in test runner and fast-check for property tests.

```json
{
  "name": "hexorcist-watch",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "test": "node scripts/validate.mjs",
    "test:props": "node --test scripts/validate.test.mjs"
  },
  "devDependencies": {
    "fast-check": "^3.0.0"
  }
}
```

Tests live in `scripts/validate.mjs` (structural checks) and `scripts/validate.test.mjs` (property-based tests run via `node --test scripts/validate.test.mjs`). The `test` script runs the structural validator; `test:props` runs property tests.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The validation logic in `scripts/validate.mjs` is a pure function (manifest object → pass/fail + messages) and is well-suited to property-based testing. The agent/skill verdict passthrough properties describe behavioural invariants that can be checked with mocked tool responses.

### Property 1: Required-field completeness

*For any* `app.json` object, the validator SHALL report success if and only if every required top-level field (`name`, `version`, `displayName`, `description`, `author`, `license`, `tags`, `agents`, `skills`, `mcpServers`, `crons`, `contributes`) is present.

**Validates: Requirements 7.2**

### Property 2: Semver validity

*For any* string `s`, the validator's semver check SHALL accept `s` if and only if `s` matches the pattern `^\d+\.\d+\.\d+$` (three dot-separated non-negative integers, nothing else).

**Validates: Requirements 7.3**

### Property 3: Path existence check

*For any* manifest object whose `agents`, `skills`, and `crons[*].agent` fields reference a set of file paths P, the validator SHALL succeed if and only if every path in P resolves to an existing file on disk.

**Validates: Requirements 1.3, 7.4**

### Property 4: Cron expression field count

*For any* string `s` supplied as a `cron_expr` value, the validator SHALL accept `s` if and only if splitting `s` on whitespace yields exactly five non-empty tokens.

**Validates: Requirements 7.5**

### Property 5: Banned-word word-boundary detection

*For any* text string `t` and banned word `w`, the scanner SHALL report a violation if and only if `t` contains `w` as a complete word (matching at word boundaries, case-insensitively) — not as a substring of a longer word.

**Validates: Requirements 7.6**

### Property 6: Exclusion-list skip

*For any* file path `p` in the exclusion set (`scripts/validate.mjs`, `.kiro/`, `node_modules/`, `dist/`, `.git/`), the scanner SHALL not scan or report violations for `p`, regardless of its content.

**Validates: Requirements 7.6**

### Property 7: Verdict passthrough

*For any* verdict string returned by the `check` tool (`BROKE`, `HELD`, or `COULDN'T TELL`), the agent's response SHALL contain that exact verdict string and SHALL NOT contain any verdict string that the tool did not return.

**Validates: Requirements 2.2, 3.3, 3.4, 3.5, 9.2, 9.3**

### Property 8: Nightly run skips disabled entries

*For any* `watch.json` list, the nightly agent SHALL call the `check` tool exactly once per entry where `"enabled"` is `true`, and SHALL NOT call the `check` tool for any entry where `"enabled"` is `false`.

**Validates: Requirements 4.2**

---

## Error Handling

| Scenario | Behaviour |
|---|---|
| Neither HEXORCIST_ROOT env var nor hexorcist-root.txt present at server spawn | Launcher exits 1 and logs to os.tmpdir()/hexorcist-watch.log; Crew surfaces MCP server startup failure |
| Hexorcist process fails to start | Crew surfaces the MCP server error; agent reports it and does not produce a verdict |
| `check` tool returns `isError: true` | Agent reports the tool's error text verbatim; no verdict is fabricated |
| `watch.json` missing at nightly run time | Agent reports that `watch.json` was not found and no entries were checked |
| Entry in `watch.json` missing required fields | Agent reports the malformed entry and skips it; continues with remaining entries |
| `npm test` finds a violation | Validator prints filename, line content, and violation type; exits with code 1 |
| `npm test` all checks pass | Validator prints a summary of checks passed; exits with code 0 |

---

## Testing Strategy

### Unit tests (validate.mjs logic)

The five validator checks are pure functions and should be unit-tested with example inputs using `node:test`:

- `checkRequiredFields`: one test with all fields present (pass), one with each field removed in turn (fail).
- `checkSemver`: representative valid strings (`1.0.0`, `0.1.0`, `10.20.30`) and invalid strings (`1.0`, `v1.0.0`, `1.0.0-beta`, empty string).
- `checkFilePaths`: manifests pointing to real and non-existent paths.
- `checkCronExpr`: 3-field, 5-field, 6-field, and empty strings.
- `checkBannedWords`: strings containing banned words as exact words, as substrings (e.g. `"unsafe"`), and mixed case.

### Property tests (validate.mjs logic)

Implement using [fast-check](https://github.com/dubzzz/fast-check) with `node:test` as the test runner (`node --test scripts/validate.test.mjs`). No Jest, no Vitest, no Mocha. Configure each property test to run a minimum of 100 iterations via `fc.assert(fc.property(...), { numRuns: 100 })`.

Tag each property test with a comment referencing its design property:
`// Feature: hexorcist-watch, Property N: <property text>`

| Property | Test approach |
|---|---|
| Property 1 (required fields) | Generate objects with arbitrary subsets of required fields; assert pass iff all present |
| Property 2 (semver) | Generate arbitrary strings via fast-check; assert pass iff regex matches |
| Property 3 (path existence) | Generate path sets where a random subset exists; assert pass iff all exist |
| Property 4 (cron expr) | Generate strings with 1–8 whitespace-separated tokens; assert pass iff count === 5 |
| Property 5 (banned-word boundary) | Generate strings embedding banned words as words vs. substrings; assert detection matches word-boundary regex |
| Property 6 (exclusion list) | Generate excluded paths with injected banned words; assert no violations reported |

### Integration / acceptance tests

- Requirement 9 is a **manual** verification step (see below). There is no automated integration test for the live Crew environment.

---

## Requirement 9: Manual Acceptance Verification

This is a manual step, not an automated test. It is performed after all other requirements are satisfied.

**Prerequisites:**
- `app.json`, `agents/gremlin-watch.json`, `skills/hexorcist-check/SKILL.md` exist and pass `npm test`.
- Hexorcist repository is cloned locally with `npm ci` completed.
- `HEXORCIST_ROOT` is set in the environment or `hexorcist-root.txt` is present.

**Steps and expected responses:**

1. Install hexorcist-watch in Kiro Crew on Windows via the dashboard (Install from local path). Confirm no errors.
2. Enable the app. Confirm no errors.
3. Run the "Check the crosswalk example" Command Bar command (`check-crosswalk`).
   - Expected agent response includes: Verdict `BROKE`, try 4 of 24, 8 moves → 3, and the seed value.
   - The exact phrasing must come from the `check` tool response, not from the agent's own words.
4. Ask the agent to check the fixed crosswalk build (using `check-firmware` with `crosswalk` as input, or via the agent directly with `fixed: true`).
   - Expected agent response includes: Verdict `HELD` and the tool's exact sentence ending `"Not a proof."`.
5. Capture a screenshot of each result for inclusion in the README.
6. If any step fails, stop and report. Do not modify the `check` tool.

---

## Resolved: mcpServers args path resolution

**Status: resolved during Requirement 9 acceptance testing (Dec 2).**

The manifest reference (https://kiro.dev/docs/crew/apps/manifest/) states that `mcpServers` args are "not app-relative file paths — and are not path-checked." On install, Crew spawns MCP servers from an unrelated working directory; a bare relative path `scripts/start-hexorcist.mjs` in `args` caused the server to exit with code 1 before the launcher log was ever written — confirming the file was not found.

Crew copies installed apps to `~/.kiro/crew/apps/<name>/`. The fix is to use `node -e` with an inline expression that reconstructs the absolute path to `start-hexorcist.mjs` via `os.homedir()` at spawn time. Once loaded, the launcher itself uses `import.meta.url` to locate `hexorcist-root.txt` relative to its own position — so it works correctly from the Crew install directory.

