import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatCanonicalPluginName, normalizeRemoteConnectionError } from "../src/index.js";

describe("upstream v4.2.0 local fixes", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("formatCanonicalPluginName 在 tr-TR 下按英文大写首字母，避免 i 变成 İ", () => {
    expect(formatCanonicalPluginName("image-search", "tr-TR")).toBe("Image Search");
    expect(formatCanonicalPluginName("input_helper", "tr")).toBe("Input Helper");
    expect(formatCanonicalPluginName("mcp-inspector", "tr-TR")).toBe("MCP Inspector");
  });

  it("normalizeRemoteConnectionError 将安装/重启阶段的普通超时归类为安装失败，但保留 ETIMEDOUT", () => {
    expect(
      normalizeRemoteConnectionError(
        new Error("Timed out waiting for Server Core ready"),
        "restart",
      ).code,
    ).toBe("remote-install-failed");
    expect(
      normalizeRemoteConnectionError(
        new Error("Timed out waiting for Server Core ready"),
        "install",
      ).code,
    ).toBe("remote-install-failed");
    expect(
      normalizeRemoteConnectionError(new Error("connect ETIMEDOUT 10.0.0.2:22"), "restart").code,
    ).toBe("remote-connection-timeout");
    expect(
      normalizeRemoteConnectionError(new Error("Timed out waiting for handshake"), "preflight")
        .code,
    ).toBe("remote-connection-timeout");
  });

  it("acquireFileLock 在 Windows delete-pending EPERM 下重试成功，耗尽预算抛原错；POSIX 立即抛出", async () => {
    const dir = await mkdtemp(join(tmpdir(), "zcode-lock-test-"));
    const targetFile = join(dir, "state.json");
    const originalPlatform = Object.getOwnPropertyDescriptor(process, "platform");

    try {
      const makeEperm = () =>
        Object.assign(new Error("EPERM: operation not permitted"), { code: "EPERM" });

      // Windows: first mkdir fails with EPERM (delete-pending), second succeeds.
      Object.defineProperty(process, "platform", { value: "win32", configurable: true });
      let calls = 0;
      vi.doMock("node:fs/promises", async (importOriginal) => {
        const actual = await importOriginal<typeof import("node:fs/promises")>();
        return {
          ...actual,
          mkdir: vi.fn(async (...args: Parameters<typeof mkdir>) => {
            calls += 1;
            if (calls === 1) throw makeEperm();
            return actual.mkdir(...args);
          }),
        };
      });
      const { acquireFileLock: acquireWinSuccess } = await import("../src/node/atomicFileLock.js");
      const release = await acquireWinSuccess(targetFile, [5, 10], 50, 200);
      expect(calls).toBe(2);
      await release();

      // Windows: persistent EPERM throws original EPERM once maxWaitMs is exhausted.
      vi.resetModules();
      vi.doMock("node:fs/promises", async (importOriginal) => {
        const actual = await importOriginal<typeof import("node:fs/promises")>();
        return {
          ...actual,
          mkdir: vi.fn(async () => {
            throw makeEperm();
          }),
        };
      });
      const { acquireFileLock: acquireWinTimeout } = await import("../src/node/atomicFileLock.js");
      await expect(acquireWinTimeout(targetFile, [5], 50, 15)).rejects.toMatchObject({
        code: "EPERM",
      });

      // POSIX: EPERM throws immediately without retrying.
      vi.resetModules();
      Object.defineProperty(process, "platform", { value: "linux", configurable: true });
      let posixCalls = 0;
      vi.doMock("node:fs/promises", async (importOriginal) => {
        const actual = await importOriginal<typeof import("node:fs/promises")>();
        return {
          ...actual,
          mkdir: vi.fn(async () => {
            posixCalls += 1;
            throw makeEperm();
          }),
        };
      });
      const { acquireFileLock: acquirePosix } = await import("../src/node/atomicFileLock.js");
      await expect(acquirePosix(targetFile, [5, 10], 50, 200)).rejects.toMatchObject({
        code: "EPERM",
      });
      expect(posixCalls).toBe(1);
    } finally {
      if (originalPlatform) Object.defineProperty(process, "platform", originalPlatform);
      vi.doUnmock("node:fs/promises");
      await rm(dir, { recursive: true, force: true });
    }
  });
});
