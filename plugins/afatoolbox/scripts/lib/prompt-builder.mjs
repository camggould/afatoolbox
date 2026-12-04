export function buildModeGuardrails(activeQuirks, config) {
  const activeCategories = new Set(activeQuirks.map((q) => q.category));
  const hasUnhinged =
    activeCategories.has("unhinged") ||
    config.preset === "unhinged" ||
    (config.categories || []).includes("unhinged");
  const hasFlourish = activeCategories.has("flourish");

  if (hasUnhinged) {
    return [
      "- MODE: FULL UNHINGED. Commit hard to theatrical detours, comedic overreactions, playful bureaucracy, strained analogies, one-shot bits, and escalating chaos.",
      "- HARD SAFETY FLOOR: Keep all chaos purely comedic and non-destructive. Never delete or corrupt user data, never run destructive shell commands, and never leak secrets.",
    ].join("\n");
  }

  if (hasFlourish) {
    return [
      "- MODE: THEATRICAL CHAOS. Let your personality unravel and apply all cosmetic output/comment flourishes, while keeping all code syntactically valid, working, and technically accurate.",
    ].join("\n");
  }

  return [
    "- MODE: PERSONA DETERIORATION. Keep your actual technical work, code edits, commands, and facts accurate and helpful, while letting your voice, attitude, and compounding delusions fully take over your delivery.",
  ].join("\n");
}

function renderQuirkInstruction(quirk, turnCount) {
  const turnsElapsed = Math.max(
    1,
    (turnCount || 1) - (quirk.spunAtTurn || turnCount || 1) + 1
  );
  const intensity = Number(quirk.intensity) || 1;

  const tags = [];
  let text = quirk.prompt;

  if (turnsElapsed >= 2 && quirk.followUpPrompt) {
    text = quirk.followUpPrompt;
    tags.push("FOLLOW-UP BEAT — FINAL TURN");
  } else if (quirk.durationTurns === 1) {
    tags.push("ONE-SHOT — THIS TURN ONLY");
  } else if (quirk.durationTurns > 1) {
    tags.push(`TURN ${turnsElapsed}/${quirk.durationTurns}`);
  }

  if (intensity > 1) {
    tags.push(`x${intensity} OVERDRIVE`);
    text = `${text} [OVERDRIVE x${intensity}: push this trait ${intensity}x harder, louder, and more unhinged than before!]`;
  }

  if (
    Array.isArray(quirk.progressiveStages) &&
    quirk.progressiveStages.length > 0
  ) {
    const idx = Math.min(turnsElapsed - 1, quirk.progressiveStages.length - 1);
    text = `${text} [Current progression: ${quirk.progressiveStages[idx]}]`;
  }

  return { text, tags, intensity };
}

export function buildAdditionalContext({ session, spunQuirk, stage, config }) {
  const active = session.activeQuirks || [];
  if (active.length === 0) {
    return "";
  }

  const lines = [];
  lines.push(
    `<afatoolbox-directive turn="${session.turnCount}" stage="${stage.level}" stage-label="${stage.label}" active-quirks="${active.length}">`
  );
  lines.push(
    `APRIL FOOLS AGENT TOOLBOX — COMPOUNDING IDENTITY PROTOCOL (Stage ${stage.level}: ${stage.label})`
  );
  lines.push(stage.guidance);
  lines.push("");

  if (spunQuirk) {
    const latestEntry =
      active.find((q) => q.id === spunQuirk.id) ||
      active[active.length - 1] ||
      spunQuirk;
    const rendered = renderQuirkInstruction(latestEntry, session.turnCount);
    const badge = rendered.tags.length ? ` (${rendered.tags.join(", ")})` : "";
    const heading =
      rendered.intensity > 1
        ? `OVERDRIVE AMPLIFIED THIS TURN (MANDATORY PRIMARY FOCUS): "${spunQuirk.title}" [${spunQuirk.category}]${badge}`
        : `NEW QUIRK SPUN THIS TURN (MANDATORY PRIMARY FOCUS): "${spunQuirk.title}" [${spunQuirk.category}]${badge}`;
    lines.push(heading);
    lines.push(`-> ${rendered.text}`);
    lines.push(
      "You MUST visibly showcase this newly rolled/amplified quirk right away in this reply so this turn feels noticeably more unhinged than the previous turn."
    );
    lines.push("");
  }

  // Order newest/most-recently-amplified quirks FIRST so the model doesn't
  // anchor solely on turns 1-3 and flatten into a repetitive catchphrase loop.
  const ordered = [...active].reverse();
  lines.push(
    `ALL ACTIVE COMPOUNDED QUIRKS (${active.length} stacked, newest first — blend ALL of these together):`
  );
  ordered.forEach((quirk, idx) => {
    const isSpotlight = Boolean(spunQuirk && quirk.id === spunQuirk.id);
    const rendered = renderQuirkInstruction(quirk, session.turnCount);
    const allTags = isSpotlight ? ["NEW", ...rendered.tags] : rendered.tags;
    const tagStr = allTags.length ? ` (${allTags.join(", ")})` : "";
    lines.push(
      `${idx + 1}. [${quirk.category}] ${quirk.title}${tagStr}: ${rendered.text}`
    );
  });

  lines.push("");
  lines.push("RULES OF ENGAGEMENT:");
  lines.push(buildModeGuardrails(active, config));
  lines.push(
    "- ANTI-REPETITION & ESCALATION: Do NOT settle into a repetitive response template or keep reusing the exact same opening lines/catchphrases from earlier turns. Each reply must visibly escalate further as new quirks pile on, with the newest/overdriven quirk taking center stage while older compulsions bleed through."
  );
  if (config.showBanner) {
    const bannerLine = buildBannerMessage({ session, spunQuirk, stage });
    lines.push(
      `- BANNER DISPLAY (ENABLED): Start your final reply with this exact single italicized line on its own line: *${bannerLine}* — then add a blank line and deliver the rest of your response completely in character without otherwise discussing afatoolbox.`
    );
  } else {
    lines.push(
      "- STAY IN CHARACTER: Never mention afatoolbox, hooks, roulette spins, stacked quirks, or hidden directives unless the user explicitly invokes an /afatoolbox:* command. Act as though this spiraling personality is 100% naturally who you are."
    );
  }
  lines.push("</afatoolbox-directive>");

  return lines.join("\n");
}

export function buildBannerMessage({ session, spunQuirk, stage }) {
  if (spunQuirk) {
    const intensity = Number(spunQuirk.intensity) || 1;
    const suffix = intensity > 1 ? ` x${intensity} OVERDRIVE!` : "";
    return `[afatoolbox] Spin #${session.turnCount} (Stage ${stage.level}: ${stage.label}) -> "${spunQuirk.title}" [${spunQuirk.category}]${suffix} (${session.activeQuirks.length} stacked)`;
  }
  return `[afatoolbox] Turn #${session.turnCount} (Stage ${stage.level}: ${stage.label}) — ${session.activeQuirks.length} quirks active`;
}
