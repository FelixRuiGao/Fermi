---
title: "支持的提供商"
---

Fermi 支持云端 API 和本地推理服务器。使用 `fermi init` 配置任意组合。

## 提供商表

| 提供商 | 模型 | 认证 |
|--------|------|------|
| **Anthropic** | Claude Fable 5.2、Opus/Sonnet 5.6、Haiku 5.5 | `ANTHROPIC_API_KEY` |
| **OpenAI** | GPT-6.3 Astra、6.2 Astra/Sol、6.1 Sol/Terra 等 | `OPENAI_API_KEY` 或 OAuth |
| **GitHub Copilot** | Claude、GPT、Kimi K3.1 Pro、MAI Code 2（取决于账号） | `/copilot` device-flow 登录 |
| **DeepSeek** | V4.1 Flash（1214，支持图片）、V4 Pro（0813，纯文本） | 托管槽位 (`FERMI_DEEPSEEK_*`) |
| **Kimi / Moonshot** | K3.1 Pro/高速版、K3、Coding 专属 K3.2 Flash | 托管槽位 (`FERMI_KIMI_*`) |
| **MiniMax** | M4、M4 高速版、M3.1 Flash、M3 | 托管槽位 (`FERMI_MINIMAX_*`) |
| **GLM / Zhipu** | 5.4、5.3、5.3 Flash 等。FlashX 仅限 API。 | 托管槽位 (`FERMI_GLM_*`) |
| **Xiaomi (MiMo)** | V2.6 Pro/Flash/UltraSpeed | 托管槽位 (`FERMI_XIAOMI_*`) |
| **Qwen / DashScope** | Qwen4 Max、35B A3B、3.8 等 | 托管槽位 (`FERMI_QWEN_*`) |
| **OpenRouter** | 多厂商精选预设（Claude、GPT、Kimi、MiniMax、GLM、DeepSeek、Qwen、Xiaomi）+ 任意自定义模型 | `OPENROUTER_API_KEY` |
| **Ollama** | 任意本地模型（动态发现） | — |
| **oMLX** | 任意本地 MLX 模型（动态发现） | — |
| **LM Studio** | 任意本地 GGUF 模型（动态发现） | — |

## 云端 vs. 本地

**云端提供商**需要 API key 或 OAuth 登录。初始化向导会提示输入 key，并保存到 `~/.fermi/.env`。Kimi、MiniMax、GLM、DeepSeek、Xiaomi 和 Qwen 使用 Fermi 管理的内部槽位。GitHub Copilot 使用自己的 `/copilot` device-flow OAuth。OpenAI（ChatGPT Login）把 OAuth token 保存到 `~/.fermi/state/oauth.json`。

**本地提供商**（Ollama、oMLX、LM Studio）连接到你机器上的服务器，不需要 API key。运行 `fermi init` 时，向导会查询服务器的模型端点来发现可用模型。

## 运行时切换

会话中使用 `/model` 可以切换到任何已配置模型。对缺少 key 的提供商，选择模型时可以现场提示你导入或粘贴 key。

使用 `/tier` 可以为子代理分配 high/medium/low 层级模型。

详情见[模型切换](/zh/guide/model-switching)。

## 已知限制

第三方 coding 计划（Kimi-Code、GLM-Code）使用白名单访问控制。除非你的账号有明确访问权限，否则这些端点会拒绝请求。标准 API 端点正常可用。

## 设置指南

- [云端提供商](/zh/providers/cloud) — Anthropic、OpenAI、DeepSeek、Kimi、GLM、MiniMax、Xiaomi、Qwen、OpenRouter
- [GitHub Copilot](/zh/providers/copilot) — 使用你的 GitHub Copilot 订阅
- [本地提供商](/zh/providers/local) — Ollama、oMLX、LM Studio
- [ChatGPT OAuth 登录](/zh/providers/openai-oauth) — 使用 ChatGPT 账号代替 API key
