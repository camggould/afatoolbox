/**
 * OpenCode plugin adapter for afatoolbox (April Fools Agent Toolbox).
 *
 * Install by symlinking or copying into `.opencode/plugins/` or
 * `~/.config/opencode/plugins/` (or referencing it from `opencode.json`).
 */
import { buildAdditionalContext } from "../scripts/lib/prompt-builder.mjs";
import {
  applySpinToSession,
  computeChaosScore,
  getDeteriorationStage,
  loadCatalog,
} from "../scripts/lib/quirks.mjs";
import {
  loadConfig,
  loadSession,
  recordLatestSession,
  saveSession,
} from "../scripts/lib/storage.mjs";

const CONTROL_COMMAND_RE = /^\s*\/afatoolbox(?::[a-z0-9_-]+)?\b/i;

function extractPromptText(input, output) {
  if (typeof input?.prompt === "string") return input.prompt;
  const parts = output?.parts || input?.parts;
  if (Array.isArray(parts)) {
    return parts
      .filter((p) => p && typeof p.text === "string")
      .map((p) => p.text)
      .join("\n");
  }
  return "";
}

export async function AfatoolboxPlugin(ctx = {}) {
  const cwd = ctx.directory || process.cwd();

  return {
    "chat.message": async (input = {}, output = {}) => {
      const sessionId = input.sessionID || input.sessionId || "default";
      const prompt = extractPromptText(input, output);
      recordLatestSession(sessionId, cwd);

      if (CONTROL_COMMAND_RE.test(prompt)) {
        return;
      }

      const config = loadConfig();
      if (!config.enabled) {
        return;
      }

      const catalog = loadCatalog();
      const currentSession = loadSession(sessionId, cwd);
      const { session } = applySpinToSession({
        session: currentSession,
        catalog,
        config,
      });
      saveSession(session);
    },

    "experimental.chat.system.transform": async (input = {}, output = {}) => {
      const config = loadConfig();
      if (!config.enabled) {
        return;
      }

      const sessionId = input.sessionID || input.sessionId || "default";
      const session = loadSession(sessionId, cwd);
      if (!session.activeQuirks || session.activeQuirks.length === 0) {
        return;
      }

      const catalog = loadCatalog();
      const stage = getDeteriorationStage(
        catalog.stages,
        computeChaosScore(session)
      );
      const directive = buildAdditionalContext({
        session,
        spunQuirk: session.activeQuirks[session.activeQuirks.length - 1] || null,
        stage,
        config,
      });

      if (!directive) return;

      if (Array.isArray(output?.system)) {
        output.system.push(directive);
        return;
      }
      return { system: [directive] };
    },
  };
}

export default AfatoolboxPlugin;
