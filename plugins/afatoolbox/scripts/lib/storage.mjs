import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Always resolve relative to this module (plugins/afatoolbox) so data/quirks.json
// is found reliably across every harness regardless of CWD or env vars.
export const PLUGIN_ROOT = path.resolve(__dirname, "..", "..");

export const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  preset: "classic",
  categories: ["attitude", "speech", "delusion"],
  spinChance: 1.0,
  maxActiveQuirks: 0,
  escalation: true,
  allowDuplicates: false,
  showBanner: false,
});

export function getDataDir() {
  // Use a single shared user data dir (~/.afatoolbox) so CLI commands and
  // hooks across all harnesses (Antigravity, Claude Code, Codex, Gemini,
  // Cursor, Copilot, OpenCode) always read/write the exact same config and
  // session state instead of split-braining across per-harness plugin_data dirs.
  return process.env.AFATOOLBOX_DATA_DIR || path.join(os.homedir(), ".afatoolbox");
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJsonSafe(filePath, fallback) {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath, value) {
  ensureDir(path.dirname(filePath));
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  fs.renameSync(tmpPath, filePath);
}

export function getConfigPath() {
  return path.join(getDataDir(), "config.json");
}

export function getCustomQuirksPath() {
  return path.join(getDataDir(), "custom-quirks.json");
}

export function getSessionsDir() {
  return path.join(getDataDir(), "sessions");
}

export function getLatestPointerPath() {
  return path.join(getDataDir(), "latest-sessions.json");
}

export function sanitizeSessionId(sessionId) {
  if (!sessionId || typeof sessionId !== "string") {
    return "default";
  }
  const cleaned = sessionId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
  return cleaned || "default";
}

export function getSessionPath(sessionId) {
  return path.join(getSessionsDir(), `${sanitizeSessionId(sessionId)}.json`);
}

export function loadConfig() {
  const stored = readJsonSafe(getConfigPath(), {});
  const merged = {
    ...DEFAULT_CONFIG,
    ...stored,
  };

  if (!Array.isArray(merged.categories) || merged.categories.length === 0) {
    merged.categories = [...DEFAULT_CONFIG.categories];
  }
  if (typeof merged.spinChance !== "number" || Number.isNaN(merged.spinChance)) {
    merged.spinChance = DEFAULT_CONFIG.spinChance;
  }
  merged.spinChance = Math.max(0, Math.min(1, merged.spinChance));

  if (
    typeof merged.maxActiveQuirks !== "number" ||
    !Number.isFinite(merged.maxActiveQuirks) ||
    merged.maxActiveQuirks < 0
  ) {
    merged.maxActiveQuirks = DEFAULT_CONFIG.maxActiveQuirks;
  }

  return merged;
}

export function saveConfig(nextConfig) {
  const merged = {
    ...DEFAULT_CONFIG,
    ...nextConfig,
  };
  writeJsonAtomic(getConfigPath(), merged);
  return merged;
}

export function loadCustomQuirks() {
  const raw = readJsonSafe(getCustomQuirksPath(), []);
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item) =>
      item &&
      typeof item.id === "string" &&
      typeof item.title === "string" &&
      typeof item.category === "string" &&
      typeof item.prompt === "string"
  );
}

export function saveCustomQuirks(quirks) {
  writeJsonAtomic(getCustomQuirksPath(), quirks);
  return quirks;
}

export function createEmptySession(sessionId, cwd = process.cwd()) {
  const now = new Date().toISOString();
  return {
    sessionId: sanitizeSessionId(sessionId),
    cwd,
    turnCount: 0,
    activeQuirks: [],
    expiredQuirks: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function loadSession(sessionId, cwd = process.cwd()) {
  const sid = sanitizeSessionId(sessionId);
  const stored = readJsonSafe(getSessionPath(sid), null);
  if (!stored || !Array.isArray(stored.activeQuirks)) {
    return createEmptySession(sid, cwd);
  }
  return {
    ...createEmptySession(sid, cwd),
    ...stored,
    sessionId: sid,
  };
}

export function saveSession(session) {
  const sid = sanitizeSessionId(session.sessionId);
  const updated = {
    ...session,
    sessionId: sid,
    updatedAt: new Date().toISOString(),
  };
  writeJsonAtomic(getSessionPath(sid), updated);
  recordLatestSession(sid, updated.cwd);
  return updated;
}

export function recordLatestSession(sessionId, cwd) {
  const pointers = readJsonSafe(getLatestPointerPath(), {
    latest: null,
    byCwd: {},
  });
  const sid = sanitizeSessionId(sessionId);
  pointers.latest = sid;
  if (cwd) {
    pointers.byCwd = pointers.byCwd || {};
    pointers.byCwd[path.resolve(cwd)] = sid;
  }
  writeJsonAtomic(getLatestPointerPath(), pointers);
}

export function resolveSessionId(explicitSessionId, cwd = process.cwd()) {
  if (explicitSessionId) {
    return sanitizeSessionId(explicitSessionId);
  }
  const pointers = readJsonSafe(getLatestPointerPath(), null);
  if (pointers) {
    const resolvedCwd = path.resolve(cwd);
    if (pointers.byCwd && pointers.byCwd[resolvedCwd]) {
      return pointers.byCwd[resolvedCwd];
    }
    if (pointers.latest) {
      return pointers.latest;
    }
  }
  return "default";
}

export function resetSession(sessionId) {
  const sid = sanitizeSessionId(sessionId);
  const filePath = getSessionPath(sid);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
    return true;
  }
  return false;
}

export function resetAllSessions() {
  const dir = getSessionsDir();
  if (!fs.existsSync(dir)) return 0;
  let removed = 0;
  for (const entry of fs.readdirSync(dir)) {
    if (entry.endsWith(".json")) {
      fs.unlinkSync(path.join(dir, entry));
      removed += 1;
    }
  }
  const pointerPath = getLatestPointerPath();
  if (fs.existsSync(pointerPath)) {
    fs.unlinkSync(pointerPath);
  }
  return removed;
}

export function listSessions() {
  const dir = getSessionsDir();
  if (!fs.existsSync(dir)) return [];
  const sessions = [];
  for (const entry of fs.readdirSync(dir)) {
    if (!entry.endsWith(".json")) continue;
    const data = readJsonSafe(path.join(dir, entry), null);
    if (data) sessions.push(data);
  }
  sessions.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  return sessions;
}
