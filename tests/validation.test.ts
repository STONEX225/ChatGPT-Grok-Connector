import test from "node:test";
import assert from "node:assert/strict";
import { isProvider, validateChatInput } from "../src/core/validation.js";

test("recognizes supported providers", () => {
  assert.equal(isProvider("gpt"), true);
  assert.equal(isProvider("grok"), true);
  assert.equal(isProvider("other"), false);
});

test("validates message count, content, temperature, and timeout", () => {
  const limits = { maxMessages: 5, maxMessageChars: 20 };
  assert.throws(() => validateChatInput({ provider: "gpt", model: "m", messages: [] }, limits));
  assert.throws(() => validateChatInput({ provider: "gpt", model: "m", messages: [{ role: "user", content: "x".repeat(21) }] }, limits));
  assert.throws(() => validateChatInput({ provider: "gpt", model: "m", messages: [{ role: "user", content: "ok" }], temperature: 3 }, limits));
  assert.throws(() => validateChatInput({ provider: "gpt", model: "m", messages: [{ role: "user", content: "ok" }], timeoutMs: 0 }, limits));
});
