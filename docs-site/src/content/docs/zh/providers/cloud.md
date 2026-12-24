---
title: "云端提供商"
---

本页介绍云端 API 提供商的设置。GitHub Copilot 见 [GitHub Copilot](/zh/providers/copilot)。ChatGPT OAuth 见 [ChatGPT OAuth 登录](/zh/providers/openai-oauth)。

## Anthropic

**模型：** Claude Fable 5.2、Opus/Sonnet 5.6、Haiku 5.5 和兼容的旧型号。

1. 从 [console.anthropic.com](https://console.anthropic.com/) 获取 API key。
2. 运行 `fermi init` 并选择 **Anthropic (Claude)**。
3. 按提示粘贴 API key。

key 会以 `ANTHROPIC_API_KEY` 保存到 `~/.fermi/.env`。

### 上下文与思考

Opus/Sonnet 4.6 的 1M 上下文已正式开放，不再需要 beta header。新 5.x 型号同样支持 1M。保留旧 1M 选择键用于兼容配置。

Opus/Sonnet 5.6、5.5 和 Fable 强制思考，支持 low、medium、high、xhigh、max。Haiku 5.5 还支持 off。

## OpenAI

**模型：** GPT-6.3 Astra、6.2 Astra/Sol、6.1 Sol/Terra 等

1. 从 [platform.openai.com](https://platform.openai.com/) 获取 API key。
2. 运行 `fermi init` 并选择 **OpenAI**。
3. 按提示粘贴 API key。

key 会以 `OPENAI_API_KEY` 保存到 `~/.fermi/.env`。

也可以通过 OAuth 使用 ChatGPT 账号。见 [ChatGPT OAuth 登录](/zh/providers/openai-oauth)。

API 的 GPT-6.3 Astra、6.2 Astra/Sol、6.1 Sol 和 6 Astra 仅支持 low 至 max。6.1 Terra、6 Sol/Luna 和 5.6 还可选 none。切换到强制推理模型时，原有关闭偏好会映射到最低档。

## DeepSeek

**模型：** DeepSeek V4.1 Flash 1214（`deepseek-flash`，支持图片）、V4 Pro（0813，纯文本）。旧 V4 Flash ID 兼容转发到 V4.1。

1. 从 DeepSeek 开发者门户获取 API key。
2. 运行 `fermi init` 并选择 **DeepSeek**。
3. 按提示粘贴 API key。

key 会作为托管槽位保存到 `~/.fermi/.env`。

## Kimi / Moonshot

**模型：** 公共 Messages API 提供 K3.1 Pro、K3.1 Pro Highspeed 和 K3。Coding 增加了 `k3.2-flash`、`k3.1-pro` 和 `k3.1-pro-highspeed`，均支持 low/high/max，不能关闭思考。

提供三个端点变体：

| 变体 | 端点 | Fermi 槽位 | 检测的外部环境变量 |
|------|------|------------|--------------------|
| **Kimi-Global** | `api.moonshot.ai` | `FERMI_KIMI_API_KEY` | `MOONSHOT_API_KEY`, `KIMI_API_KEY` |
| **Kimi-China** | `api.moonshot.cn` | `FERMI_KIMI_CN_API_KEY` | `MOONSHOT_API_KEY`, `KIMI_CN_API_KEY` |
| **Kimi-Code** | `api.kimi.com/coding` | `FERMI_KIMI_CODE_API_KEY` | `KIMI_CODE_API_KEY` |

:::caution
Kimi-Code 端点仅对白名单代理开放。你可能会收到 403 错误。请改用 `kimi` 或 `kimi-cn`（标准 API）。
:::

1. 从 Moonshot 开发者门户获取 API key。
2. 运行 `fermi init` 并选择 **Moonshot (Kimi)**，然后选择变体。
3. 导入检测到的环境变量或粘贴 API key。

## GLM / Zhipu

**模型：** GLM-5.4、5.3、5.3 Flash 和兼容的旧型号。5.4 支持图片，和 5.3 一样提供 low/high/max。FlashX 和 FlashX Legal 仅在标准 API 提供。

提供四个端点变体：

| 变体 | 端点 | Fermi 槽位 | 检测的外部环境变量 |
|------|------|------------|--------------------|
| **GLM-China** | `open.bigmodel.cn` | `FERMI_GLM_API_KEY` | `GLM_API_KEY` |
| **GLM-Global** | `api.z.ai` | `FERMI_GLM_INTL_API_KEY` | `GLM_INTL_API_KEY` |
| **GLM-China-Code** | `open.bigmodel.cn/api/coding` | `FERMI_GLM_CODE_API_KEY` | `GLM_CODE_API_KEY` |
| **GLM-Global-Code** | `api.z.ai/api/coding` | `FERMI_GLM_INTL_CODE_API_KEY` | `GLM_INTL_CODE_API_KEY` |

:::caution
GLM coding 端点仅对白名单代理开放。请改用 `glm` 或 `glm-intl`（标准 API）。
:::

1. 从 Zhipu 开发者门户获取 API key。
2. 运行 `fermi init` 并选择 **z.ai (GLM/Zhipu)**，然后选择变体。
3. 导入检测到的环境变量或粘贴 API key。

## MiniMax

**模型：** MiniMax M4、M4 Highspeed（仅按量付费）、M3.1 Flash、M3。M4 和 M3.1 Flash 支持 low 至 max，不能关闭思考。

提供两个端点变体：

| 变体 | 端点 | Fermi 槽位 | 检测的外部环境变量 |
|------|------|------------|--------------------|
| **MiniMax-Global** | `api.minimax.io` | `FERMI_MINIMAX_API_KEY` | `MINIMAX_API_KEY` |
| **MiniMax-China** | `api.minimaxi.com` | `FERMI_MINIMAX_CN_API_KEY` | `MINIMAX_CN_API_KEY` |

1. 从 MiniMax 开发者门户获取 API key。
2. 运行 `fermi init` 并选择 **MiniMax**，然后选择变体。
3. 导入检测到的环境变量或粘贴 API key。

## Xiaomi (MiMo)

**模型：** MiMo V2.6 Pro、Flash 和需要单独权限的 UltraSpeed。

1. 从 Xiaomi 开发者门户获取 API key。
2. 运行 `fermi init` 并选择 **Xiaomi (MiMo)**。
3. 按提示粘贴 API key。

key 会作为托管槽位保存到 `~/.fermi/.env`。

## Qwen / DashScope

**模型：** Qwen4 Max、35B A3B、Qwen3.8 Max、Max 0902、Flash、Omni Flash，3.7 Plus/Flash；中国/国际入口还提供 3.8 27B、2.4T A95B。保留兼容旧型号。

提供三个区域端点变体：

| 变体 | 区域 | Fermi 槽位 | 检测的外部环境变量 |
|------|------|------------|--------------------|
| **Qwen** | China (Beijing) | `FERMI_QWEN_API_KEY` | `DASHSCOPE_API_KEY`, `QWEN_API_KEY` |
| **Qwen-Intl** | Singapore | `FERMI_QWEN_INTL_API_KEY` | `DASHSCOPE_INTL_API_KEY`, `QWEN_INTL_API_KEY` |
| **Qwen-US** | United States | `FERMI_QWEN_US_API_KEY` | `DASHSCOPE_US_API_KEY`, `QWEN_US_API_KEY` |

1. 从 Alibaba Cloud 的 DashScope 控制台获取 API key。
2. 运行 `fermi init` 并选择 **Qwen / DashScope**，然后选择区域。
3. 导入检测到的环境变量或粘贴 API key。


Responses 使用新的 `/compatible-mode/v1` 路径。模型原生上下文为 1M，但 API 预留约 20%，超出输入可能被静默截断，因此 Fermi 默认预算为 800k。3.8 提供 none/low/medium/xhigh；2.4T 开源模型仅支持思考。 Qwen4 使用 none/low/high/xhigh。

## OpenRouter

**模型：** 多厂商精选预设（Claude、GPT、Kimi、MiniMax、GLM、DeepSeek、Qwen、Xiaomi）以及任意自定义模型。

OpenRouter 是连接多个模型提供商的统一 API 网关。

1. 从 [openrouter.ai](https://openrouter.ai/) 获取 API key。
2. 运行 `fermi init` 并选择 **OpenRouter**。
3. 粘贴 API key。
4. 从精选模型预设中选择。

key 会以 `OPENROUTER_API_KEY` 保存到 `~/.fermi/.env`。
