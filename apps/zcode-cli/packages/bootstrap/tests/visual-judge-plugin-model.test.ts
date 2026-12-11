import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseAgentProfileFromMarkdown } from "@zcode/shared";
import { OFFICIAL_PLUGIN_DEFINITIONS } from "../src/app/official-plugin-definitions.js";

const OFFICE_PLUGINS = [
  ["documents", "documents-plugin"],
  ["pdf", "pdf-plugin"],
  ["presentations", "presentations-plugin"],
  ["spreadsheets", "spreadsheets-plugin"],
] as const;

describe("内置文档插件 visual-judge 默认继承父会话模型 (#117)", () => {
  it.each(OFFICE_PLUGINS)(
    "%s 插件的 visual-judge 不硬编码已移除的官方账号模型，且版本三处一致",
    async (pluginName, packageDir) => {
      const pluginRoot = new URL(`../../${packageDir}/`, import.meta.url);
      const [agentMarkdown, packageJsonRaw, manifestRaw] = await Promise.all([
        readFile(new URL("agents/visual-judge.md", pluginRoot), "utf8"),
        readFile(new URL("package.json", pluginRoot), "utf8"),
        readFile(new URL(".zcode-plugin/plugin.json", pluginRoot), "utf8"),
      ]);

      const parsed = parseAgentProfileFromMarkdown({
        source: "user",
        path: `${packageDir}/agents/visual-judge.md`,
        content: agentMarkdown,
      });
      expect(parsed.diagnostic).toBeUndefined();
      expect(parsed.profile?.name).toBe("visual-judge");
      expect(parsed.profile?.modelSelection).toBeUndefined();

      const packageJson = JSON.parse(packageJsonRaw) as { version: string };
      const manifest = JSON.parse(manifestRaw) as { version: string };
      const definition = OFFICIAL_PLUGIN_DEFINITIONS.find((item) => item.name === pluginName);
      expect(definition?.version).toBe(packageJson.version);
      expect(manifest.version).toBe(packageJson.version);
    },
  );
});
