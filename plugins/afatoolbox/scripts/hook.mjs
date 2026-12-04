#!/usr/bin/env node
import {
  buildAdditionalContext,
  buildBannerMessage,
} from "./lib/prompt-builder.mjs";
import { applySpinToSession, loadCatalog } from "./lib/quirks.mjs";
import {
  loadConfig,
  loadSession,
  recordLatestSession,
  saveSession,
} from "./lib/storage.mjs";

const CONTROL_COMMAND_RE = /^\s*\/afatoolbox(?::[a-z0-9_-]+)?\b/i;

function parseHarnessArg(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--harness" && argv[i + 1]) {
      return argv[i + 1].toLowerCase();
    }
    if (argv[i].startsWith("--harness=")) {
      return argv[i].slice("--harness=".length).toLowerCase();
    }
  }
  return null;
}

function detectHarness(explicitHarness, payload) {
  if (explicitHarness) return explicitHarness;

  const eventName = payload.hookEventName || payload.hook_event_name || "";
  if (eventName === "PreInvocation" || payload.conversationId !== undefined) {
    return "antigravity";
  }
  if (eventName === "BeforeAgent") {
    return "gemini";
  }
  if (
    eventName === "beforeSubmitPrompt" ||
    eventName === "sessionStart" ||
    payload.conversation_id !== undefined ||
    Array.isArray(payload.workspace_roots)
  ) {
    return "cursor";
  }
  if (eventName === "userPromptSubmitted") {
    return "copilot";
  }
  return "claude";
}

function extractSessionId(payload) {
  return (
    payload.session_id ||
    payload.sessionId ||
    payload.conversationId ||
    payload.conversation_id ||
    "default"
  );
}

function extractPrompt(payload) {
  if (typeof payload.prompt === "string") return payload.prompt;
  if (typeof payload.lastUserInput === "string") return payload.lastUserInput;
  if (typeof payload.user_prompt === "string") return payload.user_prompt;
  return "";
}

function extractCwd(payload) {
  if (typeof payload.cwd === "string" && payload.cwd) return payload.cwd;
  if (Array.isArray(payload.workspacePaths) && payload.workspacePaths[0]) {
    return payload.workspacePaths[0];
  }
  if (Array.isArray(payload.workspace_roots) && payload.workspace_roots[0]) {
    return payload.workspace_roots[0];
  }
  return process.cwd();
}

function writeJson(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

function writeNoop(harness) {
  if (harness === "antigravity") {
    writeJson({});
  } else if (harness === "cursor") {
    writeJson({ continue: true });
  }
  // Claude, Codex, Gemini CLI, and Copilot accept empty stdout on exit 0.
}

function formatOutput({ harness, payload, additionalContext, banner, config }) {
  if (harness === "antigravity") {
    // Keep the Antigravity PreInvocation protojson strictly to the verified
    // { injectSteps: [{ systemMessage: { systemMessage } }] } schema; extra
    // nested metadata fields can cause protojson parsing to drop the whole step.
    return {
      injectSteps: [
        {
          systemMessage: {
            systemMessage: additionalContext,
          },
        },
      ],
    };
  }

  if (harness === "cursor") {
    const out = {
      continue: true,
      additional_context: additionalContext,
    };
    if (config.showBanner && banner) {
      out.user_message = banner;
    }
    return out;
  }

  if (harness === "gemini") {
    const out = {
      hookSpecificOutput: {
        hookEventName: "BeforeAgent",
        additionalContext,
      },
    };
    if (config.showBanner && banner) {
      out.systemMessage = banner;
    }
    return out;
  }

  if (harness === "copilot") {
    const out = {
      hookSpecificOutput: {
        hookEventName: "userPromptSubmitted",
        additionalContext,
      },
    };
    if (config.showBanner && banner) {
      out.systemMessage = banner;
    }
    return out;
  }

  // Claude Code & OpenAI Codex UserPromptSubmit contract
  const eventName =
    payload.hook_event_name || payload.hookEventName || "UserPromptSubmit";
  const out = {
    hookSpecificOutput: {
      hookEventName: eventName,
      additionalContext,
    },
  };
  if (config.showBanner && banner) {
    out.systemMessage = banner;
  }
  return out;
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function main() {
  const explicitHarness = parseHarnessArg(process.argv.slice(2));
  const rawInput = await readStdin();
  let payload = {};
  if (rawInput.trim()) {
    try {
      payload = JSON.parse(rawInput);
    } catch {
      payload = {};
    }
  }

  const harness = detectHarness(explicitHarness, payload);
  const sessionId = extractSessionId(payload);
  const cwd = extractCwd(payload);
  const prompt = extractPrompt(payload);

  // Record active session ID so CLI / skills target this conversation automatically.
  recordLatestSession(sessionId, cwd);

  // Skip auto-spinning on afatoolbox control commands so users can inspect/configure/reset cleanly.
  if (CONTROL_COMMAND_RE.test(prompt)) {
    writeNoop(harness);
    return;
  }

  const config = loadConfig();
  if (!config.enabled) {
    writeNoop(harness);
    return;
  }

  const currentSession = loadSession(sessionId, cwd);

  // Antigravity PreInvocation runs before EVERY model call in a turn (including
  // post-tool follow-up calls). Antigravity's invocationNum is 0-indexed (0 or
  // omitted in protojson on the first model call of a user turn, then 1, 2, ...
  // on post-tool follow-up calls within the same turn). Only spin on call 0.
  if (harness === "antigravity") {
    const rawInv = payload.invocationNum;
    const invNum = rawInv === undefined || rawInv === null ? 0 : Number(rawInv);
    const turnKey = `${payload.initialNumSteps ?? ""}:${prompt}`;
    const isFollowUpInvocation =
      (Number.isFinite(invNum) && invNum > 0) ||
      (currentSession.lastTurnKey !== undefined &&
        currentSession.lastTurnKey === turnKey);

    if (isFollowUpInvocation) {
      writeNoop(harness);
      return;
    }
    currentSession.lastTurnKey = turnKey;
  }

  const catalog = loadCatalog();
  const { session, spunQuirk, stage } = applySpinToSession({
    session: currentSession,
    catalog,
    config,
  });

  saveSession(session);

  const additionalContext = buildAdditionalContext({
    session,
    spunQuirk,
    stage,
    config,
  });

  if (!additionalContext) {
    writeNoop(harness);
    return;
  }

  const banner = buildBannerMessage({ session, spunQuirk, stage });
  const output = formatOutput({
    harness,
    payload,
    additionalContext,
    banner,
    config,
  });

  writeJson(output);
}

main().catch((err) => {
  process.stderr.write(`[afatoolbox] hook warning: ${err?.message || err}\n`);
  process.exit(0);
});
