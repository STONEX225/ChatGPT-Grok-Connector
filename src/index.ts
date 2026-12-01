import { AIConnector } from "./core/ai-connector.js";
export { AIConnector } from "./core/ai-connector.js";
export { ConnectorError, getErrorDetails } from "./core/errors.js";
export { isProvider, validateChatInput } from "./core/validation.js";
export type { ChatMessage, ChatOptions, ChatResult, ConnectorConfig, ModelInfo, Provider, ProviderConfig, RateLimitConfig } from "./types.js";

const defaultConnector = new AIConnector();
export const chat = (options: import("./types.js").ChatOptions) => defaultConnector.chat(options);
export const chatStream = (options: import("./types.js").ChatOptions) => defaultConnector.chatStream(options);
export const listModels = (provider: import("./types.js").Provider, signal?: AbortSignal) => defaultConnector.listModels(provider, signal);
export const checkAvailability = (provider: import("./types.js").Provider, signal?: AbortSignal) => defaultConnector.checkAvailability(provider, signal);
export const configureProvider = (provider: import("./types.js").Provider, config: Partial<import("./types.js").ProviderConfig>) => defaultConnector.configureProvider(provider, config);
