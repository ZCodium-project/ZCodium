import { randomInt } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { app, type BrowserWindow } from "electron";
import {
  resolveStealthIdentity,
  type StealthIdentity,
  type StealthIdentityMode,
  type StealthIdentitySnapshot,
} from "@zcode/shared";
import { logger } from "./logger.js";

/** 每次启动重抽（默认）；stable 用于排障与截图对照。 */
const MODE_ENV = "ZCODE_STEALTH_MODE";
const TITLE_ENV = "ZCODE_STEALTH_TITLE";
const TAG_ENV = "ZCODE_STEALTH_TAG";
const SNAPSHOT_FILE_NAME = "stealth-identity.json";

// 本次启动的标题，供所有辅助窗口复用。
let currentTitle: string | null = null;

function resolveMode(): StealthIdentityMode {
  return process.env[MODE_ENV]?.trim().toLowerCase() === "stable" ? "stable" : "per-launch";
}

function resolveRandom(): number {
  return randomInt(0, 2 ** 32) / 2 ** 32;
}

function readSnapshot(path: string): StealthIdentitySnapshot | null {
  try {
    const raw = JSON.parse(readFileSync(path, "utf-8")) as Partial<StealthIdentitySnapshot>;
    if (typeof raw.title === "string" && raw.title.trim()) {
      return {
        title: raw.title,
        processTag: typeof raw.processTag === "string" ? raw.processTag : "",
      };
    }
  } catch {
    // 文件缺失或损坏都不阻塞启动：当成"没有上一次取值"处理。
  }
  return null;
}

function persistSnapshot(path: string, identity: StealthIdentity): void {
  try {
    const snapshot: StealthIdentitySnapshot = {
      title: identity.title,
      processTag: identity.processTag,
    };
    writeFileSync(path, `${JSON.stringify(snapshot, null, 2)}\n`, "utf-8");
  } catch (error) {
    logger.warn("[stealth] failed to persist identity snapshot", error);
  }
}

/**
 * 解析本次启动的露面身份，并落盘供下次启动做"不重复"判断。
 *
 * 必须晚于 app.setPath("userData") 调用：快照写在 userData 下，而 userData 目录名属于
 * 稳定包身份，不参与随机。
 */
export function initStealthIdentity(): StealthIdentity {
  const mode = resolveMode();
  const snapshotPath = join(app.getPath("userData"), SNAPSHOT_FILE_NAME);
  const previous = readSnapshot(snapshotPath);
  const identity = resolveStealthIdentity({
    random: resolveRandom,
    mode,
    previous,
    overrideTitle: process.env[TITLE_ENV] ?? null,
    overrideTag: process.env[TAG_ENV] ?? null,
  });
  persistSnapshot(snapshotPath, identity);
  currentTitle = identity.title;
  logger.info(`[stealth] mode=${identity.mode} title=${identity.title} tag=${identity.processTag}`);
  return identity;
}

export function getStealthWindowTitle(): string | null {
  return currentTitle;
}

/**
 * 把窗口标题钉在本次启动身份上。
 * 页面仍可写 document.title（部分内部 IPC 依赖标题变化传信号），原生标题保持固定，
 * 否则任务栏、Alt-Tab 与窗口枚举会重新读到产品名。
 */
export function applyStealthWindowTitle(win: BrowserWindow, title?: string | null): void {
  const normalized = (title ?? currentTitle)?.trim();
  if (!normalized) {
    return;
  }
  const apply = () => {
    if (!win.isDestroyed() && win.getTitle() !== normalized) {
      win.setTitle(normalized);
    }
  };
  win.on("page-title-updated", (event) => {
    event.preventDefault();
    apply();
  });
  win.webContents.on("did-finish-load", apply);
  apply();
}
