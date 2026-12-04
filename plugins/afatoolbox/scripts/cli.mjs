#!/usr/bin/env node
import {
  buildAdditionalContext,
  buildBannerMessage,
} from "./lib/prompt-builder.mjs";
import {
  applySpinToSession,
  computeChaosScore,
  getDeteriorationStage,
  loadCatalog,
} from "./lib/quirks.mjs";
import {
  getConfigPath,
  getDataDir,
  loadConfig,
  loadCustomQuirks,
  loadSession,
  resetAllSessions,
  resetSession,
  resolveSessionId,
  saveConfig,
  saveCustomQuirks,
  saveSession,
} from "./lib/storage.mjs";

function parseArgs(argv) {
  const positionals = [];
  const flags = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const eqIdx = token.indexOf("=");
      if (eqIdx !== -1) {
        flags[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("--")) {
          flags[key] = next;
          i += 1;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positionals.push(token);
    }
  }

  return { positionals, flags };
}

function parseBoolean(val) {
  if (typeof val === "boolean") return val;
  const s = String(val).trim().toLowerCase();
  if (["true", "1", "yes", "on"].includes(s)) return true;
  if (["false", "0", "no", "off"].includes(s)) return false;
  throw new Error(`Expected boolean (true/false), got "${val}"`);
}

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function printOutput(data, humanText, asJson) {
  if (asJson) {
    process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
  } else {
    process.stdout.write(`${humanText}\n`);
  }
}

function cmdSpin(positionals, flags) {
  const catalog = loadCatalog();
  const config = loadConfig();
  const sessionId = resolveSessionId(flags.session);
  const categoryOverride = flags.category || null;

  if (categoryOverride && !catalog.categories[categoryOverride]) {
    throw new Error(
      `Unknown category "${categoryOverride}". Valid categories: ${Object.keys(catalog.categories).join(", ")}`
    );
  }

  const count = Math.max(1, Math.min(20, Number(flags.count || 1) || 1));
  let session = loadSession(sessionId);
  const spun = [];
  let lastResult = null;

  for (let i = 0; i < count; i += 1) {
    lastResult = applySpinToSession({
      session,
      catalog,
      config,
      categoryOverride,
      forceSpin: true,
    });
    session = lastResult.session;
    if (lastResult.spunQuirk) {
      spun.push(lastResult.spunQuirk);
    } else {
      break;
    }
  }

  saveSession(session);

  const stage = getDeteriorationStage(
    catalog.stages,
    computeChaosScore(session)
  );
  const directive = buildAdditionalContext({
    session,
    spunQuirk: spun[spun.length - 1] || null,
    stage,
    config,
  });

  const result = {
    sessionId: session.sessionId,
    turnCount: session.turnCount,
    spunQuirks: spun,
    reason: lastResult?.reason || "spun",
    stage,
    activeCount: session.activeQuirks.length,
    activeQuirks: session.activeQuirks,
    banner: buildBannerMessage({
      session,
      spunQuirk: spun[spun.length - 1] || null,
      stage,
    }),
    directive,
  };

  const lines = [];
  if (spun.length > 0) {
    lines.push(
      `Spun ${spun.length} new quirk${spun.length === 1 ? "" : "s"} for session "${session.sessionId}":`
    );
    for (const q of spun) {
      lines.push(`  - [${q.category}] ${q.title}: ${q.prompt}`);
    }
  } else {
    lines.push(
      `No new quirk spun (${result.reason}). Session "${session.sessionId}" currently has ${session.activeQuirks.length} active quirks.`
    );
  }
  lines.push("");
  lines.push(
    `Deterioration Stage ${stage.level}: ${stage.label} (${session.activeQuirks.length} stacked)`
  );
  if (directive) {
    lines.push("");
    lines.push(directive);
  }

  printOutput(result, lines.join("\n"), Boolean(flags.json));
}

function cmdStatus(flags) {
  const catalog = loadCatalog();
  const config = loadConfig();
  const sessionId = resolveSessionId(flags.session);
  const session = loadSession(sessionId);
  const stage = getDeteriorationStage(
    catalog.stages,
    computeChaosScore(session)
  );

  const payload = {
    dataDir: getDataDir(),
    configPath: getConfigPath(),
    config,
    session,
    stage,
    totalQuirksInCatalog: catalog.quirks.length,
  };

  const lines = [
    `afatoolbox status`,
    `  Enabled:      ${config.enabled ? "yes" : "no (paused)"}`,
    `  Preset:       ${config.preset}`,
    `  Categories:   ${config.categories.join(", ")}`,
    `  Spin chance:  ${Math.round(config.spinChance * 100)}%`,
    `  Escalation:   ${config.escalation ? "on" : "off"}`,
    `  Max stacked:  ${config.maxActiveQuirks === 0 ? "unlimited" : config.maxActiveQuirks}`,
    `  Show banner:  ${config.showBanner ? "on" : "off (stealth)"}`,
    `  Session ID:   ${session.sessionId}`,
    `  Turn count:   ${session.turnCount}`,
    `  Stage:        ${stage.level} — ${stage.label}`,
    `  Active quirks (${session.activeQuirks.length}):`,
  ];

  if (session.activeQuirks.length === 0) {
    lines.push("    (none yet — agent is still dangerously sane)");
  } else {
    session.activeQuirks.forEach((q, idx) => {
      const badges = [];
      if ((Number(q.intensity) || 1) > 1) badges.push(`x${q.intensity} OVERDRIVE`);
      if (q.durationTurns) badges.push(`expires after ${q.durationTurns}t`);
      const meta = badges.length ? ` [${badges.join(", ")}]` : "";
      lines.push(
        `    ${idx + 1}. [turn ${q.spunAtTurn}] [${q.category}] ${q.title}${meta}`
      );
      lines.push(`       ${q.prompt}`);
    });
  }

  if (Array.isArray(session.expiredQuirks) && session.expiredQuirks.length > 0) {
    lines.push(`  Completed one-shots (${session.expiredQuirks.length}):`);
    session.expiredQuirks.forEach((q, idx) => {
      lines.push(
        `    ${idx + 1}. [turn ${q.spunAtTurn} -> expired turn ${q.expiredAtTurn}] [${q.category}] ${q.title}`
      );
    });
  }

  printOutput(payload, lines.join("\n"), Boolean(flags.json));
}

function cmdReset(flags) {
  if (flags.all) {
    const removed = resetAllSessions();
    printOutput(
      { reset: "all", sessionsCleared: removed },
      `Cleared ${removed} session${removed === 1 ? "" : "s"}. Sanity restored across all sessions.`,
      Boolean(flags.json)
    );
    return;
  }

  const sessionId = resolveSessionId(flags.session);
  const cleared = resetSession(sessionId);
  printOutput(
    { reset: "session", sessionId, cleared },
    cleared
      ? `Reset session "${sessionId}". Sanity restored.`
      : `Session "${sessionId}" was already clean.`,
    Boolean(flags.json)
  );
}

function cmdConfig(positionals, flags) {
  const catalog = loadCatalog();
  const config = loadConfig();
  const action = positionals[0] || "show";

  if (action === "show") {
    const lines = [
      `afatoolbox configuration (${getConfigPath()}):`,
      JSON.stringify(config, null, 2),
      "",
      "Available presets:",
      ...Object.entries(catalog.presets).map(
        ([id, p]) =>
          `  - ${id}: ${p.description} [${p.categories.join(", ")}]`
      ),
      "",
      "Available categories:",
      ...Object.entries(catalog.categories).map(
        ([id, c]) => `  - ${id}: ${c.description}`
      ),
    ];
    printOutput(
      { config, presets: catalog.presets, categories: catalog.categories },
      lines.join("\n"),
      Boolean(flags.json)
    );
    return;
  }

  if (action === "pause") {
    const saved = saveConfig({ ...config, enabled: false });
    printOutput(saved, "afatoolbox paused (enabled=false).", Boolean(flags.json));
    return;
  }

  if (action === "resume") {
    const saved = saveConfig({ ...config, enabled: true });
    printOutput(
      saved,
      "afatoolbox resumed (enabled=true). Let the deterioration continue.",
      Boolean(flags.json)
    );
    return;
  }

  if (action === "preset") {
    const presetName = positionals[1];
    const preset = catalog.presets[presetName];
    if (!preset) {
      throw new Error(
        `Unknown preset "${presetName}". Valid presets: ${Object.keys(catalog.presets).join(", ")}`
      );
    }
    const saved = saveConfig({
      ...config,
      preset: presetName,
      categories: [...preset.categories],
      escalation: preset.escalation,
      maxActiveQuirks: preset.maxActiveQuirks,
    });
    printOutput(
      saved,
      `Switched to preset "${presetName}" (${preset.name}): categories=[${saved.categories.join(", ")}], maxActiveQuirks=${saved.maxActiveQuirks}.`,
      Boolean(flags.json)
    );
    return;
  }

  if (action === "categories") {
    const raw = positionals[1] || "";
    const chosen = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (chosen.length === 0) {
      throw new Error(
        `Provide comma-separated categories. Valid: ${Object.keys(catalog.categories).join(", ")}`
      );
    }
    for (const cat of chosen) {
      if (!catalog.categories[cat]) {
        throw new Error(
          `Unknown category "${cat}". Valid: ${Object.keys(catalog.categories).join(", ")}`
        );
      }
    }
    const unique = [...new Set(chosen)];
    const saved = saveConfig({
      ...config,
      preset: "custom",
      categories: unique,
    });
    printOutput(
      saved,
      `Updated categories to [${unique.join(", ")}] (preset=custom).`,
      Boolean(flags.json)
    );
    return;
  }

  if (action === "enable-category" || action === "disable-category") {
    const cat = positionals[1];
    if (!catalog.categories[cat]) {
      throw new Error(
        `Unknown category "${cat}". Valid: ${Object.keys(catalog.categories).join(", ")}`
      );
    }
    const nextSet = new Set(config.categories);
    if (action === "enable-category") {
      nextSet.add(cat);
    } else {
      nextSet.delete(cat);
      if (nextSet.size === 0) {
        throw new Error("Cannot disable the last remaining active category.");
      }
    }
    const saved = saveConfig({
      ...config,
      preset: "custom",
      categories: [...nextSet],
    });
    printOutput(
      saved,
      `Active categories are now [${saved.categories.join(", ")}].`,
      Boolean(flags.json)
    );
    return;
  }

  if (action === "set") {
    const key = positionals[1];
    const value = positionals[2];
    if (!key || value === undefined) {
      throw new Error("Usage: config set <key> <value>");
    }

    const next = { ...config };
    switch (key) {
      case "enabled":
      case "escalation":
      case "allowDuplicates":
      case "showBanner":
        next[key] = parseBoolean(value);
        break;
      case "spinChance": {
        const num = Number(value);
        if (!Number.isFinite(num) || num < 0 || num > 1) {
          throw new Error("spinChance must be a number between 0 and 1.");
        }
        next.spinChance = num;
        break;
      }
      case "maxActiveQuirks": {
        const num = Number(value);
        if (!Number.isInteger(num) || num < 0) {
          throw new Error(
            "maxActiveQuirks must be a non-negative integer (0 = unlimited)."
          );
        }
        next.maxActiveQuirks = num;
        break;
      }
      default:
        throw new Error(
          `Unknown config key "${key}". Editable keys: enabled, spinChance, maxActiveQuirks, escalation, allowDuplicates, showBanner`
        );
    }

    const saved = saveConfig(next);
    printOutput(saved, `Set ${key}=${saved[key]}.`, Boolean(flags.json));
    return;
  }

  throw new Error(
    `Unknown config subcommand "${action}". Use: show, preset, categories, enable-category, disable-category, set, pause, resume.`
  );
}

function cmdQuirks(positionals, flags) {
  const catalog = loadCatalog();
  const action = positionals[0] || "list";

  if (action === "list") {
    const filterCat = flags.category || null;
    if (filterCat && !catalog.categories[filterCat]) {
      throw new Error(
        `Unknown category "${filterCat}". Valid: ${Object.keys(catalog.categories).join(", ")}`
      );
    }
    const items = filterCat
      ? catalog.quirks.filter((q) => q.category === filterCat)
      : catalog.quirks;

    const lines = [
      `Quirks (${items.length}${filterCat ? ` in ${filterCat}` : " total"}):`,
    ];
    for (const q of items) {
      const tag = q.custom ? " [custom]" : "";
      lines.push(
        `  - ${q.id} [${q.category}, sev ${q.severity}]${tag}: ${q.title}`
      );
      lines.push(`    ${q.prompt}`);
    }
    printOutput(items, lines.join("\n"), Boolean(flags.json));
    return;
  }

  if (action === "add") {
    const title = flags.title;
    const category = flags.category;
    const prompt = flags.prompt;
    const severity = Number(flags.severity || 2);

    if (!title || !category || !prompt) {
      throw new Error(
        "Usage: quirks add --title <title> --category <cat> --prompt <instruction> [--id <id>] [--severity 1|2|3]"
      );
    }
    if (!catalog.categories[category]) {
      throw new Error(
        `Unknown category "${category}". Valid: ${Object.keys(catalog.categories).join(", ")}`
      );
    }
    if (![1, 2, 3].includes(severity)) {
      throw new Error("severity must be 1, 2, or 3.");
    }

    const id = flags.id ? slugify(flags.id) : `custom-${slugify(title)}`;
    const existing = loadCustomQuirks().filter((q) => q.id !== id);
    const created = { id, title, category, severity, prompt };
    existing.push(created);
    saveCustomQuirks(existing);

    printOutput(
      created,
      `Added custom quirk "${created.title}" (${created.id}) in category "${created.category}".`,
      Boolean(flags.json)
    );
    return;
  }

  if (action === "remove") {
    const targetId = positionals[1];
    if (!targetId) {
      throw new Error("Usage: quirks remove <custom-quirk-id>");
    }
    const existing = loadCustomQuirks();
    const filtered = existing.filter((q) => q.id !== targetId);
    if (filtered.length === existing.length) {
      throw new Error(`No custom quirk found with id "${targetId}".`);
    }
    saveCustomQuirks(filtered);
    printOutput(
      { removed: targetId },
      `Removed custom quirk "${targetId}".`,
      Boolean(flags.json)
    );
    return;
  }

  throw new Error(
    `Unknown quirks subcommand "${action}". Use: list, add, remove.`
  );
}

function cmdCategories(flags) {
  const catalog = loadCatalog();
  const counts = {};
  for (const q of catalog.quirks) {
    counts[q.category] = (counts[q.category] || 0) + 1;
  }
  const summary = Object.entries(catalog.categories).map(([id, meta]) => ({
    id,
    ...meta,
    quirkCount: counts[id] || 0,
  }));

  const lines = [
    "Categories:",
    ...summary.map(
      (c) => `  - ${c.id} (${c.name}, ${c.quirkCount} quirks): ${c.description}`
    ),
    "",
    "Presets:",
    ...Object.entries(catalog.presets).map(
      ([id, p]) =>
        `  - ${id} (${p.name}): ${p.description} [${p.categories.join(", ")}]`
    ),
  ];

  printOutput(
    { categories: summary, presets: catalog.presets },
    lines.join("\n"),
    Boolean(flags.json)
  );
}

function printHelp() {
  process.stdout.write(`afatoolbox — April Fools Agent Toolbox CLI

Usage:
  cli.mjs spin [--category <cat>] [--count <n>] [--session <id>] [--json]
  cli.mjs status [--session <id>] [--json]
  cli.mjs reset [--session <id> | --all] [--json]
  cli.mjs config [show | preset <name> | categories <c1,c2> | enable-category <cat> | disable-category <cat> | set <key> <value> | pause | resume] [--json]
  cli.mjs quirks [list [--category <cat>] | add --title <t> --category <c> --prompt <p> [--severity 1-3] | remove <id>] [--json]
  cli.mjs categories [--json]
`);
}

function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  const [command, ...rest] = positionals;

  if (!command || command === "help" || flags.help) {
    printHelp();
    return;
  }

  switch (command) {
    case "spin":
      cmdSpin(rest, flags);
      break;
    case "status":
      cmdStatus(flags);
      break;
    case "reset":
      cmdReset(flags);
      break;
    case "config":
      cmdConfig(rest, flags);
      break;
    case "quirks":
      cmdQuirks(rest, flags);
      break;
    case "categories":
      cmdCategories(flags);
      break;
    default:
      throw new Error(`Unknown command "${command}". Run with --help for usage.`);
  }
}

try {
  main();
} catch (err) {
  process.stderr.write(`Error: ${err?.message || err}\n`);
  process.exit(1);
}
