import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decodeZCodeBuiltinRelease } from "@zcode/provider-node";
import { describe, expect, it, vi } from "vitest";
import { createProviderRuntime } from "../src/model-provider/providerRuntime.js";

const bundledUrl = new URL("../../../config/provider/zcode-builtin.json", import.meta.url);
const baseUrl = "https://inference-api.worldrouter.ai/v1";
const modelIds = ["claude-sonnet-4-6:value-lite", "deepseek-v4-flash"] as const;

describe("WorldRouter preset", () => {
  it("真实 Built-in schema 解析模板，模型完整且与手动配置的通用规则一致", async () => {
    const release = decodeZCodeBuiltinRelease(JSON.parse(await readFile(bundledUrl, "utf8")));
    const template = release.config.providerTemplates.get("worldrouter")!;
    expect(template.templateNameMap).toEqual({ "zh-CN": "WorldRouter", "en-US": "WorldRouter" });
    expect(template.config.toJSON()).toMatchObject({
      access: { type: "api-key", apiKeyManagementUrl: "https://router.worldclaw.ai" },
      api: { type: "openai-chat-completions", baseUrl },
      builtinModelIds: [...modelIds],
    });
    expect(template.config.logo).toBeUndefined();
    for (const [modelId, contextWindow] of [
      ["claude-sonnet-4-6:value-lite", 200_000],
      ["deepseek-v4-flash", 1_000_000],
    ] as const) {
      const input = {
        providerId: "fixture-provider",
        modelId,
        apiType: "openai-chat-completions",
        baseUrl,
      };
      const model = release.config.modelConfigRules.resolve({
        ...input,
        templateId: "worldrouter",
      });
      const manual = release.config.modelConfigRules.resolve(input);
      expect(model.validateComplete(), modelId).toEqual([]);
      expect(model.enabled, modelId).toBe(true);
      expect(model.properties?.contextWindow, modelId).toBe(contextWindow);
      expect(model.properties?.toJSON(), modelId).toEqual(manual.properties?.toJSON());
      expect(model.optionSpecs?.toJSON(), modelId).toEqual(manual.optionSpecs?.toJSON());
    }
  });

  it("列模板、初始化 Registry 与无 Key 创建均不向供应商发网络，不默认可执行", async () => {
    const root = await mkdtemp(join(tmpdir(), "zcode-worldrouter-preset-"));
    const bundled = join(root, "bundled.json");
    await copyFile(bundledUrl, bundled);
    const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("测试禁止外部网络"));
    const runtime = createProviderRuntime({
      zcodeBuiltinFilePath: bundled,
      zcodeBuiltinActiveFilePath: join(root, "active.json"),
      personalFilePath: join(root, "personal.json"),
      personalPollingIntervalMs: false,
      watch: false,
    });
    try {
      const view = await runtime.providerSettings.getView();
      expect(view.providerTemplates.some((template) => template.templateId === "worldrouter")).toBe(
        true,
      );
      expect(view.providers).toEqual([]);
      const created = await runtime.providerSettings.createPersonalProvider({
        templateId: "worldrouter",
      });
      const provider = created.view.providers.find(
        (provider) => provider.providerId === created.providerId,
      )!;
      expect(provider.executable).toBe(false);
      expect(provider.effectiveConfig.access).toEqual({
        type: "api-key",
        apiKeyManagementUrl: "https://router.worldclaw.ai",
      });
      expect(provider.models.map((model) => model.modelId)).toEqual([...modelIds]);
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      runtime.dispose();
      fetch.mockRestore();
      await rm(root, { recursive: true, force: true });
    }
  });
});
