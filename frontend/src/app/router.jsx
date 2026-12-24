import { Loader2 } from 'lucide-react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { LoginPage } from '../features/auth/LoginPage.jsx';
import AppShell from './AppShell.jsx';

function PagePlaceholder({ title, description }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-surface p-6 text-center text-on-surface">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 max-w-md text-sm text-on-surface-variant">{description}</p>
    </main>
  );
}

function ProtectedRoute({ children, allowedRoles = null }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-surface text-on-surface">
        <Loader2 className="w-6 h-6 animate-spin text-brand-terracotta" />
        <p className="text-sm text-on-surface-variant">Verificando sessão...</p>
      </main>
    );
  }

  if (!isAuthenticated) {
    const target = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(target)}`} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user?.role)) {
    return <Navigate to="/403" replace />;
  }

  return children;
}

export function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      />
      <Route
        path="/stock"
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      />
      <Route
        path="/withdrawals"
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      />
      <Route
        path="/team"
        element={
          <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER']}>
            <AppShell />
          </ProtectedRoute>
        }
      />
      <Route
        path="/history"
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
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
