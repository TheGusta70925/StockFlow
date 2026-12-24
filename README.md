# StockFlow

## 1. Sobre o projeto

O **StockFlow** é um gerenciador de estoque focado em **integridade transacional**, controle de **retiradas concorrentes** e **controle de acesso hierárquico (RBAC)**. Ele evita saldos negativos e duplicidade de operações usando transações PostgreSQL com locks pessimistas ordenados e chaves de idempotência.

> Para detalhes de arquitetura, regras de acesso, endpoints da API, concorrência, variáveis de ambiente e deploy, consulte [DOCUMENTATION.md](./DOCUMENTATION.md).

## 2. Funcionalidades

- **Dashboard:** KPIs em tempo real, gráfico *Entradas vs. Saídas* (`7d` / `30d` em 4 semanas), alertas críticos (Top 5) e movimentações recentes (Top 10).
- **Estoque:** cadastro de produtos, categorias, consulta de saldos (físico, reservado e disponível) e reposição rápida por depósito.
- **Retiradas:** solicitação, reserva, conclusão, cancelamento e fluxo de aprovação seletiva (operadores aguardam aprovação; gestores/admins aprovam concluindo a baixa diretamente).
- **Equipe e Depósitos:** hierarquia `Administrador → Gestor → Operador` (além de `Visualizador`), gerenciamento de depósitos e vínculo de gestores.
- **Histórico e Auditoria:** ledger imutável de movimentações (`IN`, `OUT`, `ADJUSTMENT`, `TRANSFER`) e logs de auditoria.
- **Autenticação e UX:** login com JWT + refresh token rotativo em cookie `HttpOnly`, filtro global por depósito, atualização manual no header e tema claro/escuro.

## 3. Tecnologias utilizadas

| Camada | Tecnologias |
| --- | --- |
| **Backend** | Node.js, JavaScript (ESM), Fastify 5, Zod, Argon2id, JWT, Pino, `@fastify/helmet`, `@fastify/cors`, `@fastify/rate-limit`, `@fastify/cookie` |
| **Frontend** | React 19, JavaScript (ESM/JSX), Vite 6, Tailwind CSS 4, React Router 7, TanStack Query, Lucide Icons |
| **Banco e Infra** | PostgreSQL 16, `node-pg-migrate`, Docker / Docker Compose, Nginx |
| **Testes** | Vitest (unitários, integração e concorrência C1–C6), Playwright (E2E) |

## 4. Como executar

### Desenvolvimento local

```bash
# 1. Configure as variáveis de ambiente na raiz
cp .env.example .env

# 2. Instale as dependências de backend e frontend
npm run install:all

# 3. Suba o PostgreSQL 16 (localhost:5433)
npm run db:up

# 4. Aplique migrations e seed inicial
npm --prefix backend run migrate:up
npm --prefix backend run seed

# 5. Inicie backend (:3333) e frontend (:5173) juntos
npm run dev
```

### Com Docker

```bash
cp .env.docker.example .env.docker
npm run docker:up     # frontend em http://localhost:8080 | API em http://localhost:3333
npm run docker:down   # encerra os containers
```

## 5. Estrutura do projeto

```text
StockFlow/
├── backend/              # API REST Fastify, migrations, seeds, Dockerfile e testes Vitest
├── frontend/             # SPA React + Vite + Tailwind, Nginx, Dockerfile e testes E2E Playwright
├── scripts/              # Script de inicialização conjunta para desenvolvimento local
├── docker-compose.yml    # Stack completa (postgres + backend + frontend) via .env.docker
├── .env.example          # Modelo de variáveis de ambiente para dev local
├── .env.docker.example   # Modelo de variáveis de ambiente para Docker
├── DOCUMENTATION.md      # Documentação técnica detalhada
└── LICENSE               # Licença GNU AGPL-3.0
```

## Licença

Distribuído sob a licença **GNU Affero General Public License v3.0 (AGPL-3.0)**. Veja o arquivo [LICENSE](./LICENSE) para mais detalhes.
