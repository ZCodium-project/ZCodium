# Nodecode API Key 预设

## 产品规则与所有者

- Built-in 配置唯一拥有 `nodecode` 模板：API 为 `openai-chat-completions`，Base URL
  为 `https://api.nodecode.ai/v1`，鉴权为用户显式填写的 Bearer API Key（前缀 `sk-nc-`）；
  Key 管理入口为 `https://nodecode.ai/account/keys`。
- 模板默认启用公共目录中的聊天模型 `nodecode-cyber-v1`。站点规则仅针对
  `https://api.nodecode.ai/v1` 上的 `nodecode-cyber-v1` 声明上下文窗口（1,048,576）、
  图片输入能力、输出上限（131,072）与 `reasoning_effort` 档位映射
  （`disabled` 映射为 `none`，其余保留 `low` / `medium` / `high`），不发送原厂 `thinking`
  或 `enable_thinking` 字段；其他站点或自定义 Base URL 的规则不受影响。
- 输出上限继续复用通用 OpenAI Chat Completions 映射 `max_completion_tokens`。
- 模板浏览、创建和 Registry 初始化不向供应商发起网络请求；无 Key 的实例不可执行。
  不增加 OAuth、后台探测或目录服务。使用已有通用图标，不打包新增商标。

## 2026-12-10 官方证据与取舍

- [Cyber v1 文档](https://nodecode.ai/docs/cyber) 与
  [API Key 页面](https://nodecode.ai/account/keys) 确认 Base URL（`https://api.nodecode.ai/v1`）、
  OpenAI Chat Completions 协议、Bearer 鉴权（`sk-nc-`）及支持工具调用、推理与图片输入。
- 公共目录 [`GET https://api.nodecode.ai/v1/models`](https://api.nodecode.ai/v1/models)
  确认 `nodecode-cyber-v1` 为 `kind: "chat"`，`context_length: 1048576`，
  `max_output_tokens: 131072`。目录中的 `nodecode-decide-v1`（分类器）和
  `nodecode-image-v1`（图像生成）不作为编程聊天预设默认启用。
- 已使用生产 `AiSdkModelAdapter` 针对 `https://api.nodecode.ai/v1` 实测：
  `max_completion_tokens`、`reasoning_effort`（`none` / `low` / `medium` / `high`）、
  图片输入、`stream_options.include_usage` 及含推理流式输出的多轮工具调用回传均通过。

## 验收

1. 真实 Built-in schema / rules 解析后，`nodecode` 模板、Key 管理 URL、通用图标与
   `nodecode-cyber-v1` 默认启用状态、窗口/输出上限、图片能力和站点映射均正确；
   同名模型在其他站点不受影响。
2. 列模板、初始化 Registry 与无 Key 创建 Provider 均不触发外部网络，且默认不可执行。
3. 生产客户端在受控 HTTP mock 上发送正确路径、Bearer、`max_completion_tokens`、
   `reasoning_effort` 与工具字段，消费 SSE 推理（`delta.reasoning`）、正文、工具调用与
   usage，并拒绝超出 131,072 的输出上限。
