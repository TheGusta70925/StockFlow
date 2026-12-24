import { useRef, useState } from "react";
import { Camera, Moon, RotateCcw, Save, Sun, Trash2 } from "lucide-react";
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
function ConfiguracoesView({
  settings,
  warehouseOptions = [],
  isAdmin = false,
  onUpdateSettings,
  onResetAllData
}) {
  const [draft, setDraft] = useState(settings);
  const [confirmReset, setConfirmReset] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const fileInputRef = useRef(null);
  const initials = (draft.userName || "SF").split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "SF";
  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setAvatarError("Selecione um arquivo de imagem válido.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarError("A imagem deve ter no máximo 2 MB.");
      e.target.value = "";
      return;
    }
    setAvatarError("");
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setDraft((prev) => ({ ...prev, avatarUrl: reader.result }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };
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
                {warehouseOptions.map((wh) => <option key={wh} value={wh}>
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
    className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${draft.lowStockAlerts ? "bg-brand-terracotta bg-gradient-to-br from-white/25 via-transparent to-transparent" : "bg-surface-high border border-outline-variant"}`}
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

          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="flex items-center gap-4 shrink-0">
              {draft.avatarUrl ? <img
                src={draft.avatarUrl}
                alt={draft.userName || "Foto de perfil"}
                className="w-16 h-16 rounded-full object-cover border border-outline-variant shrink-0"
              /> : <div className="w-16 h-16 rounded-full bg-brand-terracotta bg-gradient-to-br from-white/25 via-transparent to-transparent text-on-brand-terracotta text-[18px] font-semibold flex items-center justify-center shrink-0">
                {initials}
              </div>}

              <div className="flex flex-col gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-outline-variant bg-surface-lowest hover:bg-surface-low text-[12px] font-semibold text-on-surface transition-colors"
                  >
                    <Camera className="w-3.5 h-3.5 text-on-surface-variant" />
                    <span>Escolher foto</span>
                  </button>
                  {draft.avatarUrl && <button
                    type="button"
                    onClick={() => {
                      setDraft((prev) => ({ ...prev, avatarUrl: "" }));
                      setAvatarError("");
                    }}
                    aria-label="Remover foto"
                    title="Remover foto"
                    className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-outline-variant bg-surface-lowest hover:bg-error-container/40 text-error transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>}
                </div>
                <span className="text-[11px] text-on-surface-variant">
                  PNG, JPG ou WebP até 2 MB.
                </span>
                {avatarError && <span role="alert" className="text-[11px] font-medium text-error">
                  {avatarError}
                </span>}
              </div>
            </div>

            <div className="flex-1 flex flex-col gap-1.5">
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
    /* Reset Demo Data (ADMIN only) */
  }
      {isAdmin && <section className="rounded-xl bg-alert-surface border border-outline-variant p-6 flex flex-wrap items-center justify-between gap-4">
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
      </section>}
    </div>;
}
export {
  ConfiguracoesView
};
