import { readFile } from "node:fs/promises";
import type { ModelEvent } from "@zcode/contracts";
import {
  createRegistryModelConfig,
  createRegistryProviderConfig,
  parseProviderConfig,
  parseZCodeBuiltinModelConfigRules,
  parseZCodeBuiltinProviderConfigRules,
} from "@zcode/provider";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { AiSdkModelAdapter } from "../src/model/runner.js";

const templateId = "nodecode";
const baseUrl = "https://api.nodecode.ai/v1";
const apiType = "openai-chat-completions";
const providerId = "nodecode-fixture";
const modelId = "nodecode-cyber-v1";
let templates: ReturnType<typeof parseZCodeBuiltinProviderConfigRules>["providerTemplates"];
let rules: ReturnType<typeof parseZCodeBuiltinModelConfigRules>;

beforeAll(async () => {
  const { config } = JSON.parse(
    await readFile(
      new URL("../../../../../config/provider/zcode-builtin.json", import.meta.url),
      "utf8",
    ),
  );
  ({ providerTemplates: templates } = parseZCodeBuiltinProviderConfigRules(
    config.providerConfigRules,
  ));
  rules = parseZCodeBuiltinModelConfigRules(config.modelConfigRules);
});

afterEach(() => vi.unstubAllGlobals());

describe("Nodecode 正式 SDK 请求", () => {
  it.each([
    ["disabled", "none"],
    ["low", "low"],
    ["medium", "medium"],
    ["high", "high"],
  ])("%s 映射为 reasoning_effort=%s 并消费 SSE", async (reasoningLevel, effort) => {
    const template = templates.get(templateId)!;
    const provider = createRegistryProviderConfig(
      parseProviderConfig({
        ...template.config.toJSON(),
        group: "standard-personal",
        access: { type: "api-key", apiKey: "sk-nc-fixture" },
      }),
    );
    if (!provider.ok) throw new Error("预设不可执行");
    const modelConfig = createRegistryModelConfig(
      rules.resolve({
        providerId,
        modelId,
        templateId,
        apiType: provider.config.api.type,
        baseUrl: provider.config.api.baseUrl,
      }),
    );
    if (!modelConfig.ok) throw new Error("模型不可执行");
    const reasoning = effort !== "none";
    const transport = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      expect(request.url).toBe(`${baseUrl}/chat/completions`);
      expect(request.headers.get("authorization")).toBe("Bearer sk-nc-fixture");
      const body = await request.json();
      expect(body).toMatchObject({
        model: modelId,
        max_completion_tokens: 1024,
        reasoning_effort: effort,
        stream: true,
        stream_options: { include_usage: true },
        tools: [{ type: "function", function: { name: "lookup" } }],
      });
      expect(body).not.toHaveProperty("max_tokens");
      expect(body).not.toHaveProperty("thinking");
      expect(body).not.toHaveProperty("enable_thinking");
      expect(body).not.toHaveProperty("reasoning");

      const call = {
        index: 0,
        id: "call_fixture",
        type: "function",
        function: { name: "lookup", arguments: '{"query":"ok"}' },
      };
      const chunks = [
        ...(reasoning ? [{ choices: [{ index: 0, delta: { reasoning: "plan" } }] }] : []),
        { choices: [{ index: 0, delta: { content: "OK" } }] },
        { choices: [{ index: 0, delta: { tool_calls: [call] }, finish_reason: "tool_calls" }] },
        { choices: [], usage: { prompt_tokens: 7, completion_tokens: 3, total_tokens: 10 } },
      ];
      const sse = chunks
        .map(
          (chunk) =>
            `data: ${JSON.stringify({
              id: "chatcmpl_fixture",
              object: "chat.completion.chunk",
              created: 1,
              ...chunk,
            })}

`,
        )
        .join("");
      return new Response(`: ping

${sse}data: [DONE]

`, {
        headers: { "content-type": "text/event-stream" },
      });
    });
    vi.stubGlobal("fetch", transport);

    const model = new AiSdkModelAdapter({ env: {}, retry: { maxAttempts: 1 } }).createModel({
      providerId,
      modelId,
      providerConfig: provider.config,
      modelConfig: modelConfig.config,
      options: { reasoningLevel, maxOutputTokens: 1024 },
    });
    const events: ModelEvent[] = [];
    for await (const event of model.streamText({
      messages: [{ role: "user", content: "ping" }],
      tools: [
        {
          name: "lookup",
          inputSchema: { type: "object", properties: { query: { type: "string" } } },
        },
      ],
    })) {
      events.push(event);
    }
    expect(
      events.filter((event) => event.type === "reasoning_delta").map((event) => event.text),
    ).toEqual(reasoning ? ["plan"] : []);
    expect(events).toContainEqual(expect.objectContaining({ type: "text_delta", text: "OK" }));
    expect(events).toContainEqual(
      expect.objectContaining({
        type: "tool_call",
        toolCall: expect.objectContaining({ name: "lookup", input: { query: "ok" } }),
      }),
    );
    expect(events).toContainEqual(
      expect.objectContaining({
        type: "finish",
        finishReason: "tool-calls",
        usage: expect.objectContaining({ inputTokens: 7, outputTokens: 3 }),
      }),
    );
    expect(transport).toHaveBeenCalledOnce();
  });

  it("超出 131,072 输出上限时在发包前拒绝", async () => {
    const template = templates.get(templateId)!;
    const provider = createRegistryProviderConfig(
      parseProviderConfig({
        ...template.config.toJSON(),
        group: "standard-personal",
        access: { type: "api-key", apiKey: "sk-nc-fixture" },
      }),
    );
    if (!provider.ok) throw new Error("预设不可执行");
    const modelConfig = createRegistryModelConfig(
      rules.resolve({
        providerId,
        modelId,
        templateId,
        apiType: provider.config.api.type,
        baseUrl: provider.config.api.baseUrl,
      }),
    );
    if (!modelConfig.ok) throw new Error("模型不可执行");
    const transport = vi.fn();
    vi.stubGlobal("fetch", transport);

    expect(() =>
      new AiSdkModelAdapter({ env: {}, retry: { maxAttempts: 1 } }).createModel({
        providerId,
        modelId,
        providerConfig: provider.config,
        modelConfig: modelConfig.config,
        options: { reasoningLevel: "high", maxOutputTokens: 131_073 },
      }),
    ).toThrow();
    expect(transport).not.toHaveBeenCalled();
  });
});
