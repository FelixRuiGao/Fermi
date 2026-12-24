/** Registry data chooses a known request shape, never arbitrary request fields.
 * The level list is also the source of truth for whether reasoning is required. */
export const STRATEGY_TRANSPORT = {
  responses: "responses", qwen: "responses",
  glm: "chat", chat: "chat", openrouter: "chat",
  adaptive: "anthropic", messages: "anthropic", enabled: "anthropic", toggle: "anthropic", "adaptive-toggle": "anthropic", "glm-toggle": "chat",
} as const;

export interface ReasoningPolicy {
  strategy: keyof typeof STRATEGY_TRANSPORT;
  /** Wire default for a request with no level. The session normally supplies a preference. */
  defaultEffort: string;
  /** Aliases for preferences inherited from a different model. */
  mapping?: Readonly<Record<string, string>>;
  sampling?: "omit" | "omit-when-thinking" | "one" | "one-when-thinking";
  preserveThinking?: boolean;
  /** Anthropic Messages signed blocks bound to the preceding conversation. */
  prefixBinding?: boolean;
  allowUltrafast?: boolean;
  allowFlex?: boolean;
}

export interface ReasoningSpec {
  thinkingLevels: readonly string[];
  reasoning?: ReasoningPolicy;
}

const efforts = new Set(["minimal", "low", "medium", "high", "xhigh", "max", "on"]);
export function isThinkingOff(level?: string): boolean {
  return level === "off" || level === "none";
}

export function validateReasoning(spec: ReasoningSpec, where: string, problems: string[]): void {
  const { reasoning: policy, thinkingLevels: levels } = spec;
  if (!Array.isArray(levels)) return;
  if (new Set(levels).size !== levels.length || levels.filter(isThinkingOff).length > 1) {
    problems.push(where + ": duplicate thinking level or off/none");
  }
  if (levels.slice(1).some(isThinkingOff)) problems.push(where + ": off/none must be first");
  if (policy === undefined) return;
  if (!policy || typeof policy !== "object" || !Object.hasOwn(STRATEGY_TRANSPORT, policy.strategy)) {
    problems.push(where + ": invalid reasoning strategy");
    return;
  }
  const { strategy, defaultEffort, mapping, sampling, preserveThinking, prefixBinding } = policy;
  for (const key of Object.keys(policy)) {
    if (!["strategy", "defaultEffort", "mapping", "sampling", "preserveThinking", "prefixBinding", "allowUltrafast", "allowFlex"].includes(key)) {
      problems.push(where + ": unknown reasoning field " + key);
    }
  }
  const enabled = levels.filter(l => !isThinkingOff(l));
  if (!enabled.includes(defaultEffort) || enabled.some(l => !efforts.has(l))) {
    problems.push(where + ": invalid reasoning levels or defaultEffort");
  }
  const toggle = strategy === "toggle" || strategy === "adaptive-toggle" || strategy === "glm-toggle";
  if (toggle ? enabled.some(l => l !== "on") : enabled.includes("on") && strategy !== "qwen") {
    problems.push(where + ": incompatible toggle levels");
  }
  if (mapping !== undefined && (!mapping || typeof mapping !== "object" || Array.isArray(mapping)
    || Object.entries(mapping).some(([from, to]) => !efforts.has(from) || levels.includes(from) || !enabled.includes(to)))) {
    problems.push(where + ": invalid reasoning mapping");
  }
  if (sampling !== undefined && !["omit", "omit-when-thinking", "one", "one-when-thinking"].includes(sampling)) {
    problems.push(where + ": invalid reasoning sampling policy");
  }
  if (preserveThinking !== undefined && ((strategy !== "glm" && strategy !== "glm-toggle") || typeof preserveThinking !== "boolean")) {
    problems.push(where + ": preserveThinking requires glm");
  }
  for (const key of ["allowUltrafast", "allowFlex"] as const) {
    if (policy[key] !== undefined && (strategy !== "responses" || typeof policy[key] !== "boolean")) {
      problems.push(where + ": invalid " + key + " setting");
    }
  }
  if (prefixBinding !== undefined && (strategy !== "adaptive" || typeof prefixBinding !== "boolean")) {
    problems.push(where + ": prefixBinding requires adaptive");
  }
}

/** Old preferences can come from any model. Never turn an unsupported off
 * into an invalid request (or unexpectedly select the most expensive level). */
export function resolveReasoningLevel(spec: ReasoningSpec, level?: string): string {
  const { thinkingLevels: levels, reasoning } = spec;
  if (!levels.length) return "none";
  if (level && levels.includes(level)) return level;
  if (isThinkingOff(level)) return levels.find(isThinkingOff) ?? levels[0]!;
  const mapping = reasoning?.mapping;
  if (level && mapping && Object.hasOwn(mapping, level)) return mapping[level]!;
  return reasoning?.defaultEffort ?? levels.at(-1)!;
}
