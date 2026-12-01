export type Provider = "grok" | "gpt";
export type MessageRole = "system" | "user" | "assistant";

export interface ChatMessage {
  role: MessageRole;
  content: string;
}

export interface ChatOptions {
  provider: Provider;
  model: string;
  messages: readonly ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface ChatResult {
  provider: Provider;
  model: string;
  content: string;
  finishReason: string | null;
  usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number };
}

export interface ProviderConfig {
  baseUrl: string;
  apiKeyEnv: string;
  models?: readonly string[];
}

export interface RateLimitConfig {
  maxRequests: number;
  windowMs: number;
}

export interface ConnectorConfig {
  providers?: Partial<Record<Provider, Partial<ProviderConfig>>>;
  timeoutMs?: number;
  maxMessageChars?: number;
  maxMessages?: number;
  rateLimit?: RateLimitConfig;
  fetch?: typeof fetch;
  logger?: (event: { level: "info" | "error"; event: string; provider?: Provider; status?: number }) => void;
}

export interface ModelInfo {
  id: string;
  object?: string;
  owned_by?: string;
}
