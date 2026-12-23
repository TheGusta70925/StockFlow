import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { ProductThumb } from "./ProductThumb";
function QuickRestockModal({
  product,
  defaultResponsible,
  onClose,
  onConfirm
}) {
  const [quantity, setQuantity] = useState(20);
  const [reference, setReference] = useState("");
  const [responsible, setResponsible] = useState(defaultResponsible);
  const [error, setError] = useState("");
  useEffect(() => {
    if (product) {
      const suggested = Math.max(10, product.minStock * 2 - product.quantity);
      setQuantity(suggested);
      setReference(`NF ${45830 + Math.floor(Math.random() * 60)}`);
      setResponsible(defaultResponsible);
      setError("");
    }
  }, [product, defaultResponsible]);
  useEffect(() => {
    if (!product) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [product, onClose]);
  if (!product) return null;
  const handleSubmit = (e) => {
    e.preventDefault();
    if (!Number.isFinite(quantity) || quantity < 1) {
      setError("Informe uma quantidade m\xEDnima de 1 unidade.");
      return;
    }
    onConfirm({
      productId: product.id,
      quantity,
      reference: reference.trim() || "REPOSI\xC7\xC3O",
      responsible: responsible.trim() || defaultResponsible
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
    aria-labelledby="restock-title"
    className="w-full max-w-md rounded-xl bg-surface-lowest border border-outline-variant p-6 shadow-xl flex flex-col gap-5"
  >
        <div className="flex items-center justify-between gap-3">
          <h2 id="restock-title" className="font-headline text-[22px] text-on-surface">
            Entrada de Estoque
          </h2>
          <button
    type="button"
    onClick={onClose}
    aria-label="Fechar"
    className="w-9 h-9 rounded-lg border border-outline-variant hover:bg-surface-low flex items-center justify-center"
  >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3 p-3 rounded-lg bg-surface-low border border-outline-variant">
          <ProductThumb
    name={product.name}
    imageUrl={product.imageUrl}
    illustration={product.illustration}
    size="md"
  />
          <div className="flex flex-col min-w-0">
            <span className="text-[14px] font-semibold text-on-surface truncate">
              {product.name}
            </span>
            <span className="font-mono text-[12px] text-on-surface-variant tabular-nums">
              SKU: {product.sku} · Saldo atual: {product.quantity} (Mín: {product.minStock})
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="restock-qty" className="text-[12px] font-semibold text-on-surface">
                Quantidade
              </label>
              <input
    id="restock-qty"
    type="number"
    min={1}
    value={quantity}
    onChange={(e) => {
      setQuantity(Number(e.target.value));
      setError("");
    }}
    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] tabular-nums text-on-surface focus:border-brand-terracotta focus:outline-none"
  />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="restock-ref" className="text-[12px] font-semibold text-on-surface">
                Nota Fiscal / Ref.
              </label>
              <input
    id="restock-ref"
    type="text"
    value={reference}
    onChange={(e) => setReference(e.target.value)}
    placeholder="NF 45832"
    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] font-mono text-on-surface focus:border-brand-terracotta focus:outline-none"
  />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="restock-resp" className="text-[12px] font-semibold text-on-surface">
              Responsável
            </label>
            <input
    id="restock-resp"
    type="text"
    value={responsible}
    onChange={(e) => setResponsible(e.target.value)}
    className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
  />
          </div>

          {Number.isFinite(quantity) && quantity > 0 && <p className="text-[12px] text-on-surface-variant tabular-nums">
              Novo saldo projetado:{" "}
              <span className="font-semibold text-success">
                {product.quantity} → {product.quantity + quantity} unidades
              </span>
            </p>}

          {error && <p role="alert" className="text-[13px] font-medium text-error">
              {error}
            </p>}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
    type="button"
    onClick={onClose}
    className="h-10 px-4 rounded-lg border border-outline-variant text-[14px] font-semibold text-on-surface hover:bg-surface-low"
  >
              Cancelar
            </button>
            <button
    type="submit"
    className="h-10 px-5 rounded-lg bg-success hover:opacity-90 text-on-success text-[14px] font-semibold transition-opacity"
  >
              Confirmar Entrada
            </button>
          </div>
        </form>
      </div>
    </div>;
}
export {
  QuickRestockModal
};
