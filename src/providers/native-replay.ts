import { isDeepStrictEqual } from "node:util";
import type { ModelConfig } from "../config.js";
import { createThinkingArtifact, effectiveSealedSchema, effectiveThinkingEncryption,
  type ThinkingArtifact } from "../thinking-artifact.js";
import type { ProviderResponse } from "./base.js";

type Block = Record<string, unknown>;

/** Keep the native ordering for tool turns and phase boundaries. Never replay
 * a stale tool call after editing/compaction, or send vendor blocks to a
 * different model. The ordinary portable artifact remains the fallback. */
export function rememberOutput(
  config: ModelConfig, result: ProviderResponse, protocol: "anthropic" | "responses", blocks: Block[],
): ProviderResponse {
  if (!blocks.length) return result;
  const artifact = result.thinkingArtifact ?? createThinkingArtifact(effectiveThinkingEncryption(config), "");
  artifact.nativeReplay = {
    provider: config.provider, model: config.model, protocol,
    schema: effectiveSealedSchema(config), blocks,
  };
  result.thinkingArtifact = artifact;
  return result;
}

export function replayOutput(
  config: ModelConfig, message: Block, artifact: ThinkingArtifact | null, protocol: "anthropic" | "responses",
): Block[] | undefined {
  const replay = artifact?.nativeReplay;
  if (!replay || !Array.isArray(replay.blocks) || !replay.blocks.length || replay.provider !== config.provider || replay.model !== config.model
    || replay.protocol !== protocol || replay.schema !== effectiveSealedSchema(config)
    || artifact.encryption !== effectiveThinkingEncryption(config)) return;
  const calls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
  let callIndex = 0;
  const texts: string[] = [];
  for (const b of replay.blocks) {
    if (!b || typeof b !== "object") return;
    if (protocol === "anthropic") {
      if (b.type === "text") texts.push(String(b.text ?? ""));
      else if (b.type === "tool_use") {
        const call = calls[callIndex++];
        if (!call || call.id !== b.id || call.name !== b.name || !isDeepStrictEqual(call.arguments, b.input)) return;
      } else if (!["thinking", "redacted_thinking", "server_tool_use", "web_search_tool_result"].includes(String(b.type))) return;
    } else {
      if (b.type === "message") {
        if (b.role !== "assistant" || !Array.isArray(b.content)) return;
        for (const part of b.content) {
          if (part?.type !== "output_text") return;
          texts.push(String(part.text ?? ""));
        }
      } else if (b.type === "function_call") {
        const call = calls[callIndex++];
        if (!call || call.id !== b.call_id || call.name !== b.name || typeof b.arguments !== "string") return;
        try {
          if (!isDeepStrictEqual(call.arguments, JSON.parse(b.arguments))) return;
        } catch { return; }
      } else if (b.type !== "reasoning" && b.type !== "web_search_call") return;
    }
  }
  const text = message.content || message.text || "";
  if (callIndex !== calls.length || (texts.join("") !== text && texts.join("\n") !== text)) return;
  // The Messages cache marker is added to a shallow copy, never to the log.
  return replay.blocks.map(block => ({ ...block }));
}
