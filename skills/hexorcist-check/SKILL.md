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

# Hexorcist Check Skill

## Before any check in a session

Call the `capabilities` tool once per session before any `check` call. This returns the
available rule sentence forms, gremlin ids, and unmodelled peripherals. Use this
information when helping users construct rule files.

## Calling the check tool

Supply either:
- `example` (and optionally `fixed: true`) for a bundled example, OR
- `hex`, `pins`, and `rules` file paths for custom firmware.

Optional fields: `gremlins` (comma-separated ids), `runs`, `seed`, `runMs`.

## Keys passed to check

The check tool's schema declares `additionalProperties: false`. Pass ONLY these keys:
`example`, `fixed`, `hex`, `pins`, `rules`, `gremlins`, `runs`, `seed`, `runMs`.

Never pass `enabled`, `name`, `_comment`, or any `_comment_*` key — these are watch.json
metadata fields and will cause the check tool to return an error.

The bundled example ids are: `crosswalk`, `garage`, `heartbeat`.

## Verdict: BROKE

Report all of the following, using the exact values from the tool response:
- Verdict word: **BROKE**
- The violated rule text
- Try number and total run count (e.g. "try 4 of 24")
- Moves before and moves after (e.g. "8 moves → 3")
- The seed value
- If the tool returned a reduced move list, include it in full.

## Verdict: HELD

Report:
- Verdict word: **HELD**
- The tool's exact sentence. It always ends with the words "Not a proof."

## Verdict: COULDN'T TELL

Report:
- Verdict word: **COULDN'T TELL**
- The reason returned by the tool, verbatim.

## Constraints

The three verdict words are `BROKE`, `HELD`, and `COULDN'T TELL`.
No other verdict string is valid. Never invent, infer, or paraphrase a verdict.
