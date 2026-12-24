/**
 * Kimi (Moonshot) Anthropic-compatible provider.
 *
 * Endpoints:
 *   - Global: https://api.moonshot.ai/anthropic
 *   - China:  https://api.moonshot.cn/anthropic
 *
 * Verified live (2026-05): the endpoint returns standard Anthropic Messages
 * shape with structured thinking/text blocks. Backend runs automatic prefix
 * cache — `cache_control` markers are unnecessary. `thinking.signature` is
 * absent (open-source model) so we do not round-trip it.
 *
 * Vendor quirks: K2.5 thinking requires temperature=1.
 */

import type { ModelConfig } from "../config.js";
import { getProviderDefaultBaseUrl } from "../provider-defaults.js";
import { makeAnthropicSSERepairFetch } from "./anthropic-sse-repair.js";
import { BaseAnthropicProvider } from "./anthropic-base.js";

export class KimiAnthropicProvider extends BaseAnthropicProvider {
  constructor(config: ModelConfig) {
    super(config);
  }

  protected override _defaultBaseUrl(): string {
    return getProviderDefaultBaseUrl(this._config.provider) ?? "https://api.moonshot.ai/anthropic";
  }

  /**
   * Kimi's `/anthropic` web_search emits `input_json_delta` events without a
   * `partial_json` field on degenerate (empty) searches, which crashes the
   * SDK's stream parser. Repair the SSE before the SDK sees it.
   */
  protected override _wrapFetch() {
    return makeAnthropicSSERepairFetch();
  }

  /**
   * Kimi prepends a "Search results for query: ..." text block before its
   * server-side web_search on every search turn. Suppress it from the live
   * stream (only relevant when web search is actually enabled).
   */
  protected override _dropsLeadingSearchPreamble(): boolean {
    return this._config.supportsWebSearch;
  }

  protected override _convertWebSearchTool(): Record<string, unknown> {
    return {
      type: "web_search_20250305",
      name: "web_search",
      max_uses: 20,
    };
  }

  // All currently offered Kimi models use server-controlled sampling.
  protected override _applySamplingParams(): void {}

  protected override _applyCacheBreakpoint(kwargs: Record<string, unknown>): void {
    // Messages now defaults to a five-minute prefix cache. Keep an explicit
    // TTL for public K3 and accept only the documented one-hour opt-in.
    if (this._reasoning?.reasoning?.strategy === "messages" && this._config.provider !== "kimi-code") {
      const cache = this._config.extra?.cache_control as { ttl?: unknown } | undefined;
      kwargs.cache_control = { type: "ephemeral", ttl: cache?.ttl === "1h" ? "1h" : "5m" };
    }
  }
}
