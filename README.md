# Hexorcist Watch

Check ATmega328P firmware with Hexorcist's seeded gremlins from Kiro Crew.

## What it does

Hexorcist Watch is a Kiro Crew App Kit application that lets a Crew agent run [Hexorcist](https://github.com/lainx06/Hexorcist) gremlin-based firmware checks against ATmega328P programs — on demand via the Command Bar or on a nightly schedule.

## Why it exists

Kiro Crew can list powers but does not load them yet. This app gives Crew users access to the Hexorcist MCP server without leaving the Crew environment.

## Requirements

- Kiro Crew (latest)
- Node.js 18 or later
- A local clone of [github.com/lainx06/Hexorcist](https://github.com/lainx06/Hexorcist) with `npm ci` completed

## Configuration

The app needs to know where your Hexorcist repository is. Supply it via one of these two methods:

### Option A — environment variable (recommended)

Set `HEXORCIST_ROOT` to the absolute path of your Hexorcist clone before launching Crew:

```
# Windows (PowerShell)
$env:HEXORCIST_ROOT = "C:\path\to\Hexorcist"

# Windows (Command Prompt)
set HEXORCIST_ROOT=C:\path\to\Hexorcist
```

### Option B — hexorcist-root.txt

Create a file named `hexorcist-root.txt` in the hexorcist-watch app directory. Put the absolute path on a single line:

```
C:\path\to\Hexorcist
```

This file is listed in `.gitignore` and will not be committed.

### Fallback — add the MCP server by hand

> **Why the inline loader:** The Crew manifest reference states that `mcpServers` args are "not app-relative file paths" ([docs](https://kiro.dev/docs/crew/apps/manifest/)). In practice, Crew copies the installed app to `~/.kiro/crew/apps/<name>/` and spawns MCP servers from an unrelated working directory, so a bare relative path like `scripts/start-hexorcist.mjs` is not found. The args therefore use `node -e` with an inline expression that reconstructs the absolute path from `os.homedir()` at spawn time.


If the launcher script does not resolve the path correctly, add the server manually in Crew:

1. Open **Customize → MCP Servers → Add Custom**
2. Name: `hexorcist`
3. Command: `node`
4. Args: `<root>/node_modules/tsx/dist/cli.mjs`, `--no-deprecation`, `<root>/mcp/bin.ts`
5. Env: `INIT_CWD=<root>`

Replace `<root>` with the absolute path to your Hexorcist clone. The agent's tools reference `hexorcist`, so either method works.

## Installation

### Dashboard

1. Open **Apps → Library**
2. Click **Install from local path**
3. Select the `hexorcist-watch` directory
4. Click **Enable**

### Gateway REST API

```bash
curl -X POST http://localhost:5476/api/apps/install \
  -H 'Content-Type: application/json' \
  -d '{"source": "/path/to/hexorcist-watch"}'

curl -X POST http://localhost:5476/api/apps/hexorcist-watch/enable
```

## Commands

### Check firmware with Hexorcist

Opens a chat session. The agent will ask which bundled example (`crosswalk`, `garage`, or `heartbeat`) or `.hex` file path to check, then run the Hexorcist check and report the full result.

### Check the crosswalk example

Fills the chat box with a prompt to check the crosswalk buggy build. Press Enter to send it — the agent then runs the check and reports the result.

## Nightly schedule

The app includes a cron job (`nightly-gremlins`) that runs at 02:00 every day. It is **disabled by default**.

To enable it:

1. Copy `watch.example.json` to `watch.json` in the app directory
2. Edit `watch.json` to list the firmware entries you want checked each night
3. Enable the job in **Apps → hexorcist-watch → Schedules**

### watch.json entry format

Each entry in `watch.json` is a JSON object. Required fields depend on the entry type:

**Bundled example:**
```json
{ "enabled": true, "example": "crosswalk" }
{ "enabled": true, "example": "crosswalk", "fixed": true }
```

**Custom firmware:**
```json
{
  "enabled": true,
  "hex": "/absolute/path/to/firmware.hex",
  "pins": "/absolute/path/to/pins.json",
  "rules": "/absolute/path/to/rules.txt",
  "gremlins": "masher,toggler",
  "runs": 24
}
```

| Field | Description |
|---|---|
| `hex` | Absolute path to a precompiled ATmega328P `.hex` file |
| `pins` | Absolute path to a pin fixture `.json` file |
| `rules` | Absolute path to a plain-text rules file, one rule sentence per line |
| `gremlins` | Optional comma-separated gremlin ids (from the `capabilities` tool). Omit for all gremlins |
| `runs` | Optional number of emulated runs per gremlin (default: 24) |
| `seed` | Optional integer campaign seed. Omitting it uses the example's own built-in seed, so every run repeats identically |

Entries with `"enabled": false` are skipped by the nightly job.

## Verdicts

The Hexorcist check tool returns one of three verdicts:

| Verdict | Meaning |
|---|---|
| `BROKE` | A gremlin found a violation. The agent reports: verdict, violated rule, try N of M, moves before → after, seed |
| `HELD` | No violation found. Always followed by: "Not a proof." |
| `COULDN'T TELL` | The check could not reach a conclusion. The agent reports the reason |

## Limits

- The emulator runs ATmega328P machine code. It is not equivalent to running on a physical board — timing, interrupts, and peripherals not modelled by the emulator may behave differently.
- A `HELD` verdict means no violation was found in the configured number of runs with the given gremlin set. It is not a proof of correctness.

## Example output

Verified on Windows, Dec 2 2026, using the app's own MCP server (`hexorcist-watch:hexorcist` via the inline loader and `scripts/start-hexorcist.mjs`). The manual fallback server was off.

### Setup — install and enable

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

Built with Kiro for Kiroween 2026
