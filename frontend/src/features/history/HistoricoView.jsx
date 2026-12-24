import { useCallback, useEffect, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { StatusTag } from '../../components/StatusTag';
import { ApiError, apiFetch } from '../../lib/api';

const MOVEMENT_TYPE_META = {
  IN: { label: 'Entrada', tone: 'success', sign: '+' },
  ADJUSTMENT_IN: { label: 'Ajuste +', tone: 'success', sign: '+' },
  TRANSFER_IN: { label: 'Transf. Entrada', tone: 'success', sign: '+' },
  OUT: { label: 'Saída', tone: 'brand', sign: '-' },
  ADJUSTMENT_OUT: { label: 'Ajuste -', tone: 'brand', sign: '-' },
  TRANSFER_OUT: { label: 'Transf. Saída', tone: 'brand', sign: '-' },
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

export function HistoricoView({ warehouseId, warehouseName, refreshKey, userRole }) {
  const canViewAudit = userRole !== 'OPERATOR';
  const [activeTab, setActiveTab] = useState('movements');

  const [movements, setMovements] = useState([]);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (activeTab === 'movements') {
        const params = new URLSearchParams({ pageSize: '50' });
        if (warehouseId) params.set('warehouseId', warehouseId);
        if (typeFilter !== 'ALL') params.set('type', typeFilter);
        const res = await apiFetch(`/movements?${params.toString()}`);
        setMovements(res.items ?? []);
      } else if (canViewAudit) {
        const res = await apiFetch('/audit-logs?pageSize=50');
        setAuditLogs(res.items ?? []);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erro ao carregar histórico.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, warehouseId, typeFilter, canViewAudit]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshKey]);

  const handleExportCsv = () => {
    const header = ['Data/Hora', 'Tipo', 'SKU', 'Produto', 'Depósito', 'Quantidade', 'Antes', 'Depois', 'Motivo', 'Responsável'];
    const rows = movements.map((m) => [
      formatDateTime(m.createdAt),
      MOVEMENT_TYPE_META[m.type]?.label ?? m.type,
      m.sku,
      m.productName,
      m.warehouseName,
      m.quantity,
      m.balanceBefore,
      m.balanceAfter,
      (m.reason ?? '').replace(/"/g, '""'),
      m.performedByName,
    ]);
    const csv = [header, ...rows].map((r) => r.map((c) => `"${c}"`).join(';')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'stockflow-movimentacoes.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[34px] text-on-surface">Histórico</h1>
          <p className="text-[14px] text-on-surface-variant">
            Ledger imutável de movimentações e auditoria em {warehouseName}
          </p>
        </div>

        {activeTab === 'movements' && movements.length > 0 && (
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-outline-variant bg-surface-lowest hover:bg-surface-low text-[13px] font-semibold text-on-surface"
          >
            <Download className="w-4 h-4" />
            Exportar CSV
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('movements')}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-colors ${
                activeTab === 'movements'
                  ? 'bg-nav-active-bg text-on-nav-active-bg'
                  : 'text-on-surface-variant hover:bg-surface-low hover:text-on-surface'
              }`}
            >
              Movimentações
            </button>
            {canViewAudit && (
              <button
                type="button"
                onClick={() => setActiveTab('audit')}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-colors ${
                  activeTab === 'audit'
                    ? 'bg-nav-active-bg text-on-nav-active-bg'
                    : 'text-on-surface-variant hover:bg-surface-low hover:text-on-surface'
                }`}
              >
                Auditoria
              </button>
            )}
          </div>

          {activeTab === 'movements' && (
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-9 px-2.5 rounded-lg bg-surface border border-outline-variant text-[12px] text-on-surface focus:outline-none"
            >
              <option value="ALL">Todos os tipos</option>
              <option value="IN">Entrada</option>
              <option value="OUT">Saída</option>
              <option value="ADJUSTMENT_IN">Ajuste +</option>
              <option value="ADJUSTMENT_OUT">Ajuste -</option>
              <option value="TRANSFER_IN">Transferência (Entrada)</option>
              <option value="TRANSFER_OUT">Transferência (Saída)</option>
            </select>
          )}
        </div>

        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-on-surface-variant text-[13px]">
            <Loader2 className="w-4 h-4 animate-spin text-brand-terracotta" />
            <span>Carregando registros...</span>
          </div>
        ) : activeTab === 'movements' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant text-[12px] font-semibold text-on-surface-variant">
                  <th className="py-2.5 px-2.5">Data/Hora</th>
                  <th className="py-2.5 px-2.5">Tipo</th>
                  <th className="py-2.5 px-2.5">Produto / SKU</th>
                  <th className="py-2.5 px-2.5">Depósito</th>
                  <th className="py-2.5 px-2.5 text-right">Qtd.</th>
                  <th className="py-2.5 px-2.5 text-right">Saldo (Antes → Depois)</th>
                  <th className="py-2.5 px-2.5">Motivo</th>
                  <th className="py-2.5 px-2.5">Responsável</th>
                </tr>
              </thead>
              <tbody>
                {movements.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-[13px] text-on-surface-variant">
                      Nenhuma movimentação registrada.
                    </td>
                  </tr>
                ) : (
                  movements.map((mov) => {
                    const meta = MOVEMENT_TYPE_META[mov.type] ?? {
                      label: mov.type,
                      tone: 'neutral',
                      sign: '',
                    };
                    return (
                      <tr
                        key={mov.id}
                        className="border-b border-outline-variant/60 last:border-b-0 text-[13px]"
                      >
                        <td className="py-3 px-2.5 text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                          {formatDateTime(mov.createdAt)}
                        </td>
                        <td className="py-3 px-2.5">
                          <StatusTag tone={meta.tone} label={meta.label} />
                        </td>
                        <td className="py-3 px-2.5">
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <span className="font-semibold text-on-surface">{mov.productName}</span>
                            <span className="font-mono text-[11px] text-on-surface-variant">
                              {mov.sku}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-2.5 text-on-surface-variant whitespace-nowrap">
                          {mov.warehouseName}
                        </td>
                        <td
                          className={`py-3 px-2.5 text-right font-semibold tabular-nums whitespace-nowrap ${
                            meta.sign === '+' ? 'text-success' : 'text-brand-terracotta'
                          }`}
                        >
                          {meta.sign}
                          {mov.quantity}
                        </td>
                        <td className="py-3 px-2.5 text-right text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                          {mov.balanceBefore} → {mov.balanceAfter}
                        </td>
                        <td className="py-3 px-2.5 text-on-surface-variant max-w-[200px] truncate">
                          {mov.reason || '—'}
                        </td>
                        <td className="py-3 px-2.5 text-on-surface-variant whitespace-nowrap">
                          {mov.performedByName}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant text-[12px] font-semibold text-on-surface-variant">
                  <th className="py-2.5 px-2.5">Data/Hora</th>
                  <th className="py-2.5 px-2.5">Ator</th>
                  <th className="py-2.5 px-2.5">Ação</th>
                  <th className="py-2.5 px-2.5">Entidade</th>
                  <th className="py-2.5 px-2.5">IP</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[13px] text-on-surface-variant">
                      Nenhum evento de auditoria encontrado.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr
                      key={log.id}
                      className="border-b border-outline-variant/60 last:border-b-0 text-[13px]"
                    >
                      <td className="py-3 px-2.5 text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="py-3 px-2.5 font-medium text-on-surface whitespace-nowrap">
                        {log.actorName}
                      </td>
                      <td className="py-3 px-2.5 font-mono text-[12px] text-on-surface">
                        {log.action}
                      </td>
                      <td className="py-3 px-2.5 text-on-surface-variant">{log.entityType}</td>
                      <td className="py-3 px-2.5 font-mono text-[12px] text-on-surface-variant">
                        {log.ipAddress || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
