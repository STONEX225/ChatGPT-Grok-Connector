# API publique

Tous les appels doivent être exécutés côté serveur. Le client fournit l'historique complet à chaque appel.

## Fonctions

- `chat(options): Promise<ChatResult>` : demande non-streaming.
- `chatStream(options): AsyncGenerator<string>` : morceaux textuels d'une réponse SSE.
- `listModels(provider, signal?)`: récupère les modèles via l'API fournisseur.
- `checkAvailability(provider, signal?)`: booléen basé sur la disponibilité de l'endpoint de modèles.
- `configureProvider(provider, config)`: personnalise l'URL, variable de secret et liste de modèles de l'instance par défaut.
- `new AIConnector(config)`: instance isolée et configurable.
- `getErrorDetails(error)`: convertit les erreurs en métadonnées structurées.
- `isProvider(value)`, `validateChatInput(...)`: validation réutilisable.

`ChatResult` contient `provider`, `model`, `content`, `finishReason` et éventuellement les compteurs d'utilisation. `ChatOptions` accepte `provider`, `model`, `messages`, `temperature` (0-2), `maxTokens`, `timeoutMs` (1-600000) et `signal`.

Codes d'erreur: `INVALID_INPUT`, `INVALID_PROVIDER`, `CONFIGURATION`, `RATE_LIMITED`, `TIMEOUT`, `ABORTED`, `PROVIDER_ERROR`, `QUOTA_EXCEEDED`, `INVALID_RESPONSE`.

La limitation intégrée est par processus et par fournisseur, 60 requêtes/minute par défaut. Ce n'est pas un quota par utilisateur. Configurez un mécanisme distribué si nécessaire.

Exemple d'annulation:

```typescript
const controller = new AbortController();
const pending = chat({ provider: "gpt", model: "MODEL_ID", messages, signal: controller.signal });
controller.abort();
await pending;
```
