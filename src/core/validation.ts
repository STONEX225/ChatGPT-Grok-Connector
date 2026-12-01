import { ConnectorError } from "./errors.js";
import type { ChatMessage, Provider } from "../types.js";

export function isProvider(value: unknown): value is Provider {
  return value === "gpt" || value === "grok";
}

export function validateChatInput(input: {
  provider: unknown;
  model: unknown;
  messages: unknown;
  temperature?: unknown;
  maxTokens?: unknown;
  timeoutMs?: unknown;
}, limits: { maxMessages: number; maxMessageChars: number }): asserts input is {
  provider: Provider;
  model: string;
  messages: readonly ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
} {
  if (!isProvider(input.provider)) {
    throw new ConnectorError('provider must be "gpt" or "grok".', "INVALID_PROVIDER");
  }
  if (typeof input.model !== "string" || !/^[\w.-]{1,128}$/.test(input.model)) {
    throw new ConnectorError("model must be a non-empty model identifier (max 128 characters).", "INVALID_INPUT", input.provider);
  }
  if (!Array.isArray(input.messages) || input.messages.length === 0 || input.messages.length > limits.maxMessages) {
    throw new ConnectorError(`messages must contain between 1 and ${limits.maxMessages} entries.`, "INVALID_INPUT", input.provider);
  }
  for (const [index, message] of input.messages.entries()) {
    if (!message || typeof message !== "object" || !["system", "user", "assistant"].includes(message.role)) {
      throw new ConnectorError(`messages[${index}].role must be system, user, or assistant.`, "INVALID_INPUT", input.provider);
    }
    if (typeof message.content !== "string" || message.content.trim().length === 0 || message.content.length > limits.maxMessageChars) {
      throw new ConnectorError(`messages[${index}].content must contain 1-${limits.maxMessageChars} characters.`, "INVALID_INPUT", input.provider);
    }
  }
  if (input.temperature !== undefined && (typeof input.temperature !== "number" || input.temperature < 0 || input.temperature > 2)) {
    throw new ConnectorError("temperature must be between 0 and 2.", "INVALID_INPUT", input.provider);
  }
  if (input.maxTokens !== undefined && (!Number.isInteger(input.maxTokens) || (input.maxTokens as number) < 1 || (input.maxTokens as number) > 1_000_000)) {
    throw new ConnectorError("maxTokens must be a positive integer no greater than 1000000.", "INVALID_INPUT", input.provider);
  }
  if (input.timeoutMs !== undefined && (!Number.isInteger(input.timeoutMs) || (input.timeoutMs as number) < 1 || (input.timeoutMs as number) > 600_000)) {
    throw new ConnectorError("timeoutMs must be an integer between 1 and 600000.", "INVALID_INPUT", input.provider);
  }
}
