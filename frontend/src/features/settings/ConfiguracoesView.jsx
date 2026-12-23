import { useState } from "react";
import { Moon, RotateCcw, Save, Sun } from "lucide-react";
import { WAREHOUSE_OPTIONS } from "../../data/seedData";
function ConfiguracoesView({
  settings,
  onUpdateSettings,
  onResetAllData
}) {
  const [draft, setDraft] = useState(settings);
  const [confirmReset, setConfirmReset] = useState(false);
  const handleSave = (e) => {
    e.preventDefault();
    onUpdateSettings(draft);
  };
  return <div className="flex flex-col gap-5 w-full max-w-4xl mx-auto">
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-[28px] leading-[34px] text-on-surface">
          Configurações
        </h1>
        <p className="text-[14px] text-on-surface-variant">
          Preferências de operação, aparência e perfil da conta
        </p>
      </section>

      <form onSubmit={handleSave} className="flex flex-col gap-5">
        {
    /* Appearance & Workspace */
  }
        <section className="rounded-xl bg-surface-lowest border border-outline-variant p-6 sf-card-shadow flex flex-col gap-5">
          <div>
            <h2 className="text-[18px] font-semibold text-on-surface">Aparência e Depósito</h2>
            <p className="text-[12px] text-on-surface-variant">
              Personalize o tema visual e o depósito exibido ao abrir o painel.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="flex flex-col gap-2">
              <span className="text-[12px] font-semibold text-on-surface">Tema da interface</span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
    type="button"
    onClick={() => {
      const next = { ...draft, theme: "light" };
      setDraft(next);
      onUpdateSettings(next);
    }}
    className={`flex items-center justify-center gap-2 h-11 rounded-lg border text-[13px] font-semibold transition-colors ${draft.theme === "light" ? "bg-nav-active-bg border-brand-terracotta text-on-nav-active-bg" : "bg-surface border-outline-variant text-on-surface-variant hover:text-on-surface"}`}
  >
                  <Sun className="w-4 h-4" />
                  Claro
                </button>
                <button
    type="button"
    onClick={() => {
      const next = { ...draft, theme: "dark" };
      setDraft(next);
      onUpdateSettings(next);
    }}
    className={`flex items-center justify-center gap-2 h-11 rounded-lg border text-[13px] font-semibold transition-colors ${draft.theme === "dark" ? "bg-nav-active-bg border-brand-terracotta text-on-nav-active-bg" : "bg-surface border-outline-variant text-on-surface-variant hover:text-on-surface"}`}
  >
                  <Moon className="w-4 h-4" />
                  Escuro
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label
    htmlFor="cfg-warehouse"
    className="text-[12px] font-semibold text-on-surface"
  >
                Depósito padrão
              </label>
              <select
    id="cfg-warehouse"
    value={draft.defaultWarehouse}
    onChange={(e) => setDraft({ ...draft, defaultWarehouse: e.target.value })}
    className="h-11 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
  >
                {WAREHOUSE_OPTIONS.map((wh) => <option key={wh} value={wh}>
                    {wh}
                  </option>)}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-outline-variant">
            <div className="flex flex-col">
              <span className="text-[14px] font-semibold text-on-surface">
                Alertas automáticos de estoque baixo
              </span>
              <span className="text-[12px] text-on-surface-variant">
                Destacar itens abaixo do estoque mínimo no Dashboard.
              </span>
            </div>
            <button
    type="button"
    role="switch"
    aria-checked={draft.lowStockAlerts}
    onClick={() => setDraft({ ...draft, lowStockAlerts: !draft.lowStockAlerts })}
    className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${draft.lowStockAlerts ? "bg-brand-terracotta" : "bg-surface-high border border-outline-variant"}`}
  >
              <span
    className={`block w-5 h-5 rounded-full bg-surface-lowest shadow-xs transition-transform ${draft.lowStockAlerts ? "translate-x-6" : "translate-x-1"}`}
  />
            </button>
          </div>
        </section>

        {
    /* User Profile */
  }
        <section className="rounded-xl bg-surface-lowest border border-outline-variant p-6 sf-card-shadow flex flex-col gap-4">
          <div>
            <h2 className="text-[18px] font-semibold text-on-surface">Perfil e Organização</h2>
            <p className="text-[12px] text-on-surface-variant">
              Esses dados são exibidos no cabeçalho e registrados em novas movimentações.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="cfg-name" className="text-[12px] font-semibold text-on-surface">
                Nome completo
              </label>
              <input
    id="cfg-name"
    type="text"
    value={draft.userName}
    onChange={(e) => setDraft({ ...draft, userName: e.target.value })}
    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
  />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="cfg-role" className="text-[12px] font-semibold text-on-surface">
                Cargo
              </label>
              <input
    id="cfg-role"
    type="text"
    value={draft.userRole}
    onChange={(e) => setDraft({ ...draft, userRole: e.target.value })}
    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
  />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="cfg-email" className="text-[12px] font-semibold text-on-surface">
                E-mail corporativo
              </label>
              <input
    id="cfg-email"
    type="email"
    value={draft.userEmail}
    onChange={(e) => setDraft({ ...draft, userEmail: e.target.value })}
    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
  />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="cfg-company" className="text-[12px] font-semibold text-on-surface">
                Empresa
              </label>
              <input
    id="cfg-company"
    type="text"
    value={draft.companyName}
    onChange={(e) => setDraft({ ...draft, companyName: e.target.value })}
    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
  />
            </div>
          </div>

          <div className="flex items-center justify-end pt-2">
            <button
    type="submit"
    className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-[14px] font-semibold transition-colors"
  >
              <Save className="w-4 h-4" />
              Salvar Alterações
            </button>
          </div>
        </section>
      </form>

      {
    /* Reset Demo Data */
  }
      <section className="rounded-xl bg-alert-surface border border-outline-variant p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-[16px] font-semibold text-on-alert-surface">
            Restaurar dados iniciais
          </h2>
          <p className="text-[12px] text-on-surface-variant">
            Reinicia produtos, movimentações e solicitações para o estado original do StockFlow.
          </p>
        </div>

        {!confirmReset ? <button
    type="button"
    onClick={() => setConfirmReset(true)}
    className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-error/40 bg-surface-lowest text-error text-[13px] font-semibold hover:bg-error-container/40 transition-colors whitespace-nowrap shrink-0"
  >
            <RotateCcw className="w-4 h-4" />
            Restaurar dados
          </button> : <div className="flex items-center gap-2">
            <button
    type="button"
    onClick={() => setConfirmReset(false)}
    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface-lowest text-on-surface text-[13px] font-semibold"
  >
              Cancelar
            </button>
            <button
    type="button"
    onClick={() => {
      onResetAllData();
      setConfirmReset(false);
    }}
    className="h-10 px-4 rounded-lg bg-error text-on-error text-[13px] font-semibold hover:opacity-90"
  >
              Confirmar restauração
            </button>
          </div>}
      </section>
    </div>;
}
export {
  ConfiguracoesView
};
