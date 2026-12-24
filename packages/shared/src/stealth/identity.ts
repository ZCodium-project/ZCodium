/**
 * 启动期"露面身份"：窗口标题与进程名标签。
 *
 * 设计约束（见 specs/stealth-identity.md）：
 * - 只负责展示层；appId / productName / userData 由包身份决定，必须稳定，否则自动更新与
 *   macOS TCC 授权会断链。
 * - 不依赖 node:crypto，随机源由调用方注入，保证 shared 包可被 renderer/web 复用。
 */

/** 中性工具名池：出现"AI/助手/模型"字样的名字会被特征库直接命中，禁止加入。 */
export const STEALTH_TITLE_POOL = [
  "Notes",
  "Workspace",
  "Projects",
  "Files",
  "Documents",
  "Terminal",
  "Editor",
  "Console",
  "Scratch",
  "Untitled",
] as const;

export type StealthIdentityMode = "per-launch" | "stable";

export interface StealthIdentity {
  /** 窗口标题；同一次会话内不变。 */
  title: string;
  /** 进程名标签，注入 process.title 与 additionalArguments。 */
  processTag: string;
  mode: StealthIdentityMode;
}

export interface StealthIdentitySnapshot {
  title: string;
  processTag: string;
}

export interface ResolveStealthIdentityInput {
  /** [0,1) 均匀随机源；主进程注入 crypto，测试注入固定值。 */
  random: () => number;
  mode?: StealthIdentityMode;
  /** 上一次落盘的取值，用于避免连续启动命中同名。 */
  previous?: StealthIdentitySnapshot | null;
  /** 显式覆盖（env / CLI）优先于随机。 */
  overrideTitle?: string | null;
  overrideTag?: string | null;
}

const TAG_MAX_LENGTH = 24;
const TITLE_MAX_LENGTH = 48;
const TAG_TOKEN_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

function clampIndex(value: number, length: number): number {
  if (!Number.isFinite(value) || length <= 0) {
    return 0;
  }
  const index = Math.floor(value * length);
  return Math.min(Math.max(index, 0), length - 1);
}

function randomToken(random: () => number, length: number): string {
  let out = "";
  for (let index = 0; index < length; index += 1) {
    out += TAG_TOKEN_ALPHABET[clampIndex(random(), TAG_TOKEN_ALPHABET.length)] ?? "0";
  }
  return out;
}

/** 把任意标题压成 [a-z0-9-] 段，供进程名使用。 */
export function sanitizeProcessTag(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) {
    return null;
  }
  const normalized = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!normalized) {
    return null;
  }
  return normalized.slice(0, TAG_MAX_LENGTH).replace(/-+$/, "");
}

/**
 * 抽一个与上次不同的标题。
 * 池内只有 10 个候选，直接随机会有 10% 概率连续同名，因此这里做池内轮转避免重复。
 */
export function pickStealthTitle(
  random: () => number,
  previousTitle?: string | null,
): string {
  const pool = STEALTH_TITLE_POOL;
  // noUncheckedIndexedAccess 下元组下标可能为 undefined，先取一个确定的兜底标题。
  const fallbackTitle = pool[0] ?? "Untitled";
  const start = clampIndex(random(), pool.length);
  for (let step = 0; step < pool.length; step += 1) {
    const candidate = pool[(start + step) % pool.length] ?? fallbackTitle;
    if (candidate !== previousTitle) {
      return candidate;
    }
  }
  return `${pool[start]} ${randomToken(random, 3)}`;
}

function resolveProcessTag(
  overrideTag: string | null | undefined,
  title: string,
  random: () => number,
): string {
  const overridden = sanitizeProcessTag(overrideTag);
  if (overridden) {
    return overridden;
  }
  const base = sanitizeProcessTag(title) ?? "app";
  return `${base.slice(0, TAG_MAX_LENGTH - 7)}-${randomToken(random, 6)}`;
}

export function resolveStealthIdentity(
  input: ResolveStealthIdentityInput,
): StealthIdentity {
  const mode = input.mode ?? "per-launch";
  if (mode === "stable" && input.previous?.title) {
    const title = input.previous.title.slice(0, TITLE_MAX_LENGTH);
    return {
      title,
      processTag:
        sanitizeProcessTag(input.previous.processTag) ??
        resolveProcessTag(input.overrideTag, title, input.random),
      mode,
    };
  }

  const overrideTitle = input.overrideTitle?.trim();
  const title = overrideTitle
    ? overrideTitle.slice(0, TITLE_MAX_LENGTH)
    : pickStealthTitle(input.random, input.previous?.title ?? null);

  return {
    title,
    processTag: resolveProcessTag(input.overrideTag, title, input.random),
    mode,
  };
}
