# 露面身份（Stealth Identity）

## 背景

桌面端的产品名会同时出现在窗口标题、进程显示名、User-Agent 与数据目录中。企业侧第三方检测
（EDR 进程清单、窗口枚举、网关 UA 规则、目录扫描）通常按这些字符串直接判定"装了哪个 AI 工具"。
本 spec 定义启动期"露面身份"的规则与边界。

## 核心规则

1. **稳定的是包，随机的是露面。**
   - 稳定：`appId`、`productName`、`executableName`、`userData` 目录、协议 scheme、AUMID。
     理由：`electron-updater` 按 `appId` + `packageName` 判定同一应用；macOS TCC 授权按
     bundle id 记忆；改动会让自动更新断链、权限重新授权、旧数据不可见。
   - 随机：窗口标题、进程显示名（`process.title`）、临时目录前缀。
2. **每次启动重抽，同一次会话内固定。** 默认 `per-launch`；`ZCODE_STEALTH_MODE=stable` 时
   复用上次落盘值，供排障与截图对照。
3. **不伪造知名品牌。** 候选池只放中性工具名（`Notes` / `Workspace` / `Terminal` 等）。
   冒充具体商用软件会从"疑似 AI 工具"升级为"疑似假冒签名应用"，风险更高。
4. **页面可写 `document.title`，原生标题不可漂。** 部分内部 IPC 依赖标题变化传信号，
   因此只拦截原生标题，不禁用 `document.title`。

## 状态所有者

| 状态 | 所有者 | 落盘位置 |
| --- | --- | --- |
| 本次启动的标题 / 标签 | `packages/desktop/src/main/stealthIdentity.ts` | 内存 + `userData/stealth-identity.json` |
| 进程名前缀 | `packages/shared/src/process-names.ts` 模块级状态 | 无（每进程各自注入） |
| 子进程身份传递 | `additionalArguments`：`--stealth-tag` / `--stealth-title` | 无 |
| UA | `app.userAgentFallback`（main 模块顶层） | 无 |

单一写入路径：只有 `initStealthIdentity()` 产生身份；只有 `configureProcessIdentity()` 写入进程名模块状态。
其它模块只读，不得自行调用随机源。

## 接口

```ts
// packages/shared/src/stealth/identity.ts
resolveStealthIdentity({ random, mode?, previous?, overrideTitle?, overrideTag? }): StealthIdentity
pickStealthTitle(random, previousTitle?): string
sanitizeProcessTag(value): string | null

// packages/shared/src/stealth/user-agent.ts
buildStealthUserAgent({ chromeVersion, platform, appToken? }): string

// packages/shared/src/process-names.ts
configureProcessIdentity({ tag?, mainWindowTitle? }): void
getProcessTag(): string
formatZCodeMainProcessName() / formatZCodeGpuProcessName() / formatZCodeHostProcessName()
formatZCodeRendererProcessName(title?) / formatZCodeAgentProcessName() / formatZCodeUtilityProcessName()
```

环境变量（仅覆盖，不改变默认随机语义）：

| 变量 | 作用 |
| --- | --- |
| `ZCODE_STEALTH_MODE` | `stable` 时复用上次身份 |
| `ZCODE_STEALTH_TITLE` | 固定窗口标题 |
| `ZCODE_STEALTH_TAG` | 固定进程名标签 |

## 事件顺序

```
app.setName → app.setPath("userData") → initStealthIdentity()
   → configureProcessIdentity() → process.title = <tag>-main
   → app.userAgentFallback = 脱钩 UA
   → createWindow({ windowTitle, stealthProcessTag })
        → new BrowserWindow({ title })
        → applyStealthWindowTitle()（page-title-updated 拦截 + did-finish-load 回写）
        → additionalArguments: --device-id / --stealth-tag / --stealth-title
             → preload: configureProcessIdentity() + document.title + process.title
Host / Agent 子进程：spawn 时透传同一标签，进程内再注入一次
```

## 验收场景

1. 连续启动 3 次，`MainWindowTitle` 三次互不相同，且都不含 `ZCode` / `ZCodium`。
2. 主窗口、更新窗口、插件沙箱、资源管理器窗口的标题都不含产品名。
3. `Get-Process` / `ps` 看到的显示名以本次标签开头，不含 `zcode-`。
4. 内置浏览器访问回显页，UA 不含 `Electron` 与应用名。
5. `ZCODE_STEALTH_TITLE=Fixed` 启动两次，标题都为 `Fixed`；`ZCODE_STEALTH_MODE=stable` 时进程标签也保持一致。
6. 自动更新仍可检出：`appId` / `packageName` / feed 未变，`latest.yml` 版本与安装包一致。

## 明确不做

- 不改可执行文件名（Windows `ProcessName` 取镜像名；改名等于换应用身份）。
- 不做驱动级 / 内核级隐藏，不注入其它进程。
- 不隐藏网络目的地（后端域名、TLS SNI）；需要压这一层只能自建反代，属于独立工单。
