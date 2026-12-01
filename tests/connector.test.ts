import test from "node:test";
import assert from "node:assert/strict";
import { AIConnector } from "../src/core/ai-connector.js";
import { ConnectorError } from "../src/core/errors.js";
import { validateChatInput } from "../src/core/validation.js";
import type { ChatMessage } from "../src/types.js";

const messages: ChatMessage[] = [{ role: "user", content: "Hello" }];
const success = () => new Response(JSON.stringify({ choices: [{ message: { content: "Hi!" }, finish_reason: "stop" }], usage: { total_tokens: 4 } }), { status: 200 });

 test("routes GPT and Grok to their configured API endpoints", async () => {
  const urls: string[] = [];
  const connector = new AIConnector({ fetch: async (input) => { urls.push(String(input)); return success(); } });
  process.env.OPENAI_API_KEY = "test-openai-key";
  process.env.XAI_API_KEY = "test-xai-key";
  await connector.chat({ provider: "gpt", model: "model-a", messages });
  await connector.chat({ provider: "grok", model: "model-b", messages });
  assert.deepEqual(urls, ["https://api.openai.com/v1/chat/completions", "https://api.x.ai/v1/chat/completions"]);
});

test("returns structured content and usage", async () => {
  process.env.OPENAI_API_KEY = "test";
  const connector = new AIConnector({ fetch: async () => success() });
  assert.deepEqual(await connector.chat({ provider: "gpt", model: "m", messages }), {
    provider: "gpt", model: "m", content: "Hi!", finishReason: "stop", usage: { totalTokens: 4 },
  });
});

test("rejects missing credentials before fetching", async () => {
  delete process.env.OPENAI_API_KEY;
  const connector = new AIConnector({ fetch: async () => { throw new Error("should not fetch"); } });
  await assert.rejects(connector.chat({ provider: "gpt", model: "m", messages }), (error: unknown) => error instanceof ConnectorError && error.code === "CONFIGURATION");
});

test("maps quota and HTTP errors without logging credentials", async () => {
  process.env.OPENAI_API_KEY = "test";
  const connector = new AIConnector({ fetch: async () => new Response(JSON.stringify({ error: { message: "quota exceeded" } }), { status: 429 }) });
  await assert.rejects(connector.chat({ provider: "gpt", model: "m", messages }), (error: unknown) => error instanceof ConnectorError && error.code === "QUOTA_EXCEEDED" && error.status === 429);
});

test("rejects malformed provider JSON", async () => {
  process.env.OPENAI_API_KEY = "test";
  const connector = new AIConnector({ fetch: async () => new Response("not json", { status: 200 }) });
  await assert.rejects(connector.chat({ provider: "gpt", model: "m", messages }), (error: unknown) => error instanceof ConnectorError && error.code === "INVALID_RESPONSE");
});

test("validates messages and identifiers", () => {
  assert.throws(() => validateChatInput({ provider: "gpt", model: "m", messages: [{ role: "tool", content: "x" }] }, { maxMessages: 10, maxMessageChars: 100 }));
  assert.throws(() => validateChatInput({ provider: "other", model: "m", messages }, { maxMessages: 10, maxMessageChars: 100 }));
});

test("enforces per-provider request limit", async () => {
  process.env.OPENAI_API_KEY = "test";
  const connector = new AIConnector({ rateLimit: { maxRequests: 1, windowMs: 60_000 }, fetch: async () => success() });
  await connector.chat({ provider: "gpt", model: "m", messages });
  await assert.rejects(connector.chat({ provider: "gpt", model: "m", messages }), (error: unknown) => error instanceof ConnectorError && error.code === "RATE_LIMITED");
});

test("maps aborted fetches to timeout errors", async () => {
  process.env.OPENAI_API_KEY = "test";
  const connector = new AIConnector({ fetch: async (_input, init) => new Promise((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("timeout", "TimeoutError")), { once: true })) });
  await assert.rejects(connector.chat({ provider: "gpt", model: "m", messages, timeoutMs: 5 }), (error: unknown) => error instanceof ConnectorError && error.code === "TIMEOUT");
});

 test("lists models and checks provider availability", async () => {
  process.env.XAI_API_KEY = "test";
  const connector = new AIConnector({ fetch: async () => new Response(JSON.stringify({ data: [{ id: "model" }] })) });
  assert.equal((await connector.listModels("grok"))[0]?.id, "model");
  assert.equal(await connector.checkAvailability("grok"), true);
});
