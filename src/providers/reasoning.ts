import type { SendMessageOptions } from "./base.js";
import { isThinkingOff, resolveReasoningLevel, STRATEGY_TRANSPORT, type ReasoningSpec } from "../reasoning-policy.js";
import type { TransportProtocol } from "../thinking-artifact.js";

/** Serialize only the protocol's known fields. No registry string becomes a
 * request key. Legacy/custom models without a policy use the adapter fallback. */
export function applyReasoningPolicy(
  spec: ReasoningSpec | undefined,
  transport: TransportProtocol,
  body: Record<string, unknown>,
  options?: SendMessageOptions,
): boolean {
  if (!spec?.reasoning) return false;
  const policy = spec.reasoning;
  if (STRATEGY_TRANSPORT[policy.strategy] !== transport) return false;
  const level = resolveReasoningLevel(spec, options?.thinkingLevel);
  const off = isThinkingOff(level);
  const effort = off ? "none" : level === "on" ? "high" : level;
  const disabled = { type: "disabled" };
  if (policy.sampling && !(off && policy.sampling.endsWith("-when-thinking"))) {
    for (const key of ["temperature", "top_p", "top_k"]) delete body[key];
    if (policy.sampling === "one" || (policy.sampling === "one-when-thinking" && !off)) body.temperature = 1;
  }
  switch (policy.strategy) {
    case "responses":
      if ((policy.allowUltrafast === false && body.service_tier === "ultrafast")
        || (policy.allowFlex === false && body.service_tier === "flex")) delete body.service_tier;
      body.reasoning = { effort, summary: "auto" };
      break;
    case "qwen":
      delete body.enable_thinking;
      delete body.thinking_budget;
      body.reasoning = { effort };
      break;
    case "glm-toggle":
    case "glm":
      body.thinking = off ? disabled : {
        type: "enabled",
        ...(policy.preserveThinking !== undefined ? { clear_thinking: !policy.preserveThinking } : {}),
      };
      if (!off && policy.strategy === "glm") body.reasoning_effort = effort;
      else delete body.reasoning_effort;
      if (policy.strategy === "glm" && (options?.onTextChunk || options?.onReasoningChunk || options?.onToolCallPartial)) body.tool_stream = true;
      break;
    case "chat":
      body.reasoning_effort = effort;
      break;
    case "adaptive":
      body.thinking = off ? disabled : { type: "adaptive" };
      // Some Claude models only accept disabled thinking at low effort.
      body.output_config = { effort: off ? "low" : effort };
      break;
    case "enabled":
    case "messages":
      if (off) body.thinking = disabled;
      else {
        if (policy.strategy === "enabled") body.thinking = { type: "enabled" };
        else delete body.thinking;
        body.output_config = { effort };
      }
      break;
    case "adaptive-toggle":
      body.thinking = off ? disabled : { type: "adaptive" };
      break;
    case "toggle":
      body.thinking = off ? disabled : { type: "enabled" };
      break;
    case "openrouter":
      body.reasoning = { effort };
      break;
  }
  return true;
}
