import { useState } from "react";
import {
  AlertTriangle,
  ArrowUp,
  Box,
  ClipboardCheck,
  LayoutGrid
} from "lucide-react";
import {
  CHART_SERIES,
  formatBRNumber,
  getProductStatus,
  WAREHOUSE_KPI_BASELINES
} from "../../data/seedData";
import { ProductThumb } from "../../components/ProductThumb";
function DashboardView({
  products,
  movements,
  warehouse,
  period,
  searchQuery,
  onChangePeriod,
  onViewAlerts,
  onViewHistory,
  onQuickRestock,
  onOpenNovaRetirada,
  kpiAdjustments
}) {
  const [hoveredBarIndex, setHoveredBarIndex] = useState(null);
  const baseline = WAREHOUSE_KPI_BASELINES[warehouse];
  const chartPack = CHART_SERIES[warehouse][period];
  const warehouseProducts = warehouse === "Todos os Dep\xF3sitos" ? products : products.filter((p) => p.warehouse === warehouse);
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const criticalPool = warehouseProducts.filter((p) => getProductStatus(p) !== "normal").sort((a, b) => {
    const aOut = a.quantity <= 0 ? 0 : 1;
    const bOut = b.quantity <= 0 ? 0 : 1;
    if (aOut !== bOut) return aOut - bOut;
    return a.quantity / Math.max(a.minStock, 1) - b.quantity / Math.max(b.minStock, 1);
  });
  const fallbackAlerts = criticalPool.length > 0 ? criticalPool : products.filter((p) => getProductStatus(p) !== "normal").sort((a, b) => a.quantity - b.quantity);
  const filteredAlerts = normalizedQuery ? fallbackAlerts.filter(
    (p) => p.name.toLowerCase().includes(normalizedQuery) || p.sku.toLowerCase().includes(normalizedQuery)
  ) : fallbackAlerts;
  const top5Alerts = filteredAlerts.slice(0, 5);
  const liveLowCount = warehouseProducts.filter((p) => getProductStatus(p) !== "normal").length;
  const initialLowInWarehouse = warehouse === "Dep\xF3sito Central" ? 6 : warehouse === "Dep\xF3sito 2" ? 3 : 9;
  const alertCount = Math.max(0, baseline.alerts + (liveLowCount - initialLowInWarehouse));
  const visibleMovements = movements.filter((m) => warehouse === "Todos os Dep\xF3sitos" ? true : m.warehouse === warehouse || warehouse === "Dep\xF3sito Central").filter((m) => {
    if (!normalizedQuery) return true;
    return m.productName.toLowerCase().includes(normalizedQuery) || m.sku.toLowerCase().includes(normalizedQuery) || m.reference.toLowerCase().includes(normalizedQuery) || m.responsible.toLowerCase().includes(normalizedQuery);
  }).slice(0, 10);
  const dashboardMovements = warehouse === "Dep\xF3sito Central" ? movements.filter((m) => {
    if (!normalizedQuery) return true;
    return m.productName.toLowerCase().includes(normalizedQuery) || m.sku.toLowerCase().includes(normalizedQuery) || m.reference.toLowerCase().includes(normalizedQuery) || m.responsible.toLowerCase().includes(normalizedQuery);
  }).slice(0, 10) : visibleMovements;
  const displaySkus = baseline.skus + kpiAdjustments.skusDelta;
  const displayUnits = Math.max(0, baseline.units + kpiAdjustments.unitsDelta);
  const displayReserves = Math.max(0, baseline.reserves + kpiAdjustments.reservesDelta);
  const totalEntradas = chartPack.totalEntradas + kpiAdjustments.extraEntries;
  const totalSaidas = chartPack.totalSaidas + kpiAdjustments.extraExits;
  return <div className="flex flex-col gap-5">
      {
    /* Page Heading & Period Toggle */
  }
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[34px] tracking-[-0.25px] text-on-surface text-balance">
            Dashboard
          </h1>
          <p className="text-[14px] text-on-surface-variant">
            Visão geral do seu estoque em tempo real
          </p>
        </div>

        <div
    role="group"
    aria-label="Período de análise"
    className="inline-flex items-center p-1 rounded-lg bg-surface-lowest border border-outline-variant gap-1"
  >
          {["7d", "30d"].map((key) => {
    const active = period === key;
    return <button
      key={key}
      type="button"
      aria-pressed={active}
      onClick={() => onChangePeriod(key)}
      className={`px-4 py-1.5 rounded-md text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 ${active ? "bg-nav-active-bg text-on-nav-active-bg" : "text-on-surface-variant hover:text-on-surface"}`}
    >
                {key === "7d" ? "7 dias" : "30 dias"}
              </button>;
  })}
        </div>
      </section>

      {
    /* KPI Metrics Row */
  }
      <section
    aria-label="Indicadores principais"
    className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch"
  >
        <article className="h-full rounded-xl bg-surface-lowest border border-outline-variant p-4 sf-card-shadow flex items-center gap-4">
          <div className="w-11 h-11 rounded-lg bg-brand-terracotta text-on-brand-terracotta flex items-center justify-center shrink-0">
            <Box className="w-5 h-5" strokeWidth={2} />
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <span className="text-[12px] font-semibold text-on-surface-variant">
              SKUs Ativos
            </span>
            <span className="font-headline text-[28px] leading-none text-on-surface tabular-nums">
              {formatBRNumber(displaySkus)}
            </span>
            <span className="inline-flex items-center gap-0.5 text-[12px] font-medium text-success tabular-nums">
              {baseline.skuDelta} vs período anterior
              <ArrowUp className="w-3 h-3 shrink-0" />
            </span>
          </div>
        </article>

        <article className="h-full rounded-xl bg-surface-lowest border border-outline-variant p-4 sf-card-shadow flex items-center gap-4">
          <div className="w-11 h-11 rounded-lg bg-brand-terracotta text-on-brand-terracotta flex items-center justify-center shrink-0">
            <LayoutGrid className="w-5 h-5" strokeWidth={2} />
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <span className="text-[12px] font-semibold text-on-surface-variant">
              Unidades Físicas
            </span>
            <span className="font-headline text-[28px] leading-none text-on-surface tabular-nums">
              {formatBRNumber(displayUnits)}
            </span>
            <span className="inline-flex items-center gap-0.5 text-[12px] font-medium text-success tabular-nums">
              {baseline.unitDelta} vs período anterior
              <ArrowUp className="w-3 h-3 shrink-0" />
            </span>
          </div>
        </article>

        <article className="h-full rounded-xl bg-surface-lowest border border-outline-variant p-4 sf-card-shadow flex items-center gap-4">
          <div className="w-11 h-11 rounded-lg bg-brand-terracotta text-on-brand-terracotta flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5" strokeWidth={2} />
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <span className="text-[12px] font-semibold text-on-surface-variant">
              Reservas Ativas
            </span>
            <span className="font-headline text-[28px] leading-none text-on-surface tabular-nums">
              {formatBRNumber(displayReserves)}
            </span>
            <span className="inline-flex items-center gap-0.5 text-[12px] font-medium text-success tabular-nums">
              {baseline.resDelta} vs período anterior
              <ArrowUp className="w-3 h-3 shrink-0" />
            </span>
          </div>
        </article>

        <button
    type="button"
    onClick={onViewAlerts}
    className="h-full text-left rounded-xl bg-alert-surface border border-outline-variant p-4 flex items-center gap-4 hover:border-error transition-colors cursor-pointer"
  >
          <div className="w-11 h-11 rounded-lg bg-surface-variant text-primary flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" strokeWidth={2} />
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <span className="text-[12px] font-semibold text-on-alert-surface">
              Alertas de Estoque
            </span>
            <span className="font-headline text-[28px] leading-none text-error tabular-nums">
              {formatBRNumber(alertCount)}
            </span>
            <span className="text-[12px] text-on-alert-surface">
              Itens abaixo do mínimo
            </span>
          </div>
        </button>
      </section>

      {
    /* Middle Analytical Row: Chart + Top 5 Critical Alerts */
  }
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {
    /* Left: Entradas vs. Saídas Bar Chart */
  }
        <article className="lg:col-span-6 h-full rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex flex-col justify-between gap-4">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <h2 className="text-[18px] font-semibold leading-6 text-on-surface">
                Entradas vs. Saídas
              </h2>
              <p className="text-[12px] text-on-surface-variant">{chartPack.subtitle}</p>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-brand-terracotta inline-block" aria-hidden="true" />
                <span className="text-[12px] font-semibold text-on-surface">Entradas</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-chart-outbound inline-block" aria-hidden="true" />
                <span className="text-[12px] font-semibold text-on-surface">Saídas</span>
              </div>
            </div>
          </header>

          {
    /* Grouped Bar Chart */
  }
          <div className="flex gap-2 items-end pt-4">
            <div className="flex flex-col justify-between h-48 pb-6 text-right pr-2 text-on-surface-variant text-[12px] tabular-nums select-none">
              <span>150</span>
              <span>100</span>
              <span>50</span>
              <span>0</span>
            </div>

            <div className="flex-1 relative">
              <div className="absolute inset-x-0 top-2 bottom-6 flex flex-col justify-between pointer-events-none">
                <div className="border-b border-outline-variant/60 w-full" />
                <div className="border-b border-outline-variant/60 w-full" />
                <div className="border-b border-outline-variant/60 w-full" />
                <div className="border-b border-outline-variant w-full" />
              </div>

              <div className="relative z-10 grid grid-cols-7 gap-2 items-end h-48 pt-2">
                {chartPack.data.map((datum, idx) => {
    const inPct = Math.min(100, Math.round(datum.entradas / chartPack.maxVal * 100));
    const outPct = Math.min(100, Math.round(datum.saidas / chartPack.maxVal * 100));
    const isHovered = hoveredBarIndex === idx;
    return <div
      key={datum.label}
      onMouseEnter={() => setHoveredBarIndex(idx)}
      onMouseLeave={() => setHoveredBarIndex(null)}
      onFocus={() => setHoveredBarIndex(idx)}
      onBlur={() => setHoveredBarIndex(null)}
      tabIndex={0}
      aria-label={`${datum.label}: ${datum.entradas} entradas, ${datum.saidas} sa\xEDdas`}
      className="relative flex flex-col items-center gap-1.5 h-full justify-end rounded-md focus-visible:outline-offset-0 cursor-default"
    >
                      {isHovered && <div className="absolute -top-11 left-1/2 -translate-x-1/2 z-20 px-2.5 py-1.5 rounded-lg bg-on-surface text-surface-lowest text-[11px] font-medium whitespace-nowrap shadow-md pointer-events-none tabular-nums">
                          <span>{datum.label}: </span>
                          <span className="font-semibold">+{datum.entradas}</span>
                          <span> / </span>
                          <span className="font-semibold">-{datum.saidas}</span>
                        </div>}
                      <div className="flex items-end gap-1 h-40 w-full justify-center">
                        <div
      className={`w-3 sm:w-4 bg-brand-terracotta rounded-t-sm transition-[height,opacity] duration-200 ${hoveredBarIndex !== null && !isHovered ? "opacity-65" : "opacity-100"}`}
      style={{ height: `${inPct}%` }}
    />
                        <div
      className={`w-3 sm:w-4 bg-chart-outbound rounded-t-sm transition-[height,opacity] duration-200 ${hoveredBarIndex !== null && !isHovered ? "opacity-65" : "opacity-100"}`}
      style={{ height: `${outPct}%` }}
    />
                      </div>
                      <span className="text-[12px] text-on-surface-variant">{datum.label}</span>
                    </div>;
  })}
              </div>
            </div>
          </div>

          <footer className="grid grid-cols-2 border-t border-outline-variant pt-4">
            <div className="flex flex-col items-center justify-center border-r border-outline-variant pr-4">
              <span className="text-[12px] text-on-surface-variant">Entradas</span>
              <div className="flex items-baseline gap-1.5">
                <span className="font-headline text-[22px] leading-7 text-brand-terracotta tabular-nums">
                  {formatBRNumber(totalEntradas)}
                </span>
                <span className="text-[12px] font-semibold text-success tabular-nums">
                  {chartPack.deltaEntradas}
                </span>
              </div>
            </div>
            <div className="flex flex-col items-center justify-center pl-4">
              <span className="text-[12px] text-on-surface-variant">Saídas</span>
              <div className="flex items-baseline gap-1.5">
                <span className="font-headline text-[22px] leading-7 text-on-surface tabular-nums">
                  {formatBRNumber(totalSaidas)}
                </span>
                <span className="text-[12px] font-semibold text-success tabular-nums">
                  {chartPack.deltaSaidas}
                </span>
              </div>
            </div>
          </footer>
        </article>

        {
    /* Right: Alertas Críticos (Top 5) */
  }
        <article
    id="alertas-criticos"
    className="lg:col-span-6 h-full rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex flex-col gap-3"
  >
          <header className="flex items-center justify-between gap-3">
            <h2 className="text-[18px] font-semibold leading-6 text-on-surface">
              Alertas Críticos (Top 5)
            </h2>
            <button
    type="button"
    onClick={onViewAlerts}
    className="text-[12px] font-semibold text-primary hover:underline whitespace-nowrap shrink-0"
  >
              Ver todos
            </button>
          </header>

          {top5Alerts.length === 0 ? <div className="flex-1 flex flex-col items-center justify-center py-10 text-center gap-2">
              <p className="text-[14px] font-semibold text-on-surface">
                {normalizedQuery ? "Nenhum alerta encontrado para sua busca" : "Todos os produtos est\xE3o acima do m\xEDnimo"}
              </p>
              <p className="text-[12px] text-on-surface-variant">
                {normalizedQuery ? "Tente outro termo ou SKU." : "Seu estoque est\xE1 regularizado neste dep\xF3sito."}
              </p>
            </div> : <ul className="divide-y divide-outline-variant flex-1 flex flex-col justify-between">
              {top5Alerts.map((item) => {
    const status = getProductStatus(item);
    const isOut = status === "esgotado";
    return <li
      key={item.id}
      className="py-2.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
    >
                    <button
      type="button"
      onClick={() => onQuickRestock(item)}
      className="flex items-center gap-3 min-w-0 text-left group flex-1"
    >
                      <ProductThumb
      name={item.name}
      imageUrl={item.imageUrl}
      illustration={item.illustration}
    />
                      <div className="flex flex-col min-w-0">
                        <span className="text-[13px] font-semibold text-on-surface group-hover:text-primary transition-colors truncate">
                          {item.name}
                        </span>
                        <span className="font-mono text-[12px] text-on-surface-variant">
                          SKU: {item.sku}
                        </span>
                      </div>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden sm:inline text-[12px] text-on-surface-variant tabular-nums">
                        Saldo: {item.quantity} | Mínimo: {item.minStock}
                      </span>
                      <button
      type="button"
      onClick={() => onQuickRestock(item)}
      title="Repor estoque rapidamente"
      className={`inline-flex items-center justify-center min-w-[72px] px-2.5 py-1 rounded-full text-[11px] font-semibold transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 ${isOut ? "bg-error text-on-error" : "bg-warning text-on-warning"}`}
    >
                        {isOut ? "Esgotado" : "Baixo"}
                      </button>
                    </div>
                  </li>;
  })}
            </ul>}
        </article>
      </section>

      {
    /* Bottom Row: Movimentações Recentes (Top 10) */
  }
      <section className="rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[18px] font-semibold leading-6 text-on-surface">
            Movimentações Recentes (Top 10)
          </h2>
          <button
    type="button"
    onClick={onViewHistory}
    className="text-[12px] font-semibold text-primary hover:underline whitespace-nowrap shrink-0"
  >
            Ver histórico completo
          </button>
        </header>

        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-outline-variant text-on-surface-variant text-[12px] font-semibold">
                <th scope="col" className="py-2.5 px-2.5 w-10">#</th>
                <th scope="col" className="py-2.5 px-2.5">Data/Hora</th>
                <th scope="col" className="py-2.5 px-2.5">Tipo</th>
                <th scope="col" className="py-2.5 px-2.5">Produto / SKU</th>
                <th scope="col" className="py-2.5 px-2.5">Depósito</th>
                <th scope="col" className="py-2.5 px-2.5 text-right">Quantidade</th>
                <th scope="col" className="py-2.5 px-2.5 text-center">Saldo Antes → Depois</th>
                <th scope="col" className="py-2.5 px-2.5">Referência</th>
                <th scope="col" className="py-2.5 px-2.5">Responsável</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {dashboardMovements.length === 0 ? <tr>
                  <td colSpan={9} className="py-10 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <p className="text-[14px] font-semibold text-on-surface">
                        Nenhuma movimentação encontrada
                      </p>
                      <p className="text-[12px] text-on-surface-variant">
                        Ajuste sua busca ou registre uma nova retirada.
                      </p>
                      <button
    type="button"
    onClick={() => onOpenNovaRetirada()}
    className="mt-1 px-4 py-2 rounded-lg bg-primary text-on-primary text-[13px] font-semibold hover:bg-primary-hover transition-colors"
  >
                        Nova Retirada
                      </button>
                    </div>
                  </td>
                </tr> : dashboardMovements.map((mov, index) => {
    const isEntry = mov.type === "entrada";
    return <tr
      key={mov.id}
      className="hover:bg-surface-low transition-colors"
    >
                      <td className="py-3 px-2.5 text-[12px] text-on-surface-variant tabular-nums">
                        {index + 1}
                      </td>
                      <td className="py-3 px-2.5 text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                        {mov.dateTime}
                      </td>
                      <td className="py-3 px-2.5">
                        <span
      className={`inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${isEntry ? "bg-success text-on-success" : "bg-brand-terracotta text-on-brand-terracotta"}`}
    >
                          {isEntry ? "Entrada" : "Sa\xEDda"}
                        </span>
                      </td>
                      <td className="py-3 px-2.5">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="text-[13px] font-semibold text-on-surface">
                            {mov.productName}
                          </span>
                          <span className="font-mono text-[11px] text-on-surface-variant">
                            SKU: {mov.sku}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-2.5 text-[12px] text-on-surface-variant whitespace-nowrap">
                        {mov.warehouse}
                      </td>
                      <td
      className={`py-3 px-2.5 text-right text-[13px] font-semibold tabular-nums whitespace-nowrap ${isEntry ? "text-success" : "text-brand-terracotta"}`}
    >
                        {isEntry ? `+${mov.quantity}` : `-${mov.quantity}`}
                      </td>
                      <td className="py-3 px-2.5 text-center text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                        {mov.balanceBefore} → {mov.balanceAfter}
                      </td>
                      <td className="py-3 px-2.5 font-mono text-[12px] text-on-surface whitespace-nowrap">
                        {mov.reference}
                      </td>
                      <td className="py-3 px-2.5 text-[12px] text-on-surface whitespace-nowrap">
                        {mov.responsible}
                      </td>
                    </tr>;
  })}
            </tbody>
          </table>
        </div>
      </section>
    </div>;
}
export {
  DashboardView
};
