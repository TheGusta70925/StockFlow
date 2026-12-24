import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Loader2,
  Plus,
  Power,
  Trash2,
  UserPlus,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import { StatusTag } from '../../components/StatusTag';
import { ApiError, apiFetch } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';

function formatApiError(err) {
  if (err instanceof ApiError) {
    return err.message || 'Não foi possível concluir a operação.';
  }
  return 'Não foi possível conectar ao servidor.';
}

export function EquipeView({ onToast, onWarehousesChanged }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [users, setUsers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Create User Modal (Manager for ADMIN, Operator for MANAGER)
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userForm, setUserForm] = useState({ name: '', email: '', password: '', warehouseIds: [] });
  const [userFormError, setUserFormError] = useState('');
  const [userSubmitting, setUserSubmitting] = useState(false);

  // Create Warehouse Modal (ADMIN)
  const [whModalOpen, setWhModalOpen] = useState(false);
  const [whForm, setWhForm] = useState({ code: '', name: '', address: '', managerIds: [] });
  const [whFormError, setWhFormError] = useState('');
  const [whSubmitting, setWhSubmitting] = useState(false);

  // Assign Managers Modal (ADMIN)
  const [assignWh, setAssignWh] = useState(null);
  const [assignManagerIds, setAssignManagerIds] = useState([]);
  const [assignError, setAssignError] = useState('');
  const [assignSubmitting, setAssignSubmitting] = useState(false);

  // Delete Warehouse Confirmation (ADMIN)
  const [deleteWh, setDeleteWh] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [usersRes, whRes] = await Promise.all([apiFetch('/users'), apiFetch('/warehouses')]);
      setUsers(usersRes.items ?? []);
      setWarehouses(whRes.items ?? []);
    } catch (err) {
      setLoadError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const managers = useMemo(() => users.filter((u) => u.role === 'MANAGER'), [users]);
  const operators = useMemo(() => users.filter((u) => u.role === 'OPERATOR'), [users]);

  const warehouseNameById = useMemo(() => {
    const map = new Map();
    for (const w of warehouses) {
      map.set(w.id, w.name);
    }
    return map;
  }, [warehouses]);

  const toggleIdInList = (list, id) =>
    list.includes(id) ? list.filter((item) => item !== id) : [...list, id];

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setUserFormError('');
    setUserSubmitting(true);
    try {
      const payload = isAdmin
        ? {
            name: userForm.name.trim(),
            email: userForm.email.trim(),
            password: userForm.password,
            role: 'MANAGER',
            warehouseIds: userForm.warehouseIds,
          }
        : {
            name: userForm.name.trim(),
            email: userForm.email.trim(),
            password: userForm.password,
            role: 'OPERATOR',
          };
      await apiFetch('/users', { method: 'POST', body: payload });
      setUserModalOpen(false);
      setUserForm({ name: '', email: '', password: '', warehouseIds: [] });
      onToast?.(isAdmin ? 'Gestor criado com sucesso.' : 'Operador criado com sucesso.');
      await loadData();
    } catch (err) {
      setUserFormError(formatApiError(err));
    } finally {
      setUserSubmitting(false);
    }
  };

  const handleToggleUserStatus = async (target) => {
    const nextStatus = target.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await apiFetch(`/users/${target.id}/status`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      onToast?.(
        nextStatus === 'ACTIVE'
          ? `${target.name} reativado.`
          : `${target.name} inativado.`,
      );
      await loadData();
    } catch (err) {
      onToast?.(formatApiError(err), 'info');
    }
  };

  const handleCreateWarehouse = async (e) => {
    e.preventDefault();
    setWhFormError('');
    setWhSubmitting(true);
    try {
      await apiFetch('/warehouses', {
        method: 'POST',
        body: {
          code: whForm.code.trim().toUpperCase(),
          name: whForm.name.trim(),
          address: whForm.address.trim() || null,
          managerIds: whForm.managerIds,
        },
      });
      setWhModalOpen(false);
      setWhForm({ code: '', name: '', address: '', managerIds: [] });
      onToast?.('Depósito criado com sucesso.');
      await loadData();
      onWarehousesChanged?.();
    } catch (err) {
      setWhFormError(formatApiError(err));
    } finally {
      setWhSubmitting(false);
    }
  };

  const openAssignManagers = (wh) => {
    setAssignWh(wh);
    setAssignManagerIds((wh.managers ?? []).map((m) => m.id));
    setAssignError('');
  };

  const handleSaveAssignManagers = async (e) => {
    e.preventDefault();
    if (!assignWh) return;
    setAssignError('');
    setAssignSubmitting(true);
    try {
      await apiFetch(`/warehouses/${assignWh.id}/managers`, {
        method: 'PUT',
        body: { managerIds: assignManagerIds },
      });
      setAssignWh(null);
      onToast?.('Gestores do depósito atualizados.');
      await loadData();
    } catch (err) {
      setAssignError(formatApiError(err));
    } finally {
      setAssignSubmitting(false);
    }
  };

  const handleDeleteWarehouse = async () => {
    if (!deleteWh) return;
    setDeleteError('');
    setDeleteSubmitting(true);
    try {
      await apiFetch(`/warehouses/${deleteWh.id}`, { method: 'DELETE' });
      setDeleteWh(null);
      onToast?.('Depósito removido com sucesso.');
      await loadData();
      onWarehousesChanged?.();
    } catch (err) {
      setDeleteError(formatApiError(err));
    } finally {
      setDeleteSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[34px] text-on-surface">
            Gestão de Pessoal
          </h1>
          <p className="text-[14px] text-on-surface-variant">
            {isAdmin
              ? 'Crie contas de Gestores, gerencie Depósitos e atribua responsáveis.'
              : 'Visualize seus depósitos vinculados e gerencie sua equipe de Operadores.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setWhFormError('');
                setWhModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg border border-outline-variant bg-surface-lowest hover:bg-surface-low text-on-surface text-[13px] font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              Novo Depósito
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setUserFormError('');
              setUserModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-[13px] font-semibold transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            {isAdmin ? 'Novo Gestor' : 'Novo Operador'}
          </button>
        </div>
      </section>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl bg-error-container text-on-error-container px-4 py-3 text-[13px] font-medium flex items-center justify-between gap-3"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void loadData()}
            className="underline font-semibold whitespace-nowrap"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl bg-surface-lowest border border-outline-variant p-12 flex items-center justify-center gap-2 text-on-surface-variant text-[14px]">
          <Loader2 className="w-5 h-5 animate-spin text-brand-terracotta" />
          <span>Carregando equipe e depósitos...</span>
        </div>
      ) : (
        <>
          {/* Depósitos */}
          {isAdmin ? (
            <section className="rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Warehouse className="w-5 h-5 text-brand-terracotta" />
                  <h2 className="text-[18px] font-semibold text-on-surface">
                    Depósitos ({warehouses.length})
                  </h2>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-outline-variant text-[12px] font-semibold text-on-surface-variant">
                      <th className="py-2.5 px-2.5">Código</th>
                      <th className="py-2.5 px-2.5">Nome</th>
                      <th className="py-2.5 px-2.5">Endereço</th>
                      <th className="py-2.5 px-2.5">Gestores atribuídos</th>
                      <th className="py-2.5 px-2.5">Status</th>
                      <th className="py-2.5 px-2.5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {warehouses.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-[13px] text-on-surface-variant">
                          Nenhum depósito cadastrado.
                        </td>
                      </tr>
                    ) : (
                      warehouses.map((wh) => (
                        <tr
                          key={wh.id}
                          className="border-b border-outline-variant/60 last:border-b-0 text-[13px]"
                        >
                          <td className="py-3 px-2.5 font-mono text-[12px] font-semibold text-on-surface">
                            {wh.code}
                          </td>
                          <td className="py-3 px-2.5 font-semibold text-on-surface">{wh.name}</td>
                          <td className="py-3 px-2.5 text-on-surface-variant">
                            {wh.address || '—'}
                          </td>
                          <td className="py-3 px-2.5 text-on-surface-variant">
                            {wh.managers?.length > 0
                              ? wh.managers.map((m) => m.name).join(', ')
                              : 'Sem gestor'}
                          </td>
                          <td className="py-3 px-2.5">
                            <StatusTag
                              tone={wh.status === 'ACTIVE' ? 'success' : 'neutral'}
                              label={wh.status === 'ACTIVE' ? 'Ativo' : 'Inativo'}
                            />
                          </td>
                          <td className="py-3 px-2.5">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openAssignManagers(wh)}
                                className="h-8 px-2.5 rounded-md border border-outline-variant bg-surface-lowest hover:bg-surface-low text-[12px] font-medium text-on-surface transition-colors whitespace-nowrap"
                              >
                                Atribuir gestores
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteWh(wh);
                                  setDeleteError('');
                                }}
                                aria-label={`Apagar depósito ${wh.name}`}
                                title="Apagar depósito"
                                className="w-8 h-8 rounded-md hover:bg-error-container/40 text-on-surface-variant hover:text-error flex items-center justify-center transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          ) : (
            <section className="rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Warehouse className="w-5 h-5 text-brand-terracotta" />
                <h2 className="text-[18px] font-semibold text-on-surface">
                  Meus Depósitos ({warehouses.length})
                </h2>
              </div>
              {warehouses.length === 0 ? (
                <p className="text-[13px] text-on-surface-variant">
                  Nenhum depósito foi vinculado a você ainda. Solicite ao Administrador.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {warehouses.map((wh) => (
                    <div
                      key={wh.id}
                      className="rounded-lg bg-surface-low border border-outline-variant p-3.5 flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[14px] text-on-surface">{wh.name}</span>
                        <span className="font-mono text-[11px] text-on-surface-variant">
                          {wh.code}
                        </span>
                      </div>
                      <span className="text-[12px] text-on-surface-variant">
                        {wh.address || 'Endereço não informado'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Gestores (ADMIN) ou Operadores (MANAGER) */}
          <section className="rounded-xl bg-surface-lowest border border-outline-variant p-5 sf-card-shadow flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-brand-terracotta" />
              <h2 className="text-[18px] font-semibold text-on-surface">
                {isAdmin
                  ? `Gestores (${managers.length})`
                  : `Meus Operadores (${operators.length})`}
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant text-[12px] font-semibold text-on-surface-variant">
                    <th className="py-2.5 px-2.5">Nome</th>
                    <th className="py-2.5 px-2.5">E-mail</th>
                    {isAdmin && <th className="py-2.5 px-2.5">Depósitos</th>}
                    {isAdmin && <th className="py-2.5 px-2.5 text-right">Operadores</th>}
                    <th className="py-2.5 px-2.5">Status</th>
                    <th className="py-2.5 px-2.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {(isAdmin ? managers : operators).length === 0 ? (
                    <tr>
                      <td
                        colSpan={isAdmin ? 6 : 4}
                        className="py-8 text-center text-[13px] text-on-surface-variant"
                      >
                        {isAdmin
                          ? 'Nenhum gestor cadastrado. Clique em "+ Novo Gestor" para começar.'
                          : 'Nenhum operador vinculado a você. Clique em "+ Novo Operador" para criar.'}
                      </td>
                    </tr>
                  ) : (
                    (isAdmin ? managers : operators).map((person) => (
                      <tr
                        key={person.id}
                        className="border-b border-outline-variant/60 last:border-b-0 text-[13px]"
                      >
                        <td className="py-3 px-2.5 font-semibold text-on-surface">{person.name}</td>
                        <td className="py-3 px-2.5 text-on-surface-variant">{person.email}</td>
                        {isAdmin && (
                          <td className="py-3 px-2.5 text-on-surface-variant">
                            {person.warehouseIds?.length > 0
                              ? person.warehouseIds
                                  .map((id) => warehouseNameById.get(id) ?? id)
                                  .join(', ')
                              : 'Nenhum'}
                          </td>
                        )}
                        {isAdmin && (
                          <td className="py-3 px-2.5 text-right tabular-nums text-on-surface">
                            {person.operatorCount ?? 0}
                          </td>
                        )}
                        <td className="py-3 px-2.5">
                          <StatusTag
                            tone={person.status === 'ACTIVE' ? 'success' : 'neutral'}
                            label={person.status === 'ACTIVE' ? 'Ativo' : 'Inativo'}
                          />
                        </td>
                        <td className="py-3 px-2.5">
                          <div className="flex items-center justify-end">
                            <button
                              type="button"
                              onClick={() => void handleToggleUserStatus(person)}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-outline-variant bg-surface-lowest hover:bg-surface-low text-[12px] font-medium text-on-surface transition-colors whitespace-nowrap"
                            >
                              <Power className="w-3.5 h-3.5" />
                              {person.status === 'ACTIVE' ? 'Inativar' : 'Reativar'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Modal: Criar Gestor / Operador */}
      {userModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
          onClick={() => setUserModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl bg-surface-lowest border border-outline-variant p-6 sf-card-shadow flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[18px] font-semibold text-on-surface">
                {isAdmin ? 'Novo Gestor' : 'Novo Operador'}
              </h3>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                aria-label="Fechar"
                className="text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1">
                <label htmlFor="team-user-name" className="text-[12px] font-semibold text-on-surface">
                  Nome completo
                </label>
                <input
                  id="team-user-name"
                  type="text"
                  required
                  value={userForm.name}
                  onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                  className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="team-user-email" className="text-[12px] font-semibold text-on-surface">
                  E-mail
                </label>
                <input
                  id="team-user-email"
                  type="email"
                  required
                  value={userForm.email}
                  onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                  className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="team-user-pass" className="text-[12px] font-semibold text-on-surface">
                  Senha inicial (mín. 8 caracteres)
                </label>
                <input
                  id="team-user-pass"
                  type="password"
                  required
                  minLength={8}
                  value={userForm.password}
                  onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                  className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
                />
              </div>

              {isAdmin && warehouses.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-on-surface">
                    Depósitos atribuídos
                  </span>
                  <div className="max-h-36 overflow-y-auto rounded-lg border border-outline-variant bg-surface p-2 flex flex-col gap-1.5">
                    {warehouses.map((wh) => (
                      <label
                        key={wh.id}
                        className="flex items-center gap-2 text-[13px] text-on-surface cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={userForm.warehouseIds.includes(wh.id)}
                          onChange={() =>
                            setUserForm({
                              ...userForm,
                              warehouseIds: toggleIdInList(userForm.warehouseIds, wh.id),
                            })
                          }
                          className="accent-primary"
                        />
                        <span>
                          {wh.name}{' '}
                          <span className="font-mono text-[11px] text-on-surface-variant">
                            ({wh.code})
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {userFormError && (
                <p
                  role="alert"
                  className="rounded-lg bg-error-container text-on-error-container px-3 py-2 text-[12px] font-medium"
                >
                  {userFormError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="h-10 px-4 rounded-lg border border-outline-variant text-[13px] font-semibold text-on-surface"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={userSubmitting}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-primary hover:bg-primary-hover disabled:opacity-70 text-on-primary text-[13px] font-semibold"
                >
                  {userSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {isAdmin ? 'Criar Gestor' : 'Criar Operador'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Criar Depósito (ADMIN) */}
      {whModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
          onClick={() => setWhModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl bg-surface-lowest border border-outline-variant p-6 sf-card-shadow flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[18px] font-semibold text-on-surface">Novo Depósito</h3>
              <button
                type="button"
                onClick={() => setWhModalOpen(false)}
                aria-label="Fechar"
                className="text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateWarehouse} className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1">
                <label htmlFor="team-wh-code" className="text-[12px] font-semibold text-on-surface">
                  Código (ex.: CD-SP)
                </label>
                <input
                  id="team-wh-code"
                  type="text"
                  required
                  value={whForm.code}
                  onChange={(e) => setWhForm({ ...whForm, code: e.target.value.toUpperCase() })}
                  className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] font-mono text-on-surface focus:border-brand-terracotta focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="team-wh-name" className="text-[12px] font-semibold text-on-surface">
                  Nome do depósito
                </label>
                <input
                  id="team-wh-name"
                  type="text"
                  required
                  value={whForm.name}
                  onChange={(e) => setWhForm({ ...whForm, name: e.target.value })}
                  className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="team-wh-addr" className="text-[12px] font-semibold text-on-surface">
                  Endereço (opcional)
                </label>
                <input
                  id="team-wh-addr"
                  type="text"
                  value={whForm.address}
                  onChange={(e) => setWhForm({ ...whForm, address: e.target.value })}
                  className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-[14px] text-on-surface focus:border-brand-terracotta focus:outline-none"
                />
              </div>

              {managers.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-on-surface">
                    Atribuir Gestores
                  </span>
                  <div className="max-h-36 overflow-y-auto rounded-lg border border-outline-variant bg-surface p-2 flex flex-col gap-1.5">
                    {managers.map((m) => (
                      <label
                        key={m.id}
                        className="flex items-center gap-2 text-[13px] text-on-surface cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={whForm.managerIds.includes(m.id)}
                          onChange={() =>
                            setWhForm({
                              ...whForm,
                              managerIds: toggleIdInList(whForm.managerIds, m.id),
                            })
                          }
                          className="accent-primary"
                        />
                        <span>
                          {m.name}{' '}
                          <span className="text-[11px] text-on-surface-variant">({m.email})</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {whFormError && (
                <p
                  role="alert"
                  className="rounded-lg bg-error-container text-on-error-container px-3 py-2 text-[12px] font-medium"
                >
                  {whFormError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setWhModalOpen(false)}
                  className="h-10 px-4 rounded-lg border border-outline-variant text-[13px] font-semibold text-on-surface"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={whSubmitting}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-primary hover:bg-primary-hover disabled:opacity-70 text-on-primary text-[13px] font-semibold"
                >
                  {whSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Criar Depósito
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Atribuir Gestores ao Depósito (ADMIN) */}
      {assignWh && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
          onClick={() => setAssignWh(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl bg-surface-lowest border border-outline-variant p-6 sf-card-shadow flex flex-col gap-4"
          >
            <h3 className="text-[18px] font-semibold text-on-surface">
              Gestores — {assignWh.name}
            </h3>

            <form onSubmit={handleSaveAssignManagers} className="flex flex-col gap-3.5">
              {managers.length === 0 ? (
                <p className="text-[13px] text-on-surface-variant">
                  Nenhum gestor cadastrado ainda.
                </p>
              ) : (
                <div className="max-h-48 overflow-y-auto rounded-lg border border-outline-variant bg-surface p-2.5 flex flex-col gap-2">
                  {managers.map((m) => (
                    <label
                      key={m.id}
                      className="flex items-center gap-2 text-[13px] text-on-surface cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={assignManagerIds.includes(m.id)}
                        onChange={() =>
                          setAssignManagerIds(toggleIdInList(assignManagerIds, m.id))
                        }
                        className="accent-primary"
                      />
                      <span>{m.name}</span>
                    </label>
                  ))}
                </div>
              )}

              {assignError && (
                <p
                  role="alert"
                  className="rounded-lg bg-error-container text-on-error-container px-3 py-2 text-[12px] font-medium"
                >
                  {assignError}
                </p>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssignWh(null)}
                  className="h-10 px-4 rounded-lg border border-outline-variant text-[13px] font-semibold text-on-surface"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={assignSubmitting}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-primary hover:bg-primary-hover disabled:opacity-70 text-on-primary text-[13px] font-semibold"
                >
                  {assignSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirmar Exclusão de Depósito (ADMIN) */}
      {deleteWh && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
          onClick={() => setDeleteWh(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl bg-surface-lowest border border-outline-variant p-6 sf-card-shadow flex flex-col gap-4"
          >
            <h3 className="text-[18px] font-semibold text-on-surface">Apagar depósito?</h3>
            <p className="text-[13px] text-on-surface-variant">
              Tem certeza que deseja apagar <strong>{deleteWh.name}</strong> ({deleteWh.code})? Só é
              permitido remover depósitos sem saldo, movimentações ou pedidos vinculados.
            </p>
            {deleteError && (
              <p
                role="alert"
                className="rounded-lg bg-error-container text-on-error-container px-3 py-2 text-[12px] font-medium"
              >
                {deleteError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteWh(null)}
                className="h-10 px-4 rounded-lg border border-outline-variant text-[13px] font-semibold text-on-surface"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleteSubmitting}
                onClick={() => void handleDeleteWarehouse()}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-error hover:opacity-90 disabled:opacity-70 text-on-error text-[13px] font-semibold"
              >
                {deleteSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Apagar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

