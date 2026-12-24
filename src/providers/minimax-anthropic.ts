/**
 * MiniMax Anthropic-compatible provider.
 *
 * Endpoints:
 *   - Global: https://api.minimax.io/anthropic
 *   - China:  https://api.minimaxi.com/anthropic
 *
 * Verified live (2026-05): standard Anthropic Messages shape; backend runs
 * automatic prefix cache (no `cache_control` needed — verified by hitting the
 * same prefix across two requests without any marker and seeing
 * `cache_read_input_tokens` jump on the second turn).
 *
 * Current MiniMax models use fixed sampling. The registry controls effort.
 */

import { BaseAnthropicProvider } from "./anthropic-base.js";
import { getProviderDefaultBaseUrl } from "../provider-defaults.js";

export class MiniMaxAnthropicProvider extends BaseAnthropicProvider {
  protected override _defaultBaseUrl(): string {
    return getProviderDefaultBaseUrl(this._config.provider) ?? "https://api.minimax.io/anthropic";
  }

  protected override _applySamplingParams(kwargs: Record<string, unknown>): void {
    kwargs["temperature"] = 1;
  }

  protected override _applyThinkingParams(
    kwargs: Record<string, unknown>,
  ): void {
    if (!this._config.supportsThinking) return;
    kwargs["thinking"] = { type: "adaptive" };
  }

  protected override _convertWebSearchTool(): Record<string, unknown> {
    return { type: "web_search_20250305", name: "web_search" };
  }
}
