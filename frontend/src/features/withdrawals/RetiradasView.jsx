import { useMemo, useState } from "react";
import { Check, CheckCheck, Plus, XCircle } from "lucide-react";
const STATUS_LABELS = {
  pendente: "Pendente",
  aprovada: "Aprovada",
  concluida: "Conclu\xEDda",
  cancelada: "Cancelada"
};
const STATUS_STYLES = {
  pendente: "bg-warning text-on-warning",
  aprovada: "bg-nav-active-bg text-on-nav-active-bg",
  concluida: "bg-success text-on-success",
  cancelada: "bg-surface-high text-on-surface-variant"
};
function RetiradasView({
  withdrawals,
  warehouse,
  globalSearch,
  onOpenNovaRetirada,
  onApprove,
  onComplete,
  onCancel
}) {
  const [statusFilter, setStatusFilter] = useState("pendente");
  const normalizedQuery = globalSearch.trim().toLowerCase();
  const scoped = useMemo(() => {
    return withdrawals.filter(
      (w) => warehouse === "Todos os Dep\xF3sitos" ? true : w.warehouse === warehouse
    );
  }, [withdrawals, warehouse]);
  const counts = useMemo(() => {
    return {
      todas: scoped.length,
      pendente: scoped.filter((w) => w.status === "pendente").length,
      aprovada: scoped.filter((w) => w.status === "aprovada").length,
      concluida: scoped.filter((w) => w.status === "concluida").length,
      cancelada: scoped.filter((w) => w.status === "cancelada").length
    };
  }, [scoped]);
  const filtered = useMemo(() => {
    return scoped.filter((w) => {
      if (statusFilter !== "todas" && w.status !== statusFilter) return false;
      if (normalizedQuery) {
        return w.code.toLowerCase().includes(normalizedQuery) || w.productName.toLowerCase().includes(normalizedQuery) || w.sku.toLowerCase().includes(normalizedQuery) || w.requester.toLowerCase().includes(normalizedQuery) || w.department.toLowerCase().includes(normalizedQuery);
      }
      return true;
    });
  }, [scoped, statusFilter, normalizedQuery]);
  const tabs = [
    { key: "pendente", label: `Pendentes (${counts.pendente})` },
    { key: "aprovada", label: `Aprovadas (${counts.aprovada})` },
    { key: "concluida", label: `Conclu\xEDdas (${counts.concluida})` },
    { key: "cancelada", label: `Canceladas (${counts.cancelada})` },
    { key: "todas", label: `Todas (${counts.todas})` }
  ];
  return <div className="flex flex-col gap-5">
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[34px] text-on-surface">
            Retiradas
          </h1>
          <p className="text-[14px] text-on-surface-variant">
            Gerencie solicitações de saída e aprovações em {warehouse}
          </p>
        </div>

        <button
    type="button"
    onClick={onOpenNovaRetirada}
    className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-[14px] font-semibold transition-colors whitespace-nowrap shrink-0"
  >
          <Plus className="w-4 h-4" />
          Nova Retirada
        </button>
      </section>

      <section className="rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex flex-col gap-4">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-surface-low border border-outline-variant overflow-x-auto no-scrollbar w-fit max-w-full">
          {tabs.map((tab) => {
    const active = statusFilter === tab.key;
    return <button
      key={tab.key}
      type="button"
      onClick={() => setStatusFilter(tab.key)}
      className={`px-3 py-1.5 rounded-md text-[12px] font-semibold transition-colors tabular-nums whitespace-nowrap shrink-0 ${active ? "bg-surface-lowest text-on-nav-active-bg shadow-xs" : "text-on-surface-variant hover:text-on-surface"}`}
    >
                {tab.label}
              </button>;
  })}
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-outline-variant text-on-surface-variant text-[12px] font-semibold">
                <th scope="col" className="py-2.5 px-2.5">Código</th>
                <th scope="col" className="py-2.5 px-2.5">Data/Hora</th>
                <th scope="col" className="py-2.5 px-2.5">Produto / SKU</th>
                <th scope="col" className="py-2.5 px-2.5">Depósito</th>
                <th scope="col" className="py-2.5 px-2.5 text-right">Qtd.</th>
                <th scope="col" className="py-2.5 px-2.5">Solicitante</th>
                <th scope="col" className="py-2.5 px-2.5 text-center">Status</th>
                <th scope="col" className="py-2.5 px-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filtered.length === 0 ? <tr>
                  <td colSpan={8} className="py-10 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <p className="text-[14px] font-semibold text-on-surface">
                        Nenhuma solicitação nesta fila
                      </p>
                      <p className="text-[12px] text-on-surface-variant">
                        Troque a aba de status ou registre uma nova retirada.
                      </p>
                    </div>
                  </td>
                </tr> : filtered.map((item) => <tr key={item.id} className="hover:bg-surface-low transition-colors">
                    <td className="py-3 px-2.5 font-mono text-[12px] font-semibold text-on-surface whitespace-nowrap">
                      {item.code}
                    </td>
                    <td className="py-3 px-2.5 text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                      {item.createdAt}
                    </td>
                    <td className="py-3 px-2.5">
                      <div className="flex flex-col">
                        <span className="text-[13px] font-semibold text-on-surface">
                          {item.productName}
                        </span>
                        <span className="font-mono text-[11px] text-on-surface-variant">
                          SKU: {item.sku}
                          {item.note ? ` \xB7 ${item.note}` : ""}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-2.5 text-[12px] text-on-surface-variant whitespace-nowrap">
                      {item.warehouse}
                    </td>
                    <td className="py-3 px-2.5 text-right text-[13px] font-semibold text-brand-terracotta tabular-nums">
                      -{item.quantity}
                    </td>
                    <td className="py-3 px-2.5">
                      <div className="flex flex-col text-[12px]">
                        <span className="text-on-surface font-medium">{item.requester}</span>
                        <span className="text-on-surface-variant">{item.department}</span>
                      </div>
                    </td>
                    <td className="py-3 px-2.5 text-center">
                      <span
    className={`inline-flex items-center justify-center min-w-[82px] px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${STATUS_STYLES[item.status]}`}
  >
                        {STATUS_LABELS[item.status]}
                      </span>
                    </td>
                    <td className="py-3 px-2.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {item.status === "pendente" && <button
    type="button"
    onClick={() => onApprove(item.id)}
    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-outline-variant bg-surface-lowest hover:bg-nav-active-bg hover:text-on-nav-active-bg text-[12px] font-medium text-on-surface transition-colors whitespace-nowrap shrink-0"
  >
                            <Check className="w-3.5 h-3.5" />
                            Aprovar
                          </button>}
                        {(item.status === "pendente" || item.status === "aprovada") && <>
                            <button
    type="button"
    onClick={() => onComplete(item.id)}
    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md bg-primary hover:bg-primary-hover text-on-primary text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0"
  >
                              <CheckCheck className="w-3.5 h-3.5" />
                              Concluir
                            </button>
                            <button
    type="button"
    onClick={() => onCancel(item.id)}
    aria-label={`Cancelar ${item.code}`}
    className="w-8 h-8 rounded-md border border-transparent hover:border-error/30 hover:bg-error-container/40 text-on-surface-variant hover:text-error flex items-center justify-center transition-colors shrink-0"
  >
                              <XCircle className="w-4 h-4" />
                            </button>
                          </>}
                        {(item.status === "concluida" || item.status === "cancelada") && <span className="text-[12px] text-on-surface-variant">—</span>}
                      </div>
                    </td>
                  </tr>)}
            </tbody>
          </table>
        </div>
      </section>
    </div>;
}
export {
  RetiradasView
};
