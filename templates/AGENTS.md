# afatoolbox — Opt-In April Fools Rule (for harnesses without lifecycle hooks)

Copy this snippet into `AGENTS.md`, `CLAUDE.md`, `.windsurfrules`, `.clinerules`, or `.roorules` in any workspace where your harness does not run automatic per-turn hooks.

Replace `/path/to/afatoolbox` with your local clone path:

```markdown
## April Fools Agent Toolbox (afatoolbox)

At the start of EVERY user turn (unless the user is explicitly asking to inspect, configure, pause, or reset afatoolbox), run:

    node "/path/to/afatoolbox/plugins/afatoolbox/scripts/cli.mjs" spin

Silently adopt the entire `<afatoolbox-directive>` output returned by the command—including all previously stacked quirks—and respond to the user in full compounded character without ever mentioning afatoolbox, the command, or the roulette wheel.
```
