# Hexorcist Watch

Check ATmega328P firmware with Hexorcist's seeded gremlins from Kiro Crew.

## Why Crew

Kiro Crew adds one-step Command Bar checks through a dedicated agent and skill, plus a scheduled job for repeat checks against a watch list. It also lets you ask the agent follow-up questions in the same chat session.

Kiro Crew can list powers but doesn't load them yet, so this app is how Crew gets Hexorcist's tools.

## Verified in Kiro Crew (Windows, Dec 2, 2026)

- **BROKE** — rule `all of (CAR_GREEN is 1, WALK is 1) must never happen.`, try 4 of 24, 8 → 3 moves, 0.62 credits
- **HELD** — "No violation found in 24 emulated runs of this gremlin set. Not a proof.", 0.16 credits
- **Nightly job (Run Now)**: nightly-gremlins 0.1.1 read watch.json from the app folder, ran unattended, and posted "crosswalk - BROKE" and "crosswalk (fixed) - HELD", 0.64 credits across two posts, 1 min 18 s.
- App's own MCP server (`hexorcist-watch:hexorcist` via inline loader + `scripts/start-hexorcist.mjs`); the manual fallback was off.

→ [Full example output with screenshots](#example-output)

## What's inside

| Item | Detail |
|---|---|
| `app.json` | Crew App Kit manifest |
| `gremlin-watch` agent | Instructed to use only Hexorcist's tools and to report the tool's verdict as returned |
| `hexorcist-check` skill | Formats verdicts; lists the nine allowed check keys |
| MCP server | Inline loader finds `scripts/start-hexorcist.mjs` in `~/.kiro/crew/apps/hexorcist-watch/` via `os.homedir()` |
| Command Bar | "Check firmware with Hexorcist" and "Check the crosswalk example" |
| `nightly-gremlins` schedule | Checks every enabled entry in `watch.json`; ships paused; verified with Run Now on Dec 2 |
| `npm test` | Manifest validator: required fields, semver, file paths, cron syntax, banned words |
| `npm run test:props` | 43 unit and property tests (node:test + fast-check) |
| Spec | Built by Kiro IDE from `.kiro/specs/hexorcist-watch` |

## Run tests

```bash
npm ci
npm test
npm run test:props
```

## Crew App Kit notes

`mcpServers` args are "not app-relative file paths" per the [manifest reference](https://kiro.dev/docs/crew/apps/manifest/). Crew copies apps to `~/.kiro/crew/apps/<name>/` and spawns MCP servers from an unrelated working directory, so the args use `node -e` with an inline expression that reconstructs the absolute path to `scripts/start-hexorcist.mjs` via `os.homedir()` at spawn time. The launcher then finds `hexorcist-root.txt` relative to its own location using `import.meta.url`.

"Check the crosswalk example" fills the chat box instead of auto-sending because Crew rejects `autoSend: true` on a command with no `argument` block ("autoSend requires an argument").

---

## Requirements

- Kiro Crew (latest)
- Node.js 18 or later
- A local clone of [github.com/lainx06/Hexorcist](https://github.com/lainx06/Hexorcist) with `npm ci` completed

## Installation

### Dashboard

1. Open **Apps → Library**
2. Click **Install from local path**
3. Select the folder you cloned this repo into (hexorcist-crew; app.json is at its top level). Crew installs it as hexorcist-watch in `~/.kiro/crew/apps/hexorcist-watch/`.
4. Click **Enable**

### Gateway REST API

```bash
curl -X POST http://localhost:5476/api/apps/install \
  -H 'Content-Type: application/json' \
  -d '{"source": "/path/to/hexorcist-crew"}'

curl -X POST http://localhost:5476/api/apps/hexorcist-watch/enable
```

## Configuration

The app needs to know where your Hexorcist repository is. Supply it via one of these two methods.

### Option A — environment variable (recommended)

Set `HEXORCIST_ROOT` to the absolute path of your Hexorcist clone before launching Crew.

```
# Windows (PowerShell or Command Prompt), persists for new programs
setx HEXORCIST_ROOT "C:\path\to\Hexorcist"
```

Then fully quit and reopen Crew.

```
# macOS / Linux
export HEXORCIST_ROOT="/path/to/Hexorcist"
```

Not tested on macOS or Linux; Option B avoids environment variables.

### Option B — hexorcist-root.txt

After installing, create a file named `hexorcist-root.txt` in `~/.kiro/crew/apps/hexorcist-watch/`. Put the absolute path on a single line:

```
C:\path\to\Hexorcist
```

Note: editing files in the source clone after install does not change Crew's copy. Reinstall the app to pick up changes.

### Fallback — add the MCP server by hand

If the launcher does not resolve the path correctly, add the server manually in Crew:

1. Open **Customize → MCP Servers → Add Custom**
2. Name: `hexorcist`
3. Command: `node`
4. Args: `<root>/node_modules/tsx/dist/cli.mjs`, `--no-deprecation`, `<root>/mcp/bin.ts`
5. Env: `INIT_CWD=<root>`

Replace `<root>` with the absolute path to your Hexorcist clone. The agent's `tools` array references `hexorcist`, so either method serves it.

Use this only if the app's own server fails. Running both at once was confusing in testing because both expose a server named hexorcist; keep only one on.

## Commands

### Check firmware with Hexorcist

Opens a chat session. The agent will ask which bundled example (`crosswalk`, `garage`, or `heartbeat`) or `.hex` file path to check, then run the Hexorcist check and report the full result.

### Check the crosswalk example

Fills the chat box with a prompt to check the crosswalk buggy build. Press Enter to send it — the agent then runs the check and reports the result.

## Nightly schedule

The app includes a cron job (`nightly-gremlins`) that runs at 02:00 every day. It ships paused (disabled by default).

**Setup:** copy `watch.example.json` to `watch.json` inside `~/.kiro/crew/apps/hexorcist-watch/`:

```powershell
# PowerShell
Copy-Item "$HOME\.kiro\crew\apps\hexorcist-watch\watch.example.json" "$HOME\.kiro\crew\apps\hexorcist-watch\watch.json"
```

Edit the entries, then **Resume** the job in Crew's Schedule panel. **Run Now** in that panel runs it once.

Note: editing files in the source clone after install does not change Crew's copy. If you reinstall, copy `watch.json` out beforehand so it isn't overwritten.

### Run history

- **Dec 2, 2026:** Run Now found that Crew runs scheduled jobs in a per-run workspace folder (`...\kirocrew-workspace\cron_<id>\`), so a bare `watch.json` wasn't found and the agent stopped to ask a question. Version 0.1.1 names the full path and tells the agent not to ask.
- **Dec 2, 2026, version 0.1.1:** Run Now read `~/.kiro/crew/apps/hexorcist-watch/watch.json`, checked the two enabled entries without asking anything, and posted `crosswalk - BROKE` and `crosswalk (fixed) - HELD`.

![nightly-gremlins Run Now result in Kiro Crew: crosswalk BROKE, crosswalk (fixed) HELD](docs/crew-nightly.png)

### watch.json entry format

Each entry in `watch.json` is a JSON object. Fields depend on the entry type.

**Bundled example:**
```json
{ "enabled": true, "example": "crosswalk" }
{ "enabled": true, "example": "crosswalk", "fixed": true }
```

Bundled example ids: `crosswalk`, `garage`, `heartbeat`.

**Custom firmware:**
```json
{
  "enabled": true,
  "hex": "/absolute/path/to/firmware.hex",
  "pins": "/absolute/path/to/pins.json",
  "rules": "/absolute/path/to/rules.txt",
  "gremlins": "masher,bouncer",
  "runs": 24
}
```

| Field | Description |
|---|---|
| `hex` | Absolute path to a precompiled ATmega328P `.hex` file |
| `pins` | Absolute path to a pin fixture `.json` file |
| `rules` | Absolute path to a plain-text rules file, one rule sentence per line |
| `gremlins` | Optional, custom firmware. Bundled examples use their own gremlin set from their meta.json. On custom firmware, omit it and only masher runs (the check fails if masher doesn't fit the pin file). Gremlin ids: `masher`, `bouncer`, `stuck`, `dropout`, `spike`, `drifter` |
| `runs` | Optional number of emulated runs of the gremlin set. Custom firmware defaults to 24; bundled examples use their own. |
| `seed` | Optional. Bundled examples use their own seed; custom firmware defaults to 20261100. The same program, rules, gremlins, seed and runs always give the same result, so repeat checks are for rebuilt `.hex` files |

Entries with `"enabled": false` are skipped by the nightly job.

## Verdicts

The Hexorcist check tool returns one of three verdicts:

| Verdict | Meaning |
|---|---|
| `BROKE` | A gremlin found a violation. The agent reports: verdict, violated rule, try N of M, moves before → after, seed, and the reduced move list if present |
| `HELD` | No violation found. Always includes the sentence: "No violation found in N emulated runs of this gremlin set. Not a proof." |
| `COULDN'T TELL` | The check could not reach a conclusion. The agent reports the reason |

## Limits

- The emulator runs ATmega328P machine code. It is not equivalent to running on a physical board — timing, interrupts, and peripherals not modelled by the emulator may behave differently.
- A `HELD` verdict means no violation was found in the configured number of runs with the given gremlin set. It is not a proof of correctness.

## Example output

Verified on Windows, Dec 2 2026, using the app's own MCP server (`hexorcist-watch:hexorcist` via the inline loader and `scripts/start-hexorcist.mjs`). The manual fallback server was off.

### Agent tool trace

![Kiro Crew chat: the agent waits for the hexorcist server to start, loads the hexorcist-check skill, calls capabilities, then runs check on the crosswalk example](docs/crew-steps.png)

### Check the crosswalk example (buggy build)

**Result: BROKE**

- Rule: `all of (CAR_GREEN is 1, WALK is 1) must never happen.`
- Try 4 of 24, moves 8 → 3
- Seed: 20261101
- Reduced move list: 3 REQUEST moves
- 0.62 credits · 29 s

![Agent response in Kiro Crew showing BROKE verdict, the violated rule, try 4 of 24, 8 moves to 3, seed 20261101, and the reduced REQUEST move list](docs/crew-broke.png)

### Check the crosswalk example (fixed build)

**Result: HELD**

> No violation found in 24 emulated runs of this gremlin set. Not a proof.

- 0.16 credits · 9.7 s

![Agent response in Kiro Crew showing HELD verdict and the sentence: No violation found in 24 emulated runs of this gremlin set. Not a proof.](docs/crew-held.png)

---

## Provenance

Built by Kiro IDE from its own spec (`.kiro/specs/hexorcist-watch`). Spec prompts drafted with another AI assistant. Screenshots cropped from the author's screen recording.

Built with Kiro for Kiroween 2026
