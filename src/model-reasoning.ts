import { modelSpecIds, providerModelEffectiveId } from "./model-registry.js";
import { EFFECTIVE_MODEL_SPECS, EFFECTIVE_PROVIDER_SPECS, subscribeEffectiveRegistry } from "./registry-effective.js";
import type { ReasoningSpec } from "./reasoning-policy.js";

const models = new Map<string, ReasoningSpec>();
const endpoints = new Map<string, Map<string, ReasoningSpec>>();

function rebuild(): void {
  models.clear();
  endpoints.clear();
  for (const spec of EFFECTIVE_MODEL_SPECS) {
    for (const spelling of modelSpecIds(spec)) models.set(spelling, spec);
  }
  for (const provider of EFFECTIVE_PROVIDER_SPECS) {
    const entries = new Map<string, ReasoningSpec>();
    endpoints.set(provider.id, entries);
    for (const ref of provider.models) {
      const id = providerModelEffectiveId(ref);
      const spec = models.get(ref.spec ?? id);
      entries.set(id, {
        thinkingLevels: ref.thinkingLevels ?? spec?.thinkingLevels ?? [],
        // A gateway does not speak the upstream provider's native protocol.
        reasoning: ref.reasoning ?? (provider.providerClass === "openrouter" ? undefined : spec?.reasoning),
      });
    }
  }
}

rebuild();
subscribeEffectiveRegistry(rebuild, "derived");

/** Adapters capture this once per instance, so a live update cannot change an
 * in-flight request. The next Config generation creates a new adapter. */
export function modelReasoning(model: string, provider?: string): ReasoningSpec | undefined {
  const endpoint = provider && endpoints.get(provider.toLowerCase())?.get(model);
  if (endpoint) return endpoint;
  const spec = models.get(model) ?? models.get(model.slice(model.lastIndexOf("/") + 1));
  // Local and custom servers may use a known model name but a different
  // implementation. Do not impose native-vendor wire fields on those routes.
  if (spec && provider && provider !== "kimi-ai") {
    const route = EFFECTIVE_PROVIDER_SPECS.find(p => p.id === provider.toLowerCase());
    if (!route || route.localServer || route.providerClass === "openrouter") {
      return { thinkingLevels: spec.thinkingLevels };
    }
  }
  return spec;
}
