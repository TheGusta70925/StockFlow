import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Loader2,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { StatusTag } from '../../components/StatusTag';
import { NumberInput } from '../../components/NumberInput';
import { ApiError, apiFetch, createIdempotencyKey } from '../../lib/api';

const UNIT_OPTIONS = ['UN', 'CX', 'PCT', 'KG', 'L'];

function formatNumber(n) {
  return Number(n ?? 0).toLocaleString('pt-BR');
}

export function EstoqueView({
  warehouseId,
  warehouseName,
  warehouses = [],
  initialStatusFilter = 'todos',
  refreshKey,
  canManageCatalog = false,
  canCreateInbound = false,
  onQuickRestock,
  onQuickWithdraw,
  onDataChanged,
  onToast,
}) {
  const [balances, setBalances] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);
  const [categoryFilter, setCategoryFilter] = useState('Todas');
  const [search, setSearch] = useState('');

  // Create Product Modal
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [form, setForm] = useState({
    sku: '',
    name: '',
    categoryId: '',
    warehouseId: '',
    unit: 'UN',
    minStock: 5,
    initialQty: 0,
  });
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (warehouseId) params.set('warehouseId', warehouseId);
      const [balRes, catRes] = await Promise.all([
        apiFetch(`/inventory/balances?${params.toString()}`),
        apiFetch('/categories'),
      ]);
      setBalances(balRes.items ?? []);
      setCategories(catRes.items ?? []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erro ao carregar saldos de estoque.');
    } finally {
      setLoading(false);
    }
  }, [warehouseId]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshKey]);

  const openNewProductModal = () => {
    const defaultWh =
      warehouseId ||
      warehouses.find((w) => w.code === 'MAIN')?.id ||
      warehouses[0]?.id ||
      '';
    setForm({
      sku: '',
      name: '',
      categoryId: categories[0]?.id || '',
      warehouseId: defaultWh,
      unit: 'UN',
      minStock: 5,
      initialQty: 0,
    });
    setFormError('');
    setNewModalOpen(true);
  };

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    if (!form.warehouseId) {
      setFormError('Todo produto deve estar associado a um depósito válido.');
      return;
    }
    if (!form.categoryId) {
      setFormError('Selecione uma categoria.');
      return;
    }
    setFormError('');
    setSubmitting(true);
    try {
      const prodRes = await apiFetch('/products', {
        method: 'POST',
        body: {
          sku: form.sku.trim().toUpperCase(),
          name: form.name.trim(),
          categoryId: form.categoryId,
          warehouseId: form.warehouseId,
          unit: form.unit,
          minStock: Math.max(0, Math.floor(Number(form.minStock) || 0)),
        },
      });
      const initialQty = Math.max(0, Math.floor(Number(form.initialQty) || 0));
      if (initialQty > 0) {
        await apiFetch('/movements', {
          method: 'POST',
          headers: { 'Idempotency-Key': createIdempotencyKey() },
          body: {
            productId: prodRes.product.id,
            warehouseId: form.warehouseId,
            type: 'IN',
            quantity: initialQty,
            reason: 'Saldo inicial no cadastro',
          },
        });
      }
      setNewModalOpen(false);
      onToast?.(`Produto ${prodRes.product.name} cadastrado com sucesso.`);
      await loadData();
      onDataChanged?.();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Não foi possível criar o produto.');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return balances.filter((b) => {
      if (categoryFilter !== 'Todas' && b.categoryId !== categoryFilter) return false;
      if (statusFilter === 'alertas' && b.stockStatus === 'OK') return false;
      if (statusFilter !== 'todos' && statusFilter !== 'alertas' && b.stockStatus !== statusFilter) {
        return false;
      }
      if (q) {
        return (
          b.productName.toLowerCase().includes(q) ||
          b.sku.toLowerCase().includes(q) ||
          b.warehouseName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [balances, categoryFilter, statusFilter, search]);

  const summary = useMemo(() => {
    const totalSkus = balances.length;
    const totalUnits = balances.reduce((acc, b) => acc + b.onHandQty, 0);
    const totalReserved = balances.reduce((acc, b) => acc + b.reservedQty, 0);
    const alertsCount = balances.filter((b) => b.stockStatus !== 'OK').length;
    return { totalSkus, totalUnits, totalReserved, alertsCount };
  }, [balances]);

  const tabs = [
    { key: 'todos', label: 'Todos' },
    { key: 'alertas', label: 'Alertas' },
    { key: 'OUT_OF_STOCK', label: 'Esgotados' },
    { key: 'LOW_STOCK', label: 'Estoque baixo' },
    { key: 'OK', label: 'Em estoque' },
  ];

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[34px] text-on-surface">Estoque</h1>
          <p className="text-[14px] text-on-surface-variant">
            Saldos e catálogo reais em {warehouseName}
          </p>
        </div>

        {canManageCatalog && (
          <button
            type="button"
            onClick={openNewProductModal}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-[14px] font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Novo Produto
          </button>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-error-container text-on-error-container px-4 py-3 text-[13px] font-medium flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button type="button" onClick={() => void loadData()} className="underline font-semibold">
            Tentar novamente
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-surface-lowest border border-outline-variant p-4 sf-card-shadow">
          <span className="text-[12px] text-on-surface-variant">Registros (SKU × Depósito)</span>
          <p className="font-headline text-[24px] text-on-surface tabular-nums">
            {formatNumber(summary.totalSkus)}
          </p>
        </div>
        <div className="rounded-xl bg-surface-lowest border border-outline-variant p-4 sf-card-shadow">
          <span className="text-[12px] text-on-surface-variant">Unidades Físicas</span>
          <p className="font-headline text-[24px] text-on-surface tabular-nums">
            {formatNumber(summary.totalUnits)}
          </p>
        </div>
        <div className="rounded-xl bg-surface-lowest border border-outline-variant p-4 sf-card-shadow">
          <span className="text-[12px] text-on-surface-variant">Unidades Reservadas</span>
          <p className="font-headline text-[24px] text-on-surface tabular-nums">
            {formatNumber(summary.totalReserved)}
          </p>
        </div>
        <div className="rounded-xl bg-alert-surface border border-outline-variant p-4 sf-card-shadow">
          <span className="text-[12px] text-on-alert-surface">Itens em alerta</span>
          <p className="font-headline text-[24px] text-on-alert-surface tabular-nums">
            {formatNumber(summary.alertsCount)}
          </p>
        </div>
      </section>

      {/* Filters & Table */}
      <section className="rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === tab.key
                    ? 'bg-nav-active-bg text-on-nav-active-bg'
                    : 'text-on-surface-variant hover:bg-surface-low hover:text-on-surface'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 h-9 px-3 rounded-lg bg-surface border border-outline-variant">
              <Search className="w-3.5 h-3.5 text-on-surface-variant" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrar SKU ou nome..."
                className="bg-transparent text-[13px] text-on-surface placeholder:text-on-surface-variant focus:outline-none w-44"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-9 px-2.5 rounded-lg bg-surface border border-outline-variant text-[12px] text-on-surface focus:outline-none"
            >
              <option value="Todas">Todas as categorias</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant text-[12px] font-semibold text-on-surface-variant">
                <th className="py-2.5 px-2.5">SKU / Produto</th>
                <th className="py-2.5 px-2.5">Categoria</th>
                <th className="py-2.5 px-2.5">Depósito</th>
                <th className="py-2.5 px-2.5 text-right">Físico</th>
                <th className="py-2.5 px-2.5 text-right">Reservado</th>
                <th className="py-2.5 px-2.5 text-right">Disponível</th>
                <th className="py-2.5 px-2.5 text-right">Mín.</th>
                <th className="py-2.5 px-2.5 text-left">Status</th>
                <th className="py-2.5 px-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-[13px] text-on-surface-variant">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-brand-terracotta" />
                      Carregando estoque...
                    </span>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-[13px] text-on-surface-variant">
                    Nenhum produto encontrado em {warehouseName}.
                    {canManageCatalog ? ' Clique em "Novo Produto" para cadastrar.' : ''}
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-outline-variant/60 last:border-b-0 text-[13px]"
                  >
                    <td className="py-3 px-2.5">
                      <div className="flex flex-col">
                        <span className="font-semibold text-on-surface">{item.productName}</span>
                        <span className="font-mono text-[11px] text-on-surface-variant">
                          {item.sku} · {item.unit}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-2.5 text-on-surface-variant">{item.categoryName}</td>
                    <td className="py-3 px-2.5 text-on-surface font-medium">{item.warehouseName}</td>
                    <td className="py-3 px-2.5 text-right tabular-nums text-on-surface">
                      {formatNumber(item.onHandQty)}
                    </td>
                    <td className="py-3 px-2.5 text-right tabular-nums text-on-surface-variant">
                      {formatNumber(item.reservedQty)}
                    </td>
                    <td className="py-3 px-2.5 text-right tabular-nums font-semibold text-on-surface">
                      {formatNumber(item.availableQty)}
                    </td>
                    <td className="py-3 px-2.5 text-right tabular-nums text-on-surface-variant">
                      {formatNumber(item.minStock)}
                    </td>
                    <td className="py-3 px-2.5 text-left">
                      <StatusTag
                        tone={
                          item.stockStatus === 'OUT_OF_STOCK'
                            ? 'error'
                            : item.stockStatus === 'LOW_STOCK'
                              ? 'warning'
                              : 'success'
                        }
                        label={
                          item.stockStatus === 'OUT_OF_STOCK'
                            ? 'Esgotado'
                            : item.stockStatus === 'LOW_STOCK'
                              ? 'Estoque baixo'
                              : 'Em estoque'
                        }
                      />
                    </td>
                    <td className="py-3 px-2.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {canCreateInbound && (
                          <>
                            <button
                              type="button"
                              onClick={() => onQuickRestock(item)}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-outline-variant bg-surface-lowest hover:bg-surface-low text-[12px] font-medium text-on-surface whitespace-nowrap"
                            >
                              <ArrowDownToLine className="w-3.5 h-3.5 text-success" />
                              Entrada
                            </button>
                            <button
                              type="button"
                              onClick={() => onQuickWithdraw(item.warehouseId, item.productId)}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-outline-variant bg-surface-lowest hover:bg-surface-low text-[12px] font-medium text-on-surface whitespace-nowrap"
                            >
                              <ArrowUpFromLine className="w-3.5 h-3.5 text-brand-terracotta" />
                              Retirar
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal: Novo Produto */}
      {newModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
          onClick={() => setNewModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl bg-surface-lowest border border-outline-variant p-6 sf-card-shadow flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[18px] font-semibold text-on-surface">Novo Produto</h2>
              <button
                type="button"
                onClick={() => setNewModalOpen(false)}
                aria-label="Fechar"
                className="text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProduct} className="flex flex-col gap-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="np-sku" className="text-[12px] font-semibold text-on-surface">
                    SKU
                  </label>
                  <input
                    id="np-sku"
                    type="text"
                    required
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                    placeholder="EX: CAB-001"
                    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[13px] font-mono text-on-surface focus:border-brand-terracotta focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="np-unit" className="text-[12px] font-semibold text-on-surface">
                    Unidade
                  </label>
                  <select
                    id="np-unit"
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[13px] text-on-surface focus:border-brand-terracotta focus:outline-none"
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="np-name" className="text-[12px] font-semibold text-on-surface">
                  Nome do produto
                </label>
                <input
                  id="np-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="np-cat" className="text-[12px] font-semibold text-on-surface">
                    Categoria
                  </label>
                  <select
                    id="np-cat"
                    required
                    value={form.categoryId}
                    onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[13px] text-on-surface focus:border-brand-terracotta focus:outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="np-wh" className="text-[12px] font-semibold text-on-surface">
                    Depósito
                  </label>
                  <select
                    id="np-wh"
                    required
                    value={form.warehouseId}
                    onChange={(e) => setForm({ ...form, warehouseId: e.target.value })}
                    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[13px] text-on-surface focus:border-brand-terracotta focus:outline-none"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="np-qty" className="text-[12px] font-semibold text-on-surface">
                    Saldo inicial
                  </label>
                  <NumberInput
                    id="np-qty"
                    min={0}
                    step={1}
                    value={form.initialQty}
                    onChange={(e) => setForm({ ...form, initialQty: e.target.value })}
                    wrapperClassName="w-full"
                    className="w-full h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="np-min" className="text-[12px] font-semibold text-on-surface">
                    Estoque mínimo
                  </label>
                  <NumberInput
                    id="np-min"
                    min={0}
                    step={1}
                    value={form.minStock}
                    onChange={(e) => setForm({ ...form, minStock: e.target.value })}
                    wrapperClassName="w-full"
                    className="w-full h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
                  />
                </div>
              </div>

              {formError && (
                <p
                  role="alert"
                  className="rounded-lg bg-error-container text-on-error-container px-3 py-2 text-[12px] font-medium"
                >
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setNewModalOpen(false)}
                  className="h-10 px-4 rounded-lg border border-outline-variant text-[13px] font-semibold text-on-surface"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-primary hover:bg-primary-hover disabled:opacity-70 text-on-primary text-[13px] font-semibold"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Cadastrar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
