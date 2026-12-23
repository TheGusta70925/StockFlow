import { Route, Routes } from 'react-router-dom';
import AppShell from './AppShell.jsx';

function PagePlaceholder({ title, description }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-surface p-6 text-center text-on-surface">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 max-w-md text-sm text-on-surface-variant">{description}</p>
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
      <Route path="/" element={<AppShell />} />
      <Route path="/stock" element={<AppShell />} />
      <Route path="/withdrawals" element={<AppShell />} />
      <Route path="/history" element={<AppShell />} />
      <Route path="/settings" element={<AppShell />} />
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
