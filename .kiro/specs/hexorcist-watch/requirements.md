# Requirements Document

## Introduction

hexorcist-watch is a Kiro Crew App Kit application that lets a Crew agent run Hexorcist's gremlin-based firmware checks against ATmega328P programs, both on demand and on a nightly schedule. Kiro Crew can list powers but does not load them yet; this app gives Crew users access to the Hexorcist MCP server without leaving the Crew environment.

The app declares an MCP server, an agent, a skill, two Command Bar commands, and a cron job. All verdicts — BROKE, HELD, or COULDN'T TELL — are reported exactly as returned by the Hexorcist check tool. The app never computes, guesses, or summarises a verdict itself.

## Glossary

- **App**: the hexorcist-watch Kiro Crew App Kit package at the workspace root.
- **Agent**: the gremlin-watch agent defined in `agents/gremlin-watch.json`.
- **Skill**: the hexorcist-check skill defined in `skills/hexorcist-check/SKILL.md`.
- **MCP_Server**: the Hexorcist MCP server declared in `app.json` under `mcpServers`.
- **Check_Tool**: the `check` MCP tool provided by the MCP_Server.
- **Capabilities_Tool**: the `capabilities` MCP tool provided by the MCP_Server.
- **Watch_File**: the user-managed `watch.json` file listing entries to run on the nightly schedule.
- **Cron_Job**: the `nightly-gremlins` scheduled job declared in `app.json`.
- **Validator**: the `scripts/validate.mjs` script run by `npm test`.
- **HEXORCIST_ROOT**: an environment variable (or configSchema field) holding the absolute path to the Hexorcist repository on the user's machine.
- **Verdict**: one of exactly three strings returned by the check tool: `BROKE`, `HELD`, or `COULDN'T TELL`.

---

## Requirements

> **Scope note:** The deadline is December 4, 2:00 pm PT. Requirement 8 (UI Page) is optional and planned last. Requirements 1–7 and 9 are required.

### Requirement 1: App Manifest

**User Story:** As a Crew user, I want an app.json that correctly declares all hexorcist-watch resources, so that Crew can install and enable the app without manual configuration.

#### Acceptance Criteria

1. THE App SHALL have a valid `app.json` at the repository root with `name` set to `"hexorcist-watch"`, `version` to `"0.1.0"`, `displayName` to `"Hexorcist Watch"`, and `license` to `"MIT"`.
2. THE App SHALL declare `author` as `"lainx06"`, `description` as `"Check ATmega328P firmware with Hexorcist's seeded gremlins from Kiro Crew."`, and `tags` as `["firmware", "testing", "embedded"]`.
3. THE App SHALL list `"agents/gremlin-watch.json"` in the `agents` array and `"skills/hexorcist-check"` in the `skills` array.
4. THE App SHALL declare the `hexorcist` MCP server in `mcpServers` with `command` `"node"`, `args` `["<HEXORCIST_ROOT>/node_modules/tsx/dist/cli.mjs", "--no-deprecation", "<HEXORCIST_ROOT>/mcp/bin.ts"]`, and `env` `{"INIT_CWD": "<HEXORCIST_ROOT>"}`, where `<HEXORCIST_ROOT>` is resolved at runtime from `HEXORCIST_ROOT` without any hard-coded user path.
5. THE App SHALL declare one cron job with `name` `"nightly-gremlins"`, `cron_expr` `"0 2 * * *"`, `enabled` `false`, `agent` `"gremlin-watch"`, and a message instructing the Agent to check every entry in the Watch_File and post one line per entry with the Verdict exactly as returned.
6. THE App SHALL declare two entries in `contributes.commands`: one with `id` `"check-firmware"`, `title` `"Check firmware with Hexorcist"`, using a self-contained prompt (no `argument` block); and one with `id` `"check-crosswalk"`, `title` `"Check the crosswalk example"`, using a self-contained prompt without `autoSend`. (Note: Crew install rejected `autoSend: true` on a command with no `argument` block — "autoSend requires an argument". Both commands use self-contained prompts; the user presses Enter to send.)
7. THE App SHALL declare `platform.os` including `"windows"`, `"macos"`, and `"linux"` if the manifest schema allows all three; if the manifest permits only a subset, the design document SHALL record which values were chosen and why.
8. IF an `mcpServers` entry cannot read an environment variable directly in `app.json`, THEN THE App SHALL use `setup.configSchema` to declare `HEXORCIST_ROOT` as a required string field, and the README SHALL document how to supply it before enabling.
9. THE App SHALL declare `"cron": true` in `permissions` so the Cron_Job can be managed.

---

### Requirement 2: Agent Definition

**User Story:** As a Crew user, I want a gremlin-watch agent that uses only Hexorcist's tools for firmware verdicts, so that the agent never invents or guesses a result.

#### Acceptance Criteria

1. THE Agent SHALL be defined in `agents/gremlin-watch.json` with `model` set to `"auto"`.
2. THE Agent SHALL include a `prompt` stating that it is a firmware test agent and that it uses only the Hexorcist MCP server's tools to produce verdicts; the prompt SHALL explicitly state that the Agent must never compute, guess, or summarise a Verdict itself.
3. THE Agent SHALL list `"@kirocrew-core"` and the hexorcist MCP server in its `tools` array.

---

### Requirement 3: Skill Knowledge File

**User Story:** As a Crew user, I want a skill that tells the agent exactly how to call Hexorcist and format its output, so that every check response is consistent and complete.

#### Acceptance Criteria

1. THE Skill SHALL be defined in `skills/hexorcist-check/SKILL.md` with YAML frontmatter containing `name` `"hexorcist-check"`, a description, `triggers` `[hexorcist, firmware, gremlin, hex]`, and `always` `false`.
2. THE Skill SHALL instruct the Agent to call the Capabilities_Tool once per session before any Check_Tool call.
3. WHEN the Verdict is `BROKE`, THE Skill SHALL instruct the Agent to report: the Verdict word, the violated rule, the try number and total run count, the moves-before and moves-after values, and the seed; and if the check tool returned a reduced move list, to include it.
4. WHEN the Verdict is `HELD`, THE Skill SHALL instruct the Agent to report the Verdict word and quote the tool's exact sentence ending `"Not a proof."`.
5. WHEN the Verdict is `COULDN'T TELL`, THE Skill SHALL instruct the Agent to report the Verdict word and state the reason returned by the tool.
6. THE Skill SHALL instruct the Agent that the three Verdict words are `BROKE`, `HELD`, and `COULDN'T TELL`, and that no other verdict string is valid.

---

### Requirement 4: Watch File and Example

**User Story:** As a Crew user, I want an example watch.json that shows the supported entry formats, so that I can configure my own firmware checks for the nightly schedule.

#### Acceptance Criteria

1. THE App SHALL include a `watch.example.json` file at the repository root with at least two entries: one using the `example` field set to `"crosswalk"` (buggy build), and one using the `example` and `fixed` fields set to `"crosswalk"` and `true` (fixed build).
2. THE `watch.example.json` SHALL include a template entry for custom firmware with `"enabled": false` and a `"_comment"` field explaining its purpose; each other field (`hex`, `pins`, `rules`, and optional `gremlins`, `runs`, `seed`) SHALL also have a sibling `"_comment_<field>"` key or be documented inline via `_comment` explaining what values are expected. The nightly Cron_Job SHALL skip any entry where `"enabled"` is `false`. The README SHALL explain each field of the custom entry format.
3. THE App SHALL document that users copy `watch.example.json` to `watch.json` and edit it, and that `watch.json` is listed in `.gitignore`.

---

### Requirement 5: Documentation (README)

**User Story:** As a Crew user, I want a README that explains what the app does, how to install and configure it, and what the verdicts mean, so that I can get started without reading source code.

#### Acceptance Criteria

1. THE App SHALL include a `README.md` explaining what hexorcist-watch does and why it exists (Crew does not load powers yet).
2. THE README SHALL list requirements: Kiro Crew, Node.js 18 or later, and a local clone of the Hexorcist repository with `npm ci` completed.
3. THE README SHALL document how to supply `HEXORCIST_ROOT` (via environment variable or configSchema), how to install via the dashboard (Install from local path) and via the gateway REST API, how to enable the app, and how to enable the nightly Cron_Job.
4. THE README SHALL describe the two Command Bar commands and their expected usage.
5. THE README SHALL define all three Verdicts and state that HELD always includes the sentence ending `"Not a proof."`.
6. THE README SHALL document the limits of the check: emulation is not equivalent to running on a physical board, and HELD is not a proof of correctness.
7. THE README SHALL include the tested results from manual testing as an example output section: crosswalk buggy returning `BROKE, try 4 of 24, 8 moves -> 3`; crosswalk fixed returning `HELD` with the full tool sentence.
8. THE README SHALL include the footer line `"Built with Kiro for Kiroween 2026"`.
9. THE README SHALL NOT contain any of these words: safe, secure, guaranteed, certified, real-time, first, unique, shortest, nor any board-maker brand names.

---

### Requirement 6: License and Repository Housekeeping

**User Story:** As a repository user, I want a LICENSE file and a .gitignore, so that the project is properly licensed and working files are not accidentally committed.

#### Acceptance Criteria

1. THE App SHALL include a `LICENSE` file containing the MIT license text with author `"lainx06"`.
2. THE App SHALL include a `.gitignore` that excludes `node_modules`, `dist`, `watch.json`, and `.env`.

---

### Requirement 7: Validation Script

**User Story:** As a developer, I want an `npm test` command that validates the app structure, so that regressions in the manifest or file layout are caught before committing.

#### Acceptance Criteria

1. THE App SHALL include a `scripts/validate.mjs` file and a `package.json` with a `"test"` script that runs it.
2. WHEN `npm test` is run, THE Validator SHALL check that `app.json` contains all required top-level fields (`name`, `version`, `displayName`, `description`, `author`, `license`, `tags`, `agents`, `skills`, `mcpServers`, `crons`, `contributes`).
3. WHEN `npm test` is run, THE Validator SHALL check that `version` in `app.json` is a valid semver string matching `X.Y.Z`.
4. WHEN `npm test` is run, THE Validator SHALL check that every file path referenced in `agents`, `skills`, and `crons` (each cron's `agent` field resolved to its `.json` file path) exists on disk. `contributes.commands` entries SHALL NOT be checked for file existence as they do not reference files.
5. WHEN `npm test` is run, THE Validator SHALL check that the `cron_expr` field in every cron entry has exactly five whitespace-separated fields.
6. WHEN scanning for banned words or `C:\Users` path substrings, THE Validator SHALL skip the following paths: `scripts/validate.mjs`, the `.kiro/` folder and all its contents, `node_modules/`, `dist/`, and `.git/`. THE Validator SHALL match banned words as whole words, case-insensitive (using word-boundary matching so that words like "unsafe" or "firstly" do not trigger a match). The scan SHALL cover committed text files only (excluding binaries). WHEN a violation is found, THE Validator SHALL report the filename and the offending line and exit with a non-zero code.
7. THE Validator SHALL check that any command in `contributes.commands` with `autoSend` set to `true` also declares an `argument` block; if not, it SHALL report the offending command id and exit with a non-zero code.
8. IF all checks pass, THEN THE Validator SHALL exit with code `0` and print a summary of checks passed.

---

### Requirement 8: Optional UI Page

**User Story:** As a Crew user, I want an optional dashboard page showing recent check results, so that I can review firmware status at a glance without opening chat.

#### Acceptance Criteria

1. WHERE a UI page is implemented, THE App SHALL declare it in `app.json` under `ui.pages` with a route, label, and icon.
2. WHERE a UI page is implemented, THE App SHALL build it with `@kirocrew/app-sdk` and declare the build step in `setup.onInstall`.
3. WHERE a UI page is implemented, THE App SHALL add `dist/` to `.gitignore` and document the build command in the README.

> Note: This requirement is optional. It SHOULD be planned as the final task and implemented only after all other requirements are satisfied.

---

### Requirement 9: Manual Acceptance in Crew

**User Story:** As a developer shipping the app, I want to verify that the app installs and returns the exact known verdicts in a live Crew session, so that the released app is confirmed working on the target platform.

#### Acceptance Criteria

1. THE App SHALL install in Kiro Crew on Windows and enable without errors.
2. WHEN the user runs the "Check the crosswalk example" command, THE App SHALL return exactly: Verdict `BROKE`, try 4 of 24, moves 8 -> 3, as returned by the Check_Tool — no paraphrasing or reformatting.
3. WHEN the user runs a check on the fixed crosswalk build, THE App SHALL return exactly: Verdict `HELD` with the sentence "No violation found in 24 emulated runs of this gremlin set. Not a proof." as returned by the Check_Tool.
4. THE user SHALL capture a screenshot of each result for inclusion in the README.
5. IF any acceptance step fails, THE user SHALL stop and report the failure; the Check_Tool SHALL NOT be modified.

> Note: This requirement is the final required task before the optional UI (Requirement 8). It is a manual verification step, not automated.
