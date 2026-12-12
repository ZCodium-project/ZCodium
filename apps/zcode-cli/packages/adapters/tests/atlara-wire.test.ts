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

const templateId = "atlara";
const baseUrl = "https://api.atlara.ai/v1";
const apiType = "openai-chat-completions";
const providerId = "atlara-fixture";
const modelIds = ["DeepSeek-V4.1-Flash", "GLM-5.3"];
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

describe("Atlara 内置预设", () => {
  it("保留目录 ID 和 Key 页，推理字段只在 Atlara 站点改为 reasoning_effort，不发原厂 thinking", () => {
    const template = templates.get(templateId)!;
    expect(template.config.toJSON()).toMatchObject({
      access: { type: "api-key", apiKeyManagementUrl: "https://cloud.atlara.ai" },
      api: { type: apiType, baseUrl },
      builtinModelIds: modelIds,
    });
    expect(template.config.logo).toBeUndefined();
    for (const [index, modelId] of modelIds.entries()) {
      const input = { providerId, modelId, apiType };
      const model = rules.resolve({ ...input, templateId, baseUrl });
      expect(model.validateComplete(), modelId).toEqual([]);
      expect(model.enabled, modelId).toBe(true);
      expect(model.properties?.contextWindow, modelId).toBe(1_000_000);
      expect(model.properties?.inputFormat.supportsImage, modelId).toBe(index === 0);
      expect(model.optionSpecs?.reasoningLevel?.map, modelId).toContain('"reasoning_effort"');
      expect(model.optionSpecs?.reasoningLevel?.map, modelId).not.toContain('"thinking"');

      const other = rules.resolve({ ...input, templateId, baseUrl: "https://fixture.invalid/v1" });
      expect(other.optionSpecs?.reasoningLevel?.map, modelId).toContain('"thinking"');
      expect(other.properties?.contextWindow, modelId).toBe(model.properties?.contextWindow);
      expect(other.optionSpecs?.maxOutputTokens?.max, modelId).toBe(
        model.optionSpecs?.maxOutputTokens?.max,
      );
    }
  });

  it.each([
    ["DeepSeek-V4.1-Flash", "disabled", "none"],
    ["DeepSeek-V4.1-Flash", "high", "high"],
    ["GLM-5.3", "low", "low"],
    ["GLM-5.3", "max", "max"],
  ])("%s/%s 走正式 SDK 并发出 SSE 请求", async (modelId, reasoningLevel, effort) => {
    const template = templates.get(templateId)!;
    const provider = createRegistryProviderConfig(
      parseProviderConfig({
        ...template.config.toJSON(),
        group: "standard-personal",
        access: { type: "api-key", apiKey: "fixture" },
      }),
    );
    const modelConfig = createRegistryModelConfig(
      rules.resolve({ providerId, modelId, templateId, apiType, baseUrl }),
    );
    if (!provider.ok || !modelConfig.ok) throw new Error("预设不可执行");
    const transport = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      expect(request.url).toBe(`${baseUrl}/chat/completions`);
      expect(request.headers.get("authorization")).toBe("Bearer fixture");
      const body = await request.json();
      expect(body).toMatchObject({
        model: modelId,
        max_completion_tokens: 8192,
        reasoning_effort: effort,
        stream: true,
        stream_options: { include_usage: true },
        tools: [{ type: "function", function: { name: "lookup" } }],
      });
      expect(body).not.toHaveProperty("thinking");
      expect(body).not.toHaveProperty("enable_thinking");
      expect(body).not.toHaveProperty("max_tokens");
      const chunk = JSON.stringify({
        id: "fixture",
        object: "chat.completion.chunk",
        created: 1,
        model: modelId,
        choices: [{ index: 0, delta: { content: "OK" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 7, completion_tokens: 2, total_tokens: 9 },
      });
      return new Response(`data: ${chunk}\n\ndata: [DONE]\n\n`, {
        headers: { "content-type": "text/event-stream" },
      });
    });
    vi.stubGlobal("fetch", transport);
    const model = new AiSdkModelAdapter({ env: {}, retry: { maxAttempts: 1 } }).createModel({
      providerId,
      modelId,
      providerConfig: provider.config,
      modelConfig: modelConfig.config,
      options: { reasoningLevel, maxOutputTokens: 8192 },
    });
    const events: ModelEvent[] = [];
    for await (const event of model.streamText({
      messages: [{ role: "user" as const, content: "ping" }],
      tools: [{ name: "lookup", inputSchema: { type: "object", properties: {} } }],
    })) {
      events.push(event);
    }
    expect(events).toContainEqual(expect.objectContaining({ type: "text_delta", text: "OK" }));
    expect(events).toContainEqual(
      expect.objectContaining({
        type: "finish",
        usage: expect.objectContaining({ inputTokens: 7, outputTokens: 2 }),
      }),
    );
    expect(transport).toHaveBeenCalledOnce();
  });
});
