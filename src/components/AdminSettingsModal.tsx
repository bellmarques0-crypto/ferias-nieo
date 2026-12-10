import React, { useEffect, useState } from 'react';
import {
  CalendarRange,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  EntitlementPeriod,
  GlobalSettings,
  TeamMember,
  UserRole,
} from '../types/vacation';
import { normalizeUsername } from '../firebase';
import { formatDisplayDate, getMemberEntitlementPeriods } from '../utils/vacationUtils';

export type AdminModalTab = 'team' | 'periods';

interface AdminSettingsModalProps {
  isOpen: boolean;
  initialTab?: AdminModalTab;
  onClose: () => void;
  settings: GlobalSettings;
  teamMembers: TeamMember[];
  entitlementPeriods: EntitlementPeriod[];
  currentAdminUid: string;
  onUpdateMember: (
    memberUid: string,
    updates: {
      displayName: string;
      team: string;
      vacationBalance: number;
      minVacationDate: string;
      maxVacationDate: string;
      role: UserRole;
      isActive: boolean;
    }
  ) => Promise<void>;
  onCreatePredefinedMember: (payload: {
    displayName: string;
    username: string;
    password: string;
  }) => Promise<string | void>;
  onCreateEntitlementPeriod: (payload: {
    collaboratorUid: string;
    minDate: string;
    maxDate: string;
    balanceDays: number;
    label: string;
  }) => Promise<void>;
  onUpdateEntitlementPeriod: (
    periodId: string,
    payload: {
      minDate: string;
      maxDate: string;
      balanceDays: number;
      label: string;
    }
  ) => Promise<void>;
  onDeleteEntitlementPeriod: (periodId: string) => Promise<void>;
}

export const AdminSettingsModal: React.FC<AdminSettingsModalProps> = ({
  isOpen,
  initialTab = 'team',
  onClose,
  settings,
  teamMembers,
  entitlementPeriods,
  currentAdminUid,
  onUpdateMember,
  onCreatePredefinedMember,
  onCreateEntitlementPeriod,
  onUpdateEntitlementPeriod,
  onDeleteEntitlementPeriod,
}) => {
  const [activeTab, setActiveTab] = useState<AdminModalTab>(initialTab);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  // Create predefined user state (ONLY nome, usuario, senha)
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberUsername, setNewMemberUsername] = useState('');
  const [usernameManuallyEdited, setUsernameManuallyEdited] = useState(false);
  const [newMemberPassword, setNewMemberPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(true);
  const [addingMember, setAddingMember] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [createdMemberNotice, setCreatedMemberNotice] = useState<{
    uid: string;
    name: string;
  } | null>(null);
  const [memberBusyUid, setMemberBusyUid] = useState<string | null>(null);

  // Entitlement periods state (separate space, multiple periods per collaborator)
  const [selectedCollaboratorUid, setSelectedCollaboratorUid] = useState<string>(
    teamMembers[0]?.uid || currentAdminUid
  );
  const [periodFilterUid, setPeriodFilterUid] = useState<string>('all');
  const [periodLabel, setPeriodLabel] = useState('');
  const [periodMinDate, setPeriodMinDate] = useState(settings.vacationWindowStart);
  const [periodMaxDate, setPeriodMaxDate] = useState(settings.vacationWindowEnd);
  const [periodBalanceDays, setPeriodBalanceDays] = useState(30);
  const [periodError, setPeriodError] = useState<string | null>(null);
  const [addingPeriod, setAddingPeriod] = useState(false);
  const [periodBusyId, setPeriodBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (
      teamMembers.length > 0 &&
      !teamMembers.some((m) => m.uid === selectedCollaboratorUid)
    ) {
      setSelectedCollaboratorUid(teamMembers[0].uid);
    }
  }, [teamMembers, selectedCollaboratorUid]);

  if (!isOpen) return null;

  const handleNameChange = (val: string) => {
    setNewMemberName(val);
    if (!usernameManuallyEdited) {
      const suggested = val
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '.')
        .replace(/[^a-z0-9._-]/g, '')
        .slice(0, BLUEPRINT_LIMITS.USERNAME_MAX);
      setNewMemberUsername(suggested);
    }
  };

  const handleGeneratePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    const arr = new Uint32Array(10);
    window.crypto.getRandomValues(arr);
    const pwd = Array.from(arr, (n) => chars[n % chars.length]).join('');
    setNewMemberPassword(pwd);
    setShowNewPassword(true);
  };

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newMemberName.trim();
    const cleanedUser = normalizeUsername(newMemberUsername);

    if (trimmedName.length < BLUEPRINT_LIMITS.NAME_MIN) {
      setMemberError('Informe o nome completo do colaborador.');
      return;
    }
    if (
      cleanedUser.length < BLUEPRINT_LIMITS.USERNAME_MIN ||
      cleanedUser.length > BLUEPRINT_LIMITS.USERNAME_MAX
    ) {
      setMemberError(
        `O usuário deve ter entre ${BLUEPRINT_LIMITS.USERNAME_MIN} e ${BLUEPRINT_LIMITS.USERNAME_MAX} caracteres.`
      );
      return;
    }
    if (newMemberPassword.length < BLUEPRINT_LIMITS.MIN_PASSWORD_LENGTH) {
      setMemberError(
        `A senha inicial deve ter no mínimo ${BLUEPRINT_LIMITS.MIN_PASSWORD_LENGTH} caracteres.`
      );
      return;
    }

    setMemberError(null);
    setCreatedMemberNotice(null);
    setAddingMember(true);
    try {
      const createdUid = await onCreatePredefinedMember({
        displayName: trimmedName,
        username: cleanedUser,
        password: newMemberPassword,
      });
      setNewMemberName('');
      setNewMemberUsername('');
      setUsernameManuallyEdited(false);
      setNewMemberPassword('');
      if (createdUid) {
        setCreatedMemberNotice({ uid: createdUid, name: trimmedName });
      }
    } catch (err) {
      setMemberError(
        err instanceof Error ? err.message : 'Não foi possível criar o usuário.'
      );
    } finally {
      setAddingMember(false);
    }
  };

  const handleAddEntitlementPeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCollaboratorUid) {
      setPeriodError('Selecione um colaborador.');
      return;
    }
    if (!periodMinDate || !periodMaxDate) {
      setPeriodError('Informe a data mínima e a data máxima do período.');
      return;
    }
    if (periodMinDate > periodMaxDate) {
      setPeriodError('A data mínima deve ser anterior ou igual à data máxima.');
      return;
    }
    if (!Number.isInteger(periodBalanceDays) || periodBalanceDays < 1 || periodBalanceDays > 60) {
      setPeriodError('O saldo do período deve ficar entre 1 e 60 dias.');
      return;
    }

    setPeriodError(null);
    setAddingPeriod(true);
    try {
      await onCreateEntitlementPeriod({
        collaboratorUid: selectedCollaboratorUid,
        minDate: periodMinDate,
        maxDate: periodMaxDate,
        balanceDays: Math.floor(periodBalanceDays),
        label: periodLabel.trim().slice(0, BLUEPRINT_LIMITS.LABEL_MAX),
      });
      setPeriodLabel('');
    } catch (err) {
      setPeriodError(
        err instanceof Error ? err.message : 'Não foi possível cadastrar o período.'
      );
    } finally {
      setAddingPeriod(false);
    }
  };

  const visiblePeriodMembers =
    periodFilterUid === 'all'
      ? teamMembers
      : teamMembers.filter((m) => m.uid === periodFilterUid);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full p-6 shadow-xl my-auto max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-slate-200">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Configurações administrativas
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Gerencie usuários de acesso e períodos de férias por colaborador.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg my-4 w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('team')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              activeTab === 'team'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Acessos e colaboradores ({teamMembers.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('periods')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              activeTab === 'periods'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Períodos de férias ({entitlementPeriods.length})
          </button>
        </div>

        {activeTab === 'team' ? (
          <div className="space-y-5">
            {/* Minimal Predefined Login Form: ONLY Nome, Usuário e Senha */}
            <form
              onSubmit={handleCreateMember}
              className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-800">
                  Novo cadastro de usuário
                </h3>
                <button
                  type="button"
                  onClick={handleGeneratePassword}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Gerar senha
                </button>
              </div>

              {memberError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                  {memberError}
                </div>
              )}

              {createdMemberNotice && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Usuário <strong>{createdMemberNotice.name}</strong> cadastrado. Agora você pode
                    definir um ou mais períodos de férias para ele.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCollaboratorUid(createdMemberNotice.uid);
                      setPeriodFilterUid(createdMemberNotice.uid);
                      setActiveTab('periods');
                    }}
                    className="font-medium text-emerald-800 underline hover:no-underline cursor-pointer"
                  >
                    Cadastrar períodos de férias →
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nome
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.NAME_MAX}
                    value={newMemberName}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="Ex.: Mariana Souza"
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Usuário
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.USERNAME_MAX}
                    value={newMemberUsername}
                    onChange={(e) => {
                      setUsernameManuallyEdited(true);
                      setNewMemberUsername(e.target.value);
                    }}
                    placeholder="Ex.: mariana.souza"
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Senha (mín. 6)
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={BLUEPRINT_LIMITS.MIN_PASSWORD_LENGTH}
                      value={newMemberPassword}
                      onChange={(e) => setNewMemberPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full pl-3 pr-8 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showNewPassword ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={addingMember}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg cursor-pointer disabled:opacity-60"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {addingMember ? 'Criando...' : 'Criar'}
                  </button>
                </div>
              </div>
            </form>

            {/* Member List (Access & Role Management Only) */}
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-80 overflow-y-auto">
              {teamMembers.map((member) => (
                <MemberAccessRow
                  key={member.uid}
                  member={member}
                  periodCount={getMemberEntitlementPeriods(member.uid, entitlementPeriods).length}
                  isCurrentAdmin={member.uid === currentAdminUid}
                  busy={memberBusyUid === member.uid}
                  onOpenPeriods={() => {
                    setSelectedCollaboratorUid(member.uid);
                    setPeriodFilterUid(member.uid);
                    setActiveTab('periods');
                  }}
                  onSave={async (updates) => {
                    setMemberBusyUid(member.uid);
                    try {
                      await onUpdateMember(member.uid, updates);
                    } finally {
                      setMemberBusyUid(null);
                    }
                  }}
                />
              ))}
            </div>
          </div>
        ) : (
          /* Dedicated Separate Space for Vacation Entitlement Periods */
          <div className="space-y-5">
            <form
              onSubmit={handleAddEntitlementPeriod}
              className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <CalendarRange className="w-3.5 h-3.5 text-blue-600" />
                  Cadastrar período de férias para colaborador
                </h3>
                <span className="text-[11px] text-slate-500">
                  Você pode cadastrar mais de um período por pessoa
                </span>
              </div>

              {periodError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                  {periodError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Colaborador
                  </label>
                  <select
                    value={selectedCollaboratorUid}
                    onChange={(e) => setSelectedCollaboratorUid(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {teamMembers.map((m) => (
                      <option key={m.uid} value={m.uid}>
                        {m.displayName} {m.username ? `(@${m.username})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Data mínima
                  </label>
                  <input
                    type="date"
                    required
                    value={periodMinDate}
                    onChange={(e) => setPeriodMinDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Data máxima
                  </label>
                  <input
                    type="date"
                    required
                    value={periodMaxDate}
                    onChange={(e) => setPeriodMaxDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Saldo (d)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={60}
                    value={periodBalanceDays}
                    onChange={(e) => setPeriodBalanceDays(parseInt(e.target.value || '1', 10))}
                    className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-9">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Identificação do período (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.LABEL_MAX}
                    value={periodLabel}
                    onChange={(e) => setPeriodLabel(e.target.value)}
                    placeholder="Ex.: Período aquisitivo 2026/2027"
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={addingPeriod}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg cursor-pointer disabled:opacity-60"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {addingPeriod ? 'Adicionando...' : 'Adicionar período'}
                  </button>
                </div>
              </div>
            </form>

            {/* Filter by collaborator */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-700">
                Períodos cadastrados por colaborador
              </span>
              <select
                value={periodFilterUid}
                onChange={(e) => setPeriodFilterUid(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">Todos os colaboradores ({teamMembers.length})</option>
                {teamMembers.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-3 max-h-80 overflow-y-auto pr-0.5">
              {visiblePeriodMembers.map((member) => {
                const memberPeriods = getMemberEntitlementPeriods(member.uid, entitlementPeriods);
                const totalBalance = memberPeriods.reduce((s, p) => s + p.balanceDays, 0);

                return (
                  <div
                    key={member.uid}
                    className="border border-slate-200 rounded-xl bg-white overflow-hidden"
                  >
                    <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-sm font-medium text-slate-900">
                          {member.displayName}
                        </span>
                        {member.username && (
                          <span className="ml-2 text-xs font-mono text-slate-400">
                            @{member.username}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs">
                        <span className="text-slate-600 font-mono tabular-nums">
                          {memberPeriods.length > 0
                            ? `${memberPeriods.length} período${memberPeriods.length > 1 ? 's' : ''} · ${totalBalance}d`
                            : `Sem períodos específicos (${member.vacationBalance}d padrão)`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedCollaboratorUid(member.uid)}
                          className="text-blue-600 hover:text-blue-700 font-medium cursor-pointer"
                        >
                          + Novo período
                        </button>
                      </div>
                    </div>

                    {memberPeriods.length === 0 ? (
                      <div className="px-3.5 py-3 text-xs text-slate-400">
                        Nenhum período cadastrado ainda para {member.displayName}.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {memberPeriods.map((period) => (
                          <EntitlementPeriodRow
                            key={period.id}
                            period={period}
                            busy={periodBusyId === period.id}
                            onSave={async (updates) => {
                              setPeriodBusyId(period.id);
                              try {
                                await onUpdateEntitlementPeriod(period.id, updates);
                              } finally {
                                setPeriodBusyId(null);
                              }
                            }}
                            onDelete={async () => {
                              setPeriodBusyId(period.id);
                              try {
                                await onDeleteEntitlementPeriod(period.id);
                              } finally {
                                setPeriodBusyId(null);
                              }
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface MemberAccessRowProps {
  member: TeamMember;
  periodCount: number;
  isCurrentAdmin: boolean;
  busy: boolean;
  onOpenPeriods: () => void;
  onSave: (updates: {
    displayName: string;
    team: string;
    vacationBalance: number;
    minVacationDate: string;
    maxVacationDate: string;
    role: UserRole;
    isActive: boolean;
  }) => Promise<void>;
}

const MemberAccessRow: React.FC<MemberAccessRowProps> = ({
  member,
  periodCount,
  isCurrentAdmin,
  busy,
  onOpenPeriods,
  onSave,
}) => {
  const [role, setRole] = useState<UserRole>(member.role);
  const isDirty = role !== member.role;

  return (
    <div className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
      <div className="min-w-0">
        <p className="font-medium text-slate-900 truncate">{member.displayName}</p>
        <p className="text-xs text-slate-400 font-mono truncate">
          {member.username ? `Usuário: ${member.username}` : 'Acesso Google'}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenPeriods}
          className="text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
        >
          {periodCount > 0
            ? `${periodCount} período${periodCount > 1 ? 's' : ''}`
            : 'Definir períodos'}
        </button>

        <select
          value={role}
          disabled={isCurrentAdmin}
          onChange={(e) => setRole(e.target.value as UserRole)}
          className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white disabled:bg-slate-100"
        >
          <option value="collaborator">Colaborador</option>
          <option value="admin">Admin</option>
        </select>

        {!isCurrentAdmin && (
          <button
            type="button"
            disabled={busy}
            title="Desativar acesso"
            onClick={() =>
              onSave({
                displayName: member.displayName,
                team: member.team,
                vacationBalance: member.vacationBalance,
                minVacationDate: member.minVacationDate || '',
                maxVacationDate: member.maxVacationDate || '',
                role,
                isActive: false,
              })
            }
            className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}

        {isDirty && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              onSave({
                displayName: member.displayName,
                team: member.team,
                vacationBalance: member.vacationBalance,
                minVacationDate: member.minVacationDate || '',
                maxVacationDate: member.maxVacationDate || '',
                role,
                isActive: true,
              })
            }
            className="px-2.5 py-1 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md cursor-pointer"
          >
            {busy ? '...' : 'Salvar'}
          </button>
        )}
      </div>
    </div>
  );
};

interface EntitlementPeriodRowProps {
  period: EntitlementPeriod;
  busy: boolean;
  onSave: (updates: {
    minDate: string;
    maxDate: string;
    balanceDays: number;
    label: string;
  }) => Promise<void>;
  onDelete: () => Promise<void>;
}

const EntitlementPeriodRow: React.FC<EntitlementPeriodRowProps> = ({
  period,
  busy,
  onSave,
  onDelete,
}) => {
  const [minDate, setMinDate] = useState(period.minDate);
  const [maxDate, setMaxDate] = useState(period.maxDate);
  const [balanceDays, setBalanceDays] = useState(period.balanceDays);
  const [label, setLabel] = useState(period.label || '');
  const [rowError, setRowError] = useState<string | null>(null);

  const isDirty =
    minDate !== period.minDate ||
    maxDate !== period.maxDate ||
    balanceDays !== period.balanceDays ||
    label !== (period.label || '');

  const handleSave = async () => {
    if (!minDate || !maxDate || minDate > maxDate) {
      setRowError('A data mínima deve ser anterior ou igual à data máxima.');
      return;
    }
    if (!Number.isInteger(balanceDays) || balanceDays < 1 || balanceDays > 60) {
      setRowError('Saldo deve estar entre 1 e 60 dias.');
      return;
    }
    setRowError(null);
    await onSave({
      minDate,
      maxDate,
      balanceDays: Math.floor(balanceDays),
      label: label.trim().slice(0, BLUEPRINT_LIMITS.LABEL_MAX),
    });
  };

  return (
    <div className="px-3.5 py-2.5 space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            maxLength={BLUEPRINT_LIMITS.LABEL_MAX}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Descrição"
            className="w-36 px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
          />
          <div className="flex items-center gap-1">
            <span className="text-[11px] text-slate-400">De</span>
            <input
              type="date"
              value={minDate}
              onChange={(e) => setMinDate(e.target.value)}
              className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
            />
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[11px] text-slate-400">Até</span>
            <input
              type="date"
              value={maxDate}
              onChange={(e) => setMaxDate(e.target.value)}
              className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
            />
          </div>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={1}
              max={60}
              value={balanceDays}
              onChange={(e) => setBalanceDays(parseInt(e.target.value || '1', 10))}
              className="w-16 px-2 py-1 text-xs font-mono tabular-nums border border-slate-300 rounded-md bg-white"
            />
            <span className="text-xs text-slate-500">d</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono text-slate-400 hidden md:inline">
            {formatDisplayDate(period.minDate)} – {formatDisplayDate(period.maxDate)}
          </span>
          {isDirty && (
            <button
              type="button"
              disabled={busy}
              onClick={handleSave}
              className="px-2.5 py-1 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md cursor-pointer"
            >
              {busy ? '...' : 'Salvar'}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onDelete}
            title="Excluir período"
            className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {rowError && <p className="text-xs text-rose-700">{rowError}</p>}
    </div>
  );
};
