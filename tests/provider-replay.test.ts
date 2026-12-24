import { expect, it, mock } from "bun:test";
import { Config } from "../src/config.js";
import { AnthropicProvider } from "../src/providers/anthropic.js";
import { OpenAIResponsesProvider } from "../src/providers/openai-responses.js";
import { OpenRouterProvider } from "../src/providers/openrouter.js";
import { QwenResponsesProvider } from "../src/providers/qwen-responses.js";
import { createAssistantText, createReasoning } from "../src/log-entry.js";
import { projectToApiMessages, projectToTuiEntries } from "../src/log-projection.js";
import { createThinkingArtifact } from "../src/thinking-artifact.js";

function config(provider: string, model: string) {
  const c = new Config({});
  c.upsertModelRaw("test", { model, provider, api_key: "test", base_url: "https://example.invalid" });
  return c.getModel("test");
}

const user = { role: "user" as const, content: "hi" };
const thought = { type: "thinking", thinking: "", signature: "signed" };
const previous = {
  role: "assistant" as const, content: "hello",
  _thinking_artifact: createThinkingArtifact("anthropic", "", [thought], "anthropic-messages"),
};

it("uses the beta header only after a Claude prefix mismatch, and never retries an unrelated 400", async () => {
  const p = new AnthropicProvider(config("anthropic", "claude-sonnet-5-6"));
  const attempts: any[] = [];
  const create = async (body: any, request: any) => {
    attempts.push(structuredClone({ body, request }));
    if (attempts.length === 1) throw Object.assign(new Error("The block is bound to a different conversation."), { status: 400 });
    return { content: [{ type: "text", text: "ok" }], usage: {} };
  };
  (p as any)._client = { messages: { create } };
  await p.sendMessage([user, previous, user], [], { thinkingLevel: "off" });
  expect(attempts).toHaveLength(2);
  expect(attempts[0].body.thinking).toEqual({ type: "adaptive", display: "summarized" });
  expect(attempts[0].body.output_config).toEqual({ effort: "low" });
  expect(attempts[1].request.headers["anthropic-beta"]).toBe("thinking-binding-controls-2026-08-01");
  expect(attempts[1].body.thinking.block_binding.prefix_mismatch_behavior).toBe("drop_block");
  expect(attempts[1].body.betas).toBeUndefined();

  const invalid = new AnthropicProvider(config("anthropic", "claude-opus-5-6"));
  const reject = mock(async () => { throw Object.assign(new Error("invalid tool schema"), { status: 400 }); });
  (invalid as any)._client = { messages: { create: reject } };
  await expect(invalid.sendMessage([user, previous, user])).rejects.toThrow("invalid tool schema");
  expect(reject).toHaveBeenCalledTimes(1);
});

it("keeps a signed, empty thinking block and native order through log projection without a blank UI entry", async () => {
  const p = new AnthropicProvider(config("anthropic", "claude-opus-5-6"));
  const content = [{ type: "text", text: "first" }, thought, { type: "text", text: "second" }];
  (p as any)._client = { messages: { create: async () => ({ content, usage: {} }) } };
  const result = await p.sendMessage([user]);
  const log = [
    createAssistantText("t1", 1, 0, "first", "first"),
    createAssistantText("t2", 1, 0, "second", "second"),
    createReasoning("r", 1, 0, "", "", result.reasoningState, undefined, result.thinkingArtifact),
  ];
  expect(projectToTuiEntries(log).some(e => e.kind === "reasoning")).toBe(false);
  const messages = projectToApiMessages(JSON.parse(JSON.stringify(log)));
  expect((p as any)._convertMessages(messages).converted[0].content).toEqual(content);
});

it("keeps OpenAI output order, phase and argument bytes, and never replays a removed tool", async () => {
  const p = new OpenAIResponsesProvider(config("openai", "gpt-6.3-astra"));
  const output = [
    { type: "message", role: "assistant", phase: "commentary", content: [{ type: "output_text", text: "checking" }] },
    { type: "reasoning", summary: [], encrypted_content: "opaque" },
    { type: "function_call", call_id: "tc", name: "read", arguments: '{ "a": 1 }' },
  ];
  (p as any)._client = { responses: { create: async () => (async function* () {
    for (const [output_index, item] of output.entries()) yield { type: "response.output_item.done", output_index, item };
    yield { type: "response.completed", response: { output: [] } };
  })() } };
  const result = await p.sendMessage([user], [], { onTextChunk() {} });
  const msg = { role: "assistant", text: "checking", _thinking_artifact: result.thinkingArtifact,
    tool_calls: [{ id: "tc", name: "read", arguments: { a: 1 } }] };
  expect((p as any)._buildInput([msg])).toEqual(output);
  expect((p as any)._buildInput([{ ...msg, tool_calls: [] }]).some((b: any) => b.type === "function_call")).toBe(false);
});

it("uses a real Qwen reasoning id only on its original model", async () => {
  const p = new QwenResponsesProvider(config("qwen", "qwen4-max"));
  const output = [
    { type: "reasoning", id: "rs-original", summary: [{ type: "summary_text", text: "thought" }] },
    { type: "message", role: "assistant", content: [{ type: "output_text", text: "ok" }] },
  ];
  const result = (p as any)._parseResponse({ output });
  const msg = { role: "assistant", content: "ok", _thinking_artifact: result.thinkingArtifact };
  expect((p as any)._buildInput([msg])).toEqual(output);
  const other = new QwenResponsesProvider(config("qwen", "qwen4-35b-a3b"));
  expect((other as any)._buildInput([msg])).toEqual([output[1]]);
});

it("retains OpenRouter encrypted-only results and assembles interleaved stream details in order", async () => {
  const p = new OpenRouterProvider(config("openrouter", "openai/gpt-6.3-astra"));
  const sealed = { type: "reasoning.encrypted", index: 0, data: "abcd" };
  const create = async (body: any) => body.stream ? (async function* () {
    for (const item of [
      { ...sealed, data: "ab" },
      { type: "reasoning.summary", index: 1, summary: "visible" },
      { ...sealed, data: "cd" },
    ]) yield { choices: [{ delta: { reasoning_details: [item] } }] };
  })() : { choices: [{ message: { content: "ok", reasoning_details: [sealed] } }] };
  (p as any)._client = { chat: { completions: { create } } };
  const result = await p.sendMessage([user]);
  expect(result.reasoningContent).toBe("");
  const msg = { role: "assistant", content: "ok", _thinking_artifact: result.thinkingArtifact };
  expect((p as any)._convertMessages([msg])[0].reasoning_details).toEqual([sealed]);
  const stream = await p.sendMessage([user], [], { onTextChunk() {} });
  expect(stream.reasoningContent).toBe("visible");
  expect(stream.reasoningState).toEqual([sealed, { type: "reasoning.summary", index: 1, summary: "visible" }]);
});

it("continues a paused server tool with its original empty thinking block before accepting queued input", async () => {
  const { asyncRunToolLoop } = await import("../src/agents/tool-loop.js");
  const { createEphemeralLogState } = await import("../src/ephemeral-log.js");
  const p = new AnthropicProvider(config("anthropic", "claude-opus-5-6"));
  const runtime = createEphemeralLogState([user], { requiresAlternatingRoles: true });
  const attempts: any[] = [];
  const serverTool = { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "demo" } };
  const stream = (body: any) => {
    attempts.push(structuredClone(body));
    const first = attempts.length === 1;
    return {
      async *[Symbol.asyncIterator]() {
        if (first) {
          yield { type: "content_block_start", index: 0, content_block: { type: "thinking" } };
          yield { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "signed" } };
          yield { type: "content_block_stop", index: 0 };
        }
      },
      async finalMessage() {
        return { content: first ? [thought, serverTool] : [{ type: "text", text: "done" }],
          stop_reason: first ? "pause_turn" : "end_turn", usage: {} };
      },
    };
  };
  (p as any)._client = { messages: { stream } };
  const drain = mock(() => {});
  const result = await asyncRunToolLoop({
    provider: p, getMessages: runtime.getMessages, appendEntry: runtime.appendEntry, allocId: runtime.allocId,
    turnIndex: 0, toolExecutors: {}, maxRounds: 3, onToolRoundComplete: drain,
  });
  expect(result.text).toBe("done");
  expect(attempts).toHaveLength(2);
  expect(drain).not.toHaveBeenCalled();
  expect(attempts[1].messages.at(-1).content[0]).toEqual(thought);
  expect(attempts[1].messages.at(-1).content[1]).toMatchObject(serverTool);
});

it("keeps OpenRouter plain-model details on their original route only", async () => {
  const p = new OpenRouterProvider(config("openrouter", "z-ai/glm-5.4"));
  const details = [{ type: "reasoning.text", index: 0, text: "summary" }];
  (p as any)._client = { chat: { completions: {
    create: async () => ({ choices: [{ message: { content: "ok", reasoning_details: details } }] }),
  } } };
  const result = await p.sendMessage([user]);
  const msg = { role: "assistant", content: "ok", _thinking_artifact: result.thinkingArtifact };
  expect((p as any)._convertMessages([msg])[0].reasoning_details).toEqual(details);
  const other = new OpenRouterProvider(config("openrouter", "moonshotai/kimi-k3.1-pro"));
  expect((other as any)._convertMessages([msg])[0].reasoning_details).toBeUndefined();
});
