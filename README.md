# StockFlow

Gerenciador de estoque com foco em integridade transacional, controle de reservas e prevenção de condições de corrida.

## Estrutura do Projeto

O repositório é dividido em dois projetos independentes que se comunicam via API REST (`/api/v1`):

- `backend/` — API REST em Node.js + JavaScript (ESM) + Fastify + PostgreSQL 16 (monólito modular + worker interno de expiração de reservas).
- `frontend/` — SPA em React 19 + JavaScript (ESM/JSX) + Vite + Tailwind CSS + TanStack Query.

## Como Executar

### 1. Banco de dados (PostgreSQL 16)

```bash
cd backend
docker compose up -d
```

O script `backend/docker/init-dbs.sql` cria os bancos `stockflow_dev` e `stockflow_test`.

### 2. Backend

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

Health check disponível em `http://localhost:3333/api/v1/health`.

### 3. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Aplicação disponível em `http://localhost:5173`.

