# Atlara API Key 预设

## 产品规则与所有者

- Built-in 配置唯一拥有 `atlara` 模板：OpenAI Chat Completions，Base URL 为
  `https://api.atlara.ai/v1`，用户显式填写 Bearer API Key。Key 管理入口为
  [cloud.atlara.ai](https://cloud.atlara.ai)。Atlara 是本地优先、兼容 OpenAI 的 AI API：
  桌面应用在本机运行开源模型，同一 API 在云端提供开源模型（DeepSeek、GLM、Qwen）以及
  Claude、GPT、Gemini。
- 默认启用目录中的两个精确 ID：`DeepSeek-V4.1-Flash` 和 `GLM-5.3`。ID 区分大小写，预设保留
  目录拼法，以便与 `/v1/models` 的发现结果一致。
- 浏览模板和无 Key 创建均不对外请求；无 Key 的实例不可执行。使用已有通用图标，不打包商标。

## 2026-12-12 官方证据与取舍

- [API 文档](https://cloud.atlara.ai/docs) 给出 Base URL 与 Bearer 鉴权；公开目录
  [`/v1/model-catalogue`](https://api.atlara.ai/v1/model-catalogue)（无需 Key）给出两个 ID 的总窗均为
  1,000,000，仅 DeepSeek 条目声明 `vision`；DeepSeek 的推理档位为 `none` / `low` / `high` / `max`，
  GLM 为 `low` / `high` / `max`。这与通用规则对这两个模型解析出的总窗、图片输入和档位一致，
  因此站点规则不覆盖窗口、图片或输出上限。
- 站点规则只改推理字段：Atlara 的 Chat 端点接收 `reasoning_effort`，预设不发送原厂 `thinking` /
  `enable_thinking` 对象。DeepSeek 的 `disabled` 发 `none`；GLM 保留 `low` / `high` / `max`。
  仅匹配 Atlara 的 Chat 站点和这两个 ID，不改变其他站点的同名模型。
- 用测试 Key 实测（2026-12-12）：两个模型在 `reasoning_effort` 为 `none` / `low` / `high` 时均正常返回；
  流式请求带 `stream_options.include_usage` 时返回用量；`max_completion_tokens` 取通用规则上限
  （DeepSeek 384,000、GLM 128,000）时请求被接受。

## 验收

1. Built-in 配置解析出两个启用模型、Key 管理 URL 与通用图标；其他站点的同名模型仍走原有推理映射。
2. 生产客户端经受控 HTTP mock 发出精确模型 ID、Bearer、工具、`reasoning_effort` 与
   `max_completion_tokens`，不发 `thinking`。SSE 消费不依赖真实密钥或额度。
