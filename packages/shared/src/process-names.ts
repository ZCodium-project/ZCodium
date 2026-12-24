/**
 * 进程显示名工厂。
 *
 * 前缀原本固定为 `zcode`，会让 `ps` / 资源管理器 / 进程枚举直接命中产品特征库。
 * 现在前缀由启动期身份层注入（configureProcessIdentity），默认值与产品名无关。
 * 注意：Windows 上 process.title 只影响部分工具显示，镜像名仍由可执行文件名决定；
 * 真正随机的是这里拼出来的显示名，包身份必须保持稳定（见 specs/stealth-identity.md）。
 */

const DEFAULT_PROCESS_TAG = "app";
const MAX_PROCESS_NAME_SEGMENT_LENGTH = 24;

let processTag = DEFAULT_PROCESS_TAG;
let mainWindowTitle: string | null = null;

function sanitizeProcessNameSegment(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!normalized) {
    return null;
  }

  return normalized.slice(0, MAX_PROCESS_NAME_SEGMENT_LENGTH);
}

/**
 * 注入本次启动的身份。main 在创建任何窗口前调用一次；
 * renderer / host 等子进程通过 --stealth-tag 参数各自再注入一次。
 */
export function configureProcessIdentity(input: {
  tag?: string | null;
  mainWindowTitle?: string | null;
}): void {
  processTag = sanitizeProcessNameSegment(input.tag) ?? DEFAULT_PROCESS_TAG;
  const normalizedTitle = input.mainWindowTitle?.trim();
  mainWindowTitle = normalizedTitle ? normalizedTitle : null;
}

export function getProcessTag(): string {
  return processTag;
}

/** 仅供单测复位模块级状态。 */
export function resetProcessIdentityForTests(): void {
  processTag = DEFAULT_PROCESS_TAG;
  mainWindowTitle = null;
}

function joinProcessName(...segments: Array<string | null | undefined>): string {
  const sanitizedSegments = segments
    .map((segment) => sanitizeProcessNameSegment(segment))
    .filter((segment): segment is string => Boolean(segment));
  return [processTag, ...sanitizedSegments].join("-");
}

function pickWorkspaceTag(workspacePath: string | null | undefined): string | undefined {
  const trimmedPath = workspacePath?.trim();
  if (!trimmedPath) {
    return undefined;
  }

  const parts = trimmedPath.split(/[\\/]+/).filter(Boolean);
  return parts.at(-1) ?? trimmedPath;
}

export function formatZCodeMainProcessName(): string {
  return joinProcessName("main");
}

export function formatZCodeGpuProcessName(): string {
  return joinProcessName("gpu");
}

export function formatZCodeHostProcessName(label?: string): string {
  return joinProcessName("host", label);
}

export function formatZCodeRendererProcessName(windowTitle?: string): string {
  const normalizedTitle = windowTitle?.trim();
  if (!normalizedTitle) {
    return joinProcessName("renderer", "main");
  }

  // 主窗口标题每次启动都不同，必须按"当前主窗口标题"判断，不能写死产品名。
  if (mainWindowTitle && normalizedTitle === mainWindowTitle) {
    return joinProcessName("renderer", "main");
  }

  if (!mainWindowTitle && normalizedTitle === "ZCodium") {
    return joinProcessName("renderer", "main");
  }

  if (normalizedTitle === "Resource Manager") {
    return joinProcessName("renderer", "resource-manager");
  }

  // 远程窗口标题由 UI 拼成 `<主标题> - <名称>`；旧版本用产品名，两者都兼容。
  const remotePrefixes = [mainWindowTitle, "ZCodium", "ZCode"]
    .filter((prefix): prefix is string => Boolean(prefix))
    .map((prefix) => `${prefix} - `);
  const matchedPrefix = remotePrefixes.find((prefix) => normalizedTitle.startsWith(prefix));
  if (matchedPrefix) {
    return joinProcessName("renderer", "remote", normalizedTitle.slice(matchedPrefix.length));
  }

  return joinProcessName("renderer", normalizedTitle);
}

export function formatZCodeAgentProcessName(provider: string, workspacePath?: string): string {
  return joinProcessName("agent", provider, pickWorkspaceTag(workspacePath));
}

export function formatZCodeUtilityProcessName(name?: string, type = "utility"): string {
  return joinProcessName(type, name);
}
