import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Box,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  LayoutDashboard,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { NovaRetiradaModal } from '../components/NovaRetiradaModal';
import { QuickRestockModal } from '../components/QuickRestockModal';
import { useAuth } from '../features/auth/AuthContext';
import { DashboardView } from '../features/dashboard/DashboardView';
import { HistoricoView } from '../features/history/HistoricoView';
import { ConfiguracoesView } from '../features/settings/ConfiguracoesView';
import { EstoqueView } from '../features/stock/EstoqueView';
import { EquipeView } from '../features/team/EquipeView';
import { RetiradasView } from '../features/withdrawals/RetiradasView';
import { apiFetch } from '../lib/api';

const ROUTE_TO_PATH = {
  dashboard: '/',
  estoque: '/stock',
  retiradas: '/withdrawals',
  equipe: '/team',
  historico: '/history',
  configuracoes: '/settings',
};

const PATH_TO_ROUTE = {
  '/': 'dashboard',
  '/stock': 'estoque',
  '/withdrawals': 'retiradas',
  '/team': 'equipe',
  '/history': 'historico',
  '/settings': 'configuracoes',
};

const ROLE_LABELS = {
  ADMIN: 'Administrador',
  MANAGER: 'Gestor',
  OPERATOR: 'Operador',
  VIEWER: 'Consulta',
};

const PREFS_KEY = 'stockflow_prefs_v1';

const DEFAULT_PREFS = {
  theme: 'light',
  defaultWarehouse: 'Todos os Depósitos',
  lowStockAlerts: true,
  userName: '',
  avatarUrl: '',
};

function loadPrefs() {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_PREFS, ...(parsed?.settings ?? parsed) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export default function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user: authUser, logout } = useAuth();

  const [settings, setSettings] = useState(() => loadPrefs());
  const [warehouses, setWarehouses] = useState([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState(null); // null = Todos os Depósitos
  const [period, setPeriod] = useState('7d');
  const [estoqueInitialFilter, setEstoqueInitialFilter] = useState('todos');
  const [estoqueFilterNonce, setEstoqueFilterNonce] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [pendingBadgeCount, setPendingBadgeCount] = useState(0);

  const [isWarehouseOpen, setIsWarehouseOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isNovaRetiradaOpen, setIsNovaRetiradaOpen] = useState(false);
  const [retiradaDefaults, setRetiradaDefaults] = useState({ warehouseId: null, productId: null });
  const [restockProduct, setRestockProduct] = useState(null);
  const [avatarImgError, setAvatarImgError] = useState(false);
  const [toast, setToast] = useState(null);

  const warehouseMenuRef = useRef(null);
  const profileMenuRef = useRef(null);

  const activeRoute = PATH_TO_ROUTE[location.pathname] ?? 'dashboard';
  const setActiveRoute = useCallback(
    (route) => {
      navigate(ROUTE_TO_PATH[route] ?? '/');
    },
    [navigate],
  );

  const showToast = useCallback((message, tone = 'success') => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  const bumpRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Persist UI preferences only
  useEffect(() => {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  // Sync dark mode class
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  const loadWarehouses = useCallback(async () => {
    try {
      const res = await apiFetch('/warehouses');
      const list = Array.isArray(res?.items) ? res.items : [];
      setWarehouses(list);
      setSelectedWarehouseId((prev) => {
        if (prev && list.some((w) => w.id === prev)) return prev;
        return null; // Default: Todos os Depósitos (soma exata dos depósitos reais)
      });
    } catch {
      // Keep current list on transient error
    }
  }, []);

  const loadBadgeCount = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (selectedWarehouseId) params.set('warehouseId', selectedWarehouseId);
      const res = await apiFetch(`/withdrawals?${params.toString()}`);
      const count = (res.items ?? []).filter(
        (w) => w.status === 'PENDING_APPROVAL' || w.status === 'RESERVED',
      ).length;
      setPendingBadgeCount(count);
    } catch {
      setPendingBadgeCount(0);
    }
  }, [selectedWarehouseId]);

  useEffect(() => {
    void loadWarehouses();
  }, [loadWarehouses]);

  useEffect(() => {
    void loadBadgeCount();
  }, [loadBadgeCount, refreshKey]);

  // Close menus on Escape or outside click
  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setIsWarehouseOpen(false);
        setIsProfileOpen(false);
      }
    };
    const handleClick = (e) => {
      if (warehouseMenuRef.current && !warehouseMenuRef.current.contains(e.target)) {
        setIsWarehouseOpen(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setIsProfileOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handleClick);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handleClick);
    };
  }, []);

  const rawUserRole = authUser?.role ?? 'VIEWER';
  const currentUserRole = ROLE_LABELS[rawUserRole] ?? rawUserRole;
  const currentUserName = (settings.userName || '').trim() || authUser?.name || 'Usuário';
  const currentUserFirstName = currentUserName.split(/\s+/)[0] || currentUserName;
  const currentUserEmail = authUser?.email ?? '';
  const canManageTeam = rawUserRole === 'ADMIN' || rawUserRole === 'MANAGER';
  const canWriteStock = rawUserRole !== 'VIEWER';

  const avatarSrc = settings.avatarUrl || '';
  useEffect(() => {
    setAvatarImgError(false);
  }, [avatarSrc]);

  const userInitials =
    currentUserName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || 'SF';

  const selectedWarehouseName = useMemo(() => {
    if (!selectedWarehouseId) return 'Todos os Depósitos';
    return warehouses.find((w) => w.id === selectedWarehouseId)?.name ?? 'Todos os Depósitos';
  }, [selectedWarehouseId, warehouses]);

  const warehouseOptionNames = useMemo(
    () => [...warehouses.map((w) => w.name), 'Todos os Depósitos'],
    [warehouses],
  );

  const handleUpdateSettings = (next) => {
    setSettings(next);
    showToast('Configurações salvas.');
  };

  const handleOpenNovaRetirada = (warehouseId = null, productId = null) => {
    setRetiradaDefaults({
      warehouseId: warehouseId || selectedWarehouseId || warehouses[0]?.id || null,
      productId: productId || null,
    });
    setIsNovaRetiradaOpen(true);
  };

  const handleNavigateAlerts = () => {
    setEstoqueInitialFilter('alertas');
    setEstoqueFilterNonce((n) => n + 1);
    setActiveRoute('estoque');
  };

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'estoque', label: 'Estoque', icon: Box },
    {
      id: 'retiradas',
      label: 'Retiradas',
      icon: ClipboardList,
      badge: pendingBadgeCount,
    },
    ...(canManageTeam ? [{ id: 'equipe', label: 'Equipe', icon: Users }] : []),
    { id: 'historico', label: 'Histórico', icon: Clock },
    { id: 'configuracoes', label: 'Configurações', icon: Settings },
  ];

  return (
    <div className="h-screen overflow-hidden flex flex-col lg:flex-row bg-surface text-on-surface">
      {/* Persistent Left Sidebar */}
      <aside className="w-full lg:w-60 shrink-0 bg-surface-lowest border-b lg:border-b-0 lg:border-r border-outline-variant flex flex-col justify-between p-4 min-h-0 lg:h-full">
        <div className="flex flex-col gap-6">
          <button
            type="button"
            onClick={() => setActiveRoute('dashboard')}
            className="flex items-center gap-2.5 px-1 pt-0.5 text-left"
          >
            <BrandMark size="md" showWordmark={false} />
            <div className="flex flex-col min-w-0">
              <span className="font-headline text-[18px] leading-tight text-on-surface truncate">
                StockFlow
              </span>
              <span className="text-[12px] text-on-surface-variant truncate">
                Seu estoque, em movimento
              </span>
            </div>
          </button>

          <nav
            aria-label="Navegação principal"
            className="flex flex-row lg:flex-col gap-1 overflow-x-auto lg:overflow-visible no-scrollbar"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'estoque' && activeRoute !== 'estoque') {
                      setEstoqueInitialFilter('todos');
                      setEstoqueFilterNonce((n) => n + 1);
                    }
                    setActiveRoute(item.id);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-[14px] font-medium transition-colors whitespace-nowrap shrink-0 ${isActive
                      ? 'bg-nav-active-bg text-on-nav-active-bg font-semibold'
                      : 'text-on-surface-variant hover:bg-surface-low hover:text-on-surface'
                    }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span
                      aria-label={`${item.badge} solicitações em aberto`}
                      className="inline-flex items-center justify-center min-w-[24px] h-5 px-2 rounded-full bg-brand-terracotta bg-gradient-to-br from-white/25 via-transparent to-transparent text-on-brand-terracotta text-[11px] font-semibold tabular-nums"
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:flex flex-col gap-0.5 pt-4 border-t border-outline-variant">
          <p className="text-[12px] font-semibold text-on-surface">Tudo sob controle. Sempre.</p>
          <p className="text-[12px] text-on-surface-variant leading-snug">
            Dados sincronizados com banco.
          </p>
        </div>
      </aside>

      {/* Main Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        {/* Top Header */}
        <header className="shrink-0 bg-surface-lowest border-b border-outline-variant px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          {/* Left Controls: Warehouse Selector & Primary CTA */}
          <div className="flex flex-wrap items-center gap-3">
            <div ref={warehouseMenuRef} className="relative">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={isWarehouseOpen}
                onClick={() => {
                  setIsWarehouseOpen((o) => !o);
                  setIsProfileOpen(false);
                }}
                className="inline-flex items-center gap-2 h-10 px-3.5 rounded-lg bg-surface border border-outline-variant text-on-surface hover:bg-surface-low text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Warehouse className="w-4 h-4 text-on-surface-variant shrink-0" />
                <span>{selectedWarehouseName}</span>
                <ChevronDown className="w-4 h-4 text-on-surface-variant shrink-0" />
              </button>

              {isWarehouseOpen && (
                <div
                  role="listbox"
                  aria-label="Selecionar depósito"
                  className="absolute left-0 mt-1.5 w-56 rounded-xl bg-surface-lowest border border-outline-variant shadow-lg py-1.5 z-30"
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={selectedWarehouseId === null}
                    onClick={() => {
                      setSelectedWarehouseId(null);
                      setIsWarehouseOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2 text-[13px] transition-colors ${selectedWarehouseId === null
                        ? 'bg-nav-active-bg text-on-nav-active-bg font-semibold'
                        : 'text-on-surface hover:bg-surface-low'
                      }`}
                  >
                    Todos os Depósitos
                  </button>
                  {warehouses.map((wh) => (
                    <button
                      key={wh.id}
                      type="button"
                      role="option"
                      aria-selected={selectedWarehouseId === wh.id}
                      onClick={() => {
                        setSelectedWarehouseId(wh.id);
                        setIsWarehouseOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2 text-[13px] transition-colors ${selectedWarehouseId === wh.id
                          ? 'bg-nav-active-bg text-on-nav-active-bg font-semibold'
                          : 'text-on-surface hover:bg-surface-low'
                        }`}
                    >
                      {wh.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {canWriteStock && (
              <button
                type="button"
                onClick={() => handleOpenNovaRetirada()}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Nova Retirada</span>
              </button>
            )}
          </div>

          {/* Right Controls: Theme, Refresh, Settings & Profile */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
                handleUpdateSettings({ ...settings, theme: nextTheme });
              }}
              aria-label={settings.theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
              title={settings.theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
              className="inline-flex items-center justify-center p-1.5 rounded-lg bg-transparent text-on-surface-variant hover:text-on-surface transition-colors shrink-0"
            >
              {settings.theme === 'dark' ? (
                <Sun className="w-5 h-5" />
              ) : (
                <Moon className="w-5 h-5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                bumpRefresh();
                void loadWarehouses();
              }}
              aria-label="Recarregar dados"
              title="Recarregar dados"
              className="inline-flex items-center justify-center p-1.5 rounded-lg bg-transparent text-on-surface-variant hover:text-on-surface transition-colors shrink-0"
            >
              <RefreshCw className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setActiveRoute('configuracoes')}
              aria-label="Configurações"
              title="Configurações"
              className={`inline-flex items-center justify-center p-1.5 rounded-lg bg-transparent transition-colors shrink-0 ${activeRoute === 'configuracoes'
                  ? 'text-on-nav-active-bg'
                  : 'text-on-surface-variant hover:text-on-surface'
                }`}
            >
              <Settings className="w-5 h-5" />
            </button>

            <div ref={profileMenuRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={isProfileOpen}
                onClick={() => {
                  setIsProfileOpen((o) => !o);
                  setIsWarehouseOpen(false);
                }}
                className="flex items-center gap-2.5 pl-1.5 py-0.5 rounded-lg hover:bg-surface-low transition-colors whitespace-nowrap shrink-0"
              >
                {avatarSrc && !avatarImgError ? (
                  <img
                    src={avatarSrc}
                    alt={currentUserName}
                    onError={() => setAvatarImgError(true)}
                    className="w-9 h-9 rounded-full object-cover border border-outline-variant shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-brand-terracotta bg-gradient-to-br from-white/25 via-transparent to-transparent text-on-brand-terracotta text-[12px] font-semibold flex items-center justify-center shrink-0">
                    {userInitials}
                  </div>
                )}
                <div className="hidden sm:flex flex-col text-left">
                  <span className="text-[12px] font-semibold text-on-surface leading-tight">
                    {currentUserFirstName}
                  </span>
                  <span className="text-[12px] text-on-surface-variant leading-tight">
                    {currentUserRole}
                  </span>
                </div>
                <ChevronDown className="w-4 h-4 text-on-surface-variant shrink-0" />
              </button>

              {isProfileOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-52 rounded-xl bg-surface-lowest border border-outline-variant shadow-lg py-1.5 z-30"
                >
                  <div className="px-3.5 py-2 border-b border-outline-variant">
                    <p className="text-[12px] font-semibold text-on-surface truncate">
                      {currentUserName}
                    </p>
                    <p className="text-[11px] text-on-surface-variant truncate">
                      {currentUserEmail}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={async () => {
                      setIsProfileOpen(false);
                      await logout();
                      navigate('/login', { replace: true });
                    }}
                    className="w-full flex items-center gap-2 px-3.5 py-2 text-[13px] text-error hover:bg-surface-low"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sair</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Content (Main + Footer) */}
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
          {/* Main Content */}
          <main className="flex-1 py-9 px-12">
          {activeRoute === 'dashboard' && (
            <DashboardView
              warehouseId={selectedWarehouseId}
              warehouseName={selectedWarehouseName}
              period={period}
              refreshKey={refreshKey}
              onChangePeriod={setPeriod}
              onViewAlerts={handleNavigateAlerts}
              onViewHistory={() => setActiveRoute('historico')}
              onQuickRestock={(prod) => setRestockProduct(prod)}
            />
          )}

          {activeRoute === 'estoque' && (
            <EstoqueView
              key={estoqueFilterNonce}
              warehouseId={selectedWarehouseId}
              warehouseName={selectedWarehouseName}
              warehouses={warehouses}
              initialStatusFilter={estoqueInitialFilter}
              refreshKey={refreshKey}
              canManageCatalog={canManageTeam}
              canCreateInbound={canWriteStock}
              onQuickRestock={(prod) => setRestockProduct(prod)}
              onQuickWithdraw={(whId, prodId) => handleOpenNovaRetirada(whId, prodId)}
              onDataChanged={bumpRefresh}
              onToast={showToast}
            />
          )}

          {activeRoute === 'retiradas' && (
            <RetiradasView
              warehouseId={selectedWarehouseId}
              warehouseName={selectedWarehouseName}
              refreshKey={refreshKey}
              userRole={rawUserRole}
              userId={authUser?.id}
              onOpenNovaRetirada={() => handleOpenNovaRetirada()}
              onDataChanged={bumpRefresh}
              onToast={showToast}
            />
          )}

          {activeRoute === 'equipe' && canManageTeam && (
            <EquipeView onToast={showToast} onWarehousesChanged={loadWarehouses} />
          )}

          {activeRoute === 'historico' && (
            <HistoricoView
              warehouseId={selectedWarehouseId}
              warehouseName={selectedWarehouseName}
              refreshKey={refreshKey}
              userRole={rawUserRole}
            />
          )}

          {activeRoute === 'configuracoes' && (
            <ConfiguracoesView
              settings={settings}
              warehouseOptions={warehouseOptionNames}
              isAdmin={false}
              onUpdateSettings={handleUpdateSettings}
              onResetAllData={() => { }}
            />
          )}
          </main>

          {/* Footer */}
          <footer className="shrink-0 border-t border-outline-variant px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-on-surface-variant">
            <span>© {new Date().getFullYear()} StockFlow</span>
            <span>API conectada · PostgreSQL 16</span>
          </footer>
        </div>
      </div>

      {/* Modals */}
      <NovaRetiradaModal
        isOpen={isNovaRetiradaOpen}
        warehouses={warehouses}
        defaultWarehouseId={retiradaDefaults.warehouseId}
        defaultProductId={retiradaDefaults.productId}
        onClose={() => setIsNovaRetiradaOpen(false)}
        onSuccess={(msg) => {
          showToast(msg, 'info');
          bumpRefresh();
        }}
      />

      <QuickRestockModal
        product={restockProduct}
        onClose={() => setRestockProduct(null)}
        onSuccess={(msg) => {
          showToast(msg);
          bumpRefresh();
        }}
      />

      {/* Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-on-surface text-surface text-[13px] font-medium shadow-xl"
        >
          <CheckCircle2
            className={`w-4 h-4 shrink-0 ${toast.tone === 'success' ? 'text-success-container' : 'text-primary'
              }`}
          />
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Fechar aviso"
            className="ml-1 opacity-75 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
