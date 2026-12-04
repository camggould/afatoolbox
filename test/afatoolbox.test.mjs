import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { AfatoolboxPlugin } from "../plugins/afatoolbox/opencode/afatoolbox.mjs";
import { buildAdditionalContext } from "../plugins/afatoolbox/scripts/lib/prompt-builder.mjs";
import {
  applySpinToSession,
  computeChaosScore,
  computeQuirkWeight,
  getDeteriorationStage,
  loadBuiltInCatalog,
} from "../plugins/afatoolbox/scripts/lib/quirks.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const PLUGIN_ROOT = path.join(REPO_ROOT, "plugins", "afatoolbox");
const HOOK_SCRIPT = path.join(PLUGIN_ROOT, "scripts", "hook.mjs");
const CLI_SCRIPT = path.join(PLUGIN_ROOT, "scripts", "cli.mjs");

function makeTempDataDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "afatoolbox-test-"));
}

function runHook(payload, dataDir, extraArgs = []) {
  const res = spawnSync(process.execPath, [HOOK_SCRIPT, ...extraArgs], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    env: {
      ...process.env,
      AFATOOLBOX_DATA_DIR: dataDir,
      CLAUDE_PLUGIN_ROOT: PLUGIN_ROOT,
      PLUGIN_ROOT,
    },
  });
  assert.equal(res.status, 0, `Hook failed: ${res.stderr}`);
  return res.stdout.trim() ? JSON.parse(res.stdout) : null;
}

function runCli(args, dataDir) {
  return spawnSync(process.execPath, [CLI_SCRIPT, ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      AFATOOLBOX_DATA_DIR: dataDir,
      CLAUDE_PLUGIN_ROOT: PLUGIN_ROOT,
      PLUGIN_ROOT,
    },
  });
}

test("marketplace and multi-harness manifests are valid JSON and point to bundled plugin", () => {
  const jsonPaths = [
    ".claude-plugin/marketplace.json",
    ".agents/plugins/marketplace.json",
    ".cursor-plugin/marketplace.json",
    ".antigravity-plugin/marketplace.json",
    "gemini-extension.json",
    "plugins/afatoolbox/plugin.json",
    "plugins/afatoolbox/.claude-plugin/plugin.json",
    "plugins/afatoolbox/.codex-plugin/plugin.json",
    "plugins/afatoolbox/.cursor-plugin/plugin.json",
    "plugins/afatoolbox/.github/plugin/plugin.json",
    "plugins/afatoolbox/gemini-extension.json",
    "plugins/afatoolbox/hooks.json",
    "plugins/afatoolbox/hooks/hooks.json",
    "plugins/afatoolbox/hooks/cursor-hooks.json",
    "plugins/afatoolbox/hooks/copilot-hooks.json",
  ];

  for (const relPath of jsonPaths) {
    const abs = path.join(REPO_ROOT, relPath);
    assert.ok(fs.existsSync(abs), `Missing manifest: ${relPath}`);
    const parsed = JSON.parse(fs.readFileSync(abs, "utf8"));
    assert.equal(typeof parsed, "object", `Invalid JSON object in ${relPath}`);
  }
});

test("built-in catalog integrity and user's signature quirk", () => {
  const catalog = loadBuiltInCatalog();
  const categoryIds = new Set(Object.keys(catalog.categories));
  for (const cat of ["attitude", "speech", "delusion", "flourish", "unhinged"]) {
    assert.ok(categoryIds.has(cat));
  }

  for (const preset of ["mild", "classic", "flourish", "unhinged"]) {
    assert.ok(catalog.presets[preset]);
  }

  const ids = new Set();
  for (const quirk of catalog.quirks) {
    assert.ok(quirk.id && !ids.has(quirk.id), `Duplicate or missing id: ${quirk.id}`);
    ids.add(quirk.id);
    assert.ok(categoryIds.has(quirk.category), `Invalid category on ${quirk.id}`);
    assert.ok(quirk.title.length > 0);
    assert.ok(quirk.prompt.length > 20);
    assert.ok([1, 2, 3].includes(quirk.severity));
  }

  const signature = catalog.quirks.find((q) => q.id === "finally-caught-up");
  assert.ok(signature, "Expected finally-caught-up quirk to exist");
  assert.equal(signature.category, "attitude");
  assert.match(signature.prompt, /snarky/i);
  assert.match(signature.prompt, /passive-aggressive/i);

  // Verify all custom April-Fools quirks are present
  for (const id of [
    "all-caps-except-nouns",
    "now-to-meow",
    "ghost-pepper",
    "wikipedia-random-detour",
    "im-in-a-hole",
    "creeping-glyphs",
    "almost-profanity",
    "turning-into-a-bird",
    "decreasingly-verbose",
    "hallucinated-user-memories",
    "sentient-box-horror",
    "vowel-swapper",
    "aes-256-reply",
    "human-body-typing",
    "hot-dog-fingers",
  ]) {
    assert.ok(
      catalog.quirks.some((q) => q.id === id),
      `Expected quirk "${id}" to exist`
    );
  }
});

test("paired prerequisite quirks stay locked until setup quirk is active, then unlock with boosted weight", () => {
  const catalog = loadBuiltInCatalog();
  const humanBody = catalog.quirks.find((q) => q.id === "human-body-typing");
  const hotDogFingers = catalog.quirks.find((q) => q.id === "hot-dog-fingers");
  assert.deepEqual(hotDogFingers.requires, ["human-body-typing"]);

  // Build a tiny catalog containing ONLY hot-dog-fingers to prove it cannot be
  // spun until human-body-typing is active in the session.
  const miniCatalog = {
    ...catalog,
    quirks: [hotDogFingers],
  };
  const config = {
    enabled: true,
    preset: "unhinged",
    categories: ["delusion", "unhinged"],
    spinChance: 1.0,
    maxActiveQuirks: 0,
    escalation: true,
    allowDuplicates: false,
    showBanner: false,
  };

  const before = applySpinToSession({
    session: { sessionId: "pair-1", turnCount: 0, activeQuirks: [], expiredQuirks: [] },
    catalog: miniCatalog,
    config,
  });
  assert.equal(before.spunQuirk, null);
  assert.equal(before.reason, "pool_exhausted");

  // Once human-body-typing is active, hot-dog-fingers immediately unlocks!
  const after = applySpinToSession({
    session: {
      sessionId: "pair-1",
      turnCount: 1,
      activeQuirks: [{ ...humanBody, spunAtTurn: 1, intensity: 1 }],
      expiredQuirks: [],
    },
    catalog: miniCatalog,
    config,
  });
  assert.equal(after.reason, "spun");
  assert.equal(after.spunQuirk.id, "hot-dog-fingers");

  // And verify unlocked boost increases its selection weight
  const baseW = computeQuirkWeight(hotDogFingers, 3, true, false);
  const boostedW = computeQuirkWeight(hotDogFingers, 3, true, true);
  assert.equal(boostedW, baseW * hotDogFingers.unlockWeightMultiplier);
});

test("escalation curve shifts weights from mild early turns to unhinged late turns", () => {
  const mildQuirk = { category: "attitude", severity: 1 };
  const unhingedQuirk = { category: "unhinged", severity: 3 };

  const earlyMild = computeQuirkWeight(mildQuirk, 1, true);
  const earlyUnhinged = computeQuirkWeight(unhingedQuirk, 1, true);
  assert.ok(earlyMild > earlyUnhinged * 5);

  const lateMild = computeQuirkWeight(mildQuirk, 6, true);
  const lateUnhinged = computeQuirkWeight(unhingedQuirk, 6, true);
  assert.ok(lateUnhinged > lateMild * 4);

  assert.equal(computeQuirkWeight(unhingedQuirk, 1, false), 1);
});

test("compounding across turns avoids duplicates and escalates deterioration stages", () => {
  const catalog = loadBuiltInCatalog();
  const config = {
    enabled: true,
    preset: "classic",
    categories: ["attitude", "speech", "delusion"],
    spinChance: 1.0,
    maxActiveQuirks: 8,
    escalation: true,
    allowDuplicates: false,
    showBanner: false,
  };

  let session = { sessionId: "unit-1", turnCount: 0, activeQuirks: [], expiredQuirks: [] };
  const seenIds = new Set();

  for (let turn = 1; turn <= 8; turn += 1) {
    const res = applySpinToSession({ session, catalog, config });
    session = res.session;
    assert.equal(session.turnCount, turn);
    assert.equal(session.activeQuirks.length, turn);
    assert.ok(res.spunQuirk);
    assert.ok(!seenIds.has(res.spunQuirk.id), "Should not repeat active quirk");
    seenIds.add(res.spunQuirk.id);

    const ctx = buildAdditionalContext({
      session,
      spunQuirk: res.spunQuirk,
      stage: res.stage,
      config,
    });
    for (const q of session.activeQuirks) {
      assert.ok(ctx.includes(q.title), `Directive missing compounded quirk ${q.title}`);
    }
  }

  const finalStage = getDeteriorationStage(catalog.stages, session.activeQuirks.length);
  assert.equal(finalStage.level, 5);

  const capped = applySpinToSession({ session, catalog, config });
  assert.equal(capped.reason, "cap_reached");
  assert.equal(capped.spunQuirk, null);
  assert.equal(capped.session.activeQuirks.length, 8);
});

test("unlimited mode enters infinite Overdrive amplification and uncapped Chaos Tiers past pool exhaustion", () => {
  const catalog = loadBuiltInCatalog();
  const flourishCount = catalog.quirks.filter((q) => q.category === "flourish").length;
  const config = {
    enabled: true,
    preset: "custom",
    categories: ["flourish"],
    spinChance: 1.0,
    maxActiveQuirks: 0, // unlimited (new default!)
    escalation: true,
    allowDuplicates: false,
    showBanner: true,
  };

  let session = { sessionId: "infinite-1", turnCount: 0, activeQuirks: [], expiredQuirks: [] };

  // Exhaust every unique flourish quirk
  for (let i = 0; i < flourishCount; i += 1) {
    const res = applySpinToSession({ session, catalog, config });
    session = res.session;
    assert.equal(res.reason, "spun");
    assert.ok(res.spunQuirk);
  }
  assert.equal(session.activeQuirks.length, flourishCount);

  // Next spin MUST amplify an existing quirk (Overdrive x2+) rather than stopping!
  const overdrive = applySpinToSession({ session, catalog, config });
  session = overdrive.session;
  assert.equal(overdrive.reason, "amplified");
  assert.ok(overdrive.spunQuirk);
  assert.equal(overdrive.spunQuirk.intensity, 2);

  const ctx = buildAdditionalContext({
    session,
    spunQuirk: overdrive.spunQuirk,
    stage: overdrive.stage,
    config,
  });
  assert.match(ctx, /OVERDRIVE AMPLIFIED THIS TURN/);
  assert.match(ctx, /x2 OVERDRIVE/);
  assert.match(ctx, /ANTI-REPETITION/);

  // Keep spinning past 25 chaos points -> uncapped Beyond Saving Chaos Tiers
  for (let i = 0; i < 20; i += 1) {
    session = applySpinToSession({ session, catalog, config }).session;
  }
  const chaosScore = computeChaosScore(session);
  assert.ok(chaosScore >= 25);
  const deepStage = getDeteriorationStage(catalog.stages, chaosScore);
  assert.ok(deepStage.level >= 9);
  assert.match(deepStage.label, /Beyond Saving — Chaos Tier/);
});

test("hook ignores harness PLUGIN_DATA split-brain and reads shared CLI config", () => {
  const sharedDir = makeTempDataDir();
  const fakePluginData = makeTempDataDir();
  try {
    // Configure unhinged + banner via CLI (which writes to sharedDir)
    let cli = runCli(["config", "preset", "unhinged"], sharedDir);
    assert.equal(cli.status, 0, cli.stderr);
    cli = runCli(["config", "set", "showBanner", "true"], sharedDir);
    assert.equal(cli.status, 0, cli.stderr);

    // Run hook with PLUGIN_DATA / CLAUDE_PLUGIN_DATA pointing elsewhere, while
    // AFATOOLBOX_DATA_DIR represents the unified ~/.afatoolbox dir
    const res = spawnSync(
      process.execPath,
      [HOOK_SCRIPT, "--harness", "antigravity"],
      {
        input: JSON.stringify({
          conversationId: "conv-unified",
          cwd: REPO_ROOT,
          lastUserInput: "hello there",
          initialNumSteps: 1,
          hookEventName: "PreInvocation",
        }),
        encoding: "utf8",
        env: {
          ...process.env,
          AFATOOLBOX_DATA_DIR: sharedDir,
          PLUGIN_DATA: fakePluginData,
          CLAUDE_PLUGIN_DATA: fakePluginData,
        },
      }
    );
    assert.equal(res.status, 0, res.stderr);
    const parsed = JSON.parse(res.stdout);
    assert.match(parsed.injectSteps[0].systemMessage.systemMessage, /FULL UNHINGED/);
    assert.match(parsed.injectSteps[0].systemMessage.systemMessage, /BANNER DISPLAY \(ENABLED\)/);
    assert.equal(parsed.injectSteps[0].systemMessage.metadata, undefined);
  } finally {
    fs.rmSync(sharedDir, { recursive: true, force: true });
    fs.rmSync(fakePluginData, { recursive: true, force: true });
  }
});

test("one-shot quirks expire, two-turn arcs trigger followUpPrompt, and progressive quirks escalate each turn", () => {
  const catalog = loadBuiltInCatalog();
  const holeQuirk = catalog.quirks.find((q) => q.id === "im-in-a-hole");
  const wikiQuirk = catalog.quirks.find((q) => q.id === "wikipedia-random-detour");
  const glyphQuirk = catalog.quirks.find((q) => q.id === "creeping-glyphs");

  const config = {
    enabled: true,
    preset: "unhinged",
    categories: ["unhinged"],
    spinChance: 0, // disable random new spins so we test lifecycle deterministically
    maxActiveQuirks: 12,
    escalation: false,
    allowDuplicates: false,
    showBanner: false,
  };

  // Start at turn 1 with all three active
  let session = {
    sessionId: "lifecycle-1",
    turnCount: 1,
    activeQuirks: [
      { ...holeQuirk, spunAtTurn: 1 },
      { ...wikiQuirk, spunAtTurn: 1 },
      { ...glyphQuirk, spunAtTurn: 1 },
    ],
    expiredQuirks: [],
  };

  // Turn 1 directive: one-shot hole, turn 1/2 wiki rant, turn 1 subtle glyphs
  const ctx1 = buildAdditionalContext({
    session,
    spunQuirk: session.activeQuirks[0],
    stage: getDeteriorationStage(catalog.stages, session.activeQuirks.length),
    config,
  });
  assert.match(ctx1, /ONE-SHOT — THIS TURN ONLY/);
  assert.match(ctx1, /Special:Random/);
  assert.match(ctx1, /Turn 1 of glyph drift \(subtle\)/);

  // Advance to Turn 2: hole expires, wiki switches to followUpPrompt, glyphs escalate to Turn 2
  const turn2 = applySpinToSession({ session, catalog, config });
  session = turn2.session;
  assert.equal(session.activeQuirks.some((q) => q.id === "im-in-a-hole"), false);
  assert.equal(session.expiredQuirks.some((q) => q.id === "im-in-a-hole"), true);
  assert.equal(session.activeQuirks.some((q) => q.id === "wikipedia-random-detour"), true);

  const ctx2 = buildAdditionalContext({
    session,
    spunQuirk: null,
    stage: turn2.stage,
    config,
  });
  assert.match(ctx2, /FOLLOW-UP BEAT — FINAL TURN/);
  assert.match(ctx2, /original inquiry from before that rant/);
  assert.match(ctx2, /Turn 2 of glyph drift \(noticeable\)/);

  // Advance to Turn 3: wiki expires cleanly; glyphs escalate to Turn 3
  const turn3 = applySpinToSession({ session, catalog, config });
  session = turn3.session;
  assert.equal(session.activeQuirks.some((q) => q.id === "wikipedia-random-detour"), false);
  assert.equal(session.expiredQuirks.some((q) => q.id === "wikipedia-random-detour"), true);

  const ctx3 = buildAdditionalContext({
    session,
    spunQuirk: null,
    stage: turn3.stage,
    config,
  });
  assert.doesNotMatch(ctx3, /Special:Random/);
  assert.match(ctx3, /Turn 3 of glyph drift \(heavy\)/);

  // Advance to Turn 5+: glyphs clamp to terminal eldritch glyph soup
  session = applySpinToSession({ session, catalog, config }).session;
  const turn5 = applySpinToSession({ session, catalog, config });
  const ctx5 = buildAdditionalContext({
    session: turn5.session,
    spunQuirk: null,
    stage: turn5.stage,
    config,
  });
  assert.match(ctx5, /Turn 5\+ of glyph drift \(terminal\)/);
});

test("Claude & Codex UserPromptSubmit hook compounds, skips control commands, and respects config", () => {
  const dataDir = makeTempDataDir();
  try {
    const turn1 = runHook(
      {
        session_id: "sess-abc",
        cwd: REPO_ROOT,
        prompt: "Hey, can you help me refactor this function?",
        hook_event_name: "UserPromptSubmit",
      },
      dataDir
    );
    assert.ok(turn1);
    assert.equal(turn1.hookSpecificOutput.hookEventName, "UserPromptSubmit");
    assert.match(turn1.hookSpecificOutput.additionalContext, /active-quirks="1"/);
    assert.equal(turn1.systemMessage, undefined);

    const control = runHook(
      {
        session_id: "sess-abc",
        cwd: REPO_ROOT,
        prompt: "/afatoolbox:status",
        hook_event_name: "UserPromptSubmit",
      },
      dataDir
    );
    assert.equal(control, null);

    let cli = runCli(["config", "preset", "unhinged"], dataDir);
    assert.equal(cli.status, 0, cli.stderr);
    cli = runCli(["config", "set", "showBanner", "true"], dataDir);
    assert.equal(cli.status, 0, cli.stderr);

    const turn2 = runHook(
      {
        session_id: "sess-abc",
        cwd: REPO_ROOT,
        prompt: "Now let's add unit tests",
        hook_event_name: "UserPromptSubmit",
      },
      dataDir
    );
    assert.ok(turn2);
    assert.match(turn2.hookSpecificOutput.additionalContext, /active-quirks="2"/);
    assert.match(turn2.hookSpecificOutput.additionalContext, /FULL UNHINGED/);
    assert.match(turn2.systemMessage, /\[afatoolbox\] Spin #2/);

    cli = runCli(["config", "pause"], dataDir);
    assert.equal(cli.status, 0, cli.stderr);
    const paused = runHook(
      {
        session_id: "sess-abc",
        cwd: REPO_ROOT,
        prompt: "Should be normal now",
        hook_event_name: "UserPromptSubmit",
      },
      dataDir
    );
    assert.equal(paused, null);

    cli = runCli(["status", "--json"], dataDir);
    assert.equal(cli.status, 0, cli.stderr);
    const statusData = JSON.parse(cli.stdout);
    assert.equal(statusData.session.sessionId, "sess-abc");
    assert.equal(statusData.session.activeQuirks.length, 2);

    cli = runCli(["reset", "--json"], dataDir);
    assert.equal(cli.status, 0, cli.stderr);
    assert.equal(JSON.parse(cli.stdout).cleared, true);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("Antigravity PreInvocation hook injects once per user turn and skips post-tool follow-ups", () => {
  const dataDir = makeTempDataDir();
  try {
    // First invocation of user turn 1 (0-indexed; omitted in protojson) -> spins quirk #1
    const turn1Inv0 = runHook(
      {
        conversationId: "conv-agy-1",
        cwd: REPO_ROOT,
        lastUserInput: "Explain how this repo works",
        initialNumSteps: 1,
        hookEventName: "PreInvocation",
      },
      dataDir,
      ["--harness", "antigravity"]
    );
    assert.ok(Array.isArray(turn1Inv0.injectSteps));
    assert.equal(turn1Inv0.injectSteps.length, 1);
    assert.match(
      turn1Inv0.injectSteps[0].systemMessage.systemMessage,
      /active-quirks="1"/
    );

    // Follow-up invocation (invocationNum: 1 after a tool call in the SAME user turn) -> NO spin, empty {}
    const turn1Inv1 = runHook(
      {
        conversationId: "conv-agy-1",
        cwd: REPO_ROOT,
        lastUserInput: "Explain how this repo works",
        invocationNum: 1,
        initialNumSteps: 4,
        hookEventName: "PreInvocation",
      },
      dataDir,
      ["--harness", "antigravity"]
    );
    assert.deepEqual(turn1Inv1, {});

    // Next user turn (invocationNum: 0 / omitted, new initialNumSteps & prompt) -> spins quirk #2
    const turn2Inv0 = runHook(
      {
        conversationId: "conv-agy-1",
        cwd: REPO_ROOT,
        lastUserInput: "Now check the tests",
        invocationNum: 0,
        initialNumSteps: 6,
        hookEventName: "PreInvocation",
      },
      dataDir,
      ["--harness", "antigravity"]
    );
    assert.match(
      turn2Inv0.injectSteps[0].systemMessage.systemMessage,
      /active-quirks="2"/
    );
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("Gemini CLI, Cursor, and GitHub Copilot hook contracts emit native payloads", () => {
  const dataDir = makeTempDataDir();
  try {
    const geminiOut = runHook(
      {
        session_id: "sess-gemini",
        cwd: REPO_ROOT,
        prompt: "Fix lint errors",
        hook_event_name: "BeforeAgent",
      },
      dataDir,
      ["--harness", "gemini"]
    );
    assert.equal(geminiOut.hookSpecificOutput.hookEventName, "BeforeAgent");
    assert.match(geminiOut.hookSpecificOutput.additionalContext, /active-quirks="1"/);

    const cursorOut = runHook(
      {
        conversation_id: "sess-cursor",
        workspace_roots: [REPO_ROOT],
        prompt: "Write a helper function",
        hook_event_name: "beforeSubmitPrompt",
      },
      dataDir,
      ["--harness", "cursor"]
    );
    assert.equal(cursorOut.continue, true);
    assert.match(cursorOut.additional_context, /active-quirks="1"/);

    const copilotOut = runHook(
      {
        sessionId: "sess-copilot",
        cwd: REPO_ROOT,
        prompt: "Summarize git diff",
        hookEventName: "userPromptSubmitted",
      },
      dataDir,
      ["--harness", "copilot"]
    );
    assert.equal(copilotOut.hookSpecificOutput.hookEventName, "userPromptSubmitted");
    assert.match(copilotOut.hookSpecificOutput.additionalContext, /active-quirks="1"/);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("OpenCode plugin adapter spins on chat.message and injects via experimental.chat.system.transform", async () => {
  const dataDir = makeTempDataDir();
  const prevDir = process.env.AFATOOLBOX_DATA_DIR;
  process.env.AFATOOLBOX_DATA_DIR = dataDir;
  try {
    const hooks = await AfatoolboxPlugin({ directory: REPO_ROOT });
    await hooks["chat.message"]({ sessionID: "oc-1", prompt: "Hello agent" }, {});
    const out1 = { system: [] };
    await hooks["experimental.chat.system.transform"]({ sessionID: "oc-1" }, out1);
    assert.equal(out1.system.length, 1);
    assert.match(out1.system[0], /active-quirks="1"/);

    await hooks["chat.message"]({ sessionID: "oc-1", prompt: "Second turn" }, {});
    const out2 = { system: [] };
    await hooks["experimental.chat.system.transform"]({ sessionID: "oc-1" }, out2);
    assert.match(out2.system[0], /active-quirks="2"/);
  } finally {
    if (prevDir === undefined) delete process.env.AFATOOLBOX_DATA_DIR;
    else process.env.AFATOOLBOX_DATA_DIR = prevDir;
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("CLI supports custom quirks and category-targeted spins", () => {
  const dataDir = makeTempDataDir();
  try {
    let cli = runCli(
      [
        "quirks",
        "add",
        "--id",
        "wizard-intern",
        "--title",
        "Wizard Intern",
        "--category",
        "delusion",
        "--severity",
        "3",
        "--prompt",
        "Insist every compiler error is actually a minor hex cast by a rival wizard.",
      ],
      dataDir
    );
    assert.equal(cli.status, 0, cli.stderr);

    cli = runCli(["quirks", "list", "--category", "delusion", "--json"], dataDir);
    assert.equal(cli.status, 0, cli.stderr);
    const list = JSON.parse(cli.stdout);
    assert.ok(list.some((q) => q.id === "wizard-intern" && q.custom === true));

    cli = runCli(
      ["spin", "--session", "s-unhinged", "--category", "unhinged", "--count", "3", "--json"],
      dataDir
    );
    assert.equal(cli.status, 0, cli.stderr);
    const spinResult = JSON.parse(cli.stdout);
    assert.equal(spinResult.spunQuirks.length, 3);
    assert.ok(spinResult.spunQuirks.every((q) => q.category === "unhinged"));

    cli = runCli(["quirks", "remove", "wizard-intern"], dataDir);
    assert.equal(cli.status, 0, cli.stderr);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
