import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  KeyRound,
  LogOut,
  Plus,
  Settings,
  UserCheck,
} from 'lucide-react';
import { BLUEPRINT_LIMITS, EntitlementPeriod, TeamMember } from '../types/vacation';
import {
  formatShortDisplayDate,
  getMonthCalendarWeeks,
  getTodayDateStr,
  MONTH_NAMES_PT,
  WEEKDAY_INITIAL_PT,
} from '../utils/vacationUtils';

interface SidebarProps {
  currentYear: number;
  currentMonth: number;
  onSelectYearMonth: (year: number, month: number) => void;
  currentUserMember: TeamMember;
  effectiveBalance: number;
  userEntitlementPeriods: EntitlementPeriod[];
  usedDays: number;
  isAdmin: boolean;
  canChangePassword: boolean;
  onOpenCreateModal: () => void;
  onOpenSettingsModal: () => void;
  onUpdateOwnProfile: (displayName: string, team: string) => Promise<void>;
  onChangeOwnPassword: (newPassword: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  vacationDaysSet: Set<string>;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentYear,
  currentMonth,
  onSelectYearMonth,
  currentUserMember,
  effectiveBalance,
  userEntitlementPeriods,
  usedDays,
  isAdmin,
  canChangePassword,
  onOpenCreateModal,
  onOpenSettingsModal,
  onUpdateOwnProfile,
  onChangeOwnPassword,
  onSignOut,
  vacationDaysSet,
}) => {
  const [editingProfile, setEditingProfile] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [profileName, setProfileName] = useState(currentUserMember.displayName);
  const [newPassword, setNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const todayStr = getTodayDateStr();
  const miniWeeks = getMonthCalendarWeeks(currentYear, currentMonth);
  const availableDays = Math.max(0, effectiveBalance - usedDays);

  const handleMiniPrevMonth = () => {
    if (currentMonth === 0) {
      onSelectYearMonth(currentYear - 1, 11);
    } else {
      onSelectYearMonth(currentYear, currentMonth - 1);
    }
  };

  const handleMiniNextMonth = () => {
    if (currentMonth === 11) {
      onSelectYearMonth(currentYear + 1, 0);
    } else {
      onSelectYearMonth(currentYear, currentMonth + 1);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (profileName.trim().length < 2) return;
    setSavingProfile(true);
    try {
      await onUpdateOwnProfile(profileName.trim(), currentUserMember.team || 'Geral');
      setEditingProfile(false);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < BLUEPRINT_LIMITS.MIN_PASSWORD_LENGTH) {
      setPasswordError(`Mínimo de ${BLUEPRINT_LIMITS.MIN_PASSWORD_LENGTH} caracteres.`);
      return;
    }
    setPasswordError(null);
    setSavingProfile(true);
    try {
      await onChangeOwnPassword(newPassword);
      setNewPassword('');
      setChangingPassword(false);
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : 'Não foi possível alterar a senha.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <aside className="w-full lg:w-[264px] shrink-0 flex flex-col gap-6">
      {/* Google Calendar style primary action button */}
      <button
        type="button"
        onClick={onOpenCreateModal}
        className="inline-flex items-center justify-center gap-2.5 px-5 py-3 bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 rounded-xl shadow-sm font-medium text-sm transition-all hover:shadow cursor-pointer whitespace-nowrap"
      >
        <Plus className="w-4 h-4 text-blue-600" />
        <span>Cadastrar férias</span>
      </button>

      {/* Mini Month Calendar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold text-slate-800">
            {MONTH_NAMES_PT[currentMonth]} {currentYear}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleMiniPrevMonth}
              aria-label="Mês anterior"
              className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleMiniNextMonth}
              aria-label="Próximo mês"
              className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-y-1 text-center">
          {WEEKDAY_INITIAL_PT.map((label, idx) => (
            <div key={idx} className="text-[11px] font-medium text-slate-400 py-1">
              {label}
            </div>
          ))}
          {miniWeeks.flat().map((dateStr) => {
            const [y, m, d] = dateStr.split('-').map(Number);
            const isCurrentMonth = y === currentYear && m - 1 === currentMonth;
            const isToday = dateStr === todayStr;
            const hasVacation = vacationDaysSet.has(dateStr);

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => onSelectYearMonth(y, m - 1)}
                className={`relative h-7 w-7 mx-auto flex items-center justify-center rounded-full text-[11px] tabular-nums transition-colors cursor-pointer ${
                  isToday
                    ? 'bg-blue-600 text-white font-semibold'
                    : isCurrentMonth
                    ? 'text-slate-700 hover:bg-slate-100 font-medium'
                    : 'text-slate-300 hover:bg-slate-50'
                }`}
              >
                {d}
                {hasVacation && !isToday && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0.5 w-1 h-1 rounded-full bg-emerald-500"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Status Legend */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
        <h3 className="text-xs font-semibold text-slate-800">Legenda no calendário</h3>
        <div className="space-y-2 text-xs text-slate-600">
          <div className="flex items-center gap-2.5">
            <span className="w-3.5 h-3.5 rounded bg-emerald-100 border border-emerald-300 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-2.5 h-2.5 text-emerald-700" />
            </span>
            <span>Férias aprovadas</span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="w-3.5 h-3.5 rounded bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0">
              <Clock className="w-2.5 h-2.5 text-amber-700" />
            </span>
            <span>Solicitação pendente</span>
          </div>
        </div>
      </div>

      {/* Current User Balance & Profile */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 truncate">
              {currentUserMember.displayName}
            </p>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {isAdmin ? 'Administrador' : 'Colaborador'}
            </p>
            {currentUserMember.username && (
              <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                @{currentUserMember.username}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setProfileName(currentUserMember.displayName);
              setChangingPassword(false);
              setEditingProfile(!editingProfile);
            }}
            className="text-xs text-blue-600 hover:text-blue-700 font-medium shrink-0 cursor-pointer"
          >
            {editingProfile ? 'Fechar' : 'Editar'}
          </button>
        </div>

        {editingProfile ? (
          <form onSubmit={handleSaveProfile} className="space-y-2.5 pt-2 border-t border-slate-100">
            <input
              type="text"
              required
              maxLength={100}
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
              placeholder="Seu nome"
            />
            <button
              type="submit"
              disabled={savingProfile}
              className="w-full py-1.5 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-md transition-colors cursor-pointer"
            >
              {savingProfile ? 'Salvando...' : 'Salvar perfil'}
            </button>
          </form>
        ) : changingPassword ? (
          <form onSubmit={handleSavePassword} className="space-y-2 pt-2 border-t border-slate-100">
            {passwordError && <p className="text-[11px] text-rose-700">{passwordError}</p>}
            <input
              type="password"
              required
              minLength={BLUEPRINT_LIMITS.MIN_PASSWORD_LENGTH}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Nova senha (mín. 6)"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setChangingPassword(false);
                  setPasswordError(null);
                }}
                className="flex-1 py-1.5 px-2 text-xs text-slate-600 bg-slate-100 rounded-md cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="flex-1 py-1.5 px-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-md cursor-pointer"
              >
                {savingProfile ? '...' : 'Atualizar'}
              </button>
            </div>
          </form>
        ) : (
          <div className="pt-2 border-t border-slate-100 space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-slate-500 block">Saldo total</span>
                <span className="font-mono font-medium text-slate-900 tabular-nums">
                  {effectiveBalance} dias
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Disponível</span>
                <span className="font-mono font-semibold text-blue-700 tabular-nums">
                  {availableDays} dias
                </span>
              </div>
            </div>
            {userEntitlementPeriods.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-1">
                <span className="text-[11px] font-medium text-slate-500 block">
                  Períodos liberados
                </span>
                {userEntitlementPeriods.map((ep) => (
                  <div
                    key={ep.id}
                    className="flex items-center justify-between text-[11px] text-slate-600 font-mono tabular-nums"
                  >
                    <span>
                      {formatShortDisplayDate(ep.minDate)} – {formatShortDisplayDate(ep.maxDate)}
                    </span>
                    <span className="font-medium text-slate-800">{ep.balanceDays}d</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
          {isAdmin ? (
            <button
              type="button"
              onClick={onOpenSettingsModal}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              Acessos e períodos
            </button>
          ) : canChangePassword ? (
            <button
              type="button"
              onClick={() => {
                setEditingProfile(false);
                setChangingPassword(!changingPassword);
              }}
              className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Alterar senha
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              <UserCheck className="w-3.5 h-3.5" />
              Sincronizado
            </span>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-rose-600 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair
          </button>
        </div>
      </div>
    </aside>
  );
};
