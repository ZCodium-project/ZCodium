# WorldRouter API Key 预设

## 产品规则与所有者

- Built-in 配置唯一拥有 `worldrouter` 模板：API 为 `openai-chat-completions`，Base URL
  为 `https://inference-api.worldrouter.ai/v1`，鉴权为用户显式填写的 API Key，Key 管理页
  为 `https://router.worldclaw.ai`。
- 模板默认启用 `claude-sonnet-4-6:value-lite` 与 `deepseek-v4-flash`，能力、推理参数、limits
  复用已有通用 modelRules，不新增重复站点规则。`:value-lite` 后缀只是 WorldRouter 对同一模型
  的计价线路，通用规则按模型名正常匹配。不新增 OAuth、目录服务或后台自动探测。
- 模板浏览、创建和 Registry 初始化不向该供应商发网络请求；只有用户明确执行检测或推理
  才请求供应商。浏览模板不创建 Provider，创建无 Key 的 Provider 不可执行。
- 不附带 Logo，UI 使用默认占位。

## 2026-12-08 核验依据

- [官网](https://router.worldclaw.ai) 与 [模型目录](https://worldrouter.ai/models)：OpenAI 兼容
  `/v1/chat/completions` 与 Bearer API Key；`GET /v1/models` 返回可用模型 ID。
- 用真实 Key 对两个默认模型做过流式对话与流式工具调用（含 `stream_options.include_usage`），
  均返回正常内容与 usage。检查与测试使用固定数据，不在测试时请求远端，不把真实 Key 写入仓库。

## 验收

1. 真实 Built-in schema / rules 解析后，两模型配置完整、默认启用，properties 与 optionSpecs
   与手动填同一 Base URL 时的通用规则结果一致。
2. 列模板、初始化 Registry、无 Key 创建 Provider 都不发网络请求，Provider 不可执行。
