/**
 * DeepSeek Anthropic-compatible provider.
 *
 * Endpoint: https://api.deepseek.com/anthropic
 *
 * Verified live (2026-05): standard Anthropic Messages shape; backend runs
 * automatic prefix cache (no `cache_control` needed); thinking is server-side
 * default-enabled — must explicitly send `{ type: "disabled" }` to turn off.
 *
 * Thinking effort is controlled via `output_config.effort: "low" | "high" | "max"`
 * (max measurably expands the prompt server-side; budget_tokens is ignored).
 *
 * Preserve complete assistant tool turns on this endpoint.
 */

import { getProviderDefaultBaseUrl } from "../provider-defaults.js";
import { BaseAnthropicProvider } from "./anthropic-base.js";

export class DeepSeekAnthropicProvider extends BaseAnthropicProvider {
  protected override _defaultBaseUrl(): string {
    return getProviderDefaultBaseUrl(this._config.provider) ?? "https://api.deepseek.com/anthropic";
  }
}
