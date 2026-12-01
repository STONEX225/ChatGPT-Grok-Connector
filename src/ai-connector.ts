import type { ChatCompletionResponse, ChatMessage, Provider } from "./types.js";

const PROVIDERS = {
  grok: {
    baseUrl: "https://api.x.ai/v1",
    apiKeyEnv: "XAI_API_KEY",
  },
  gpt: {
    baseUrl: "https://api.openai.com/v1",
    apiKeyEnv: "OPENAI_API_KEY",
  },
} as const;

export interface ChatOptions {
  /** Provider whose API should receive the request. */
  provider: Provider;
  /** Model identifier available to your account, such as a current GPT or Grok model. */
  model: string;
  messages: readonly ChatMessage[];
  /** Optional request timeout in milliseconds (default: 60 seconds). */
  timeoutMs?: number;
}

/** Send a chat-completions request to OpenAI GPT or xAI Grok. */
export async function chat({
  provider,
  model,
  messages,
  timeoutMs = 60_000,
}: ChatOptions): Promise<string> {
  if (!messages.length) {
    throw new Error("At least one chat message is required.");
  }

  const config = PROVIDERS[provider];
  const apiKey = process.env[config.apiKeyEnv];
  if (!apiKey) {
    throw new Error(`Missing ${config.apiKeyEnv}. Set it in the server environment.`);
  }

  const response = await fetch(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model, messages }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`${provider} API returned HTTP ${response.status}: ${details}`);
  }

  const data = (await response.json()) as ChatCompletionResponse;
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new Error(`Unexpected response format from ${provider}.`);
  }

  return content;
}
