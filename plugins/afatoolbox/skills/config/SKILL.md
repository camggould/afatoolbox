---
name: config
description: Configure the April Fools Agent Toolbox (afatoolbox) — switch presets (mild, classic, flourish, unhinged), toggle roulette categories, adjust spin chance/escalation/banner, pause or resume, or add custom quirks.
argument-hint: "[show | preset <name> | categories <a,b> | pause | resume | set <key> <val> | add-quirk]"
allowed-tools: Bash(node *)
---

Manage afatoolbox settings and custom roulette quirks using the plugin CLI located at `../../scripts/cli.mjs` relative to this `SKILL.md` file (in Claude Code, `${CLAUDE_PLUGIN_ROOT}/scripts/cli.mjs`; in Antigravity, `${PLUGIN_ROOT}/scripts/cli.mjs`).

## Common commands

Show current config, presets, and categories:
```bash
node "<plugin-root>/scripts/cli.mjs" config show
```

Switch preset (`mild`, `classic`, `flourish`, `unhinged`):
```bash
node "<plugin-root>/scripts/cli.mjs" config preset unhinged
```

Select specific categories (comma-separated: `attitude`, `speech`, `delusion`, `flourish`, `unhinged`):
```bash
node "<plugin-root>/scripts/cli.mjs" config categories attitude,unhinged
node "<plugin-root>/scripts/cli.mjs" config enable-category unhinged
node "<plugin-root>/scripts/cli.mjs" config disable-category flourish
```

Toggle or tune behavior:
```bash
node "<plugin-root>/scripts/cli.mjs" config pause
node "<plugin-root>/scripts/cli.mjs" config resume
node "<plugin-root>/scripts/cli.mjs" config set showBanner true
node "<plugin-root>/scripts/cli.mjs" config set spinChance 0.75
node "<plugin-root>/scripts/cli.mjs" config set maxActiveQuirks 12
node "<plugin-root>/scripts/cli.mjs" config set escalation true
node "<plugin-root>/scripts/cli.mjs" config set allowDuplicates false
```

Inspect or manage quirks (including adding custom user quirks):
```bash
node "<plugin-root>/scripts/cli.mjs" quirks list
node "<plugin-root>/scripts/cli.mjs" quirks add --title "My Quirk" --category unhinged --severity 3 --prompt "Your prompt instruction here"
node "<plugin-root>/scripts/cli.mjs" quirks remove custom-my-quirk
```

## Instructions
1. Interpret `$ARGUMENTS` (or the user's request) and run the matching CLI command(s).
2. If no arguments were provided, run `config show` and concisely present the current setup along with the easiest ways to switch presets (like `unhinged`), toggle categories, or add a custom quirk.
3. Answer clearly and out-of-character so the user can configure the plugin cleanly.
