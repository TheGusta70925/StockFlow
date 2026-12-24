import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Box, ClipboardCheck, LayoutGrid, Loader2 } from 'lucide-react';
import { StatusTag } from '../../components/StatusTag';
import { ApiError, apiFetch } from '../../lib/api';

const MOVEMENT_TYPE_META = {
  IN: { label: 'Entrada', tone: 'success', sign: '+' },
  ADJUSTMENT_IN: { label: 'Ajuste +', tone: 'success', sign: '+' },
  TRANSFER_IN: { label: 'Transf. Entrada', tone: 'success', sign: '+' },
  OUT: { label: 'Saída', tone: 'brand', sign: '-' },
  ADJUSTMENT_OUT: { label: 'Ajuste -', tone: 'brand', sign: '-' },
  TRANSFER_OUT: { label: 'Transf. Saída', tone: 'brand', sign: '-' },
};

function formatNumber(n) {
  return Number(n ?? 0).toLocaleString('pt-BR');
}

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDayLabel(dayStr, period) {
  if (period === '7d') {
    const dt = new Date(`${dayStr}T12:00:00`);
    const weekday = dt.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
    return weekday.charAt(0).toUpperCase() + weekday.slice(1);
  }
  return dayStr;
}

export function DashboardView({
  warehouseId,
  warehouseName,
  period,
  refreshKey,
  onChangePeriod,
  onViewAlerts,
  onViewHistory,
  onQuickRestock,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [hoveredBarIndex, setHoveredBarIndex] = useState(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ period });
      if (warehouseId) params.set('warehouseId', warehouseId);
      const res = await apiFetch(`/dashboard/summary?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Não foi possível carregar o resumo do dashboard.',
      );
    } finally {
      setLoading(false);
    }
  }, [period, warehouseId]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary, refreshKey]);

  const kpis = data?.kpis ?? {
    activeSkus: 0,
    onHandUnits: 0,
    reservedOrders: 0,
    reservedUnits: 0,
    alertsCount: 0,
  };
  const criticalAlerts = data?.criticalAlerts ?? [];
  const recentMovements = data?.recentMovements ?? [];
  const chartSeries = useMemo(() => {
    const rawSeries = data?.chartSeries ?? [];
    if (period !== '30d' || rawSeries.length === 0) {
      return rawSeries;
    }

    const weeksCount = 4;
    const grouped = [];
    for (let w = 0; w < weeksCount; w += 1) {
      const start = Math.floor((w * rawSeries.length) / weeksCount);
      const end = Math.floor(((w + 1) * rawSeries.length) / weeksCount);
      const slice = rawSeries.slice(start, end);
      grouped.push({
        day: `Sem ${w + 1}`,
        entradas: slice.reduce((acc, d) => acc + (d.entradas ?? 0), 0),
        saidas: slice.reduce((acc, d) => acc + (d.saidas ?? 0), 0),
      });
    }
    return grouped;
  }, [data, period]);

  const chartStats = useMemo(() => {
    const maxVal = Math.max(
      10,
      ...chartSeries.flatMap((d) => [d.entradas ?? 0, d.saidas ?? 0]),
    );
    const totalEntradas = chartSeries.reduce((acc, d) => acc + (d.entradas ?? 0), 0);
    const totalSaidas = chartSeries.reduce((acc, d) => acc + (d.saidas ?? 0), 0);
    return { maxVal, totalEntradas, totalSaidas };
  }, [chartSeries]);

  const yTicks = [
    chartStats.maxVal,
    Math.round(chartStats.maxVal * 0.66),
    Math.round(chartStats.maxVal * 0.33),
    0,
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* Page Heading & Period Toggle */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[34px] tracking-[-0.25px] text-on-surface">
            Dashboard
          </h1>
          <p className="text-[14px] text-on-surface-variant">
            Visão real do estoque · {warehouseName}
          </p>
        </div>

        <div
          role="group"
          aria-label="Selecionar período do gráfico"
          className="inline-flex items-center p-1 rounded-lg bg-surface-container border border-outline-variant shrink-0"
        >
          {[
            { key: '7d', label: '7 dias' },
            { key: '30d', label: '30 dias' },
          ].map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => onChangePeriod(opt.key)}
              className={`px-3.5 py-1.5 rounded-md text-[13px] font-semibold transition-colors whitespace-nowrap ${period === opt.key
                ? 'bg-primary text-on-primary shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
                }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-error-container text-on-error-container px-4 py-3 text-[13px] font-medium flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button type="button" onClick={() => void loadSummary()} className="underline font-semibold">
            Tentar novamente
          </button>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <article className="rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex items-start gap-4">
          <div className="w-11 h-11 rounded-lg bg-brand-terracotta bg-gradient-to-br from-white/25 via-transparent to-transparent text-on-brand-terracotta flex items-center justify-center shrink-0">
            <Box className="w-5 h-5" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[12px] font-medium text-on-surface-variant">SKUs Ativos</span>
            <span className="font-headline text-[30px] leading-[36px] text-on-surface tabular-nums">
              {loading ? '—' : formatNumber(kpis.activeSkus)}
            </span>
            <span className="text-[12px] text-on-surface-variant mt-0.5">
              Produtos ativos no catálogo
            </span>
          </div>
        </article>

        <article className="rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex items-start gap-4">
          <div className="w-11 h-11 rounded-lg bg-brand-terracotta bg-gradient-to-br from-white/25 via-transparent to-transparent text-on-brand-terracotta flex items-center justify-center shrink-0">
            <LayoutGrid className="w-5 h-5" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[12px] font-medium text-on-surface-variant">
              Unidades Físicas
            </span>
            <span className="font-headline text-[30px] leading-[36px] text-on-surface tabular-nums">
              {loading ? '—' : formatNumber(kpis.onHandUnits)}
            </span>
            <span className="text-[12px] text-on-surface-variant mt-0.5">
              {warehouseName}
            </span>
          </div>
        </article>

        <article className="rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex items-start gap-4">
          <div className="w-11 h-11 rounded-lg bg-brand-terracotta bg-gradient-to-br from-white/25 via-transparent to-transparent text-on-brand-terracotta flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[12px] font-medium text-on-surface-variant">
              Retiradas em Aberto
            </span>
            <span className="font-headline text-[30px] leading-[36px] text-on-surface tabular-nums">
              {loading ? '—' : formatNumber(kpis.reservedOrders)}
            </span>
            <span className="text-[12px] text-on-surface-variant mt-0.5 tabular-nums">
              {formatNumber(kpis.reservedUnits)} un. reservadas
            </span>
          </div>
        </article>

        <button
          type="button"
          onClick={onViewAlerts}
          className="rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex items-start gap-4 text-left hover:border-brand-terracotta/60 transition-colors"
        >
          <div className="w-11 h-11 rounded-lg bg-brand-terracotta bg-gradient-to-br from-white/25 via-transparent to-transparent text-on-brand-terracotta flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[12px] font-medium text-on-surface-variant">
              Alertas de Estoque
            </span>
            <span className="font-headline text-[30px] leading-[36px] text-on-surface tabular-nums">
              {loading ? '—' : formatNumber(kpis.alertsCount)}
            </span>
            <span className="text-[12px] text-on-surface-variant mt-0.5">
              Itens abaixo do mínimo
            </span>
          </div>
        </button>
      </section>

      {/* Main Row: Chart & Critical Alerts */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <article className="xl:col-span-7 rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-semibold text-on-surface">Entradas vs. Saídas</h2>
              <p className="text-[12px] text-on-surface-variant">
                Últimos {period === '30d' ? '30 dias' : '7 dias'}
              </p>
            </div>
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-on-surface">
                <span className="w-3 h-3 rounded-sm bg-brand-terracotta inline-block" />
                Entradas
              </span>
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-on-surface">
                <span className="w-3 h-3 rounded-sm bg-chart-outbound inline-block" />
                Saídas
              </span>
            </div>
          </div>

          <div className="flex flex-col">
            {loading ? (
            <div className="h-48 flex items-center justify-center text-on-surface-variant gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-brand-terracotta" />
              <span className="text-[13px]">Carregando gráfico...</span>
            </div>
          ) : (
            <div className="relative flex gap-3 pt-4">
              <div className="flex flex-col justify-between h-40 text-[11px] text-on-surface-variant tabular-nums shrink-0 pb-1">
                {yTicks.map((t, i) => (
                  <span key={`${t}-${i}`}>{t}</span>
                ))}
              </div>
              <div className="flex-1 flex items-end justify-between gap-0 overflow-x-auto pb-1">
                {chartSeries.map((datum, idx) => {
                  const inPct = Math.min(100, Math.round(((datum.entradas ?? 0) / chartStats.maxVal) * 100));
                  const outPct = Math.min(100, Math.round(((datum.saidas ?? 0) / chartStats.maxVal) * 100));
                  const isHovered = hoveredBarIndex === idx;
                  return (
                    <div
                      key={datum.day}
                      onMouseEnter={() => setHoveredBarIndex(idx)}
                      onMouseLeave={() => setHoveredBarIndex(null)}
                      className="relative flex flex-col items-center gap-2 flex-1 min-w-[28px]"
                    >
                      {isHovered && (
                        <div className="absolute -top-8 left-1/2 -translate-x-1/2 z-10 px-2 py-1 rounded-md bg-on-surface text-surface text-[11px] whitespace-nowrap shadow-md tabular-nums">
                          +{datum.entradas} / -{datum.saidas}
                        </div>
                      )}
                      <div className="flex items-end gap-1 h-40 w-full justify-center px-0.5 border-b border-outline-variant">
                        <div
                          className={`w-3 sm:w-4 bg-brand-terracotta bg-gradient-to-br from-white/25 via-transparent to-transparent rounded-t-sm transition-[height,opacity] duration-200 ${hoveredBarIndex !== null && !isHovered ? 'opacity-65' : 'opacity-100'}`}
                          style={{ height: `${inPct}%` }}
                        />
                        <div
                          className={`w-3 sm:w-4 bg-chart-outbound bg-gradient-to-tl from-black/35 via-transparent to-transparent rounded-t-sm transition-[height,opacity] duration-200 ${hoveredBarIndex !== null && !isHovered ? 'opacity-65' : 'opacity-100'}`}
                          style={{ height: `${outPct}%` }}
                        />
                      </div>
                      <span className="text-[11px] text-on-surface-variant whitespace-nowrap">
                        {formatDayLabel(datum.day, period)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-6 pt-3 border-t border-outline-variant text-[12px]">
            <div>
              <span className="text-on-surface-variant">Total Entradas: </span>
              <span className="font-semibold text-success tabular-nums">
                +{formatNumber(chartStats.totalEntradas)}
              </span>
            </div>
            <div>
              <span className="text-on-surface-variant">Total Saídas: </span>
              <span className="font-semibold text-brand-terracotta tabular-nums">
                -{formatNumber(chartStats.totalSaidas)}
              </span>
            </div>
          </div>
          </div>
        </article>

        {/* Critical Alerts Top 5 */}
        <article className="xl:col-span-5 rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[18px] font-semibold text-on-surface">
              Alertas Críticos (Top 5)
            </h2>
            <button
              type="button"
              onClick={onViewAlerts}
              className="text-[12px] font-semibold text-brand-terracotta hover:underline whitespace-nowrap"
            >
              Ver todos
            </button>
          </div>

          {loading ? (
            <div className="py-12 flex items-center justify-center text-on-surface-variant gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-brand-terracotta" />
            </div>
          ) : criticalAlerts.length === 0 ? (
            <div className="py-10 text-center flex flex-col items-center gap-1">
              <p className="text-[14px] font-semibold text-on-surface">
                Nenhum item em alerta
              </p>
              <p className="text-[12px] text-on-surface-variant">
                Todos os produtos com saldo em {warehouseName} estão acima do mínimo.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-outline-variant/60">
              {criticalAlerts.map((item) => {
                const isOut = item.stockStatus === 'OUT_OF_STOCK';
                return (
                  <li
                    key={`${item.productId}-${item.warehouseId}`}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="text-[13px] font-semibold text-on-surface truncate">
                        {item.productName}
                      </span>
                      <span className="text-[11px] text-on-surface-variant font-mono truncate">
                        {item.sku} · {item.warehouseName}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden sm:inline text-[12px] text-on-surface-variant tabular-nums">
                        {item.availableQty} / {item.minStock} {item.unit}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onQuickRestock({
                            productId: item.productId,
                            sku: item.sku,
                            productName: item.productName,
                            warehouseId: item.warehouseId,
                            warehouseName: item.warehouseName,
                            availableQty: item.availableQty,
                            unit: item.unit,
                          })
                        }
                        title="Repor estoque rapidamente"
                        className="inline-flex items-center justify-start min-w-[100px] py-1 hover:opacity-80 transition-opacity"
                      >
                        <StatusTag
                          tone={isOut ? 'error' : 'warning'}
                          label={isOut ? 'Esgotado' : 'Estoque baixo'}
                        />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </article>
      </section>

      {/* Bottom Row: Recent Movements Top 10 */}
      <section className="rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[18px] font-semibold text-on-surface">
            Movimentações Recentes (Top 10)
          </h2>
          <button
            type="button"
            onClick={onViewHistory}
            className="text-[12px] font-semibold text-brand-terracotta hover:underline whitespace-nowrap"
          >
            Ver histórico completo
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant text-[12px] font-semibold text-on-surface-variant">
                <th className="py-2.5 px-2.5">Data/Hora</th>
                <th className="py-2.5 px-2.5">Tipo</th>
                <th className="py-2.5 px-2.5">Produto / SKU</th>
                <th className="py-2.5 px-2.5">Depósito</th>
                <th className="py-2.5 px-2.5 text-right">Qtd.</th>
                <th className="py-2.5 px-2.5 text-center">Saldo (Antes → Depois)</th>
                <th className="py-2.5 px-2.5">Responsável</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[13px] text-on-surface-variant">
                    Carregando movimentações...
                  </td>
                </tr>
              ) : recentMovements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[13px] text-on-surface-variant">
                    Nenhuma movimentação registrada em {warehouseName}.
                  </td>
                </tr>
              ) : (
                recentMovements.map((mov) => {
                  const meta = MOVEMENT_TYPE_META[mov.type] ?? {
                    label: mov.type,
                    tone: 'neutral',
                    sign: '',
                  };
                  return (
                    <tr
                      key={mov.id}
                      className="border-b border-outline-variant/60 last:border-b-0 text-[13px]"
                    >
                      <td className="py-3 px-2.5 text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                        {formatDateTime(mov.createdAt)}
                      </td>
                      <td className="py-3 px-2.5">
                        <StatusTag tone={meta.tone} label={meta.label} />
                      </td>
                      <td className="py-3 px-2.5">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="font-semibold text-on-surface">{mov.productName}</span>
                          <span className="font-mono text-[11px] text-on-surface-variant">
                            {mov.sku}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-2.5 text-on-surface-variant whitespace-nowrap">
                        {mov.warehouseName}
                      </td>
                      <td
                        className={`py-3 px-2.5 text-right font-semibold tabular-nums whitespace-nowrap ${meta.sign === '+' ? 'text-success' : 'text-brand-terracotta'
                          }`}
                      >
                        {meta.sign}
                        {mov.quantity}
                      </td>
                      <td className="py-3 px-2.5 text-center text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                        {mov.balanceBefore} → {mov.balanceAfter}
                      </td>
                      <td className="py-3 px-2.5 text-on-surface-variant whitespace-nowrap">
                        {mov.performedByName}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
