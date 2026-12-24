---
title: "Supported Providers"
---

Fermi supports cloud APIs and local inference servers. Use `fermi init` to configure any combination.

## Provider Table

| Provider | Models | Auth |
|----------|--------|------|
| **Anthropic** | Claude Fable 5.2, Opus/Sonnet 5.6, Haiku 5.5 | `ANTHROPIC_API_KEY` |
| **OpenAI** | GPT-6.3 Astra, 6.2 Astra/Sol, 6.1 Sol/Terra and earlier models | `OPENAI_API_KEY` or OAuth |
| **GitHub Copilot** | Claude, GPT, Kimi K3.1 Pro, MAI Code 2 (account-dependent) | `/copilot` device-flow login |
| **DeepSeek** | V4.1 Flash (1214, vision), V4 Pro (0813, text) | Managed slot (`FERMI_DEEPSEEK_*`) |
| **Kimi / Moonshot** | K3.1 Pro/Highspeed, K3, K3.2 Flash on Coding | Managed slots (`FERMI_KIMI_*`) |
| **MiniMax** | M4, M4 Highspeed, M3.1 Flash, M3 | Managed slots (`FERMI_MINIMAX_*`) |
| **GLM / Zhipu** | 5.4, 5.3, 5.3 Flash and earlier models. FlashX is API-only. | Managed slots (`FERMI_GLM_*`) |
| **Xiaomi (MiMo)** | V2.6 Pro/Flash/UltraSpeed | Managed slot (`FERMI_XIAOMI_*`) |
| **Qwen / DashScope** | Qwen4 Max, 35B A3B, 3.8 and earlier models | Managed slots (`FERMI_QWEN_*`) |
| **OpenRouter** | Multi-vendor curated presets (Claude, GPT, Kimi, MiniMax, GLM, DeepSeek, Qwen, Xiaomi) + any custom model | `OPENROUTER_API_KEY` |
| **Ollama** | Any local model (dynamic discovery) | — |
| **oMLX** | Any local MLX model (dynamic discovery) | — |
| **LM Studio** | Any local GGUF model (dynamic discovery) | — |

## Cloud vs. Local

**Cloud providers** require either an API key or an OAuth login. The init wizard prompts for keys and stores them in `~/.fermi/.env`. Kimi, MiniMax, GLM, DeepSeek, Xiaomi, and Qwen use Fermi-managed internal slots. GitHub Copilot uses its own device-flow OAuth via `/copilot`. OpenAI (ChatGPT Login) stores OAuth tokens in `~/.fermi/state/oauth.json`.

**Local providers** (Ollama, oMLX, LM Studio) connect to a server on your machine. No API key needed. During `fermi init`, the wizard queries the server's model endpoint to discover available models.

## Switching at Runtime

Use `/model` during a session to switch between any configured model. For providers with missing keys, selecting a model can prompt you to import or paste the key on the spot.

Use `/tier` to assign models to high/medium/low tiers for sub-agents.

See [Model Switching](/guide/model-switching) for details.

## Known Limitations

Third-party coding plans (Kimi-Code, GLM-Code) use whitelist-based access control. Unless your account has explicit access, these endpoints will reject requests. Standard API endpoints work normally.

## Setup Guides

- [Cloud Providers](/providers/cloud) — Anthropic, OpenAI, DeepSeek, Kimi, GLM, MiniMax, Xiaomi, Qwen, OpenRouter
- [GitHub Copilot](/providers/copilot) — Use your GitHub Copilot subscription
- [Local Providers](/providers/local) — Ollama, oMLX, LM Studio
- [ChatGPT OAuth Login](/providers/openai-oauth) — Use your ChatGPT account instead of an API key
