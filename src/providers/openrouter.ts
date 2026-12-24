/**
 * OpenRouter provider adapter.
 *
 * Extends OpenAIChatProvider with:
 * - Automatic base_url defaulting and HTTP-Referer / X-Title headers
 * - OpenRouter-style reasoning params (top-level reasoning: { effort })
 * - reasoning_details extraction from non-streaming responses
 * - reasoning_details round-trip on assistant messages
 */

import OpenAI from "openai";
import type { ModelConfig } from "../config.js";
import {
  ProviderResponse,
  type Message,
  type SendMessageOptions,
  type ToolDef,
} from "./base.js";
import { OpenAIChatProvider, reasoningDetailText } from "./openai-chat.js";
import {
  effectiveSealedSchema,
  effectiveThinkingEncryption,
  isOpenRouterChatSealedPayload,
  type ThinkingArtifact,
  resolveMessageThinkingArtifact,
  selectThinkingTransmission,
  SEALED_SCHEMA_OPENROUTER_CHAT,
} from "../thinking-artifact.js";

const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

/** Map Fermi thinking levels to OpenRouter reasoning effort values. */
const EFFORT_MAP: Record<string, string> = {
  minimal: "minimal",
  low: "low",
  medium: "medium",
  high: "high",
  xhigh: "xhigh",
  max: "max",
  on: "high",       // binary on/off models → default to high
};

export class OpenRouterProvider extends OpenAIChatProvider {
  protected override _sealedSchemaForChatProvider(): string | null {
    return SEALED_SCHEMA_OPENROUTER_CHAT;
  }

  protected override _buildThinkingArtifact(text: string, state: unknown): ThinkingArtifact | null {
    const artifact = super._buildThinkingArtifact(text, state);
    // Plain models have no cross-provider sealed envelope. Preserve their
    // structured details only when continuing on the exact gateway route.
    if (artifact?.encryption === "none" && isOpenRouterChatSealedPayload(state)) {
      artifact.nativeReplay = {
        provider: this._config.provider, model: this._config.model, protocol: "openrouter",
        schema: effectiveSealedSchema(this._config), blocks: state as Record<string, unknown>[],
      };
    }
    return artifact;
  }

  constructor(config: ModelConfig) {
    const headerExtra = config.extra ?? {};
    const sanitizedExtra = Object.fromEntries(
      Object.entries(headerExtra).filter(
        ([k]) => k !== "http_referer" && k !== "x_title",
      ),
    );
    super({
      ...config,
      extra: sanitizedExtra,
    });
    // Rebuild client with OpenRouter-specific settings
    const baseUrl = config.baseUrl || OPENROUTER_BASE_URL;
    const headers: Record<string, string> = {};
    if (config.extra?.["http_referer"]) {
      headers["HTTP-Referer"] = config.extra["http_referer"] as string;
    }
    if (config.extra?.["x_title"]) {
      headers["X-Title"] = config.extra["x_title"] as string;
    }
    this._client = new OpenAI({
      apiKey: config.apiKey,
      baseURL: baseUrl,
      defaultHeaders: Object.keys(headers).length > 0 ? headers : undefined,
    });
  }

  // ------------------------------------------------------------------
  // Thinking / reasoning params — OpenRouter unified format
  // ------------------------------------------------------------------

  protected override _applyThinkingParams(
    kwargs: Record<string, unknown>,
    options?: SendMessageOptions,
  ): void {
    if (!this._config.supportsThinking) return;

    let level = options?.thinkingLevel;
    // OpenRouter maps effort itself, but an upstream that always reasons
    // cannot accept an explicit disable, even via the gateway.
    const levels = this._reasoning?.thinkingLevels;
    if ((level === "off" || level === "none") && levels?.length
      && !levels.includes("off") && !levels.includes("none")) level = levels[0];

    // Explicitly disable reasoning
    if (level === "off" || level === "none") {
      kwargs["reasoning"] = { effort: "none" };
      return;
    }

    // Build reasoning config
    const reasoningConfig: Record<string, unknown> = {};

    if (this._config.thinkingBudget > 0) {
      // Use max_tokens for reasoning when thinkingBudget is explicitly set
      reasoningConfig["max_tokens"] = this._config.thinkingBudget;
    } else {
      // Map thinking level to effort
      const effort = (level && level !== "default")
        ? (EFFORT_MAP[level] ?? "high")
        : "high";
      reasoningConfig["effort"] = effort;
    }

    kwargs["reasoning"] = reasoningConfig;

    // Do NOT delete temperature or swap max_tokens → max_completion_tokens.
    // OpenRouter normalizes these per-model internally.
  }

  protected override _augmentRequestKwargs(
    kwargs: Record<string, unknown>,
    ctx: {
      hasNativeWebSearch: boolean;
      tools?: ToolDef[];
      options?: SendMessageOptions;
    },
  ): void {
    if (!ctx.hasNativeWebSearch) return;

    delete kwargs.web_search_options;
    // Respect an explicit legacy plugin configuration without charging for
    // two search tools. New requests use the server tool on Chat Completions.
    if (Array.isArray(kwargs.plugins) && kwargs.plugins.some(p => p?.id === "web")) return;
    const tools = Array.isArray(kwargs.tools) ? [...kwargs.tools] : [];
    if (!tools.some(t => t?.type === "openrouter:web_search")) tools.push({ type: "openrouter:web_search" });
    kwargs.tools = tools;
  }

  // ------------------------------------------------------------------
  // Response post-processing — extract reasoning_details
  // ------------------------------------------------------------------

  override async sendMessage(
    messages: Message[],
    tools?: ToolDef[],
    options?: SendMessageOptions,
  ): Promise<ProviderResponse> {
    const result = await super.sendMessage(messages, tools, options);

    // Non-streaming: the base class _parseResponse (private) only extracts
    // reasoning_content (string). OpenRouter also returns reasoning_details
    // (structured array) which we want for faithful round-tripping.
    // Streaming already handles reasoning_details via _callStream.
    const raw = result.raw as { choices?: Array<{ message?: { reasoning_details?: unknown[] } }> } | null;
    const details = raw?.choices?.[0]?.message?.reasoning_details;
    if (Array.isArray(details) && details.length) {
      result.reasoningContent ||= reasoningDetailText(details);
      result.reasoningState = details;
      result.thinkingArtifact = this._buildThinkingArtifact(result.reasoningContent, details);
    }
    return result;
  }

  // ------------------------------------------------------------------
  // Message conversion — reasoning_details round-trip
  // ------------------------------------------------------------------

  protected override _convertMessages(
    messages: Message[],
  ): Record<string, unknown>[] {
    const converted = super._convertMessages(messages);

    // Enrich assistant messages with reasoning_details from _reasoning_state
    // for faithful round-tripping through OpenRouter.
    // Use simple ordinal mapping: base class preserves assistant message order.
    const originals = messages as unknown as Record<string, unknown>[];
    const origAssistantIndices: number[] = [];
    const convAssistantIndices: number[] = [];

    for (let i = 0; i < originals.length; i++) {
      if (originals[i]["role"] === "assistant") origAssistantIndices.push(i);
    }
    for (let i = 0; i < converted.length; i++) {
      if (converted[i]["role"] === "assistant") convAssistantIndices.push(i);
    }

    const count = Math.min(origAssistantIndices.length, convAssistantIndices.length);
    for (let i = 0; i < count; i++) {
      const orig = originals[origAssistantIndices[i]];
      const conv = converted[convAssistantIndices[i]];
      const artifact = resolveMessageThinkingArtifact(orig);
      const details = artifact?.nativeReplay;
      if (artifact?.encryption === "none" && effectiveThinkingEncryption(this._config) === "none"
        && details?.protocol === "openrouter" && details.provider === this._config.provider
        && details.model === this._config.model && details.schema === effectiveSealedSchema(this._config)
        && isOpenRouterChatSealedPayload(details.blocks)) {
        conv.reasoning_details = details.blocks;
        continue;
      }
      const transmission = selectThinkingTransmission(
        artifact,
        effectiveThinkingEncryption(this._config),
        effectiveSealedSchema(this._config),
      );
      if (transmission?.kind === "sealed" && Array.isArray(transmission.payload)) {
        conv["reasoning_details"] = transmission.payload;
      }
    }

    return converted;
  }
}
