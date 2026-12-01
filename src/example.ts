import "dotenv/config";
import { chat } from "./ai-connector.js";
import type { ChatMessage, Provider } from "./types.js";

const provider = (process.env.AI_PROVIDER ?? "grok") as Provider;
const model = process.env.AI_MODEL;

if (provider !== "grok" && provider !== "gpt") {
  throw new Error('AI_PROVIDER must be either "grok" or "gpt".');
}
if (!model) {
  throw new Error("Set AI_MODEL to a model available to your account.");
}

const messages: ChatMessage[] = [
  { role: "system", content: "Réponds clairement et en français." },
  { role: "user", content: "Explique brièvement ce que fait ce connecteur." },
];

const answer = await chat({ provider, model, messages });
console.log(`${provider} (${model}):\n${answer}`);
