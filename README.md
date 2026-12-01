# ChatGPT-Grok-Connector

A minimal TypeScript connector that sends a chat conversation to either xAI Grok or OpenAI GPT using their chat-completions APIs. It routes each request to one provider; it does not combine the models' answers.

## Requirements

- Node.js 20 or newer
- An API key from xAI, OpenAI, or both
- A model identifier available to your account

## Setup

```bash
npm install
cp .env.example .env
```

Edit `.env` and set the API key for the provider you intend to use, plus `AI_PROVIDER` (`grok` or `gpt`) and `AI_MODEL`. Keep `.env` private; it is ignored by Git. Never put API keys in browser code or commit them.

## Run the example

```bash
npm start
```

## Use from TypeScript

```typescript
import { chat } from "./src/ai-connector.js";
import type { ChatMessage } from "./src/types.js";

const messages: ChatMessage[] = [
  { role: "system", content: "Réponds en français." },
  { role: "user", content: "Bonjour !" },
];

const answer = await chat({
  provider: "grok", // or "gpt"
  model: "your-model-id", // choose a model available to your account
  messages,
});

console.log(answer);
```

The connector reads `XAI_API_KEY` for Grok and `OPENAI_API_KEY` for GPT from the server process environment. In your own application, load environment variables using your deployment platform or a package such as `dotenv`.

## Check

```bash
npm run check
npm run build
```
