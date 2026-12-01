import { ConnectorError } from "./errors.js";
import { validateChatInput } from "./validation.js";
import type { ChatOptions, ChatResult, ConnectorConfig, ModelInfo, Provider, ProviderConfig, RateLimitConfig } from "../types.js";

const DEFAULT_PROVIDERS: Record<Provider, ProviderConfig> = {
  grok: { baseUrl: "https://api.x.ai/v1", apiKeyEnv: "XAI_API_KEY" },
  gpt: { baseUrl: "https://api.openai.com/v1", apiKeyEnv: "OPENAI_API_KEY" },
};

const DEFAULT_RATE_LIMIT: RateLimitConfig = { maxRequests: 60, windowMs: 60_000 };

type ErrorPayload = { error?: { message?: string; type?: string; code?: string } | string };

export class AIConnector {
  private readonly providers: Record<Provider, ProviderConfig>;
  private readonly fetcher: typeof fetch;
  private readonly windows = new Map<Provider, { count: number; expiresAt: number }>();

  constructor(private readonly config: ConnectorConfig = {}) {
    this.fetcher = config.fetch ?? fetch;
    this.providers = {
      grok: { ...DEFAULT_PROVIDERS.grok, ...config.providers?.grok },
      gpt: { ...DEFAULT_PROVIDERS.gpt, ...config.providers?.gpt },
    };
  }

  isProvider(value: unknown): value is Provider {
    return value === "grok" || value === "gpt";
  }

  configureProvider(provider: Provider, config: Partial<ProviderConfig>): void {
    this.providers[provider] = { ...this.providers[provider], ...config };
  }

  getProviderConfig(provider: Provider): Readonly<ProviderConfig> {
    return { ...this.providers[provider], models: this.providers[provider].models ? [...this.providers[provider].models!] : undefined };
  }

  async chat(options: ChatOptions): Promise<ChatResult> {
    const limits = { maxMessages: this.config.maxMessages ?? 100, maxMessageChars: this.config.maxMessageChars ?? 32_000 };
    validateChatInput(options, limits);
    this.consumeRateLimit(options.provider);
    const provider = this.providers[options.provider];
    if (provider.models && !provider.models.includes(options.model)) {
      throw new ConnectorError(`Model "${options.model}" is not enabled for ${options.provider}.`, "INVALID_INPUT", options.provider);
    }
    const apiKey = process.env[provider.apiKeyEnv]?.trim();
    if (!apiKey) {
      throw new ConnectorError(`Missing server environment variable ${provider.apiKeyEnv}.`, "CONFIGURATION", options.provider);
    }
    if (!/^https:\/\//.test(provider.baseUrl)) {
      throw new ConnectorError("Provider base URL must use HTTPS.", "CONFIGURATION", options.provider);
    }

    const timeoutMs = options.timeoutMs ?? this.config.timeoutMs ?? 60_000;
    const signal = combineSignals(options.signal, timeoutMs, options.provider);
    const body = {
      model: options.model,
      messages: options.messages,
      ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
      ...(options.maxTokens !== undefined ? { max_tokens: options.maxTokens } : {}),
    };
    this.config.logger?.({ level: "info", event: "chat.request", provider: options.provider });
    try {
      const response = await this.fetcher(`${provider.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal,
      });
      const payload = await readJson(response, options.provider);
      if (!response.ok) throw providerError(options.provider, response.status, payload);
      const choice = (payload as { choices?: Array<{ message?: { content?: unknown }; finish_reason?: unknown }>; usage?: Record<string, unknown> })?.choices?.[0];
      if (typeof choice?.message?.content !== "string") {
        throw new ConnectorError("Provider returned an invalid chat response.", "INVALID_RESPONSE", options.provider);
      }
      const usage = (payload as { usage?: Record<string, unknown> }).usage;
      this.config.logger?.({ level: "info", event: "chat.success", provider: options.provider, status: response.status });
      return {
        provider: options.provider,
        model: options.model,
        content: choice.message.content,
        finishReason: typeof choice.finish_reason === "string" ? choice.finish_reason : null,
        ...(usage ? { usage: {
          ...(typeof usage.prompt_tokens === "number" ? { promptTokens: usage.prompt_tokens } : {}),
          ...(typeof usage.completion_tokens === "number" ? { completionTokens: usage.completion_tokens } : {}),
          ...(typeof usage.total_tokens === "number" ? { totalTokens: usage.total_tokens } : {}),
        } } : {}),
      };
    } catch (error) {
      if (error instanceof ConnectorError) {
        this.config.logger?.({ level: "error", event: `chat.${error.code.toLowerCase()}`, provider: options.provider, ...(error.status ? { status: error.status } : {}) });
        throw error;
      }
      if (options.signal?.aborted) throw new ConnectorError("Request was cancelled.", "ABORTED", options.provider, undefined, { cause: error });
      if (isAbortError(error)) throw new ConnectorError(`Request timed out after ${timeoutMs} ms.`, "TIMEOUT", options.provider, undefined, { cause: error });
      this.config.logger?.({ level: "error", event: "chat.network_error", provider: options.provider });
      throw new ConnectorError("Network request to provider failed.", "PROVIDER_ERROR", options.provider, undefined, { cause: error });
    }
  }

  async *chatStream(options: ChatOptions): AsyncGenerator<string> {
    const limits = { maxMessages: this.config.maxMessages ?? 100, maxMessageChars: this.config.maxMessageChars ?? 32_000 };
    validateChatInput(options, limits);
    this.consumeRateLimit(options.provider);
    const provider = this.providers[options.provider];
    if (provider.models && !provider.models.includes(options.model)) throw new ConnectorError(`Model "${options.model}" is not enabled for ${options.provider}.`, "INVALID_INPUT", options.provider);
    const apiKey = process.env[provider.apiKeyEnv]?.trim();
    if (!apiKey) throw new ConnectorError(`Missing server environment variable ${provider.apiKeyEnv}.`, "CONFIGURATION", options.provider);
    const timeoutMs = options.timeoutMs ?? this.config.timeoutMs ?? 60_000;
    const response = await this.fetcher(`${provider.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: options.model, messages: options.messages, stream: true, ...(options.temperature !== undefined ? { temperature: options.temperature } : {}), ...(options.maxTokens !== undefined ? { max_tokens: options.maxTokens } : {}) }),
      signal: combineSignals(options.signal, timeoutMs, options.provider),
    });
    if (!response.ok) throw providerError(options.provider, response.status, await readJson(response, options.provider));
    if (!response.body) throw new ConnectorError("Provider returned no streaming response body.", "INVALID_RESPONSE", options.provider);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      while (true) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (data === "[DONE]") return;
          let parsed: { choices?: Array<{ delta?: { content?: unknown } }> };
          try { parsed = JSON.parse(data); } catch { throw new ConnectorError("Provider returned malformed stream data.", "INVALID_RESPONSE", options.provider); }
          const text = parsed.choices?.[0]?.delta?.content;
          if (typeof text === "string") yield text;
        }
        if (done) break;
      }
    } finally {
      reader.releaseLock();
    }
  }

  async listModels(providerName: Provider, signal?: AbortSignal): Promise<ModelInfo[]> {
    if (!this.isProvider(providerName)) throw new ConnectorError("Unsupported provider.", "INVALID_PROVIDER");
    const provider = this.providers[providerName];
    const apiKey = process.env[provider.apiKeyEnv]?.trim();
    if (!apiKey) throw new ConnectorError(`Missing server environment variable ${provider.apiKeyEnv}.`, "CONFIGURATION", providerName);
    const response = await this.fetcher(`${provider.baseUrl.replace(/\/$/, "")}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` }, signal: combineSignals(signal, this.config.timeoutMs ?? 60_000, providerName),
    });
    const payload = await readJson(response, providerName) as { data?: ModelInfo[] };
    if (!response.ok) throw providerError(providerName, response.status, payload);
    if (!Array.isArray(payload.data) || !payload.data.every((item) => typeof item.id === "string")) {
      throw new ConnectorError("Provider returned an invalid models response.", "INVALID_RESPONSE", providerName);
    }
    return payload.data;
  }

  async checkAvailability(providerName: Provider, signal?: AbortSignal): Promise<boolean> {
    try { await this.listModels(providerName, signal); return true; } catch { return false; }
  }

  private consumeRateLimit(provider: Provider): void {
    const config = this.config.rateLimit ?? DEFAULT_RATE_LIMIT;
    if (!Number.isInteger(config.maxRequests) || config.maxRequests < 1 || !Number.isInteger(config.windowMs) || config.windowMs < 1) {
      throw new ConnectorError("Invalid rate-limit configuration.", "CONFIGURATION", provider);
    }
    const now = Date.now();
    let window = this.windows.get(provider);
    if (!window || now >= window.expiresAt) window = { count: 0, expiresAt: now + config.windowMs };
    if (window.count >= config.maxRequests) throw new ConnectorError("Local request rate limit exceeded.", "RATE_LIMITED", provider, 429);
    window.count++;
    this.windows.set(provider, window);
  }
}

function combineSignals(external: AbortSignal | undefined, timeoutMs: number, provider: Provider): AbortSignal {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 600_000) throw new ConnectorError("timeoutMs must be between 1 and 600000.", "INVALID_INPUT", provider);
  const timeout = AbortSignal.timeout(timeoutMs);
  return external ? AbortSignal.any([external, timeout]) : timeout;
}

async function readJson(response: Response, provider: Provider): Promise<unknown> {
  try { return await response.json(); } catch {
    throw new ConnectorError("Provider returned malformed JSON.", "INVALID_RESPONSE", provider, response.status);
  }
}

function providerError(provider: Provider, status: number, payload: unknown): ConnectorError {
  const error = (payload as ErrorPayload | null)?.error;
  const message = typeof error === "string" ? error : error?.message;
  const safeMessage = (message ?? `Provider returned HTTP ${status}.`).replace(/(?:sk-|xai-)[A-Za-z0-9_-]{12,}/gi, "[REDACTED]").slice(0, 500);
  const quota = status === 429 || /quota|insufficient[_ ]quota|billing/i.test(`${message ?? ""} ${(typeof error === "object" && error ? error.code : "") ?? ""}`);
  return new ConnectorError(safeMessage, quota ? "QUOTA_EXCEEDED" : "PROVIDER_ERROR", provider, status);
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "TimeoutError" || error instanceof Error && error.name === "TimeoutError";
}
