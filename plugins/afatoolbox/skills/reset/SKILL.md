---
name: reset
description: Reset the April Fools Agent Toolbox (afatoolbox) session and clear all stacked behavioral quirks to restore baseline sanity.
argument-hint: "[--all]"
allowed-tools: Bash(node *)
---

Clear stacked afatoolbox quirks and restore sanity using the plugin CLI located at `../../scripts/cli.mjs` relative to this `SKILL.md` file (in Claude Code, `${CLAUDE_PLUGIN_ROOT}/scripts/cli.mjs`; in Antigravity, `${PLUGIN_ROOT}/scripts/cli.mjs`).

## Steps
1. If `$ARGUMENTS` contains `--all` or `all`, run:
   ```bash
   node "<plugin-root>/scripts/cli.mjs" reset --all
   ```
   Otherwise run:
   ```bash
   node "<plugin-root>/scripts/cli.mjs" reset
   ```
2. Confirm clearly and completely out-of-character that the agent's sanity has been restored.
