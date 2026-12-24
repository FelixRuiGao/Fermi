import { describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Config, getThinkingLevels, getTierEligibleThinkingLevels, resolvePreferredThinking, type ModelConfig } from "../src/config.js";
import { FACTORY_MODEL_SPECS, FACTORY_PROVIDER_SPECS, loadModelSpecs, providerModelEffectiveId } from "../src/model-registry.js";
import { loadRemoteRegistry } from "../src/registry-effective.js";
import { modelReasoning } from "../src/model-reasoning.js";
import { applyReasoningPolicy } from "../src/providers/reasoning.js";
import { createProvider } from "../src/providers/registry.js";
import { createThinkingArtifact } from "../src/thinking-artifact.js";
import { Agent } from "../src/agents/agent.js";
import { BaseProvider, ProviderResponse, type Message, type SendMessageOptions } from "../src/providers/base.js";
import { Session } from "../src/session.js";
import { registerSessionRpc } from "../src/server/session-rpc.js";

const bundle = {
  models: { schemaVersion: 1, models: FACTORY_MODEL_SPECS },
  providers: { schemaVersion: 1, providers: FACTORY_PROVIDER_SPECS },
};

function config(provider: string, model: string, extra = {}): ModelConfig {
  const c = new Config({});
  c.upsertModelRaw("test", { provider, model, base_url: "https://example.invalid", api_key: "test", ...extra });
  return c.getModel("test");
}

async function body(provider: string, model: string, thinkingLevel: string, extra = {}) {
  const outer = createProvider(config(provider, model, extra)) as any;
  const inner = outer._inner ?? outer;
  if (outer._inner) inner._refreshClient = async () => {};
  let sent: Record<string, any> = {};
  const create = async (params: Record<string, unknown>) => {
    sent = params;
    const response = { content: [{ type: "text", text: "ok" }], output: [], choices: [{ message: { content: "ok" } }], usage: {} };
    return params.stream ? (async function* () { yield { type: "response.completed", response }; })() : response;
  };
  inner._client = { messages: { create }, responses: { create }, chat: { completions: { create } } };
  await outer.sendMessage([{ role: "user", content: "test" }], undefined, { thinkingLevel });
  return sent;
}

describe("signed reasoning policy", () => {
  it("rejects unknown strategies, invalid mappings, unsupported defaults and transport conflicts", () => {
    const sample = FACTORY_MODEL_SPECS.find(m => m.id === "glm-5.4")!;
    for (const changes of [
      { strategy: "other" }, { mapping: { medium: "off" } }, { defaultEffort: "medium" },
      { sampling: "maybe" }, { preserveThinking: "yes" }, { extra_body: {} },
    ]) {
      expect(() => loadModelSpecs({ schemaVersion: 1, models: [
        { ...sample, reasoning: { ...sample.reasoning, ...changes } },
      ] })).toThrow();
    }
    const p = FACTORY_PROVIDER_SPECS.find(p => p.id === "openai")!;
    expect(() => loadRemoteRegistry({ ...bundle, providers: { schemaVersion: 1,
      providers: [{ ...p, models: [{ spec: "glm-5.4" }] }],
    } }, "0.4.3")).toThrow(/transport/);
  });

  it("filters new adapter-dependent entries and their references on old binaries", () => {
    const before = loadRemoteRegistry(bundle, "0.4.2");
    const after = loadRemoteRegistry(bundle, "0.4.3");
    for (const id of ["glm-5.4", "qwen4-max", "MiniMax-M4", "kimi-k3.1-pro", "k3.2-flash", "claude-opus-5-6"]) {
      expect(before.providers.some(p => p.models.some(m => m.spec === id))).toBe(false);
      expect(after.providers.some(p => p.models.some(m => m.spec === id))).toBe(true);
    }
    expect(before.models.some(m => m.id === "gpt-6.3-astra")).toBe(true);
  });

  it("uses endpoint-specific levels for direct, login and gateway presets", () => {
    expect(getThinkingLevels("gpt-6.1-terra", "openai")).toContain("none");
    expect(getThinkingLevels("gpt-6.1-terra", "openai-codex")).not.toContain("none");
    expect(getThinkingLevels("openai/gpt-6.1-terra-pro", "openrouter")).not.toContain("none");
    expect(getThinkingLevels("moonshotai/kimi-k3.1-pro", "openrouter")).toContain("none");
    expect(getThinkingLevels("kimi-k3.1-pro", "kimi")).not.toContain("none");
    expect(getTierEligibleThinkingLevels("z-ai/glm-5.2", "openrouter")).toEqual(["high", "xhigh"]);
    expect(resolvePreferredThinking("qwen4-max", "qwen", "medium")).toBe("high");
    expect(resolvePreferredThinking("claude-haiku-5-5", "anthropic", "none")).toBe("off");
    expect(resolvePreferredThinking("gpt-6.3-astra", "openai", "off")).toBe("low");
    expect(resolvePreferredThinking("gpt-6.3-astra", "openai", "")).toBe("max");
  });

  it("round-trips every advertised effort and refuses to disable mandatory models", async () => {
    for (const p of FACTORY_PROVIDER_SPECS) for (const ref of p.models) {
      const model = providerModelEffectiveId(ref);
      const spec = modelReasoning(model, p.id)!;
      const levels = spec.thinkingLevels;
      const forced = levels.length && !levels.some(l => l === "off" || l === "none");
      for (const level of forced ? [...levels, "off", "none"] : levels) {
        const sent = await body(p.id, model, level);
        const effort = sent.reasoning?.effort ?? sent.output_config?.effort ?? sent.reasoning_effort;
        const disabled = effort === "none" || sent.thinking?.type === "disabled";
        const off = level === "none" || level === "off";
        expect(disabled, p.id + "/" + model + " " + level).toBe(off && !forced);
        if (!off && level !== "on" && (spec.reasoning || p.id === "openrouter")) {
          expect(effort, p.id + "/" + model + " " + level).toBe(level);
        }
      }
    }
  });

  it("uses different formats for the same model and strips incompatible parameters", async () => {
    const direct = await body("kimi", "kimi-k3.1-pro", "low");
    expect(direct.thinking).toBeUndefined();
    expect(direct.output_config).toEqual({ effort: "low" });
    expect((await body("copilot", "kimi-k3.1-pro", "max")).reasoning_effort).toBe("max");
    expect((await body("kimi-code", "k3.2-flash", "none")).output_config).toEqual({ effort: "low" });
    expect((await body("kimi-code", "k3", "off")).thinking).toEqual({ type: "disabled" });
    expect((await body("minimax", "MiniMax-M4", "low")).temperature).toBe(1);
    expect((await body("xiaomi", "mimo-v2.6-pro", "on")).temperature).toBeUndefined();
    expect((await body("xiaomi", "mimo-v2.6-pro", "off")).temperature).toBe(0.7);
    expect((await body("openai", "gpt-6.3-astra", "high", { service_tier: "ultrafast" })).service_tier).toBeUndefined();
    const wire: Record<string, unknown> = {};
    applyReasoningPolicy(modelReasoning("glm-5.4", "glm-code"), "chat", wire, { thinkingLevel: "low", onTextChunk() {} });
    expect(wire).toEqual({ thinking: { type: "enabled", clear_thinking: false }, reasoning_effort: "low", tool_stream: true });
  });
});

it("retains explicit none through real session turns and rejects unsupported RPC levels before switching", async () => {
  const cfg = new Config({});
  for (const model of ["gpt-6-sol", "gpt-6.3-astra"]) {
    cfg.upsertModelRaw(model, { provider: "openai", model, api_key: "test", base_url: "https://example.invalid" });
  }
  const agent = new Agent({ name: "main", modelConfig: cfg.getModel("gpt-6-sol"), tools: [] });
  const home = mkdtempSync(join(tmpdir(), "fermi-reasoning-"));
  const s = new Session({ primaryAgent: agent, config: cfg, projectRoot: home, sessionArtifactsDir: join(home, "artifacts") });
  const handlers = new Map<string, (params: any) => any>();
  const rpc = registerSessionRpc({ session: s, sessionDir: null, workDir: process.cwd(), onShutdown: async () => {},
    server: { on(name: string, cb: any) { handlers.set(name, cb); }, emit() {}, close() {} } as any });
  const levels: (string | undefined)[] = [];
  const artifact = createThinkingArtifact("openai", "", [{ type: "reasoning", encrypted_content: "sealed" }], "openai-responses");
  class Scripted extends BaseProvider {
    async sendMessage(messages: Message[], _tools: unknown, options?: SendMessageOptions) {
      if (levels.length) expect(messages.find(m => m.role === "assistant")?._thinking_artifact).toEqual(artifact);
      levels.push(options?.thinkingLevel);
      return new ProviderResponse({ text: "ok", thinkingArtifact: artifact });
    }
  }
  try {
    (agent as any)._provider = new Scripted();
    const set = handlers.get("session.setThinkingLevel")!;
    set({ level: "none" });
    await s.turn("one");
    await s.turn("two");
    expect(levels).toEqual(["none", "none"]);
    expect(() => handlers.get("session.selectModel")!({ name: "gpt-6.3-astra", thinkingLevel: "none" })).toThrow();
    expect(s.currentModelName).toBe("gpt-6-sol");
    s.switchModel("gpt-6.3-astra");
    expect(s.thinkingLevel).toBe("low");
    expect(() => set({ level: "off" })).toThrow();
    s.switchModel("gpt-6-sol");
    expect(s.thinkingLevel).toBe("none");
  } finally {
    rpc.dispose();
    await s.close();
    rmSync(home, { recursive: true, force: true });
  }
});
