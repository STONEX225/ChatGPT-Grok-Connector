# Intégration Base44 (modèle backend)

Les clés doivent être définies comme secrets dans l'environnement des fonctions backend Base44, jamais dans le frontend. Les noms et les étapes exactes de publication peuvent varier selon la version de Base44 et le mode de déploiement. Ce dépôt fournit un exemple indépendant qui peut être adapté à la signature de fonction backend générée par votre projet.

## 1. Configurer les secrets

Dans les paramètres/secrets backend de votre application, ajoutez `XAI_API_KEY` et/ou `OPENAI_API_KEY`. Ne préfixez pas ces variables avec un nom destiné au frontend (par exemple `VITE_`).

## 2. Fonction backend

Exemple Deno/Fetch générique. Remplacez `authenticateRequest` par la vérification d'identité recommandée dans votre application Base44 et adaptez le point d'entrée/export à la structure de votre projet. N'autorisez pas les appels anonymes sans protection anti-abus.

```typescript
const providers = {
  grok: { url: "https://api.x.ai/v1/chat/completions", secret: "XAI_API_KEY" },
  gpt: { url: "https://api.openai.com/v1/chat/completions", secret: "OPENAI_API_KEY" },
} as const;

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });

  // TODO: verify the caller's Base44 identity/permissions here.
  const authorized = await authenticateRequest(request);
  if (!authorized) return Response.json({ error: "Unauthorized" }, { status: 401 });

  let input: unknown;
  try { input = await request.json(); } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!input || typeof input !== "object") return Response.json({ error: "Invalid request" }, { status: 400 });
  const { provider, model, messages } = input as Record<string, unknown>;
  if ((provider !== "grok" && provider !== "gpt") || typeof model !== "string" || !Array.isArray(messages) || messages.length < 1 || messages.length > 50) {
    return Response.json({ error: "Invalid request fields" }, { status: 400 });
  }

  const config = providers[provider];
  const apiKey = Deno.env.get(config.secret);
  if (!apiKey) return Response.json({ error: "Provider is not configured" }, { status: 503 });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45_000);
  try {
    const upstream = await fetch(config.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages }),
      signal: controller.signal,
    });
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      // Do not return upstream payloads that might contain sensitive diagnostics to the client.
      return Response.json({ error: upstream.status === 429 ? "Provider quota/rate limit reached" : "Provider request failed" }, { status: upstream.status === 429 ? 429 : 502 });
    }
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== "string") return Response.json({ error: "Invalid provider response" }, { status: 502 });
    return Response.json({ content, provider, model });
  } catch {
    return Response.json({ error: "Provider request failed or timed out" }, { status: 502 });
  } finally {
    clearTimeout(timeout);
  }
});
```

`authenticateRequest` est volontairement un point d'intégration : branchez ici le contrôle de session/permissions Base44 réel plutôt que d'inventer une validation de jeton. Complétez aussi la validation du contenu (rôles, longueur totale, modèles autorisés), CORS, limite par utilisateur et politique de conservation avant mise en production.

## 3. Appel depuis le frontend

Le navigateur appelle seulement la fonction backend de votre application et transmet les messages. Remplacez `/api/ai-chat` par le chemin fourni par votre projet Base44.

```typescript
const response = await fetch("/api/ai-chat", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ provider: "grok", model: "MODEL_ID", messages }),
});
if (!response.ok) throw new Error("La requête IA a échoué.");
const { content } = await response.json();
```

## 4. Déploiement et contrôle

1. Créez la fonction backend dans le projet Base44 et adaptez son export/route à son modèle de fonctions.
2. Ajoutez les secrets côté backend et gardez-les hors des fichiers frontend.
3. Implémentez et testez l'authentification, les quotas, les modèles autorisés et les limites d'entrée.
4. Déployez la fonction, puis appelez-la depuis le frontend avec une conversation courte.
5. Vérifiez les logs sans enregistrer clés, messages privés ou réponses sensibles.

L'exemple n'a pas été exécuté dans un projet Base44 et ne doit pas être publié tel quel avant d'avoir connecté l'authentification et les limites d'abus spécifiques à l'application.
