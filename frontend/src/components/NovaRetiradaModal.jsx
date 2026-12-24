import { useEffect, useState } from 'react';
import { Loader2, Plus, Trash2, X } from 'lucide-react';
import { ApiError, apiFetch, createIdempotencyKey } from '../lib/api';
import { NumberInput } from './NumberInput';

export function NovaRetiradaModal({
  isOpen,
  warehouses = [],
  defaultWarehouseId,
  defaultProductId,
  onClose,
  onSuccess,
}) {
  const [warehouseId, setWarehouseId] = useState('');
  const [reason, setReason] = useState('');
  const [balances, setBalances] = useState([]);
  const [items, setItems] = useState([]);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [loadingBalances, setLoadingBalances] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const initialWh = defaultWarehouseId || warehouses[0]?.id || '';
    setWarehouseId(initialWh);
    setReason('');
    setError('');
    setIdempotencyKey(createIdempotencyKey());
    setItems([{ productId: defaultProductId || '', requestedQty: 1 }]);
  }, [isOpen, defaultWarehouseId, defaultProductId, warehouses]);

  useEffect(() => {
    if (!isOpen || !warehouseId) {
      setBalances([]);
      return;
    }
    let active = true;
    setLoadingBalances(true);
    apiFetch(`/inventory/balances?warehouseId=${warehouseId}`)
      .then((res) => {
        if (!active) return;
        const list = (res.items ?? []).filter((b) => b.productStatus === 'ACTIVE');
        setBalances(list);
        if (!defaultProductId && list.length > 0) {
          setItems((prev) =>
            prev.length === 1 && !prev[0].productId
              ? [{ productId: list[0].productId, requestedQty: 1 }]
              : prev,
          );
        }
      })
      .catch(() => {
        if (active) setBalances([]);
      })
      .finally(() => {
        if (active) setLoadingBalances(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, warehouseId, defaultProductId]);

  if (!isOpen) return null;

  const updateItem = (idx, patch) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
    setIdempotencyKey(createIdempotencyKey());
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!warehouseId) {
      setError('Selecione um depósito.');
      return;
    }
    if (reason.trim().length < 5) {
      setError('Informe um motivo com pelo menos 5 caracteres.');
      return;
    }
    const validItems = items.filter((i) => i.productId && Number(i.requestedQty) > 0);
    if (validItems.length === 0) {
      setError('Adicione pelo menos um produto com quantidade válida.');
      return;
    }
    if (new Set(validItems.map((i) => i.productId)).size !== validItems.length) {
      setError('Não é permitido repetir o mesmo produto no pedido.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch('/withdrawals', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: {
          warehouseId,
          reason: reason.trim(),
          items: validItems.map((i) => ({
            productId: i.productId,
            requestedQty: Math.floor(Number(i.requestedQty)),
          })),
        },
      });
      const wr = res.withdrawal;
      const msg =
        wr.status === 'PENDING_APPROVAL'
          ? `Solicitação ${wr.code} enviada para aprovação.`
          : `Retirada ${wr.code} criada e estoque reservado.`;
      onSuccess?.(msg);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'INSUFFICIENT_STOCK' && err.details?.items) {
        const detailText = err.details.items
          .map((i) => `${i.sku ?? i.productId}: pedido ${i.requestedQty}, disponível ${i.availableQty}`)
          .join(' · ');
        setError(`Saldo insuficiente (${detailText}).`);
        setIdempotencyKey(createIdempotencyKey());
      } else {
        setError(err instanceof ApiError ? err.message : 'Erro ao criar pedido de retirada.');
      }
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
        className="w-full max-w-lg rounded-xl bg-surface-lowest border border-outline-variant p-6 sf-card-shadow flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[18px] font-semibold text-on-surface">Nova Retirada</h2>
            <p className="text-[12px] text-on-surface-variant">
              Pedidos de Operadores aguardam aprovação; Gestores e Admins reservam imediatamente.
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
            <label htmlFor="wr-wh" className="text-[12px] font-semibold text-on-surface">
              Depósito
            </label>
            <select
              id="wr-wh"
              required
              value={warehouseId}
              onChange={(e) => {
                setWarehouseId(e.target.value);
                setItems([{ productId: '', requestedQty: 1 }]);
              }}
              className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-on-surface">Itens</span>
              <button
                type="button"
                onClick={() => setItems((prev) => [...prev, { productId: '', requestedQty: 1 }])}
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand-terracotta hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                Adicionar item
              </button>
            </div>

            {loadingBalances ? (
              <p className="text-[12px] text-on-surface-variant">Carregando produtos do depósito...</p>
            ) : balances.length === 0 ? (
              <p className="text-[12px] text-on-surface-variant">
                Nenhum produto cadastrado neste depósito ainda.
              </p>
            ) : (
              items.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    required
                    value={item.productId}
                    onChange={(e) => updateItem(idx, { productId: e.target.value })}
                    className="flex-1 h-10 px-2.5 rounded-lg border border-outline-variant bg-surface text-[13px] text-on-surface focus:border-brand-terracotta focus:outline-none"
                  >
                    <option value="">Selecione um produto...</option>
                    {balances.map((b) => (
                      <option key={b.productId} value={b.productId}>
                        {b.productName} ({b.sku}) — disp.: {b.availableQty}
                      </option>
                    ))}
                  </select>
                  <NumberInput
                    min={1}
                    step={1}
                    required
                    value={item.requestedQty}
                    onChange={(e) => updateItem(idx, { requestedQty: e.target.value })}
                    wrapperClassName="w-20 shrink-0"
                    className="w-full h-10 px-2.5 rounded-lg border border-outline-variant bg-surface text-[13px] text-on-surface tabular-nums focus:border-brand-terracotta focus:outline-none"
                  />
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remover item"
                      className="w-9 h-10 rounded-lg text-on-surface-variant hover:text-error flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="wr-reason" className="text-[12px] font-semibold text-on-surface">
              Motivo (mín. 5 caracteres)
            </label>
            <input
              id="wr-reason"
              type="text"
              required
              minLength={5}
              maxLength={300}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setIdempotencyKey(createIdempotencyKey());
              }}
              placeholder="Ex.: Separação para manutenção interna"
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
              disabled={submitting || balances.length === 0}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-primary hover:bg-primary-hover disabled:opacity-70 text-on-primary text-[13px] font-semibold"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Confirmar Solicitação
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
