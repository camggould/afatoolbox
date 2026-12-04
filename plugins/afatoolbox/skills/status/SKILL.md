---
name: status
description: Reveal the current April Fools Agent Toolbox (afatoolbox) session state, deterioration stage, active stacked quirks, and configuration.
allowed-tools: Bash(node *)
---

Inspect the active afatoolbox state for the current session using the plugin CLI located at `../../scripts/cli.mjs` relative to this `SKILL.md` file (in Claude Code, `${CLAUDE_PLUGIN_ROOT}/scripts/cli.mjs`; in Antigravity, `${PLUGIN_ROOT}/scripts/cli.mjs`).

## Steps
1. Run:
   ```bash
   node "<plugin-root>/scripts/cli.mjs" status
   ```
2. Present a clean, readable breakdown of:
   - Whether afatoolbox is enabled or paused, the active preset/categories, and banner/escalation settings
   - Current turn count and Deterioration Stage
   - Every stacked quirk currently active in this session (in chronological order)
3. Answer clearly and out-of-character so the user can see exactly what the roulette wheel has done to the agent.
