import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Box,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  LayoutDashboard,
  Moon,
  Package,
  Plus,
  Search,
  Settings,
  Sun,
  Warehouse,
  X
} from "lucide-react";
import { ConfiguracoesView } from "../features/settings/ConfiguracoesView";
import { DashboardView } from "../features/dashboard/DashboardView";
import { EstoqueView } from "../features/stock/EstoqueView";
import { HistoricoView } from "../features/history/HistoricoView";
import { NovaRetiradaModal } from "../components/NovaRetiradaModal";
import { QuickRestockModal } from "../components/QuickRestockModal";
import { RetiradasView } from "../features/withdrawals/RetiradasView";
import {
  ASSETS,
  INITIAL_MOVEMENTS,
  INITIAL_PRODUCTS,
  INITIAL_SETTINGS,
  INITIAL_WITHDRAWALS,
  nowBRDateTime,
  WAREHOUSE_OPTIONS
} from "../data/seedData";

const ROUTE_TO_PATH = {
  dashboard: "/",
  estoque: "/stock",
  retiradas: "/withdrawals",
  historico: "/history",
  configuracoes: "/settings"
};

const PATH_TO_ROUTE = {
  "/": "dashboard",
  "/stock": "estoque",
  "/withdrawals": "retiradas",
  "/history": "historico",
  "/settings": "configuracoes"
};
const STORAGE_KEY = "stockflow_state_v1";
function loadSnapshot() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        products: INITIAL_PRODUCTS,
        movements: INITIAL_MOVEMENTS,
        withdrawals: INITIAL_WITHDRAWALS,
        settings: INITIAL_SETTINGS
      };
    }
    const parsed = JSON.parse(raw);
    return {
      products: Array.isArray(parsed.products) ? parsed.products : INITIAL_PRODUCTS,
      movements: Array.isArray(parsed.movements) ? parsed.movements : INITIAL_MOVEMENTS,
      withdrawals: Array.isArray(parsed.withdrawals) ? parsed.withdrawals : INITIAL_WITHDRAWALS,
      settings: parsed.settings ? { ...INITIAL_SETTINGS, ...parsed.settings } : INITIAL_SETTINGS
    };
  } catch {
    return {
      products: INITIAL_PRODUCTS,
      movements: INITIAL_MOVEMENTS,
      withdrawals: INITIAL_WITHDRAWALS,
      settings: INITIAL_SETTINGS
    };
  }
}
function App() {
  const [snapshot, setSnapshot] = useState(() => loadSnapshot());
  const { products, movements, withdrawals, settings } = snapshot;
  const location = useLocation();
  const navigate = useNavigate();
  const activeRoute = PATH_TO_ROUTE[location.pathname] ?? "dashboard";
  const setActiveRoute = useCallback(
    (route) => {
      navigate(ROUTE_TO_PATH[route] ?? "/");
    },
    [navigate]
  );
  const [warehouse, setWarehouse] = useState(settings.defaultWarehouse);
  const [period, setPeriod] = useState("7d");
  const [searchQuery, setSearchQuery] = useState("");
  const [estoqueInitialFilter, setEstoqueInitialFilter] = useState("todos");
  const [estoqueFilterNonce, setEstoqueFilterNonce] = useState(0);
  const [isWarehouseOpen, setIsWarehouseOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isNovaRetiradaOpen, setIsNovaRetiradaOpen] = useState(false);
  const [retiradaProductId, setRetiradaProductId] = useState(void 0);
  const [restockProduct, setRestockProduct] = useState(null);
  const [legalDialog, setLegalDialog] = useState(null);
  const [sidebarImgError, setSidebarImgError] = useState(false);
  const [avatarImgError, setAvatarImgError] = useState(false);
  const [toast, setToast] = useState(null);
  const searchInputRef = useRef(null);
  const warehouseMenuRef = useRef(null);
  const profileMenuRef = useRef(null);
  const showToast = useCallback((message, tone = "success") => {
    setToast({ id: Date.now(), message, tone });
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota or privacy-mode errors
    }
  }, [snapshot]);
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [settings.theme]);
  useEffect(() => {
    const handleKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape") {
        setIsWarehouseOpen(false);
        setIsProfileOpen(false);
        setLegalDialog(null);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);
  useEffect(() => {
    const handleClick = (e) => {
      const target = e.target;
      if (warehouseMenuRef.current && !warehouseMenuRef.current.contains(target)) {
        setIsWarehouseOpen(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(target)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);
  const pendingWithdrawalsCount = useMemo(
    () => withdrawals.filter((w) => w.status === "pendente").length,
    [withdrawals]
  );
  const kpiAdjustments = useMemo(() => {
    const initialUnits = INITIAL_PRODUCTS.reduce((acc, p) => acc + p.quantity, 0);
    const currentUnits = products.reduce((acc, p) => acc + p.quantity, 0);
    const initialIds = new Set(INITIAL_MOVEMENTS.map((m) => m.id));
    const addedMovements = movements.filter((m) => !initialIds.has(m.id));
    const extraEntries = addedMovements.filter((m) => m.type === "entrada").reduce((acc, m) => acc + m.quantity, 0);
    const extraExits = addedMovements.filter((m) => m.type === "saida").reduce((acc, m) => acc + m.quantity, 0);
    const initialReserves = INITIAL_WITHDRAWALS.filter(
      (w) => w.status === "pendente" || w.status === "aprovada"
    ).reduce((acc, w) => acc + w.quantity, 0);
    const currentReserves = withdrawals.filter((w) => w.status === "pendente" || w.status === "aprovada").reduce((acc, w) => acc + w.quantity, 0);
    return {
      unitsDelta: currentUnits - initialUnits,
      skusDelta: products.length - INITIAL_PRODUCTS.length,
      reservesDelta: currentReserves - initialReserves,
      extraEntries,
      extraExits
    };
  }, [products, movements, withdrawals]);
  const handleOpenNovaRetirada = (productId) => {
    setRetiradaProductId(productId);
    setIsNovaRetiradaOpen(true);
  };
  const handleCreateRetirada = (payload) => {
    const target = products.find((p) => p.id === payload.productId);
    if (!target) return;
    const dateStr = nowBRDateTime();
    const nextReqNum = 1036 + withdrawals.length;
    const reqCode = `REQ-${nextReqNum}`;
    if (payload.executeImmediately) {
      const before = target.quantity;
      const after = Math.max(0, before - payload.quantity);
      const nextMovId = movements.reduce((max, m) => Math.max(max, m.id), 0) + 1;
      const newMovement = {
        id: nextMovId,
        dateTime: dateStr,
        timestamp: Date.now(),
        type: "saida",
        productId: target.id,
        productName: target.name,
        sku: target.sku,
        warehouse: target.warehouse,
        quantity: payload.quantity,
        balanceBefore: before,
        balanceAfter: after,
        reference: reqCode,
        responsible: payload.requester,
        note: payload.note || void 0
      };
      const newWithdrawal = {
        id: `w-${Date.now()}`,
        code: reqCode,
        createdAt: dateStr,
        productId: target.id,
        productName: target.name,
        sku: target.sku,
        warehouse: target.warehouse,
        quantity: payload.quantity,
        requester: payload.requester,
        department: payload.department,
        status: "concluida",
        note: payload.note || void 0
      };
      setSnapshot((prev) => ({
        ...prev,
        products: prev.products.map(
          (p) => p.id === target.id ? { ...p, quantity: after, updatedAt: dateStr } : p
        ),
        movements: [newMovement, ...prev.movements],
        withdrawals: [newWithdrawal, ...prev.withdrawals]
      }));
      showToast(`Retirada ${reqCode} registrada (-${payload.quantity} un. de ${target.name}).`);
    } else {
      const newWithdrawal = {
        id: `w-${Date.now()}`,
        code: reqCode,
        createdAt: dateStr,
        productId: target.id,
        productName: target.name,
        sku: target.sku,
        warehouse: target.warehouse,
        quantity: payload.quantity,
        requester: payload.requester,
        department: payload.department,
        status: "pendente",
        note: payload.note || void 0
      };
      setSnapshot((prev) => ({
        ...prev,
        withdrawals: [newWithdrawal, ...prev.withdrawals]
      }));
      showToast(`Solicita\xE7\xE3o ${reqCode} enviada para aprova\xE7\xE3o.`, "info");
    }
  };
  const handleConfirmRestock = (payload) => {
    const target = products.find((p) => p.id === payload.productId);
    if (!target) return;
    const dateStr = nowBRDateTime();
    const before = target.quantity;
    const after = before + payload.quantity;
    const nextMovId = movements.reduce((max, m) => Math.max(max, m.id), 0) + 1;
    const newMovement = {
      id: nextMovId,
      dateTime: dateStr,
      timestamp: Date.now(),
      type: "entrada",
      productId: target.id,
      productName: target.name,
      sku: target.sku,
      warehouse: target.warehouse,
      quantity: payload.quantity,
      balanceBefore: before,
      balanceAfter: after,
      reference: payload.reference,
      responsible: payload.responsible
    };
    setSnapshot((prev) => ({
      ...prev,
      products: prev.products.map(
        (p) => p.id === target.id ? { ...p, quantity: after, updatedAt: dateStr } : p
      ),
      movements: [newMovement, ...prev.movements]
    }));
    showToast(`Entrada confirmada (+${payload.quantity} un. de ${target.name}).`);
  };
  const handleAddProduct = (prod) => {
    const dateStr = nowBRDateTime();
    const newId = `prod-${Date.now()}`;
    const newProduct = {
      ...prod,
      id: newId,
      updatedAt: dateStr
    };
    const nextMovId = movements.reduce((max, m) => Math.max(max, m.id), 0) + 1;
    const maybeMovement = prod.quantity > 0 ? [
      {
        id: nextMovId,
        dateTime: dateStr,
        timestamp: Date.now(),
        type: "entrada",
        productId: newId,
        productName: prod.name,
        sku: prod.sku,
        warehouse: prod.warehouse,
        quantity: prod.quantity,
        balanceBefore: 0,
        balanceAfter: prod.quantity,
        reference: "SALDO INICIAL",
        responsible: settings.userName
      }
    ] : [];
    setSnapshot((prev) => ({
      ...prev,
      products: [newProduct, ...prev.products],
      movements: [...maybeMovement, ...prev.movements]
    }));
    showToast(`Produto ${prod.name} cadastrado com sucesso.`);
  };
  const handleDeleteProduct = (productId) => {
    const target = products.find((p) => p.id === productId);
    setSnapshot((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== productId)
    }));
    if (target) showToast(`${target.name} removido do cat\xE1logo.`, "info");
  };
  const handleUpdateMinStock = (productId, newMin) => {
    setSnapshot((prev) => ({
      ...prev,
      products: prev.products.map(
        (p) => p.id === productId ? { ...p, minStock: newMin } : p
      )
    }));
  };
  const handleApproveWithdrawal = (id) => {
    const target = withdrawals.find((w) => w.id === id);
    if (!target) return;
    setSnapshot((prev) => ({
      ...prev,
      withdrawals: prev.withdrawals.map(
        (w) => w.id === id ? { ...w, status: "aprovada" } : w
      )
    }));
    showToast(`Solicita\xE7\xE3o ${target.code} aprovada.`);
  };
  const handleCompleteWithdrawal = (id) => {
    const target = withdrawals.find((w) => w.id === id);
    if (!target) return;
    const product = products.find((p) => p.id === target.productId);
    if (product && product.quantity < target.quantity) {
      showToast(
        `Saldo insuficiente para ${product.name} (${product.quantity} un. dispon\xEDveis).`,
        "info"
      );
      return;
    }
    const dateStr = nowBRDateTime();
    const before = product?.quantity ?? target.quantity;
    const after = Math.max(0, before - target.quantity);
    const nextMovId = movements.reduce((max, m) => Math.max(max, m.id), 0) + 1;
    const newMovement = {
      id: nextMovId,
      dateTime: dateStr,
      timestamp: Date.now(),
      type: "saida",
      productId: target.productId,
      productName: target.productName,
      sku: target.sku,
      warehouse: target.warehouse,
      quantity: target.quantity,
      balanceBefore: before,
      balanceAfter: after,
      reference: target.code,
      responsible: target.requester
    };
    setSnapshot((prev) => ({
      ...prev,
      products: product ? prev.products.map(
        (p) => p.id === product.id ? { ...p, quantity: after, updatedAt: dateStr } : p
      ) : prev.products,
      movements: [newMovement, ...prev.movements],
      withdrawals: prev.withdrawals.map(
        (w) => w.id === id ? { ...w, status: "concluida" } : w
      )
    }));
    showToast(`Baixa conclu\xEDda para ${target.code} (-${target.quantity} un.).`);
  };
  const handleCancelWithdrawal = (id) => {
    const target = withdrawals.find((w) => w.id === id);
    if (!target) return;
    setSnapshot((prev) => ({
      ...prev,
      withdrawals: prev.withdrawals.map(
        (w) => w.id === id ? { ...w, status: "cancelada" } : w
      )
    }));
    showToast(`Solicita\xE7\xE3o ${target.code} cancelada.`, "info");
  };
  const handleUpdateSettings = (next) => {
    setSnapshot((prev) => ({ ...prev, settings: next }));
    setWarehouse(next.defaultWarehouse);
    showToast("Configura\xE7\xF5es salvas.");
  };
  const handleResetAllData = () => {
    window.localStorage.removeItem(STORAGE_KEY);
    setSnapshot({
      products: INITIAL_PRODUCTS,
      movements: INITIAL_MOVEMENTS,
      withdrawals: INITIAL_WITHDRAWALS,
      settings: INITIAL_SETTINGS
    });
    setWarehouse(INITIAL_SETTINGS.defaultWarehouse);
    setSearchQuery("");
    setPeriod("7d");
    setActiveRoute("dashboard");
    showToast("Dados iniciais restaurados.", "info");
  };
  const handleNavigateAlerts = () => {
    setEstoqueInitialFilter("alertas");
    setEstoqueFilterNonce((n) => n + 1);
    setActiveRoute("estoque");
  };
  const navItems = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "estoque", label: "Estoque", icon: Box },
    {
      id: "retiradas",
      label: "Retiradas",
      icon: ClipboardList,
      badge: pendingWithdrawalsCount
    },
    { id: "historico", label: "Hist\xF3rico", icon: Clock },
    { id: "configuracoes", label: "Configura\xE7\xF5es", icon: Settings }
  ];
  const userInitials = settings.userName.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
  return <div className="min-h-screen flex flex-col lg:flex-row bg-surface text-on-surface">
    {
      /* Persistent Left Sidebar */
    }
    <aside className="w-full lg:w-60 shrink-0 bg-surface-lowest border-b lg:border-b-0 lg:border-r border-outline-variant flex flex-col justify-between p-4 min-h-0 lg:min-h-screen lg:sticky lg:top-0 lg:h-screen">
      <div className="flex flex-col gap-6">
        {
          /* Brand Header */
        }
        <button
          type="button"
          onClick={() => setActiveRoute("dashboard")}
          className="flex items-center gap-2.5 px-1 pt-0.5 text-left"
        >
          <div className="w-10 h-10 rounded-lg bg-brand-terracotta text-on-brand-terracotta flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" strokeWidth={2} />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-headline text-[18px] leading-tight text-on-surface truncate">
              StockFlow
            </span>
            <span className="text-[12px] text-on-surface-variant truncate">
              Seu estoque, em movimento
            </span>
          </div>
        </button>

        {
          /* Primary Navigation */
        }
        <nav
          aria-label="Navegação principal"
          className="flex flex-row lg:flex-col gap-1 overflow-x-auto lg:overflow-visible no-scrollbar"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.id;
            return <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === "estoque" && activeRoute !== "estoque") {
                  setEstoqueInitialFilter("todos");
                  setEstoqueFilterNonce((n) => n + 1);
                }
                setActiveRoute(item.id);
              }}
              aria-current={isActive ? "page" : void 0}
              className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-[14px] font-semibold transition-colors whitespace-nowrap shrink-0 ${isActive ? "bg-nav-active-bg text-on-nav-active-bg" : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"}`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={isActive ? 2.25 : 1.9} />
                <span>{item.label}</span>
              </span>
              {typeof item.badge === "number" && item.badge > 0 && <span
                aria-label={`${item.badge} solicita\xE7\xF5es pendentes`}
                className="inline-flex items-center justify-center min-w-[24px] h-5 px-2 rounded-full bg-brand-terracotta text-on-brand-terracotta text-[11px] font-semibold tabular-nums"
              >
                {item.badge}
              </span>}
            </button>;
          })}
        </nav>
      </div>

      {
        /* Sidebar Bottom Illustration Card */
      }
      <div className="hidden lg:flex flex-col gap-2.5 rounded-xl bg-surface-container border border-outline-variant p-3.5 mt-6">
        {!sidebarImgError ? <img
          src={ASSETS.sidebarBoxes}
          alt="Ilustração de caixas organizadas com selo de verificação"
          referrerPolicy="no-referrer"
          onError={() => setSidebarImgError(true)}
          className="w-full h-24 object-cover rounded-lg bg-surface-low"
        /> : <div className="w-full h-24 rounded-lg bg-gradient-to-br from-surface-low to-surface-high border border-outline-variant flex items-center justify-center text-brand-terracotta">
          <Package className="w-10 h-10" strokeWidth={1.5} />
        </div>}
        <div className="flex flex-col gap-0.5">
          <p className="text-[12px] font-semibold text-on-surface">
            Tudo sob controle. Sempre.
          </p>
          <p className="text-[12px] text-on-surface-variant leading-snug">
            Estoques organizados, resultados melhores.
          </p>
        </div>
      </div>
    </aside>

    {
      /* Main Workspace Column */
    }
    <div className="flex-1 flex flex-col min-w-0">
      {
        /* Top Utility Header */
      }
      <header className="bg-surface-lowest border-b border-outline-variant px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
        {
          /* Global Search */
        }
        <div className="flex-1 min-w-[220px] max-w-md flex items-center gap-2 px-3.5 h-10 rounded-lg bg-surface border border-outline-variant focus-within:border-brand-terracotta transition-colors">
          <Search className="w-4 h-4 text-on-surface-variant shrink-0" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar produtos, SKUs, movimentações..."
            aria-label="Buscar produtos, SKUs, movimentações"
            className="w-full bg-transparent text-[13px] text-on-surface placeholder:text-on-surface-variant focus:outline-none"
          />
          {searchQuery ? <button
            type="button"
            onClick={() => setSearchQuery("")}
            aria-label="Limpar busca"
            className="text-on-surface-variant hover:text-on-surface"
          >
            <X className="w-3.5 h-3.5" />
          </button> : <kbd className="hidden sm:inline-block shrink-0 font-mono text-[11px] px-1.5 py-0.5 rounded bg-surface-container border border-outline-variant text-on-surface-variant whitespace-nowrap">
            Ctrl + K
          </kbd>}
        </div>

        {
          /* Global Controls & Profile */
        }
        <div className="flex flex-wrap items-center gap-3">
          {
            /* Warehouse Selector */
          }
          <div ref={warehouseMenuRef} className="relative">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={isWarehouseOpen}
              onClick={() => {
                setIsWarehouseOpen((o) => !o);
                setIsProfileOpen(false);
              }}
              className="inline-flex items-center gap-2 h-10 px-3.5 rounded-lg bg-surface-lowest border border-outline-variant text-on-surface hover:bg-surface-low text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Warehouse className="w-4 h-4 text-on-surface-variant shrink-0" />
              <span>{warehouse}</span>
              <ChevronDown className="w-4 h-4 text-on-surface-variant shrink-0" />
            </button>

            {isWarehouseOpen && <div
              role="listbox"
              aria-label="Selecionar depósito"
              className="absolute right-0 mt-1.5 w-52 rounded-xl bg-surface-lowest border border-outline-variant shadow-lg py-1.5 z-30"
            >
              {WAREHOUSE_OPTIONS.map((option) => <button
                key={option}
                type="button"
                role="option"
                aria-selected={warehouse === option}
                onClick={() => {
                  setWarehouse(option);
                  setIsWarehouseOpen(false);
                }}
                className={`w-full text-left px-3.5 py-2 text-[13px] transition-colors ${warehouse === option ? "bg-nav-active-bg text-on-nav-active-bg font-semibold" : "text-on-surface hover:bg-surface-low"}`}
              >
                {option}
              </button>)}
            </div>}
          </div>

          {
            /* Primary CTA */
          }
          <button
            type="button"
            onClick={() => handleOpenNovaRetirada()}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Nova Retirada</span>
          </button>

          {
            /* User Profile */
          }
          <div ref={profileMenuRef} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={isProfileOpen}
              onClick={() => {
                setIsProfileOpen((o) => !o);
                setIsWarehouseOpen(false);
              }}
              className="flex items-center gap-2.5 pl-1 py-0.5 rounded-lg hover:bg-surface-low transition-colors whitespace-nowrap shrink-0"
            >
              {!avatarImgError ? <img
                src={ASSETS.avatarMariana}
                alt={settings.userName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarImgError(true)}
                className="w-9 h-9 rounded-full object-cover border border-outline-variant shrink-0"
              /> : <div className="w-9 h-9 rounded-full bg-brand-terracotta text-on-brand-terracotta text-[12px] font-semibold flex items-center justify-center shrink-0">
                {userInitials}
              </div>}
              <div className="hidden sm:flex flex-col text-left">
                <span className="text-[12px] font-semibold text-on-surface leading-tight">
                  {settings.userName}
                </span>
                <span className="text-[12px] text-on-surface-variant leading-tight">
                  {settings.userRole}
                </span>
              </div>
              <ChevronDown className="w-4 h-4 text-on-surface-variant shrink-0" />
            </button>

            {isProfileOpen && <div
              role="menu"
              className="absolute right-0 mt-1.5 w-52 rounded-xl bg-surface-lowest border border-outline-variant shadow-lg py-1.5 z-30"
            >
              <div className="px-3.5 py-2 border-b border-outline-variant">
                <p className="text-[12px] font-semibold text-on-surface truncate">
                  {settings.userName}
                </p>
                <p className="text-[11px] text-on-surface-variant truncate">
                  {settings.userEmail}
                </p>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const nextTheme = settings.theme === "dark" ? "light" : "dark";
                  handleUpdateSettings({ ...settings, theme: nextTheme });
                  setIsProfileOpen(false);
                }}
                className="w-full flex items-center gap-2 px-3.5 py-2 text-[13px] text-on-surface hover:bg-surface-low"
              >
                {settings.theme === "dark" ? <>
                  <Sun className="w-4 h-4 text-on-surface-variant" />
                  <span>Ativar modo claro</span>
                </> : <>
                  <Moon className="w-4 h-4 text-on-surface-variant" />
                  <span>Ativar modo escuro</span>
                </>}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setActiveRoute("configuracoes");
                  setIsProfileOpen(false);
                }}
                className="w-full flex items-center gap-2 px-3.5 py-2 text-[13px] text-on-surface hover:bg-surface-low"
              >
                <Settings className="w-4 h-4 text-on-surface-variant" />
                <span>Configurações</span>
              </button>
            </div>}
          </div>
        </div>
      </header>

      {
        /* Main Content */
      }
      <main className="flex-1 py-8 px-14">
        {activeRoute === "dashboard" && <DashboardView
          products={products}
          movements={movements}
          warehouse={warehouse}
          period={period}
          searchQuery={searchQuery}
          onChangePeriod={setPeriod}
          onViewAlerts={handleNavigateAlerts}
          onViewHistory={() => setActiveRoute("historico")}
          onQuickRestock={(prod) => setRestockProduct(prod)}
          onOpenNovaRetirada={handleOpenNovaRetirada}
          kpiAdjustments={kpiAdjustments}
        />}

        {activeRoute === "estoque" && <EstoqueView
          key={estoqueFilterNonce}
          products={products}
          warehouse={warehouse}
          globalSearch={searchQuery}
          initialStatusFilter={estoqueInitialFilter}
          onAddProduct={handleAddProduct}
          onDeleteProduct={handleDeleteProduct}
          onQuickRestock={(prod) => setRestockProduct(prod)}
          onQuickWithdraw={(productId) => handleOpenNovaRetirada(productId)}
          onUpdateMinStock={handleUpdateMinStock}
        />}

        {activeRoute === "retiradas" && <RetiradasView
          withdrawals={withdrawals}
          warehouse={warehouse}
          globalSearch={searchQuery}
          onOpenNovaRetirada={() => handleOpenNovaRetirada()}
          onApprove={handleApproveWithdrawal}
          onComplete={handleCompleteWithdrawal}
          onCancel={handleCancelWithdrawal}
        />}

        {activeRoute === "historico" && <HistoricoView
          movements={movements}
          warehouse={warehouse}
          globalSearch={searchQuery}
        />}

        {activeRoute === "configuracoes" && <ConfiguracoesView
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onResetAllData={handleResetAllData}
        />}
      </main>

      {
        /* Footer */
      }
      <footer className="px-4 sm:px-6 py-4 border-t border-outline-variant flex flex-wrap items-center justify-between gap-3 text-[12px] text-on-surface-variant">
        <span>StockFlow © 2025 • Todos os direitos reservados</span>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setLegalDialog("privacidade")}
            className="hover:text-on-surface transition-colors"
          >
            Privacidade
          </button>
          <button
            type="button"
            onClick={() => setLegalDialog("termos")}
            className="hover:text-on-surface transition-colors"
          >
            Termos de uso
          </button>
        </div>
      </footer>
    </div>

    {
      /* Modals */
    }
    <NovaRetiradaModal
      isOpen={isNovaRetiradaOpen}
      products={products}
      defaultProductId={retiradaProductId}
      defaultWarehouse={warehouse === "Dep\xF3sito 2" ? "Dep\xF3sito 2" : "Dep\xF3sito Central"}
      defaultRequester={settings.userName}
      onClose={() => setIsNovaRetiradaOpen(false)}
      onSubmit={handleCreateRetirada}
    />

    <QuickRestockModal
      product={restockProduct}
      defaultResponsible={settings.userName}
      onClose={() => setRestockProduct(null)}
      onConfirm={handleConfirmRestock}
    />

    {
      /* Legal info dialog */
    }
    {legalDialog && <div
      className="fixed inset-0 z-50 bg-scrim flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) setLegalDialog(null);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-xl bg-surface-lowest border border-outline-variant p-6 shadow-xl flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-headline text-[20px] text-on-surface">
            {legalDialog === "privacidade" ? "Pol\xEDtica de Privacidade" : "Termos de Uso"}
          </h2>
          <button
            type="button"
            onClick={() => setLegalDialog(null)}
            aria-label="Fechar"
            className="w-8 h-8 rounded-lg border border-outline-variant hover:bg-surface-low flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-[13px] text-on-surface-variant leading-relaxed">
          {legalDialog === "privacidade" ? "Todos os dados de estoque, retiradas, hist\xF3rico e prefer\xEAncias registrados no StockFlow ficam armazenados localmente no seu navegador para continuidade entre sess\xF5es." : "O StockFlow destina-se ao acompanhamento operacional de invent\xE1rio, movimenta\xE7\xF5es internas e solicita\xE7\xF5es de retirada entre dep\xF3sitos."}
        </p>
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={() => setLegalDialog(null)}
            className="h-9 px-4 rounded-lg bg-primary text-on-primary text-[13px] font-semibold hover:bg-primary-hover"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>}

    {
      /* Toast Feedback */
    }
    {toast && <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-on-surface text-surface-lowest shadow-lg text-[13px] font-medium max-w-sm"
    >
      <CheckCircle2
        className={`w-4 h-4 shrink-0 ${toast.tone === "success" ? "text-success-container" : "text-primary"}`}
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
    </div>}
  </div>;
}
export {
  App as default
};
