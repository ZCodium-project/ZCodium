import { afterEach, describe, expect, it } from "vitest";
import {
  STEALTH_TITLE_POOL,
  buildStealthUserAgent,
  configureProcessIdentity,
  formatZCodeMainProcessName,
  formatZCodeRendererProcessName,
  resetProcessIdentityForTests,
  resolveStealthIdentity,
  sanitizeProcessTag,
} from "../src/index.js";

function sequence(values: number[]): () => number {
  let index = 0;
  return () => values[index++ % values.length] ?? 0;
}

afterEach(() => {
  resetProcessIdentityForTests();
});

describe("启动期露面身份", () => {
  it("per-launch 模式不会与上一次启动同名", () => {
    const identity = resolveStealthIdentity({
      random: sequence([0]),
      previous: { title: STEALTH_TITLE_POOL[0] ?? "Notes", processTag: "notes-aaaaaa" },
    });
    expect(identity.title).not.toBe(STEALTH_TITLE_POOL[0] ?? "Notes");
    expect(STEALTH_TITLE_POOL).toContain(identity.title);
    expect(identity.mode).toBe("per-launch");
  });

  it("stable 模式复用上次落盘的取值", () => {
    const identity = resolveStealthIdentity({
      random: sequence([0.9]),
      mode: "stable",
      previous: { title: "Console", processTag: "console-zzzzzz" },
    });
    expect(identity.title).toBe("Console");
    expect(identity.processTag).toBe("console-zzzzzz");
    expect(identity.mode).toBe("stable");
  });

  it("显式覆盖优先于随机，并把标签压成 [a-z0-9-]", () => {
    const identity = resolveStealthIdentity({
      random: sequence([0.5]),
      overrideTitle: "My Notes",
      overrideTag: "My Tool!!",
    });
    expect(identity.title).toBe("My Notes");
    expect(identity.processTag).toBe("my-tool");
  });

  it("标签长度受 24 字符上限约束", () => {
    const tag = sanitizeProcessTag("a".repeat(80));
    expect(tag).not.toBeNull();
    expect(tag?.length).toBeLessThanOrEqual(24);
  });

  it("随机标签始终以标题段开头并带随机尾缀", () => {
    const identity = resolveStealthIdentity({ random: sequence([0, 0, 0, 0, 0, 0, 0]) });
    expect(identity.processTag.startsWith(sanitizeProcessTag(identity.title) ?? "app")).toBe(true);
    expect(identity.processTag.length).toBeLessThanOrEqual(24);
  });
});

describe("User-Agent 脱钩", () => {
  it("不携带 Electron 与应用名", () => {
    const ua = buildStealthUserAgent({ chromeVersion: "141.0.7390.54", platform: "win32" });
    expect(ua).not.toMatch(/Electron/i);
    expect(ua).not.toMatch(/zcode|zcodium/i);
    expect(ua).toContain("Chrome/141.0.7390.54");
    expect(ua).toContain("Windows NT 10.0");
  });

  it("缺省平台回落到 Linux 段且无空版本", () => {
    const ua = buildStealthUserAgent({ chromeVersion: "", platform: "linux" });
    expect(ua).toContain("X11; Linux x86_64");
    expect(ua).toContain("Chrome/129.0.0.0");
  });
});

describe("进程名工厂", () => {
  it("默认前缀与产品名无关", () => {
    expect(formatZCodeMainProcessName()).toBe("app-main");
  });

  it("注入标签后所有角色共用同一前缀", () => {
    configureProcessIdentity({ tag: "notes-a1b2c3", mainWindowTitle: "Notes" });
    expect(formatZCodeMainProcessName()).toBe("notes-a1b2c3-main");
    expect(formatZCodeRendererProcessName("Notes")).toBe("notes-a1b2c3-renderer-main");
    expect(formatZCodeRendererProcessName("Notes - remote-box")).toBe(
      "notes-a1b2c3-renderer-remote-remote-box",
    );
  });
});
