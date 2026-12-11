# 更新日志 / Changelog

本索引从 v1.17.0 起维护；不补造此前版本的发布历史。每版完整说明在 `docs/releases/`，GitHub Release 使用对应版本文件作为正文。

## v1.20.0

新增 Nodecode（`nodecode-cyber-v1`）内置 API Key 预设；同步上游 v4.2.0 安全子集（directive 弯引号与单/三冒号容错、localhost URL 标点与主机名边界、Windows 文件锁等待、土耳其语插件名大写、远端安装阶段超时归类），遥测保持移除；修复内置 `visual-judge` 子智能体硬编码官方账号模型导致调用失败、切换模型后执行 `/compact` 仍用旧模型、未签名 macOS 设置页残留自动安装开关，以及桌面打包态 CLI 解析受启动 cwd 源码产物污染的问题。详见[完整发布说明](docs/releases/v1.20.0.md)。

Adds the Nodecode (`nodecode-cyber-v1`) API-key preset, audited telemetry-free local fixes from upstream v4.2.0 (directive parsing tolerance and smart-quote line bounds, localhost preview URL punctuation and host boundaries, Windows delete-pending file lock retry, Turkish locale plugin display casing, and remote install-phase timeout classification), and fixes for built-in `visual-judge` subagent model inheritance, `/compact` honoring newly switched composer models, hiding the ineffective auto-install toggle in Settings on unsigned macOS builds, and isolating packaged desktop CLI resolution from source artifacts in the launch cwd. Telemetry remains removed. See the [release notes](docs/releases/v1.20.0.md).

## v1.19.0

支持编辑历史用户消息并重发；新增 Standard Compute 与 MartLLM（原 UberLLM）预设；同步上游 v3.18.0 / v3.18.1 / v3.18.2 与 v4.0.0 独立 UI 修复；修复后台窗口提示丢失、工作流填充框滚动循环、Windows 打包解压与全仓换行归一。遥测保持移除。详见[完整发布说明](docs/releases/v1.19.0.md)。

Adds historical user-message editing, Standard Compute and MartLLM presets, audited upstream v3.18.x and v4.0.0 standalone UI fixes, and repairs for toasts in background windows, workflow fill-frame scroll loops, Windows packaging, and repository-wide LF normalization. Telemetry remains removed. See the [release notes](docs/releases/v1.19.0.md).

## v1.18.0

同步上游 v3.17.1 / v3.17.2（远端诊断、本地文件菜单、内置浏览器本地 HTML 预览、MCP 诊断与权限收紧，遥测保持移除），新增 cheapaimodel 预设，并恢复侧栏版本号、移除智谱套餐预设入口。详见[完整发布说明](docs/releases/v1.18.0.md)。

## v1.17.4

整合未公开的 v1.17.3 候选修复，并补齐不依赖可用模型配置的历史会话管理路径；迁移已退役的 macOS arm64 构建 runner。重新构建测试包验收后发布。详见[完整发布说明](docs/releases/v1.17.4.md)。

Includes the fixes from the unpublished v1.17.3 candidate, model-independent history management, and the macOS runner migration. See the [release notes](docs/releases/v1.17.4.md).

## v1.17.3（未公开候选）

恢复归档会话管理入口和项目文件树返回操作，修复可用模型检测的运行时装配及错误凭据脱敏，新增 Cheaper Inference 预设，并补齐根类型检查与浏览器安全入口门禁。详见[完整发布说明](docs/releases/v1.17.3.md)。

该候选在真实包验收发现 #109 后保持 draft，未公开为正式版，由 v1.17.4 候选接续；原 tag 和工件保留用于对照。

## v1.17.2

修复更新源指向 localhost 的问题；未签名 macOS 安装包改为明确提示并打开官方页面手动安装，不再承诺原生自动安装。包含 Windows 关闭窗口隐藏到托盘修复，以及 SQLite schema 只增门禁与 CI。详见[完整发布说明](docs/releases/v1.17.2.md)。

Fixes the update feed and provides explicit manual-install guidance for unsigned macOS builds. Includes Windows close-to-tray repair and SQLite schema compatibility gates. See the [release notes](docs/releases/v1.17.2.md).

## v1.17.1

补丁发行：修复 macOS DMG 图标压住安装说明文字、`解除拦截.txt` / `Unblock.txt` 未随包分发的问题，并恢复发布构建的 `ZCODE_APP_VERSION` 注入。详见[完整发布说明](docs/releases/v1.17.1.md)。

Patch release: restores the DMG layout and bundled unblock notes, and fixes release version injection. See the [release notes](docs/releases/v1.17.1.md).

## v1.17.0

[#79](https://github.com/ZCodium-project/ZCodium/issues/79) 功能更新：本地同项目多目录、主要目录和文件/能力来源；草稿隔离与冷恢复修复；GenUI、完整视图、自有 Source、插件后台/文档、消息呈现及所有 roots 配置与工作流归属。

保留审计版数据根、个人 Provider 和遥测/上传剥离。远程仍单固定 root，公网手机配对未恢复；验证及未完整实测项见[完整发布说明](docs/releases/v1.17.0.md)。本轮变化在 v1.17.0 发行后提供，不追记为公开 v1.16.3 已包含。

Feature release for local multi-folder projects and independent workbench capabilities; includes recovery, navigation and sandbox fixes. See the [release notes](docs/releases/v1.17.0.md) for validation scope and limitations. No historical releases are reconstructed here.
