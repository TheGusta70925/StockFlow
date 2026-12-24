import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { ApiError, apiFetch, createIdempotencyKey } from '../lib/api';
import { NumberInput } from './NumberInput';

export function QuickRestockModal({ product, onClose, onSuccess }) {
  const [quantity, setQuantity] = useState(10);
  const [reason, setReason] = useState('Reposição rápida de estoque');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (product) {
      setQuantity(10);
      setReason('Reposição rápida de estoque');
      setError('');
      setIdempotencyKey(createIdempotencyKey());
    }
  }, [product]);

  if (!product) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const qty = Math.floor(Number(quantity));
    if (!qty || qty <= 0) {
      setError('Informe uma quantidade inteira maior que zero.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await apiFetch('/movements', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: {
          productId: product.productId,
          warehouseId: product.warehouseId,
          type: 'IN',
          quantity: qty,
          reason: reason.trim() || undefined,
        },
      });
      onSuccess?.(`Entrada de +${qty} un. registrada para ${product.productName}.`);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Não foi possível registrar a entrada.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl bg-surface-lowest border border-outline-variant p-6 sf-card-shadow flex flex-col gap-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[18px] font-semibold text-on-surface">Registrar Entrada</h2>
            <p className="text-[12px] text-on-surface-variant">
              {product.productName} ({product.sku}) · {product.warehouseName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="text-on-surface-variant hover:text-on-surface"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-1">
            <label htmlFor="restock-qty" className="text-[12px] font-semibold text-on-surface">
              Quantidade (disponível atual: {product.availableQty ?? 0})
            </label>
            <NumberInput
              id="restock-qty"
              min={1}
              step={1}
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              wrapperClassName="w-full"
              className="w-full h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="restock-reason" className="text-[12px] font-semibold text-on-surface">
              Observação (opcional)
            </label>
            <input
              id="restock-reason"
              type="text"
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-error-container text-on-error-container px-3 py-2 text-[12px] font-medium"
            >
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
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
              Confirmar Entrada
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
