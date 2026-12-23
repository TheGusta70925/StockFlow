import { useMemo, useState } from "react";
import { ArrowUpDown, Download, Search } from "lucide-react";
import { formatBRNumber } from "../../data/seedData";
function HistoricoView({ movements, warehouse, globalSearch }) {
  const [typeFilter, setTypeFilter] = useState("todos");
  const [localSearch, setLocalSearch] = useState("");
  const [sortAsc, setSortAsc] = useState(false);
  const effectiveSearch = (localSearch || globalSearch).trim().toLowerCase();
  const filtered = useMemo(() => {
    const list = movements.filter((m) => {
      if (warehouse !== "Todos os Dep\xF3sitos" && m.warehouse !== warehouse) return false;
      if (typeFilter !== "todos" && m.type !== typeFilter) return false;
      if (effectiveSearch) {
        const hit = m.productName.toLowerCase().includes(effectiveSearch) || m.sku.toLowerCase().includes(effectiveSearch) || m.reference.toLowerCase().includes(effectiveSearch) || m.responsible.toLowerCase().includes(effectiveSearch);
        if (!hit) return false;
      }
      return true;
    });
    return [...list].sort(
      (a, b) => sortAsc ? a.timestamp - b.timestamp : b.timestamp - a.timestamp
    );
  }, [movements, warehouse, typeFilter, effectiveSearch, sortAsc]);
  const totals = useMemo(() => {
    const entries = filtered.filter((m) => m.type === "entrada").reduce((acc, m) => acc + m.quantity, 0);
    const exits = filtered.filter((m) => m.type === "saida").reduce((acc, m) => acc + m.quantity, 0);
    return { entries, exits, net: entries - exits };
  }, [filtered]);
  const handleExportCsv = () => {
    const headers = [
      "ID",
      "Data/Hora",
      "Tipo",
      "Produto",
      "SKU",
      "Deposito",
      "Quantidade",
      "Saldo Antes",
      "Saldo Depois",
      "Referencia",
      "Responsavel"
    ];
    const rows = filtered.map((m) => [
      m.id,
      m.dateTime,
      m.type === "entrada" ? "Entrada" : "Sa\xEDda",
      `"${m.productName.replace(/"/g, '""')}"`,
      m.sku,
      m.warehouse,
      m.type === "entrada" ? m.quantity : -m.quantity,
      m.balanceBefore,
      m.balanceAfter,
      m.reference,
      `"${m.responsible.replace(/"/g, '""')}"`
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "stockflow-historico.csv";
    link.click();
    URL.revokeObjectURL(url);
  };
  return <div className="flex flex-col gap-5">
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[34px] text-on-surface">
            Histórico
          </h1>
          <p className="text-[14px] text-on-surface-variant">
            Registro auditável de entradas e saídas em {warehouse}
          </p>
        </div>

        <button
    type="button"
    onClick={handleExportCsv}
    disabled={filtered.length === 0}
    className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-outline-variant bg-surface-lowest hover:bg-surface-low text-on-surface text-[14px] font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
  >
          <Download className="w-4 h-4" />
          Exportar CSV
        </button>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl bg-surface-lowest border border-outline-variant p-4">
          <span className="text-[12px] text-on-surface-variant">Total de entradas</span>
          <p className="font-headline text-[24px] text-success tabular-nums mt-0.5">
            +{formatBRNumber(totals.entries)}
          </p>
        </div>
        <div className="rounded-xl bg-surface-lowest border border-outline-variant p-4">
          <span className="text-[12px] text-on-surface-variant">Total de saídas</span>
          <p className="font-headline text-[24px] text-brand-terracotta tabular-nums mt-0.5">
            -{formatBRNumber(totals.exits)}
          </p>
        </div>
        <div className="rounded-xl bg-surface-lowest border border-outline-variant p-4">
          <span className="text-[12px] text-on-surface-variant">Saldo líquido do filtro</span>
          <p className="font-headline text-[24px] text-on-surface tabular-nums mt-0.5">
            {totals.net >= 0 ? `+${formatBRNumber(totals.net)}` : formatBRNumber(totals.net)}
          </p>
        </div>
      </section>

      <section className="rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-surface-low border border-outline-variant">
            {["todos", "entrada", "saida"].map((key) => {
    const active = typeFilter === key;
    return <button
      key={key}
      type="button"
      onClick={() => setTypeFilter(key)}
      className={`px-3 py-1.5 rounded-md text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 ${active ? "bg-surface-lowest text-on-nav-active-bg shadow-xs" : "text-on-surface-variant hover:text-on-surface"}`}
    >
                  {key === "todos" ? "Todas" : key === "entrada" ? "Entradas" : "Sa\xEDdas"}
                </button>;
  })}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 px-3 h-9 rounded-lg bg-surface border border-outline-variant focus-within:border-brand-terracotta">
              <Search className="w-4 h-4 text-on-surface-variant shrink-0" />
              <input
    type="text"
    value={localSearch}
    onChange={(e) => setLocalSearch(e.target.value)}
    placeholder="Buscar referência, SKU..."
    aria-label="Buscar no histórico"
    className="bg-transparent text-[13px] text-on-surface placeholder:text-on-surface-variant focus:outline-none w-44 sm:w-56"
  />
            </div>

            <button
    type="button"
    onClick={() => setSortAsc((s) => !s)}
    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-outline-variant bg-surface text-[12px] font-semibold text-on-surface hover:bg-surface-low whitespace-nowrap shrink-0"
  >
              <ArrowUpDown className="w-3.5 h-3.5" />
              {sortAsc ? "Mais antigas" : "Mais recentes"}
            </button>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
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
              {filtered.length === 0 ? <tr>
                  <td colSpan={9} className="py-10 text-center text-[14px] text-on-surface-variant">
                    Nenhum registro encontrado para os filtros aplicados.
                  </td>
                </tr> : filtered.map((mov, idx) => {
    const isEntry = mov.type === "entrada";
    return <tr key={mov.id} className="hover:bg-surface-low transition-colors">
                      <td className="py-3 px-2.5 text-[12px] text-on-surface-variant tabular-nums">
                        {idx + 1}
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
                        <div className="flex flex-wrap items-baseline gap-x-2">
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
  HistoricoView
};
