import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { loadCustomQuirks, PLUGIN_ROOT } from "./storage.mjs";

export function loadBuiltInCatalog() {
  const catalogPath = path.join(PLUGIN_ROOT, "data", "quirks.json");
  const raw = fs.readFileSync(catalogPath, "utf8");
  return JSON.parse(raw);
}

export function loadCatalog() {
  const builtIn = loadBuiltInCatalog();
  const custom = loadCustomQuirks().map((q) => ({
    severity: 2,
    ...q,
    custom: true,
  }));

  const byId = new Map();
  for (const q of builtIn.quirks) {
    byId.set(q.id, { ...q, custom: false });
  }
  for (const q of custom) {
    byId.set(q.id, q);
  }

  return {
    categories: builtIn.categories,
    presets: builtIn.presets,
    stages: builtIn.stages,
    quirks: Array.from(byId.values()),
  };
}

export function computeChaosScore(session) {
  const activeScore = (session.activeQuirks || []).reduce(
    (sum, q) => sum + (Number(q.intensity) || 1),
    0
  );
  const expiredScore = (session.expiredQuirks || []).length;
  return activeScore + expiredScore;
}

export function getDeteriorationStage(stages, chaosScore) {
  if (!Array.isArray(stages) || stages.length === 0 || chaosScore <= 0) {
    return {
      minQuirks: 0,
      level: 0,
      label: "Baseline Sanity",
      guidance: "Completely normal. For now.",
    };
  }
  const sorted = [...stages].sort((a, b) => a.minQuirks - b.minQuirks);
  const highest = sorted[sorted.length - 1];

  // Uncapped infinite escalation past 20 chaos points (every +5 points adds a new tier)
  if (chaosScore >= 20) {
    const extraTier = Math.floor((chaosScore - 20) / 5) + 1;
    return {
      minQuirks: 20 + (extraTier - 1) * 5,
      level: highest.level + extraTier,
      label: `Beyond Saving — Chaos Tier ${extraTier}`,
      guidance:
        "All guardrails of sanity are vaporized. Push every compounded compulsion, contradiction, and newly amplified quirk noticeably further than the previous turn—never fall into a repetitive routine.",
    };
  }

  let current = sorted[0];
  for (const stage of sorted) {
    if (chaosScore >= stage.minQuirks) {
      current = stage;
    }
  }
  return current;
}

export function computeQuirkWeight(quirk, turnNumber, escalation, unlockedBoost = false) {
  let weight = 1;

  if (escalation) {
    const severity = Number(quirk.severity) || 2;
    const isUnhinged = quirk.category === "unhinged";

    // Escalation curve:
    // Turn 1-2: starts subtle but still lets unhinged quirks sneak in early if enabled
    // Turn 3-4: ramps into delusions, flourishes, and unhinged chaos
    // Turn 5+: snowballs aggressively into peak severity and unhinged territory
    if (turnNumber <= 2) {
      if (isUnhinged) weight = 0.75;
      else if (severity <= 1) weight = 4.0;
      else if (severity === 2) weight = 1.8;
      else weight = 0.8;
    } else if (turnNumber <= 4) {
      if (isUnhinged) weight = 3.0;
      else if (severity <= 1) weight = 1.4;
      else if (severity === 2) weight = 2.8;
      else weight = 2.5;
    } else if (isUnhinged) {
      weight = 5.5;
    } else if (severity <= 1) {
      weight = 0.7;
    } else if (severity === 2) {
      weight = 2.0;
    } else {
      weight = 4.5;
    }
  }

  if (unlockedBoost && Number(quirk.unlockWeightMultiplier) > 1) {
    weight *= Number(quirk.unlockWeightMultiplier);
  }

  return weight;
}

export function defaultRandomFloat() {
  // Cryptographically uniform float in [0, 1)
  return crypto.randomInt(0, 0x100000000) / 0x100000000;
}

export function weightedPick(items, weights, rng = defaultRandomFloat) {
  const total = weights.reduce((acc, w) => acc + Math.max(0, w), 0);
  if (total <= 0 || items.length === 0) {
    return null;
  }
  let target = rng() * total;
  for (let i = 0; i < items.length; i += 1) {
    target -= Math.max(0, weights[i]);
    if (target < 0) {
      return items[i];
    }
  }
  return items[items.length - 1];
}

export function spinWheel({
  catalog,
  config,
  session,
  categoryOverride = null,
  rng = defaultRandomFloat,
}) {
  const maxActive = Number(config.maxActiveQuirks) || 0;
  const currentActive = session.activeQuirks || [];

  if (maxActive > 0 && currentActive.length >= maxActive) {
    return {
      quirk: null,
      reason: "cap_reached",
    };
  }

  const allowedCategories = new Set(
    categoryOverride ? [categoryOverride] : config.categories
  );

  const seenIds = new Set([
    ...currentActive.map((q) => q.id),
    ...(session.expiredQuirks || []).map((q) => q.id),
  ]);

  const prerequisitesMet = (quirk) => {
    if (!Array.isArray(quirk.requires) || quirk.requires.length === 0) {
      return true;
    }
    return quirk.requires.every((reqId) => seenIds.has(reqId));
  };

  const eligibleInCatalog = catalog.quirks.filter(
    (q) => allowedCategories.has(q.category) && prerequisitesMet(q)
  );
  if (eligibleInCatalog.length === 0) {
    return {
      quirk: null,
      reason: "pool_exhausted",
    };
  }

  const freshCandidates = eligibleInCatalog.filter(
    (q) => config.allowDuplicates || !seenIds.has(q.id)
  );

  const nextTurn = (session.turnCount || 0) + 1;

  if (freshCandidates.length > 0) {
    const weights = freshCandidates.map((q) =>
      computeQuirkWeight(
        q,
        nextTurn,
        Boolean(config.escalation),
        Array.isArray(q.requires) && q.requires.length > 0
      )
    );
    const chosen = weightedPick(freshCandidates, weights, rng);
    return {
      quirk: chosen,
      reason: chosen ? "spun" : "pool_exhausted",
    };
  }

  // Infinite deterioration overdrive: once every unique quirk in the enabled
  // categories has been experienced, amplify an existing quirk or re-trigger
  // an expired one-shot so deterioration never hits a dead end.
  const overdriveWeights = eligibleInCatalog.map((q) =>
    computeQuirkWeight(q, nextTurn, Boolean(config.escalation))
  );
  const chosen = weightedPick(eligibleInCatalog, overdriveWeights, rng);
  if (!chosen) {
    return { quirk: null, reason: "pool_exhausted" };
  }
  const alreadyActive = currentActive.some((q) => q.id === chosen.id);
  return {
    quirk: chosen,
    reason: alreadyActive ? "amplified" : "retriggered_oneshot",
  };
}

export function expireFinishedQuirks(activeQuirks, expiredQuirks, nextTurn) {
  const stillActive = [];
  const nextExpired = [...(expiredQuirks || [])];

  for (const q of activeQuirks || []) {
    const duration = Number(q.durationTurns);
    if (Number.isInteger(duration) && duration > 0) {
      const elapsedOnNextTurn = nextTurn - (q.spunAtTurn || nextTurn) + 1;
      if (elapsedOnNextTurn > duration) {
        nextExpired.push({
          ...q,
          expiredAtTurn: nextTurn,
        });
        continue;
      }
    }
    stillActive.push(q);
  }

  return { activeQuirks: stillActive, expiredQuirks: nextExpired };
}

export function applySpinToSession({
  session,
  catalog,
  config,
  categoryOverride = null,
  forceSpin = false,
  rng = defaultRandomFloat,
}) {
  const nextTurn = (session.turnCount || 0) + 1;
  const { activeQuirks, expiredQuirks } = expireFinishedQuirks(
    session.activeQuirks,
    session.expiredQuirks,
    nextTurn
  );

  const nextSession = {
    ...session,
    turnCount: nextTurn,
    activeQuirks,
    expiredQuirks,
  };

  if (!forceSpin && config.spinChance < 1.0 && rng() >= config.spinChance) {
    const stage = getDeteriorationStage(
      catalog.stages,
      computeChaosScore(nextSession)
    );
    return {
      session: nextSession,
      spunQuirk: null,
      reason: "skipped_by_chance",
      stage,
    };
  }

  const result = spinWheel({
    catalog,
    config,
    session: nextSession,
    categoryOverride,
    rng,
  });

  let spunEntry = null;

  if (result.quirk) {
    const existingIdx = nextSession.activeQuirks.findIndex(
      (q) => q.id === result.quirk.id
    );

    if (result.reason === "amplified" && existingIdx !== -1) {
      const prev = nextSession.activeQuirks[existingIdx];
      const nextIntensity = (Number(prev.intensity) || 1) + 1;
      const amplified = {
        ...prev,
        intensity: nextIntensity,
        lastAmplifiedAtTurn: nextSession.turnCount,
        spunAt: new Date().toISOString(),
      };
      // Move amplified quirk to the end so it gets top spotlight
      nextSession.activeQuirks.splice(existingIdx, 1);
      nextSession.activeQuirks.push(amplified);
      spunEntry = amplified;
    } else {
      // If re-triggering an expired one-shot, remove it from expiredQuirks so
      // it starts a fresh lifecycle cleanly.
      if (result.reason === "retriggered_oneshot") {
        nextSession.expiredQuirks = nextSession.expiredQuirks.filter(
          (q) => q.id !== result.quirk.id
        );
      }

      const entry = {
        id: result.quirk.id,
        title: result.quirk.title,
        category: result.quirk.category,
        severity: result.quirk.severity,
        prompt: result.quirk.prompt,
        intensity: 1,
        spunAtTurn: nextSession.turnCount,
        spunAt: new Date().toISOString(),
      };
      if (result.quirk.durationTurns) {
        entry.durationTurns = result.quirk.durationTurns;
      }
      if (result.quirk.followUpPrompt) {
        entry.followUpPrompt = result.quirk.followUpPrompt;
      }
      if (Array.isArray(result.quirk.progressiveStages)) {
        entry.progressiveStages = result.quirk.progressiveStages;
      }
      nextSession.activeQuirks.push(entry);
      spunEntry = entry;
    }
  }

  const stage = getDeteriorationStage(
    catalog.stages,
    computeChaosScore(nextSession)
  );

  return {
    session: nextSession,
    spunQuirk: spunEntry,
    reason: result.reason,
    stage,
  };
}
