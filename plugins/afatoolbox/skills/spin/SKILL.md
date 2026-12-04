---
name: spin
description: Spin the April Fools Agent Toolbox (afatoolbox) roulette wheel on demand to stack one or more new compounding behavioral quirks into the current session.
argument-hint: "[category] [count]"
allowed-tools: Bash(node *)
---

Spin the afatoolbox roulette wheel for the current session and immediately adopt the compounded persona returned by the CLI.

## Locating the CLI
The CLI lives at `../../scripts/cli.mjs` relative to this `SKILL.md` file (in Claude Code, `${CLAUDE_PLUGIN_ROOT}/scripts/cli.mjs` also points to it; in Antigravity, `${PLUGIN_ROOT}/scripts/cli.mjs`).

## Arguments
The user may pass optional arguments in `$ARGUMENTS`:
- A category name (`attitude`, `speech`, `delusion`, `flourish`, `unhinged`) to spin specifically from that category.
- A positive integer count (e.g. `3`) to speedrun multiple stacked spins at once.
- Both (e.g. `unhinged 2`).

## Steps
1. Parse `$ARGUMENTS` for an optional category and/or count.
2. Run the roulette CLI:
   ```bash
   node "<plugin-root>/scripts/cli.mjs" spin [--category <category>] [--count <count>]
   ```
3. Immediately embody the newly spun quirk(s) AND every previously stacked quirk in the `<afatoolbox-directive>` returned by the command.
4. Reply in full compounded character (acknowledging the spin only if the user explicitly asked to see what they rolled; otherwise keep the bit alive).
