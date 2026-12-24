import { useCallback, useEffect, useState } from 'react';
import { Check, CheckCheck, Loader2, Plus, X, XCircle } from 'lucide-react';
import { StatusTag } from '../../components/StatusTag';
import { ApiError, apiFetch, createIdempotencyKey } from '../../lib/api';

const STATUS_META = {
  PENDING_APPROVAL: { label: 'Aguardando aprovação', tone: 'warning' },
  RESERVED: { label: 'Reservada', tone: 'brand' },
  COMPLETED: { label: 'Concluída', tone: 'success' },
  CANCELLED: { label: 'Cancelada', tone: 'neutral' },
  REJECTED: { label: 'Rejeitada', tone: 'error' },
  EXPIRED: { label: 'Expirada', tone: 'neutral' },
};

function formatDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function RetiradasView({
  warehouseId,
  warehouseName,
  refreshKey,
  userRole,
  userId,
  onOpenNovaRetirada,
  onDataChanged,
  onToast,
}) {
  const canApprove = userRole === 'ADMIN' || userRole === 'MANAGER';
  const canCreate = userRole !== 'VIEWER';

  const [items, setItems] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  // Reason modal for cancel or reject
  const [reasonModal, setReasonModal] = useState(null); // { id, code, mode: 'cancel' | 'reject' }
  const [reasonText, setReasonText] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [reasonSubmitting, setReasonSubmitting] = useState(false);

  const loadWithdrawals = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (warehouseId) params.set('warehouseId', warehouseId);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      const res = await apiFetch(`/withdrawals?${params.toString()}`);
      setItems(res.items ?? []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erro ao carregar retiradas.');
    } finally {
      setLoading(false);
    }
  }, [warehouseId, statusFilter]);

  useEffect(() => {
    void loadWithdrawals();
  }, [loadWithdrawals, refreshKey]);

  const runAction = async (id, path, successMessage) => {
    setBusyId(id);
    setError('');
    try {
      await apiFetch(path, {
        method: 'POST',
        headers: { 'Idempotency-Key': createIdempotencyKey() },
      });
      onToast?.(successMessage);
      await loadWithdrawals();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível concluir a ação.');
      await loadWithdrawals();
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReason = async (e) => {
    e.preventDefault();
    if (!reasonModal) return;
    if (reasonText.trim().length < 5) {
      setReasonError('Informe um motivo com pelo menos 5 caracteres.');
      return;
    }
    setReasonError('');
    setReasonSubmitting(true);
    try {
      const isReject = reasonModal.mode === 'reject';
      await apiFetch(`/withdrawals/${reasonModal.id}/${isReject ? 'reject' : 'cancel'}`, {
        method: 'POST',
        headers: { 'Idempotency-Key': createIdempotencyKey() },
        body: isReject
          ? { rejectionReason: reasonText.trim() }
          : { cancellationReason: reasonText.trim() },
      });
      onToast?.(
        isReject
          ? `Solicitação ${reasonModal.code} rejeitada.`
          : `Solicitação ${reasonModal.code} cancelada.`,
        'info',
      );
      setReasonModal(null);
      setReasonText('');
      await loadWithdrawals();
      onDataChanged?.();
    } catch (err) {
      setReasonError(err instanceof ApiError ? err.message : 'Erro ao processar solicitação.');
    } finally {
      setReasonSubmitting(false);
    }
  };

  const tabs = [
    { key: 'ALL', label: 'Todas' },
    { key: 'PENDING_APPROVAL', label: 'Aguardando aprovação' },
    { key: 'RESERVED', label: 'Reservadas' },
    { key: 'COMPLETED', label: 'Concluídas' },
    { key: 'REJECTED', label: 'Rejeitadas' },
    { key: 'CANCELLED', label: 'Canceladas' },
  ];

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[34px] text-on-surface">Retiradas</h1>
          <p className="text-[14px] text-on-surface-variant">
            Gerencie solicitações, aprovações e baixas em {warehouseName}
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={onOpenNovaRetirada}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-[14px] font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Nova Retirada
          </button>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-error-container text-on-error-container px-4 py-3 text-[13px] font-medium"
        >
          {error}
        </div>
      )}

      <section className="rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-colors whitespace-nowrap ${
                statusFilter === tab.key
                  ? 'bg-nav-active-bg text-on-nav-active-bg'
                  : 'text-on-surface-variant hover:bg-surface-low hover:text-on-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant text-[12px] font-semibold text-on-surface-variant">
                <th className="py-2.5 px-2.5">Código</th>
                <th className="py-2.5 px-2.5">Data</th>
                <th className="py-2.5 px-2.5">Depósito</th>
                <th className="py-2.5 px-2.5">Solicitante</th>
                <th className="py-2.5 px-2.5 text-right">Itens</th>
                <th className="py-2.5 px-2.5">Motivo</th>
                <th className="py-2.5 px-2.5 text-left">Status</th>
                <th className="py-2.5 px-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[13px] text-on-surface-variant">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-brand-terracotta" />
                      Carregando retiradas...
                    </span>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[13px] text-on-surface-variant">
                    Nenhuma solicitação encontrada para este filtro.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const meta = STATUS_META[item.status] ?? { label: item.status, tone: 'neutral' };
                  const canCancel =
                    (item.status === 'PENDING_APPROVAL' || item.status === 'RESERVED') &&
                    (canApprove || (userRole === 'OPERATOR' && item.requesterId === userId));
                  const isBusy = busyId === item.id;

                  return (
                    <tr
                      key={item.id}
                      className="border-b border-outline-variant/60 last:border-b-0 text-[13px]"
                    >
                      <td className="py-3 px-2.5 font-mono text-[12px] font-semibold text-on-surface whitespace-nowrap">
                        {item.code}
                      </td>
                      <td className="py-3 px-2.5 text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                        {formatDateTime(item.createdAt)}
                      </td>
                      <td className="py-3 px-2.5 text-on-surface whitespace-nowrap">
                        {item.warehouseName}
                      </td>
                      <td className="py-3 px-2.5 text-on-surface-variant whitespace-nowrap">
                        {item.requesterName}
                      </td>
                      <td className="py-3 px-2.5 text-right tabular-nums text-on-surface">
                        {item.itemCount ?? item.items?.length ?? 0}
                      </td>
                      <td className="py-3 px-2.5 text-on-surface-variant max-w-[220px] truncate">
                        {item.reason}
                      </td>
                      <td className="py-3 px-2.5 text-left">
                        <StatusTag tone={meta.tone} label={meta.label} />
                      </td>
                      <td className="py-3 px-2.5">
                        <div className="flex items-center justify-end gap-1.5">
                          {item.status === 'PENDING_APPROVAL' && canApprove && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void runAction(
                                    item.id,
                                    `/withdrawals/${item.id}/approve`,
                                    `Solicitação ${item.code} aprovada e reservada.`,
                                  )
                                }
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-outline-variant bg-surface-lowest hover:bg-nav-active-bg hover:text-on-nav-active-bg text-[12px] font-medium text-on-surface whitespace-nowrap"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Aprovar
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setReasonModal({ id: item.id, code: item.code, mode: 'reject' });
                                  setReasonText('');
                                  setReasonError('');
                                }}
                                className="h-8 px-2.5 rounded-md border border-outline-variant bg-surface-lowest hover:bg-error-container/40 text-error text-[12px] font-medium whitespace-nowrap"
                              >
                                Rejeitar
                              </button>
                            </>
                          )}
                          {item.status === 'RESERVED' && canCreate && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void runAction(
                                  item.id,
                                  `/withdrawals/${item.id}/complete`,
                                  `Retirada ${item.code} concluída.`,
                                )
                              }
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md bg-primary hover:bg-primary-hover text-on-primary text-[12px] font-semibold whitespace-nowrap"
                            >
                              <CheckCheck className="w-3.5 h-3.5" />
                              Concluir
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setReasonModal({ id: item.id, code: item.code, mode: 'cancel' });
                                setReasonText('');
                                setReasonError('');
                              }}
                              aria-label={`Cancelar ${item.code}`}
                              title="Cancelar"
                              className="w-8 h-8 rounded-md hover:bg-error-container/40 text-on-surface-variant hover:text-error flex items-center justify-center"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Cancel / Reject Modal */}
      {reasonModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
          onClick={() => setReasonModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl bg-surface-lowest border border-outline-variant p-6 sf-card-shadow flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[18px] font-semibold text-on-surface">
                {reasonModal.mode === 'reject' ? 'Rejeitar pedido' : 'Cancelar pedido'}{' '}
                {reasonModal.code}
              </h3>
              <button
                type="button"
                onClick={() => setReasonModal(null)}
                aria-label="Fechar"
                className="text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmReason} className="flex flex-col gap-3">
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={300}
                value={reasonText}
                onChange={(e) => setReasonText(e.target.value)}
                placeholder="Informe o motivo (mínimo 5 caracteres)..."
                className="p-3 rounded-lg border border-outline-variant bg-surface text-[13px] text-on-surface focus:border-brand-terracotta focus:outline-none"
              />
              {reasonError && (
                <p
                  role="alert"
                  className="rounded-lg bg-error-container text-on-error-container px-3 py-2 text-[12px] font-medium"
                >
                  {reasonError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReasonModal(null)}
                  className="h-9 px-3.5 rounded-lg border border-outline-variant text-[13px] font-semibold text-on-surface"
                >
                  Voltar
                </button>
                <button
                  type="submit"
                  disabled={reasonSubmitting}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-error hover:opacity-90 text-on-error text-[13px] font-semibold"
                >
                  {reasonSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Confirmar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
