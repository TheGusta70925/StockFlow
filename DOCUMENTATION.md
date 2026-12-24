# StockFlow — Documentação Técnica

Documentação detalhada da arquitetura, regras de negócio operacionais, API, testes e deploy do **StockFlow**.

---

## 1. Arquitetura e Fluxo

O repositório é composto por dois projetos JavaScript independentes que se comunicam via API REST (`/api/v1`):

- **`frontend/` (SPA):** React 19 + Vite + Tailwind CSS + React Router. Mantém o `accessToken` apenas em memória e utiliza fila única (*single-flight*) para renovação automática de sessão via `/api/v1/auth/refresh` (`credentials: 'include'`).
- **`backend/` (API REST):** Node.js (ESM) + Fastify 5 + PostgreSQL 16 (`pg`). Estruturado como monólito modular em `src/modules/`, com validação via Zod, logs Pino com redaction de dados sensíveis e tratamento padronizado de erros (`{ code, message, details, requestId }`).
- **Banco de dados:** PostgreSQL 16 com migrations numeradas (`backend/migrations/`) gerenciadas pelo `node-pg-migrate` e seed idempotente (`backend/src/db/seed.js`) que cria o depósito `MAIN` (*Depósito Principal*), a categoria `Geral` e o usuário `ADMIN` inicial.
- **Execução com Docker:** o Nginx do container `frontend` serve o build estático da SPA (com fallback para `/index.html`) e faz proxy reverso de `/api/` para `http://backend:3333`.

---

## 2. Perfis de Acesso e Hierarquia (RBAC)

A hierarquia de gestão segue o fluxo **`ADMIN` → `MANAGER` → `OPERATOR`** (além do perfil somente leitura **`VIEWER`**):

| Perfil | Escopo de Depósitos | Gestão de Pessoal (`/team`) | Estoque e Retiradas |
| --- | --- | --- | --- |
| **`ADMIN`** | Todos os depósitos | Cria/gerencia `MANAGER`, cria/apaga depósitos e vincula gestores | Cria produtos/categorias, movimenta estoque, cria/conclui/cancela retiradas e aprova/rejeita pedidos |
| **`MANAGER`** | Apenas depósitos vinculados | Cria/gerencia apenas seus próprios `OPERATOR` | Cria produtos/categorias, movimenta estoque, cria/conclui/cancela retiradas e aprova/rejeita pedidos do seu escopo |
| **`OPERATOR`** | Depósitos vinculados ao seu gestor | Sem acesso (`/403`) | Cria movimentações e solicitações de retirada (que entram em `PENDING_APPROVAL`); consulta retiradas e estoque |
| **`VIEWER`** | Conforme vínculo | Sem acesso (`/403`) | Apenas leitura (Dashboard, Estoque, Histórico operacional) |

### Fluxo de Retiradas (Aprovação Seletiva)

- **`OPERATOR`** cria pedido em **`PENDING_APPROVAL`**. Ao ser aprovado por **`ADMIN`** ou **`MANAGER`** (`POST /api/v1/withdrawals/:id/approve`), o sistema valida saldo disponível, debita `on_hand_qty`, registra o movimento `OUT` em `stock_movements` e conclui o pedido diretamente como **`COMPLETED`** (sem exigir etapa redundante de conclusão).
- **`ADMIN`** e **`MANAGER`** criam pedidos diretamente em **`RESERVED`** (reservando `reserved_qty` imediatamente), podendo concluí-los (`COMPLETED`) ou cancelá-los (`CANCELLED`).
- Pedidos em `PENDING_APPROVAL` podem ser rejeitados (`REJECTED`) ou cancelados (`CANCELLED`) mediante motivo (mín. 5 caracteres).

---

## 3. Concorrência, Transações e Integridade

Todas as mutações críticas de estoque rodam dentro de `withTransaction` (`backend/src/db/transaction.js`):

- **Timeouts defensivos:** `lock_timeout = 3000ms` e `statement_timeout = 10000ms`.
- **Retry automático de deadlock:** tentativas automáticas em caso de erro PostgreSQL `40P01` (até 2x).
- **Locks pessimistas ordenados:** `lockInventoryBalances` (`backend/src/db/locks.js`) ordena deterministicamente os pares `(product_id, warehouse_id)` antes de executar `SELECT ... FOR UPDATE`, eliminando deadlocks em pedidos multi-item e transferências bidirecionais.
- **Idempotência:** endpoints críticos (`POST /movements`, `POST /transfers`, `POST /withdrawals`, `/approve`, `/reject`, `/complete`, `/cancel`) exigem o header `Idempotency-Key` (UUID v4) com hash SHA-256 do payload (`idempotency_keys`). Reenvios idênticos retornam replay da resposta original; payloads divergentes com a mesma chave são rejeitados.
- **Invariantes de saldo garantidas:**
  - `on_hand_qty >= 0`
  - `reserved_qty >= 0`
  - `reserved_qty <= on_hand_qty`
  - `available_qty = on_hand_qty - reserved_qty`

---

## 4. Variáveis de Ambiente

Os arquivos `.env` e `.env.example` ficam centralizados na **raiz do projeto** e são compartilhados entre backend (`backend/src/config/env.js`), migrations (`--envPath ../.env`), frontend (`envDir: '..'` no `vite.config.js`) e testes E2E. Para Docker, utilize `.env.docker` (a partir de `.env.docker.example`).

| Variável | Uso | Padrão (Local) | Padrão (Docker) |
| --- | --- | --- | --- |
| `POSTGRES_USER` | Usuário do Postgres no Compose | `stockflow` | `stockflow` |
| `POSTGRES_PASSWORD` | Senha do Postgres no Compose | `stockflow` | `stockflow` |
| `POSTGRES_DB` | Banco inicial do Postgres no Compose | `stockflow_dev` | `stockflow_dev` |
| `NODE_ENV` | Ambiente (`development`, `test`, `production`) | `development` | `production` |
| `PORT` | Porta HTTP da API | `3333` | `3333` |
| `HOST` | Interface de bind da API | `0.0.0.0` | `0.0.0.0` |
| `DATABASE_URL` | String de conexão PostgreSQL principal | `postgresql://stockflow:stockflow@localhost:5433/stockflow_dev` | `postgresql://stockflow:stockflow@postgres:5432/stockflow_dev` |
| `TEST_DATABASE_URL` | Banco isolado para testes de integração/concorrência | `postgresql://stockflow:stockflow@localhost:5433/stockflow_test` | — |
| `WEB_ORIGIN` | Origem permitida no CORS | `http://localhost:5173` | `http://localhost:8080` |
| `JWT_ACCESS_SECRET` | Segredo JWT (mín. 32 caracteres) | *(definir no `.env`)* | *(definir no `.env.docker`)* |
| `JWT_ACCESS_EXPIRES_IN` | Expiração do access token | `15m` | `15m` |
| `REFRESH_TOKEN_TTL_DAYS` | Duração do refresh token (`HttpOnly`) | `7` | `7` |
| `SEED_ADMIN_EMAIL` | E-mail do `ADMIN` criado pelo seed | `admin@stockflow.local` | `admin@stockflow.local` |
| `SEED_ADMIN_PASSWORD` | Senha do `ADMIN` criado pelo seed (mín. 8 chars) | *(definir no `.env`)* | *(definir no `.env.docker`)* |
| `VITE_API_URL` | Base URL da API consumida pelo frontend | `http://localhost:3333/api/v1` | `/api/v1` |

> **Atenção:** `.env` e `.env.docker` estão no `.gitignore`. Nunca versione credenciais reais.

---

## 5. Referência de Endpoints da API (`/api/v1`)

| Módulo | Método | Rota | Descrição |
| --- | --- | --- | --- |
| **Health** | `GET` | `/health` | Verifica status da API e conexão com PostgreSQL |
| **Auth** | `POST` | `/auth/login` | Autentica usuário, retorna `accessToken` e define cookie `sf_refresh_token` |
| | `POST` | `/auth/refresh` | Rotaciona refresh token e emite novo `accessToken` |
| | `POST` | `/auth/logout` | Revoga refresh token e limpa cookie |
| | `GET` | `/auth/me` | Retorna dados do usuário autenticado |
| **Usuários** | `GET` | `/users` | Lista usuários no escopo do ator (`ADMIN`/`MANAGER`) |
| | `POST` | `/users` | Cria `MANAGER` (`ADMIN`) ou `OPERATOR` (`MANAGER`) |
| | `PATCH` | `/users/:id` | Atualiza dados do usuário |
| | `PATCH` | `/users/:id/status` | Ativa/inativa usuário |
| **Depósitos** | `GET` | `/warehouses` | Lista depósitos acessíveis ao usuário |
| | `POST` | `/warehouses` | Cria depósito (`ADMIN`) |
| | `PATCH` | `/warehouses/:id` | Atualiza depósito (`ADMIN`) |
| | `PATCH` | `/warehouses/:id/status` | Altera status do depósito (`ADMIN`) |
| | `PUT` | `/warehouses/:id/managers` | Define gestores vinculados ao depósito (`ADMIN`) |
| | `DELETE` | `/warehouses/:id` | Remove depósito (`ADMIN`) |
| **Categorias** | `GET` | `/categories` | Lista categorias |
| | `POST` | `/categories` | Cria categoria |
| | `PATCH` | `/categories/:id` | Atualiza categoria |
| | `DELETE` | `/categories/:id` | Remove categoria |
| **Produtos** | `GET` | `/products` | Lista produtos |
| | `GET` | `/products/:id` | Detalhes do produto e saldos |
| | `POST` | `/products` | Cria produto já vinculado a um depósito inicial |
| | `PATCH` | `/products/:id` | Atualiza produto |
| | `PATCH` | `/products/:id/status` | Ativa/inativa produto |
| **Estoque / Dashboard** | `GET` | `/inventory/balances` | Saldos por produto × depósito (`onHand`, `reserved`, `available`, `stockStatus`) |
| | `GET` | `/dashboard/summary` | KPIs, série *Entradas vs. Saídas* (`7d` / `30d`), Top 5 alertas e Top 10 movimentações |
| **Movimentações** | `GET` | `/movements` | Histórico paginado do ledger imutável |
| | `POST` | `/movements` | Registra entrada ou ajuste (`Idempotency-Key`) |
| | `POST` | `/transfers` | Transferência atômica entre depósitos (`Idempotency-Key`) |
| **Retiradas** | `GET` | `/withdrawals` | Lista solicitações de retirada |
| | `GET` | `/withdrawals/:id` | Detalhes da solicitação |
| | `POST` | `/withdrawals` | Cria solicitação (`PENDING_APPROVAL` ou `RESERVED`) |
| | `POST` | `/withdrawals/:id/approve` | Aprova e conclui diretamente a retirada (`COMPLETED`, `ADMIN`/`MANAGER`) |
| | `POST` | `/withdrawals/:id/reject` | Rejeita solicitação `PENDING_APPROVAL` (`ADMIN`/`MANAGER`) |
| | `POST` | `/withdrawals/:id/complete` | Conclui retirada `RESERVED` |
| | `POST` | `/withdrawals/:id/cancel` | Cancela solicitação (`PENDING_APPROVAL` ou `RESERVED`) |
| **Auditoria** | `GET` | `/audit-logs` | Lista logs de auditoria (`ADMIN` global; `MANAGER`/`VIEWER` operacional; `OPERATOR` `403`) |

---

## 6. Estratégia e Execução de Testes

### Backend (Vitest)

```bash
npm --prefix backend run test:unit         # Helpers, locks, auth plugin (sem banco)
npm --prefix backend run test:integration  # Auth, RBAC e hierarquia (usa TEST_DATABASE_URL)
npm --prefix backend run test:concurrency  # Suíte C1–C6 com Promise.all contra PostgreSQL real
npm --prefix backend test                  # Executa todas as suítes
npm --prefix backend run lint
```

A suíte de concorrência (`backend/tests/concurrency/stock.concurrency.test.js`) valida:
- **C1:** 20 retiradas simultâneas sobre saldo `5` → exatamente `5` aprovadas e `15` rejeitadas (`409 INSUFFICIENT_STOCK`).
- **C2:** pedidos multi-item cruzados `[A, B]` vs `[B, A]` → zero deadlocks (`40P01`).
- **C3:** 5 chamadas paralelas a `/complete` no mesmo pedido → exatamente `1` vence.
- **C4:** corrida `/cancel` vs `/complete` → exatamente `1` vence.
- **C5:** 5 envios paralelos com a mesma `Idempotency-Key` → apenas `1` pedido criado.
- **C6:** transferências bidirecionais `A → B` e `B → A` → soma global preservada sem deadlocks.

### Frontend (Playwright E2E, Lint e Build)

```bash
npm --prefix frontend run test:e2e   # Login, cadastro, retirada, conclusão, 409 e mobile 390x844
npm --prefix frontend run lint
npm --prefix frontend run build
```

---

## 7. Docker e Produção (HTTPS)

### Stack Docker (`docker-compose.yml`)

- **`postgres` (`postgres:16-alpine`):** volume `stockflow_docker_pgdata`, inicialização via `backend/docker/init-dbs.sql`, sem expor porta no host (evita conflitos com bancos locais na `5432`/`5433`).
- **`backend` (`backend/Dockerfile`):** executa `npx node-pg-migrate up -m migrations && node src/db/seed.js && node src/server.js` na porta `3333`.
- **`frontend` (`frontend/Dockerfile` + `frontend/nginx.conf`):** build estático servido em Nginx na porta `8080:80`, com fallback SPA e proxy `/api/` → `http://backend:3333` preservando `X-Forwarded-Proto`.

### Segurança e HTTPS em Produção

Quando `NODE_ENV=production`:

- **Backend (`backend/src/app.js`):**
  - `trustProxy: true` para respeitar `X-Forwarded-Proto` atrás de proxy reverso/load balancer.
  - `@fastify/helmet` com HSTS (`maxAge: 31536000, includeSubDomains: true`).
  - `@fastify/rate-limit` estrito (`120 req/min`; fora de produção usa `1000 req/min`).
  - Cookies de refresh token com `HttpOnly`, `Secure` e `SameSite=Lax`.
  - Redirecionamento `301` automático de `http://` para `https://` em domínios não locais (exceto `/api/v1/health`).
- **Frontend (`frontend/src/lib/api.js`):** em build de produção, usa `/api/v1` como fallback e converte automaticamente URLs externas `http://` para `https://`.
- **TLS em produção:** o container `frontend` escuta em HTTP (`:80`). Em nuvem gerenciada (Render, Railway, Fly.io, Cloudflare, AWS ALB) o HTTPS é terminado na borda; em VPS própria, utilize um terminador TLS como **Caddy** ou **Nginx Proxy Manager** na frente do serviço `frontend:80`.

---

## Licença

Este projeto é distribuído sob a licença **GNU Affero General Public License v3.0 (AGPL-3.0)**. Consulte o arquivo [LICENSE](./LICENSE).

