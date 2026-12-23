import { Route, Routes } from 'react-router-dom';

function PagePlaceholder({ title, description }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6 text-center">
      <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">{description}</p>
    </main>
  );
}

export function AppRouter() {
  return (
    <Routes>
      <Route
        path="/login"
        element={<PagePlaceholder title="Entrar" description="Tela de autenticação do StockFlow." />}
      />
      <Route
        path="/"
        element={
          <PagePlaceholder
            title="Dashboard"
            description="Resumo operacional de estoque, alertas e movimentações recentes."
          />
        }
      />
      <Route
        path="/stock"
        element={
          <PagePlaceholder
            title="Estoque"
            description="Catálogo de produtos, saldos por depósito, categorias e ações rápidas."
          />
        }
      />
      <Route
        path="/withdrawals"
        element={
          <PagePlaceholder
            title="Retiradas"
            description="Listagem, criação e detalhe de pedidos de retirada."
          />
        }
      />
      <Route
        path="/history"
        element={
          <PagePlaceholder
            title="Histórico"
            description="Movimentações (ledger) e auditoria do sistema."
          />
        }
      />
      <Route
        path="/settings"
        element={
          <PagePlaceholder
            title="Configurações"
            description="Gestão de depósitos e usuários."
          />
        }
      />
      <Route
        path="/403"
        element={
          <PagePlaceholder
            title="403 — Acesso Negado"
            description="Você não tem permissão para acessar esta página."
          />
        }
      />
      <Route
        path="*"
        element={
          <PagePlaceholder
            title="404 — Página Não Encontrada"
            description="A rota solicitada não existe."
          />
        }
      />
    </Routes>
  );
}

