# VocabStudio BFF API (`vocab-bff-api`)

Backend-for-Frontend (BFF) em **Node.js + TypeScript + Fastify** desenvolvido para a plataforma de estudo de vocabulário em inglês (**FIAP 11AOJR**). Atua como camada intermediária segura entre o front-end e provedores de LLM (**OpenAI `gpt-4o-mini`** ou **Google Gemini**), protegendo chaves de API, mitigando prompt injection e garantindo disponibilidade contínua por meio de cache, deduplicação e dataset curado de fallback.

---

## Produção

- **API:** https://vocab-bff-api.onrender.com/ask
- **Health check:** https://vocab-bff-api.onrender.com/health
- **Front-end:** https://vocab-web-app-liard.vercel.app ([repositório](https://github.com/edsonjunior1/vocab-web-app))

---

## Sumário

- [Contrato da API](#contrato-da-api)
- [Arquitetura de Proteção de Custos e Resiliência](#arquitetura-de-proteção-de-custos-e-resiliência)
- [Stack Tecnológica](#stack-tecnológica)
- [Executando Localmente](#executando-localmente)
- [Executando os Testes](#executando-os-testes)
- [Deploy em Produção (Render / Railway)](#deploy-em-produção-render--railway)

---

## Contrato da API

### `GET /ask`

Retorna um array JSON com palavras em inglês, descrição em português e frase de exemplo de uso.

#### Query Parameters (todos opcionais)

| Parâmetro | Valores aceitos | Padrão | Descrição |
| :--- | :--- | :--- | :--- |
| `level` | `A2`, `B1`, `B2`, `C1` | `B2` | Nível de proficiência CEFR |
| `topic` | `general`, `technology`, `business`, `travel`, `daily` | `general` | Tema do vocabulário |
| `count` | Inteiro de `3` a `6` | `5` | Quantidade de palavras retornadas |
| `refresh` | `true`, `false` | `false` | Solicita novo lote fora do cache (sujeito a cooldown, rate limit e orçamento) |

> **Nota de segurança:** Nenhum texto livre é aceito nos parâmetros de entrada. Parâmetros desconhecidos são descartados pelo Zod antes de qualquer chamada externa.

#### Resposta `200 OK`

```json
[
  {
    "word": "Resilient",
    "description": "Resiliente; capaz de se recuperar rapidamente de dificuldades ou se adaptar bem a mudanças.",
    "useCase": "The local community proved resilient after the severe winter storm."
  }
]
```

#### Header de Rastreabilidade

Todas as respostas `200 OK` incluem o header `X-Data-Source` indicando a origem dos dados:

- `llm`: gerado em tempo real pelo provedor de LLM configurado.
- `cache`: servido diretamente do cache em memória dentro do TTL.
- `fallback-error`: servido do dataset curado (chave ausente, erro do provedor, timeout, JSON inválido ou chamadas pausadas após uma falha).
- `fallback-budget`: servido do dataset curado após atingir o teto diário global de chamadas à LLM.
- `fallback-rate-limit`: servido do dataset curado quando protegido por limite de frequência/cooldown.

#### Respostas de Erro

- `400 Bad Request`: parâmetros inválidos (`{ error, details }`).
- `429 Too Many Requests` (quando `RATE_LIMIT_STRATEGY=reject`): excesso de requisições por IP (`{ error, retryAfterSeconds }`).

---

### `GET /health`

Endpoint de monitoramento e health check (isento de rate limit):

```json
{
  "status": "ok",
  "llmBudgetRemaining": 40,
  "timestamp": "2026-12-05T18:00:00.000Z"
}
```

---

## Arquitetura de Proteção de Custos e Resiliência

1. **Contrato fechado via Zod:** apenas enums controlados (`topic`, `level`, `count`, `refresh`) são aceitos; elimina ataques de *prompt injection*.
2. **CORS restrito:** somente as origens listadas em `ALLOWED_ORIGINS` têm acesso autorizado no navegador, com exposição controlada de `X-Data-Source`.
3. **Cache em memória com TTL + Single-Flight:** requisições repetidas para `${topic}:${level}:${count}` reutilizam o cache (padrão 15 min), e chamadas simultâneas compartilham a mesma `Promise` em voo para disparar apenas 1 chamada real à LLM.
4. **Rate Limit por IP + Cooldown de Refresh:** limita chamadas por IP em `/ask` (padrão 10 req/min) e aplica cooldown mínimo entre refreshes forçados (`5000ms`).
5. **Budget Guard (Circuit Breaker diário) + Timeout:** teto global configurável (`DAILY_LLM_LIMIT=40`, reset às 00:00 UTC), `max_tokens` enxuto (`600`), `AbortController` de `8000ms` e fallback automático para um dataset curado com mais de 60 palavras organizadas por tema e nível CEFR. Após uma falha da LLM, novas chamadas são pausadas (`LLM_FAILURE_COOLDOWN_MS`, padrão 60s, dobrando até 30 min) para que uma indisponibilidade não consuma o teto diário; passada a pausa, uma única chamada testa o provedor. Resposta inválida pausa apenas aquela combinação de filtros, e em 3 combinações diferentes sem sucesso pausa todas.

---

## Stack Tecnológica

- **Runtime:** Node.js 20+ (ESM + TypeScript strict mode)
- **Framework HTTP:** Fastify 5 + `@fastify/cors` + `@fastify/rate-limit`
- **Validação:** Zod
- **Provedores de LLM:** OpenAI (`openai` SDK com `json_schema` estrito) e Google Gemini (`generativelanguage` API via `fetch` nativo)
- **Testes:** Vitest

---

## Executando Localmente

1. Instale as dependências:

```bash
npm install
```

2. Crie o arquivo `.env` a partir do modelo:

```bash
cp .env.example .env
```

3. Edite o `.env` conforme sua preferência:
   - **Modo Fallback (sem gastar créditos):** deixe `LLM_API_KEY=` vazio. A API funcionará normalmente servindo o dataset curado com header `X-Data-Source: fallback-error`.
   - **Com OpenAI:** defina `LLM_PROVIDER=openai`, `LLM_MODEL=gpt-4o-mini` e preencha `LLM_API_KEY`.
   - **Com Gemini:** defina `LLM_PROVIDER=gemini`, `LLM_MODEL=gemini-3.5-flash-lite`, `LLM_MAX_TOKENS=2000` e preencha `LLM_API_KEY`.

4. Inicie em modo de desenvolvimento:

```bash
npm run dev
```

5. Teste no navegador ou via `curl`:

```bash
curl -i http://localhost:3333/health
curl -i "http://localhost:3333/ask?topic=technology&level=B2&count=5"
```

---

## Executando os Testes

```bash
npm run typecheck
npm test
npm run build
```

---

## Deploy em Produção (Render / Railway)

### Opção 1: Render (Web Service)

1. Suba esta pasta (`vocab-bff-api`) para um repositório público próprio no GitHub.
2. No painel do Render, clique em **New + > Web Service** e conecte o repositório.
3. Configure os comandos:
   - **Build Command:** `npm install --include=dev && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/health`
4. Adicione as variáveis de ambiente (`NODE_VERSION=24`, `ALLOWED_ORIGINS`, `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_MAX_TOKENS`, `DAILY_LLM_LIMIT`, `TRUST_PROXY=3`). `TRUST_PROXY` é o número de proxies na frente da API: no Render, o valor que funcionou neste projeto foi `3` (com `1` e `2` o limite por IP não se mantinha estável). Para validar, faça 11 requisições seguidas a `/ask`: o header `X-RateLimit-Remaining` deve descer até `0` e a 11ª deve receber `429`, mesmo com `X-Forwarded-For` forjado.
5. Após publicar o front-end, atualize `ALLOWED_ORIGINS` com a URL exata da Vercel/Netlify (sem barra final) e reinicie o serviço.

### Opção 2: Railway

1. Crie um novo projeto no Railway conectado ao repositório `vocab-bff-api`.
2. Defina **Build Command** `npm run build` e **Start Command** `npm start`.
3. Configure as mesmas variáveis de ambiente do `.env.example` (Railway injeta `PORT` automaticamente).
4. Verifique `/health` e `/ask` antes de apontar `VITE_API_URL` no front-end.
