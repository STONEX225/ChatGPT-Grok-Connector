# ChatGPT-Grok-Connector

Connecteur TypeScript côté serveur pour envoyer une conversation à OpenAI GPT ou xAI Grok avec une interface unifiée. Chaque requête cible un seul fournisseur. Les clés API ne doivent jamais être exposées dans le navigateur.

## Fonctionnalités

- API unifiée pour GPT et Grok, sélection du fournisseur et modèle.
- Historique `system` / `user` / `assistant` transmis au fournisseur.
- Réponses typées, liste des modèles, test de disponibilité et streaming SSE.
- Validation des entrées, délai d'attente configurable, annulation avec `AbortSignal`.
- Erreurs structurées (quota, HTTP, configuration, réseau, délai, annulation).
- Limiteur en mémoire par processus et journalisation optionnelle sans contenu ni clé.
- Tests automatisés sans appels réseau ni crédits API.

## Architecture

- `src/core/`: validation, erreurs et moteur du connecteur.
- `src/types.ts`: types publics.
- `src/index.ts`: exports de l'API.
- `tests/`: tests avec le test runner Node natif et mocks `fetch`.
- `docs/`: intégration Base44 et référence d'API.

## Prérequis et installation

Node.js 20 ou plus récent et npm.

```bash
npm install
cp .env.example .env
```

Modifiez `.env` avec les secrets du fournisseur utilisé et un identifiant de modèle accessible sur votre compte. Le fichier `.env` est ignoré par Git. Ne commitez jamais vos clés. Dans un hébergement, configurez-les dans le gestionnaire de secrets du serveur.

## Utilisation

```typescript
import { chat } from "chatgpt-grok-connector";

const result = await chat({
  provider: "grok", // ou "gpt"
  model: "MODEL_ID",
  messages: [
    { role: "system", content: "Tu es un assistant utile." },
    { role: "user", content: "Bonjour !" },
  ],
  timeoutMs: 30_000,
});
console.log(result.content);
```

L'historique est fourni explicitement à chaque appel : conservez les messages précédents côté application et renvoyez-les selon vos règles de confidentialité et de taille.

### GPT

Configurez `OPENAI_API_KEY`, puis utilisez `provider: "gpt"` et un identifiant de modèle disponible sur votre compte.

### Grok

Configurez `XAI_API_KEY`, puis utilisez `provider: "grok"` et un identifiant de modèle disponible sur votre compte.

`AIConnector` accepte des fournisseurs personnalisés, options de modèle, délai, logger, fetch injectable et limitation locale :

```typescript
import { AIConnector } from "./src/index.js";
const connector = new AIConnector({
  timeoutMs: 45_000,
  rateLimit: { maxRequests: 30, windowMs: 60_000 },
  providers: { gpt: { models: ["MODEL_ID"] } },
});
const answer = await connector.chat({ provider: "gpt", model: "MODEL_ID", messages });
```

Pour découvrir les modèles, appelez `listModels("gpt")` ou `listModels("grok")`. `checkAvailability` vérifie la disponibilité via l'API modèles. `chatStream(options)` renvoie un `AsyncGenerator<string>`.

## Variables d'environnement

Voir [`.env.example`](.env.example). La bibliothèque lit les secrets dans `process.env` côté serveur. Les paramètres `AI_PROVIDER` et `AI_MODEL` ne sont utilisés que par l'exemple.

## Base44

Consultez [docs/BASE44.md](docs/BASE44.md) pour un exemple de fonction backend et les étapes de configuration des secrets. Le client appelle uniquement cette fonction backend ; il ne connaît jamais les clés des fournisseurs.

## Vérifications, tests et compilation

```bash
npm run check
npm test
npm run build
```

Les tests utilisent des mocks et n'appellent pas les fournisseurs. Le build TypeScript ne vérifie pas les secrets ni la connectivité réelle. Les tests de production avec clés réelles sont à effectuer séparément, de façon contrôlée.

## Déploiement

Déployez le connecteur dans un environnement Node.js côté serveur. Définissez les clés dans le coffre de secrets de la plateforme, installez les dépendances, puis construisez avec `npm run build`. Ajoutez une couche d'authentification applicative avant d'exposer une route à des utilisateurs. Le limiteur intégré est local au processus : pour plusieurs instances, utilisez un limiteur distribué (par exemple Redis) et une authentification robuste.

## Sécurité et limites

- L'authentification entrante dépend de l'application qui expose l'API : cette bibliothèque n'est pas un serveur HTTP et ne peut pas authentifier les utilisateurs finaux.
- Le limiteur mémoire est une protection de base, réinitialisée au redémarrage et non partagée entre instances. Configurez aussi les plafonds de dépenses côté fournisseur.
- Le logger optionnel ne reçoit que des événements, fournisseur et statut HTTP ; ne lui transmettez pas les secrets.
- Les fournisseurs peuvent avoir des limites, formats et disponibilités de modèles différents.

## Dépannage

- `CONFIGURATION`: vérifiez la variable secrète côté serveur.
- `QUOTA_EXCEEDED`: contrôlez le quota, la facturation et les limites fournisseur.
- `INVALID_INPUT`: vérifiez le modèle, les rôles et les tailles de messages.
- `TIMEOUT`: augmentez `timeoutMs` prudemment ou réduisez la requête.
- `PROVIDER_ERROR`: vérifiez statut et disponibilité du fournisseur sans publier de clé ni de contenu sensible.
