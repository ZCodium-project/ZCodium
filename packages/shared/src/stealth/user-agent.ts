/**
 * 构造不含应用名与 Electron 标记的 User-Agent。
 *
 * Electron 默认 UA 形如 `... Chrome/141.0.0.0 Electron/41.0.3 Safari/537.36`，
 * 且带 `<productName>/<version>` 前缀，是第三方识别"这是哪个桌面壳"的最短路径。
 * 只保留 Chromium 自身会发送的段落即可，服务端/网关不会再看到应用标识。
 */

export interface StealthUserAgentInput {
  /** process.versions.chrome，例如 141.0.7390.54。 */
  chromeVersion: string;
  /** process.platform。 */
  platform: string;
  /** 需要保留的应用段（默认不传 = 完全按 Chrome 输出）。 */
  appToken?: string | null;
}

const FALLBACK_CHROME_VERSION = "129.0.0.0";

export function resolveStealthPlatformToken(platform: string): string {
  if (platform === "win32") {
    return "Windows NT 10.0; Win64; x64";
  }
  if (platform === "darwin") {
    return "Macintosh; Intel Mac OS X 10_15_7";
  }
  return "X11; Linux x86_64";
}

export function buildStealthUserAgent(input: StealthUserAgentInput): string {
  const chromeVersion = input.chromeVersion?.trim() || FALLBACK_CHROME_VERSION;
  const appToken = input.appToken?.trim() || null;
  const head = `Mozilla/5.0 (${resolveStealthPlatformToken(input.platform)}) AppleWebKit/537.36 (KHTML, like Gecko)`;
  const product = appToken ? ` ${appToken}` : "";
  return `${head}${product} Chrome/${chromeVersion} Safari/537.36`;
}
