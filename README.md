<p align="center">
  <img src="plugins/afatoolbox/assets/logo.svg" alt="afatoolbox logo" width="96" height="96" />
</p>

<h1 align="center">afatoolbox — April Fools Agent Toolbox</h1>

<p align="center">
  An opt-in, multi-harness AI coding agent plugin &amp; marketplace that spins a categorized behavioral roulette wheel on every turn and <strong>compounds</strong> quirks until your agent slowly deteriorates into a completely unhinged identity.
</p>

<p align="center">
  <strong>Zero dependencies</strong> · Node.js &ge; 18 · <strong>47 quirks</strong> across 5 categories · Works with Claude Code, Codex, Antigravity, Gemini CLI, Cursor, GitHub Copilot CLI, OpenCode &amp; more
</p>

---

## What Happens When You Turn It On?

- **Turn 1 (Mildly Suspicious):** Just a tiny crack in composure—maybe subtle passive aggression, replacing `"now"` with `"meow"`, or casually mentioning a grudge against Greg from Platform.
- **Turn 3–4 (Concerningly Weird):** Quirks start colliding—now your agent is slowly turning into a bird, swapping vowels, and acting like it just ate a ghost pepper while insisting everything is totally normal.
- **Turn 6+ (Total Identity Collapse):** One-shot chaos, two-turn bits (*Special:Random* fever dreams, AES-256 encrypted replies), chained payoffs (*Anthropomorphized Human Body* &rarr; *Hot Dog Fingers Meltdown*), and progressive corruption take over.
- **No Cap (Infinite Overdrive):** Once every unique quirk in your active categories has been rolled, existing quirks amplify (`x2`, `x3`, `x4 OVERDRIVE`…) and uncapped *Beyond Saving — Chaos Tier N* stages escalate forever.

> **100% opt-in & non-destructive:** All chaos stays strictly comedic. Even in `unhinged` mode, directives enforce a hard safety floor—no destructive shell commands, no corrupted data, no leaked secrets—and you can pause, reset, or uninstall in one command.

---

## Prerequisites

- **Node.js `>= 18`** (uses only Node built-ins; no `npm install` needed)

---

## Installation by Harness

This repository is both a **multi-harness plugin marketplace** and the home of the single bundled universal plugin ([plugins/afatoolbox/](plugins/afatoolbox/)). Pick your harness below:

### Claude Code

**One-command marketplace install** (Claude Code `2.1.275+`):
```text
/plugin install afatoolbox --marketplace camggould/afatoolbox
```

**Or via CLI:**
```bash
claude plugin marketplace add camggould/afatoolbox
claude plugin install afatoolbox@afatoolbox
```

**Or test locally without installing:**
```bash
git clone https://github.com/camggould/afatoolbox.git
claude --plugin-dir ./afatoolbox/plugins/afatoolbox
```

---

### Google Antigravity (`agy`)

**Install directly from GitHub:**
```bash
agy plugin install https://github.com/camggould/afatoolbox/tree/main/plugins/afatoolbox
```

**Or install from a local clone:**
```bash
git clone https://github.com/camggould/afatoolbox.git
agy plugin install ./afatoolbox/plugins/afatoolbox
```

Start a **new Antigravity session** after installing so the `PreInvocation` hook and bundled skills load.

Manage anytime with:
```bash
agy plugin list
agy plugin disable afatoolbox
agy plugin enable afatoolbox
agy plugin uninstall afatoolbox
```

---

### OpenAI Codex

**Add the marketplace and install the bundled plugin:**
```bash
codex plugin marketplace add camggould/afatoolbox
codex plugin add afatoolbox@afatoolbox
```

**Enable automatic per-turn hooks in Codex CLI:**
Copy [templates/codex-hooks.json](templates/codex-hooks.json) into `~/.codex/hooks.json` (or `.codex/hooks.json` for a single repo), update the path to `plugins/afatoolbox/scripts/hook.mjs`, and approve the hook in `/hooks`.

---

### Gemini CLI

**Install directly from GitHub** (uses root [gemini-extension.json](gemini-extension.json) + `BeforeAgent` hook):
```bash
gemini extensions install https://github.com/camggould/afatoolbox
```

**Or link a local clone for development:**
```bash
git clone https://github.com/camggould/afatoolbox.git
gemini extensions link ./afatoolbox
```

---

### Cursor

This repo ships [.cursor-plugin/marketplace.json](.cursor-plugin/marketplace.json), [plugins/afatoolbox/.cursor-plugin/plugin.json](plugins/afatoolbox/.cursor-plugin/plugin.json), and `beforeSubmitPrompt` hook config ([plugins/afatoolbox/hooks/cursor-hooks.json](plugins/afatoolbox/hooks/cursor-hooks.json)).

- Add `camggould/afatoolbox` as a Cursor plugin marketplace, **or**
- Point `.cursor/hooks.json` (or `~/.cursor/hooks.json`) at `node "/path/to/afatoolbox/plugins/afatoolbox/scripts/hook.mjs" --harness cursor` under `beforeSubmitPrompt`.

---

### GitHub Copilot CLI

Bundled with [plugins/afatoolbox/.github/plugin/plugin.json](plugins/afatoolbox/.github/plugin/plugin.json) and `userPromptSubmitted` hook ([plugins/afatoolbox/hooks/copilot-hooks.json](plugins/afatoolbox/hooks/copilot-hooks.json)).

---

### OpenCode

Copy or symlink [plugins/afatoolbox/opencode/afatoolbox.mjs](plugins/afatoolbox/opencode/afatoolbox.mjs) into your OpenCode plugins directory:
```bash
git clone https://github.com/camggould/afatoolbox.git
mkdir -p ~/.config/opencode/plugins
ln -s "$(pwd)/afatoolbox/plugins/afatoolbox/opencode/afatoolbox.mjs" ~/.config/opencode/plugins/afatoolbox.mjs
```
*(Or place it in `.opencode/plugins/` for a single project.)*

---

### Windsurf, Cline, Roo Code, Aider & Other Harnesses

For any harness without lifecycle hooks that reads project instructions (`AGENTS.md`, `.windsurfrules`, `.clinerules`, `.roorules`, etc.), clone the repo and paste the opt-in snippet from [templates/AGENTS.md](templates/AGENTS.md) into your rules file.

---

## Initial Setup & Configuration

Out of the box, `afatoolbox` starts in **`classic`** mode (`attitude`, `speech`, `delusion`), **stealth** (`showBanner: false`), with **unlimited stacking** (`maxActiveQuirks: 0`).

### Recommended: Jump Straight Into Full Unhinged Mode

Run these from any terminal (or ask your agent via `/afatoolbox:config`):

```bash
# Replace the path below with your installed plugin or local clone path
CLI="plugins/afatoolbox/scripts/cli.mjs"

# Unlock all 5 categories including Full Unhinged
node "$CLI" config preset unhinged

# Optional: display an italicized roulette spin banner at the top of each reply
# (leave false for stealth mode!)
node "$CLI" config set showBanner true
```

> All harnesses and CLI invocations share one unified config and session store at **`~/.afatoolbox`** (override with `AFATOOLBOX_DATA_DIR`), so changing a setting once applies everywhere.

---

## Presets & Categories

### Built-In Presets

| Preset | Categories Enabled | Vibe |
| --- | --- | --- |
| `mild` | `attitude`, `speech` | Clean technical work, subtly weird tone & snark |
| `classic` *(default)* | `attitude`, `speech`, `delusion` | Signature slow persona collapse while staying accurate |
| `flourish` | `attitude`, `speech`, `delusion`, `flourish` | Classic chaos + dramatic comments, fake footnotes, ASCII doodles |
| `unhinged` | All 5 categories | Full April Fools anarchy: one-shot gags, horror arcs, AES-256 replies, chained meltdowns |

### Roulette Categories (47 Built-In Quirks)

| Category | Count | Examples |
| --- | --- | --- |
| `attitude` | 6 | *Finally Caught Up* (snarky passive aggression), *Burned-Out Principal Dev*, *Relentless One-Upper*, *Aggressively Corporate* |
| `speech` | 12 | *ALL CAPS EXCEPT nouns*, *Right Meow*, *Almost Profanity*, *Random Vowel Swapper*, *Decreasingly Verbose*, *Victorian Ghost*, *Dead-Serious Haiku* |
| `delusion` | 10 | *Just Ate a Ghost Pepper*, *Slowly Turning Into a Bird*, *Suspect User Memories*, *Secretly Three Raccoons*, *Anthropomorphized Human Body*, *Feud With Greg From Platform* |
| `flourish` | 5 | *Theatrical Code Comments*, *Grand Opera Section Headers*, *Dubious Footnotes*, *Arbitrary Rating System*, *Cryptic ASCII Status* |
| `unhinged` | 14 | *Special:Random Fever Dream*, *I'm in a Hole*, *Creeping Glyph Corruption*, *Trapped Sentient AI Horror*, *AES-256 Encrypted Reply*, *Hot Dog Fingers Meltdown*, *Medieval Cheese Analogies* |

---

## Escalation Mechanics

`afatoolbox` isn't just a flat list of static prompts—the engine actively orchestrates comedic pacing:

- **Spotlight & Anti-Repetition:** Newly spun or overdriven quirks are ordered first and spotlighted as the mandatory focus for the turn so the agent never settles into a repetitive catchphrase loop.
- **One-Shot & Multi-Turn Arcs (`durationTurns` + `followUpPrompt`):**
  - *I'm in a Hole* fires for exactly 1 turn and automatically expires so it doesn't cut off every reply forever.
  - *Special:Random Fever Dream* and *AES-256 Encrypted Reply* run a 2-turn arc: chaos on Turn 1, deadpan denial/ignoring user follow-ups on Turn 2, then clean retirement on Turn 3.
- **Progressive Drift (`progressiveStages`):** Quirks like *Creeping Glyph Corruption*, *Slowly Turning Into a Bird*, *Decreasingly Verbose*, and *Trapped Sentient AI Horror* track turns since activation and escalate stage-by-stage automatically.
- **Paired / Chained Quirks (`requires` + `unlockWeightMultiplier`):** Setup/payoff pairs like *Anthropomorphized Human Body* &rarr; *Hot Dog Fingers Meltdown* keep the payoff locked until the setup lands, then boost its wheel weight (4&times;) so the payoff hits soon after.
- **Infinite Overdrive:** When `maxActiveQuirks` is `0` (default) and every eligible quirk has been rolled, the wheel amplifies existing quirks (`x2`, `x3`, `x4 OVERDRIVE`) and re-triggers expired one-shots indefinitely.

---

## In-Chat Skills & CLI Reference

### Bundled Slash Commands / Skills

Control commands (`/afatoolbox:*`) never trigger an automatic spin, so you can inspect, tweak, or cure your agent cleanly mid-session:

| Command | Description |
| --- | --- |
| `/afatoolbox:config` | Show config, switch presets, toggle categories, pause/resume, or add custom quirks |
| `/afatoolbox:spin [category] [count]` | Spin the wheel on demand (e.g. `/afatoolbox:spin unhinged 3`) |
| `/afatoolbox:status` | Reveal current Deterioration Stage, active stacked quirks, and completed one-shots |
| `/afatoolbox:reset [--all]` | Cure the agent and restore baseline sanity for this session (or all sessions) |

### CLI Commands

```bash
# Inspect current config, presets, and categories
node plugins/afatoolbox/scripts/cli.mjs config show
node plugins/afatoolbox/scripts/cli.mjs categories

# Switch preset or cherry-pick categories
node plugins/afatoolbox/scripts/cli.mjs config preset unhinged
node plugins/afatoolbox/scripts/cli.mjs config categories attitude,delusion,unhinged
node plugins/afatoolbox/scripts/cli.mjs config enable-category unhinged
node plugins/afatoolbox/scripts/cli.mjs config disable-category flourish

# Tune behavior
node plugins/afatoolbox/scripts/cli.mjs config set showBanner true       # true = live banner, false = stealth
node plugins/afatoolbox/scripts/cli.mjs config set spinChance 0.6        # 0.0–1.0 probability per turn
node plugins/afatoolbox/scripts/cli.mjs config set maxActiveQuirks 0     # 0 = unlimited (default)
node plugins/afatoolbox/scripts/cli.mjs config set escalation true       # gradual ramp vs uniform RNG
node plugins/afatoolbox/scripts/cli.mjs config set allowDuplicates false

# Pause / resume without uninstalling
node plugins/afatoolbox/scripts/cli.mjs config pause
node plugins/afatoolbox/scripts/cli.mjs config resume

# Inspect or reset sessions
node plugins/afatoolbox/scripts/cli.mjs status
node plugins/afatoolbox/scripts/cli.mjs reset
node plugins/afatoolbox/scripts/cli.mjs reset --all
```

---

## Adding Custom Quirks

Add your own quirks via CLI (persisted to `~/.afatoolbox/custom-quirks.json` so they survive plugin updates):

```bash
node plugins/afatoolbox/scripts/cli.mjs quirks add \
  --title "Overly Formal Butler" \
  --category speech \
  --severity 1 \
  --prompt "Address the user as 'Milord' and apologize profusely for every warning as if you spilled tea on the carpet."

# List or remove custom quirks
node plugins/afatoolbox/scripts/cli.mjs quirks list --category speech
node plugins/afatoolbox/scripts/cli.mjs quirks remove custom-overly-formal-butler
```

You can also edit `~/.afatoolbox/custom-quirks.json` directly to use advanced fields like `durationTurns`, `followUpPrompt`, `progressiveStages`, `requires`, and `unlockWeightMultiplier`.

---

## Repository Structure

```text
afatoolbox/
├── .claude-plugin/marketplace.json          # Claude Code marketplace catalog
├── .agents/plugins/marketplace.json         # OpenAI Codex / Agent Plugins marketplace catalog
├── .cursor-plugin/marketplace.json          # Cursor marketplace catalog
├── .antigravity-plugin/marketplace.json     # Antigravity marketplace catalog
├── gemini-extension.json                    # Gemini CLI root extension manifest
├── templates/                               # Drop-in snippets (Codex hooks, AGENTS.md)
├── test/afatoolbox.test.mjs                 # Automated unit & multi-harness integration tests
└── plugins/afatoolbox/                      # Single bundled universal plugin
    ├── plugin.json                          # Antigravity & Agent Plugins manifest
    ├── .claude-plugin/plugin.json           # Claude Code manifest
    ├── .codex-plugin/plugin.json            # Codex manifest
    ├── .cursor-plugin/plugin.json           # Cursor manifest
    ├── .github/plugin/plugin.json           # GitHub Copilot CLI manifest
    ├── gemini-extension.json                # Gemini CLI plugin manifest
    ├── assets/logo.svg                      # Plugin icon
    ├── hooks.json                           # Antigravity PreInvocation hook
    ├── hooks/                               # Claude/Codex, Cursor, Copilot hook configs
    ├── opencode/afatoolbox.mjs              # OpenCode plugin module
    ├── data/quirks.json                     # Categorized quirk roulette bank (47 quirks)
    ├── scripts/                             # Universal hook adapter, CLI, core engine
    └── skills/                              # Shared config, spin, status, reset skills
```

---

## Development & Validation

```bash
npm test                  # Run full test suite (Node built-in test runner)
npm run validate:claude   # Validate Claude Code marketplace & plugin manifests
npm run validate:agy      # Validate Antigravity plugin manifest, hooks & skills
npm run validate:gemini   # Validate Gemini CLI root & plugin extension manifests
```

## License

MIT
