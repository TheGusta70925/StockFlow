import { useEffect, useState } from "react";
import { X } from "lucide-react";
function NovaRetiradaModal({
  isOpen,
  products,
  defaultProductId,
  defaultWarehouse,
  defaultRequester,
  onClose,
  onSubmit
}) {
  const selectableProducts = products.filter((p) => p.quantity > 0);
  const initialId = defaultProductId && products.some((p) => p.id === defaultProductId) ? defaultProductId : selectableProducts[0]?.id ?? products[0]?.id ?? "";
  const [productId, setProductId] = useState(initialId);
  const [quantity, setQuantity] = useState(2);
  const [requester, setRequester] = useState(defaultRequester);
  const [department, setDepartment] = useState("Opera\xE7\xF5es");
  const [note, setNote] = useState("");
  const [executeImmediately, setExecuteImmediately] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (isOpen) {
      const targetId = defaultProductId && products.some((p) => p.id === defaultProductId) ? defaultProductId : products.find((p) => p.warehouse === defaultWarehouse && p.quantity > 0)?.id ?? products.find((p) => p.quantity > 0)?.id ?? products[0]?.id ?? "";
      setProductId(targetId);
      setQuantity(1);
      setRequester(defaultRequester);
      setDepartment("Opera\xE7\xF5es");
      setNote("");
      setExecuteImmediately(true);
      setError("");
    }
  }, [isOpen, defaultProductId, defaultWarehouse, defaultRequester, products]);
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);
  if (!isOpen) return null;
  const selectedProduct = products.find((p) => p.id === productId);
  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedProduct) {
      setError("Selecione um produto v\xE1lido.");
      return;
    }
    if (!Number.isFinite(quantity) || quantity < 1) {
      setError("Informe uma quantidade m\xEDnima de 1 unidade.");
      return;
    }
    if (executeImmediately && quantity > selectedProduct.quantity) {
      setError(
        `Saldo insuficiente. Dispon\xEDvel: ${selectedProduct.quantity} unidade${selectedProduct.quantity === 1 ? "" : "s"}.`
      );
      return;
    }
    if (!requester.trim()) {
      setError("Informe o nome do respons\xE1vel pela retirada.");
      return;
    }
    onSubmit({
      productId: selectedProduct.id,
      quantity,
      requester: requester.trim(),
      department: department.trim() || "Opera\xE7\xF5es",
      note: note.trim(),
      executeImmediately
    });
    onClose();
  };
  return <div
    className="fixed inset-0 z-50 bg-scrim flex items-center justify-center p-4"
    onClick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
      <div
    role="dialog"
    aria-modal="true"
    aria-labelledby="nova-retirada-title"
    className="w-full max-w-md rounded-xl bg-surface-lowest border border-outline-variant p-6 shadow-xl flex flex-col gap-5"
  >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
    id="nova-retirada-title"
    className="font-headline text-[22px] leading-7 text-on-surface"
  >
              Nova Retirada
            </h2>
            <p className="text-[13px] text-on-surface-variant">
              Registre uma solicitação ou dê baixa imediata no estoque
            </p>
          </div>
          <button
    type="button"
    onClick={onClose}
    aria-label="Fechar janela"
    className="w-9 h-9 rounded-lg border border-outline-variant bg-surface-lowest text-on-surface hover:bg-surface-low flex items-center justify-center transition-colors shrink-0"
  >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="retirada-produto" className="text-[12px] font-semibold text-on-surface">
              Produto / SKU
            </label>
            <select
    id="retirada-produto"
    value={productId}
    onChange={(e) => {
      setProductId(e.target.value);
      setError("");
    }}
    className="w-full h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
  >
              {products.map((p) => <option key={p.id} value={p.id}>
                  {p.name} (SKU: {p.sku}) — Saldo: {p.quantity}
                </option>)}
            </select>
            {selectedProduct && <p className="text-[12px] text-on-surface-variant tabular-nums">
                {selectedProduct.warehouse} · Disponível: {selectedProduct.quantity} · Mínimo:{" "}
                {selectedProduct.minStock}
              </p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="retirada-qtd" className="text-[12px] font-semibold text-on-surface">
                Quantidade
              </label>
              <input
    id="retirada-qtd"
    type="number"
    min={1}
    value={quantity}
    onChange={(e) => {
      setQuantity(Number(e.target.value));
      setError("");
    }}
    className="w-full h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface tabular-nums focus:border-brand-terracotta focus:outline-none"
  />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="retirada-setor" className="text-[12px] font-semibold text-on-surface">
                Setor
              </label>
              <input
    id="retirada-setor"
    type="text"
    value={department}
    onChange={(e) => setDepartment(e.target.value)}
    placeholder="Ex: Operações"
    className="w-full h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
  />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="retirada-resp" className="text-[12px] font-semibold text-on-surface">
              Responsável
            </label>
            <input
    id="retirada-resp"
    type="text"
    value={requester}
    onChange={(e) => {
      setRequester(e.target.value);
      setError("");
    }}
    placeholder="Nome do solicitante"
    className="w-full h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
  />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="retirada-obs" className="text-[12px] font-semibold text-on-surface">
              Observação (opcional)
            </label>
            <input
    id="retirada-obs"
    type="text"
    value={note}
    onChange={(e) => setNote(e.target.value)}
    placeholder="Motivo ou referência interna"
    className="w-full h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
  />
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-lg bg-surface-low border border-outline-variant cursor-pointer">
            <input
    type="checkbox"
    checked={executeImmediately}
    onChange={(e) => {
      setExecuteImmediately(e.target.checked);
      setError("");
    }}
    className="mt-0.5 accent-[#C24E12] w-4 h-4 rounded"
  />
            <span className="flex flex-col text-[13px] leading-snug">
              <span className="font-semibold text-on-surface">Dar baixa imediata no estoque</span>
              <span className="text-[12px] text-on-surface-variant">
                Desmarque para criar uma solicitação pendente de aprovação.
              </span>
            </span>
          </label>

          {error && <p
    role="alert"
    className="text-[13px] font-medium text-error bg-error-container/50 border border-error/30 rounded-lg px-3 py-2"
  >
              {error}
            </p>}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
    type="button"
    onClick={onClose}
    className="h-10 px-4 rounded-lg border border-outline-variant text-[14px] font-semibold text-on-surface hover:bg-surface-low transition-colors whitespace-nowrap shrink-0"
  >
              Cancelar
            </button>
            <button
    type="submit"
    className="h-10 px-5 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-[14px] font-semibold transition-colors whitespace-nowrap shrink-0"
  >
              {executeImmediately ? "Registrar Retirada" : "Criar Solicita\xE7\xE3o"}
            </button>
          </div>
        </form>
      </div>
    </div>;
}
export {
  NovaRetiradaModal
};
