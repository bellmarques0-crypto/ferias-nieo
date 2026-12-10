import React, { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, Plus, Trash2, X } from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  EntitlementPeriod,
  GlobalSettings,
  TeamMember,
  VacationPeriod,
  VacationRequest,
  VacationType,
} from '../types/vacation';
import {
  calculateEndDate,
  formatDisplayDate,
  getCollaboratorExistingPeriods,
  getCollaboratorUsedDays,
  getEffectiveCollaboratorBalance,
  getMemberEntitlementPeriods,
  getTodayDateStr,
  validateVacationSubmission,
} from '../utils/vacationUtils';

interface VacationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    collaboratorUid: string;
    collaboratorName: string;
    team: string;
    type: VacationType;
    periods: VacationPeriod[];
    totalDays: number;
    approveImmediately: boolean;
  }) => Promise<void>;
  editingVacation: VacationRequest | null;
  currentUserMember: TeamMember;
  teamMembers: TeamMember[];
  entitlementPeriods: EntitlementPeriod[];
  allVacations: VacationRequest[];
  settings: GlobalSettings;
  isAdmin: boolean;
}

interface DraftPeriod {
  startDate: string;
  days: number;
}

export const VacationModal: React.FC<VacationModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  editingVacation,
  currentUserMember,
  teamMembers,
  entitlementPeriods,
  allVacations,
  settings,
  isAdmin,
}) => {
  const initialUid = editingVacation?.collaboratorUid || currentUserMember.uid;
  const initialMember =
    teamMembers.find((m) => m.uid === initialUid) || currentUserMember;

  const [selectedUid, setSelectedUid] = useState<string>(initialUid);
  const [collaboratorName, setCollaboratorName] = useState<string>(
    editingVacation?.collaboratorName || initialMember.displayName
  );
  const [team, setTeam] = useState<string>(
    editingVacation?.team || initialMember.team || 'Geral'
  );
  const [type, setType] = useState<VacationType>(
    editingVacation?.type || 'integral'
  );
  const [integralStartDate, setIntegralStartDate] = useState<string>(
    editingVacation?.type === 'integral' && editingVacation.periods[0]
      ? editingVacation.periods[0].startDate
      : getTodayDateStr() >= settings.vacationWindowStart
      ? getTodayDateStr()
      : settings.vacationWindowStart
  );
  const [fractionalPeriods, setFractionalPeriods] = useState<DraftPeriod[]>(
    editingVacation?.type === 'fracionada' && editingVacation.periods.length > 0
      ? editingVacation.periods.map((p) => ({
          startDate: p.startDate,
          days: p.days,
        }))
      : [
          {
            startDate:
              getTodayDateStr() >= settings.vacationWindowStart
                ? getTodayDateStr()
                : settings.vacationWindowStart,
            days: 15,
          },
        ]
  );
  const [approveImmediately, setApproveImmediately] = useState<boolean>(
    editingVacation?.status === 'approved'
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (!isOpen) return null;

  const activeMember =
    teamMembers.find((m) => m.uid === selectedUid) || currentUserMember;
  const memberEntitlements = getMemberEntitlementPeriods(selectedUid, entitlementPeriods);
  const collaboratorBalance = getEffectiveCollaboratorBalance(
    activeMember,
    memberEntitlements
  );

  const effectiveWindowStart =
    memberEntitlements.length > 0
      ? memberEntitlements[0].minDate
      : activeMember.minVacationDate &&
        BLUEPRINT_LIMITS.DATE_PATTERN.test(activeMember.minVacationDate)
      ? activeMember.minVacationDate
      : settings.vacationWindowStart;

  const effectiveWindowEnd =
    memberEntitlements.length > 0
      ? memberEntitlements.reduce(
          (latest, p) => (p.maxDate > latest ? p.maxDate : latest),
          memberEntitlements[0].maxDate
        )
      : activeMember.maxVacationDate &&
        BLUEPRINT_LIMITS.DATE_PATTERN.test(activeMember.maxVacationDate)
      ? activeMember.maxVacationDate
      : settings.vacationWindowEnd;

  const alreadyUsedDays = getCollaboratorUsedDays(
    selectedUid,
    allVacations,
    editingVacation?.id
  );
  const availableBeforeRequest = Math.max(0, collaboratorBalance - alreadyUsedDays);

  const handleCollaboratorChange = (uid: string) => {
    setSelectedUid(uid);
    const member = teamMembers.find((m) => m.uid === uid);
    if (member) {
      setCollaboratorName(member.displayName);
      setTeam(member.team || 'Geral');
    }
    const nextEntitlements = getMemberEntitlementPeriods(uid, entitlementPeriods);
    if (nextEntitlements.length > 0) {
      setIntegralStartDate(nextEntitlements[0].minDate);
    }
  };

  const integralDays = useMemo(() => {
    if (memberEntitlements.length === 0) {
      return availableBeforeRequest > 0 ? availableBeforeRequest : collaboratorBalance;
    }
    const matchingEp =
      memberEntitlements.find(
        (ep) => integralStartDate >= ep.minDate && integralStartDate <= ep.maxDate
      ) || memberEntitlements[0];
    const existingPeriods = getCollaboratorExistingPeriods(
      selectedUid,
      allVacations,
      editingVacation?.id
    );
    const usedInMatchingEp = existingPeriods
      .filter((p) => p.startDate >= matchingEp.minDate && p.endDate <= matchingEp.maxDate)
      .reduce((sum, p) => sum + p.days, 0);
    const remainingInMatchingEp = Math.max(0, matchingEp.balanceDays - usedInMatchingEp);
    return Math.min(availableBeforeRequest, remainingInMatchingEp);
  }, [
    memberEntitlements,
    availableBeforeRequest,
    collaboratorBalance,
    integralStartDate,
    selectedUid,
    allVacations,
    editingVacation?.id,
  ]);

  const computedPeriods: VacationPeriod[] = useMemo(() => {
    if (type === 'integral') {
      const endDate = calculateEndDate(integralStartDate, integralDays);
      return [
        {
          startDate: integralStartDate,
          endDate,
          days: integralDays,
        },
      ];
    }

    return fractionalPeriods.map((fp) => ({
      startDate: fp.startDate,
      endDate: calculateEndDate(fp.startDate, fp.days),
      days: Number.isFinite(fp.days) ? Math.floor(fp.days) : 0,
    }));
  }, [type, integralStartDate, integralDays, fractionalPeriods]);

  const totalRequestedDays = computedPeriods.reduce((acc, p) => acc + p.days, 0);

  const validation = useMemo(
    () =>
      validateVacationSubmission({
        collaboratorUid: selectedUid,
        collaboratorName,
        team,
        type,
        periods: computedPeriods,
        collaboratorBalance,
        memberMinDate: activeMember.minVacationDate,
        memberMaxDate: activeMember.maxVacationDate,
        entitlementPeriods: memberEntitlements,
        allVacations,
        settings,
        isAdminUser: isAdmin,
        editingVacationId: editingVacation?.id,
      }),
    [
      selectedUid,
      collaboratorName,
      team,
      type,
      computedPeriods,
      collaboratorBalance,
      activeMember.minVacationDate,
      activeMember.maxVacationDate,
      memberEntitlements,
      allVacations,
      settings,
      isAdmin,
      editingVacation?.id,
    ]
  );

  const handleAddPeriod = () => {
    if (fractionalPeriods.length >= BLUEPRINT_LIMITS.MAX_PERIODS) return;
    const last = fractionalPeriods[fractionalPeriods.length - 1];
    const lastEnd = calculateEndDate(last.startDate, last.days);
    const nextSuggestedStart = lastEnd
      ? calculateEndDate(lastEnd, 2)
      : effectiveWindowStart;
    const remainingSuggestion = Math.max(
      BLUEPRINT_LIMITS.MIN_FRACTION_DAYS,
      Math.min(10, Math.max(0, availableBeforeRequest - totalRequestedDays))
    );
    setFractionalPeriods([
      ...fractionalPeriods,
      {
        startDate: nextSuggestedStart || effectiveWindowStart,
        days: remainingSuggestion || 5,
      },
    ]);
  };

  const handleRemovePeriod = (idx: number) => {
    if (fractionalPeriods.length <= 1) return;
    setFractionalPeriods(fractionalPeriods.filter((_, i) => i !== idx));
  };

  const handleUpdatePeriod = (idx: number, patch: Partial<DraftPeriod>) => {
    setFractionalPeriods(
      fractionalPeriods.map((p, i) => (i === idx ? { ...p, ...patch } : p))
    );
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (validation.errors.length > 0) return;

    setSubmitError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        collaboratorUid: selectedUid,
        collaboratorName: collaboratorName.trim(),
        team: team.trim(),
        type,
        periods: computedPeriods,
        totalDays: totalRequestedDays,
        approveImmediately: isAdmin && approveImmediately,
      });
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Não foi possível salvar a solicitação.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 shadow-xl my-auto max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              {editingVacation ? 'Editar solicitação de férias' : 'Cadastrar férias'}
            </h2>
            {memberEntitlements.length > 0 ? (
              <div className="text-xs text-slate-500 mt-1 space-y-0.5">
                <p>
                  Períodos liberados:{' '}
                  {memberEntitlements
                    .map(
                      (ep) =>
                        `${ep.label ? `${ep.label} (` : ''}${formatDisplayDate(
                          ep.minDate
                        )} – ${formatDisplayDate(ep.maxDate)}, ${ep.balanceDays}d${
                          ep.label ? ')' : ''
                        }`
                    )
                    .join(' · ')}
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-500 mt-0.5">
                Janela permitida: {formatDisplayDate(effectiveWindowStart)} até{' '}
                {formatDisplayDate(effectiveWindowEnd)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-5 pt-5">
          {/* Collaborator */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Nome do colaborador
            </label>
            {isAdmin ? (
              <select
                value={selectedUid}
                disabled={Boolean(editingVacation)}
                onChange={(e) => handleCollaboratorChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {teamMembers.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                readOnly
                value={collaboratorName}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 text-slate-700"
              />
            )}
          </div>

          {/* Type selector */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Tipo de férias
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setType('integral')}
                className={`py-2 px-3 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                  type === 'integral'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Integral ({integralDays} dias)
              </button>
              <button
                type="button"
                onClick={() => setType('fracionada')}
                className={`py-2 px-3 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                  type === 'fracionada'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Fracionada (até 3 períodos)
              </button>
            </div>
          </div>

          {/* Integral vs Fractional Inputs */}
          {type === 'integral' ? (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Data de início
                  </label>
                  <input
                    type="date"
                    required
                    min={effectiveWindowStart}
                    max={effectiveWindowEnd}
                    value={integralStartDate}
                    onChange={(e) => setIntegralStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <span className="block text-xs font-medium text-slate-500 mb-1.5">
                    Saldo utilizado
                  </span>
                  <div className="px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900 tabular-nums">
                    {integralDays} dias
                  </div>
                </div>
                <div>
                  <span className="block text-xs font-medium text-slate-500 mb-1.5">
                    Término calculado
                  </span>
                  <div className="px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900 tabular-nums">
                    {computedPeriods[0]?.endDate
                      ? formatDisplayDate(computedPeriods[0].endDate)
                      : '—'}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Mínimo de {BLUEPRINT_LIMITS.MIN_FRACTION_DAYS} dias por período, sendo ao menos um
                  com {BLUEPRINT_LIMITS.MIN_PRIMARY_FRACTION_DAYS}+ dias.
                </span>
                {fractionalPeriods.length < BLUEPRINT_LIMITS.MAX_PERIODS && (
                  <button
                    type="button"
                    onClick={handleAddPeriod}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Adicionar período
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {fractionalPeriods.map((period, idx) => {
                  const endStr = calculateEndDate(period.startDate, period.days);
                  return (
                    <div
                      key={idx}
                      className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                    >
                      <div className="sm:col-span-5">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Início (Período {idx + 1})
                        </label>
                        <input
                          type="date"
                          required
                          min={effectiveWindowStart}
                          max={effectiveWindowEnd}
                          value={period.startDate}
                          onChange={(e) =>
                            handleUpdatePeriod(idx, { startDate: e.target.value })
                          }
                          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Dias
                        </label>
                        <input
                          type="number"
                          required
                          min={1}
                          max={60}
                          value={period.days || ''}
                          onChange={(e) =>
                            handleUpdatePeriod(idx, {
                              days: parseInt(e.target.value || '0', 10),
                            })
                          }
                          className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <span className="block text-xs font-medium text-slate-500 mb-1">
                          Término
                        </span>
                        <div className="px-3 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-800">
                          {endStr ? formatDisplayDate(endStr) : '—'}
                        </div>
                      </div>

                      <div className="sm:col-span-1 flex justify-end">
                        {fractionalPeriods.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemovePeriod(idx)}
                            title="Remover período"
                            className="p-2 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Summary Panel */}
          <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
              <span>Resumo da solicitação</span>
              <span className="font-mono tabular-nums text-slate-600">
                Saldo atual: {availableBeforeRequest} dias
              </span>
            </div>

            <div className="divide-y divide-slate-100 text-xs">
              {computedPeriods.map((p, idx) => (
                <div key={idx} className="py-1.5 flex items-center justify-between gap-4">
                  <span className="text-slate-700">
                    Período {idx + 1}:{' '}
                    <span className="font-mono tabular-nums text-slate-900">
                      {p.startDate ? formatDisplayDate(p.startDate) : '—'} até{' '}
                      {p.endDate ? formatDisplayDate(p.endDate) : '—'}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums font-medium text-slate-900">
                    {p.days} dia{p.days === 1 ? '' : 's'}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-slate-600">
                Total solicitado:{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {totalRequestedDays} dias
                </strong>
              </span>
              <span className="text-slate-600">
                Saldo restante:{' '}
                <strong
                  className={`font-mono tabular-nums ${
                    validation.remainingBalanceAfter < 0 ? 'text-rose-700' : 'text-blue-700'
                  }`}
                >
                  {validation.remainingBalanceAfter} dias
                </strong>
              </span>
            </div>
          </div>

          {/* Conflict Warnings (Amber) */}
          {(validation.warnings.length > 0 || validation.conflicts.length > 0) && (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl space-y-1.5 text-xs text-amber-900">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Alerta de sobreposição de datas</span>
              </div>
              {validation.warnings.map((w, i) => (
                <p key={i}>{w}</p>
              ))}
              {validation.conflicts.length > 0 && (
                <ul className="list-disc pl-5 space-y-0.5 text-amber-800">
                  {validation.conflicts.map((c, i) => (
                    <li key={i}>
                      {c.collaboratorName} ({c.status === 'approved' ? 'Aprovado' : 'Pendente'}):{' '}
                      {formatDisplayDate(c.overlapStart)} – {formatDisplayDate(c.overlapEnd)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Validation Errors (Red) */}
          {(validation.errors.length > 0 || submitError) && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl space-y-1 text-xs text-rose-800">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
                <span>Ajustes necessários</span>
              </div>
              {submitError && <p>{submitError}</p>}
              {validation.errors.map((err, i) => (
                <p key={i}>• {err}</p>
              ))}
            </div>
          )}

          {isAdmin && !editingVacation && (
            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={approveImmediately}
                onChange={(e) => setApproveImmediately(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Registrar já como férias aprovadas</span>
            </label>
          )}

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || validation.errors.length > 0}
              className="px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
            >
              {submitting
                ? 'Salvando...'
                : editingVacation
                ? 'Salvar alterações'
                : 'Enviar solicitação'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
