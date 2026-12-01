import "dotenv/config";
import { chat } from "./index.js";
import type { ChatMessage, Provider } from "./types.js";

const provider = process.env.AI_PROVIDER;
if (provider !== "grok" && provider !== "gpt") throw new Error('AI_PROVIDER must be "grok" or "gpt".');
const model = process.env.AI_MODEL;
if (!model) throw new Error("Set AI_MODEL to a model available to your account.");
const messages: ChatMessage[] = [
  { role: "system", content: "Réponds clairement et en français." },
  { role: "user", content: "Explique brièvement ce que fait ce connecteur." },
];
const result = await chat({ provider: provider as Provider, model, messages });
console.log(`${result.provider} (${result.model}):\n${result.content}`);
