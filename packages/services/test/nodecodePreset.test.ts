import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decodeZCodeBuiltinRelease } from "@zcode/provider-node";
import { describe, expect, it, vi } from "vitest";
import { createProviderRuntime } from "../src/model-provider/providerRuntime.js";

const bundledUrl = new URL("../../../config/provider/zcode-builtin.json", import.meta.url);
const baseUrl = "https://api.nodecode.ai/v1";
const modelId = "nodecode-cyber-v1";

describe("Nodecode preset", () => {
  it("真实 Built-in schema 解析模板，站点规则仅作用于 Nodecode 端点", async () => {
    const release = decodeZCodeBuiltinRelease(JSON.parse(await readFile(bundledUrl, "utf8")));
    const template = release.config.providerTemplates.get("nodecode")!;
    expect(template.templateNameMap).toEqual({ "zh-CN": "Nodecode", "en-US": "Nodecode" });
    expect(template.config.toJSON()).toMatchObject({
      access: { type: "api-key", apiKeyManagementUrl: "https://nodecode.ai/account/keys" },
      api: { type: "openai-chat-completions", baseUrl },
      builtinModelIds: [modelId],
    });
    expect(template.config.logo).toBeUndefined();

    const input = {
      providerId: "fixture-provider",
      modelId,
      apiType: "openai-chat-completions",
      baseUrl,
    };
    const model = release.config.modelConfigRules.resolve({
      ...input,
      templateId: "nodecode",
    });
    const other = release.config.modelConfigRules.resolve({
      ...input,
      baseUrl: "https://fixture.invalid/v1",
    });

    expect(model.validateComplete()).toEqual([]);
    expect(model.enabled).toBe(true);
    expect(model.properties?.contextWindow).toBe(1_048_576);
    expect(model.properties?.inputFormat.supportsImage).toBe(true);
    expect(model.properties?.supportsToolCall).toBe(true);
    expect(model.optionSpecs?.maxOutputTokens?.max).toBe(131_072);
    expect(model.optionSpecs?.maxOutputTokens?.map).toContain("max_completion_tokens");
    expect(model.optionSpecs?.reasoningLevel?.values).toEqual([
      "disabled",
      "low",
      "medium",
      "high",
    ]);
    expect(model.optionSpecs?.reasoningLevel?.map).toContain('"reasoning_effort"');

    expect(other.properties?.contextWindow).toBe(200_000);
    expect(other.properties?.inputFormat.supportsImage).toBe(false);
    expect(other.optionSpecs?.maxOutputTokens?.max).toBe(32_000);
  });

  it("列模板、初始化 Registry 与无 Key 创建均不向供应商发网络，不默认可执行", async () => {
    const root = await mkdtemp(join(tmpdir(), "zcode-nodecode-preset-"));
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
      expect(view.providerTemplates.some((template) => template.templateId === "nodecode")).toBe(
        true,
      );
      expect(view.providers).toEqual([]);
      const created = await runtime.providerSettings.createPersonalProvider({
        templateId: "nodecode",
      });
      const provider = created.view.providers.find(
        (item) => item.providerId === created.providerId,
      )!;
      expect(provider.executable).toBe(false);
      expect(provider.effectiveConfig.access).toEqual({
        type: "api-key",
        apiKeyManagementUrl: "https://nodecode.ai/account/keys",
      });
      expect(provider.models.map((item) => item.modelId)).toEqual([modelId]);
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      runtime.dispose();
      fetch.mockRestore();
      await rm(root, { recursive: true, force: true });
    }
  });
});
