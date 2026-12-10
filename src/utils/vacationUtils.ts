import {
  BLUEPRINT_LIMITS,
  DEFAULT_TEAMS,
  EntitlementPeriod,
  GlobalSettings,
  TeamConflictInfo,
  TeamMember,
  VacationPeriod,
  VacationRequest,
  VacationType,
  ValidationResult,
} from '../types/vacation';

export const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export const MONTH_SHORT_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

export const WEEKDAY_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;
export const WEEKDAY_INITIAL_PT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;

export function getDefaultSettings(): GlobalSettings {
  const now = new Date();
  const year = now.getFullYear();
  return {
    vacationWindowStart: `${year}-01-01`,
    vacationWindowEnd: `${year + 1}-12-31`,
    registrationOpenDate: `${year}-01-01`,
    registrationCloseDate: `${year + 1}-12-31`,
    maxSimultaneousPerTeam: 2,
    teams: [...DEFAULT_TEAMS],
  };
}

export function getTodayDateStr(): string {
  const now = new Date();
  return formatDateParts(now.getFullYear(), now.getMonth(), now.getDate());
}

export function formatDateParts(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function parseDateStrToUTC(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function formatUTCDateStr(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToDateStr(dateStr: string, daysToAdd: number): string {
  if (!BLUEPRINT_LIMITS.DATE_PATTERN.test(dateStr)) return '';
  const dt = parseDateStrToUTC(dateStr);
  dt.setUTCDate(dt.getUTCDate() + daysToAdd);
  return formatUTCDateStr(dt);
}

export function calculateEndDate(startDate: string, days: number): string {
  if (!BLUEPRINT_LIMITS.DATE_PATTERN.test(startDate) || !Number.isFinite(days) || days < 1) {
    return '';
  }
  return addDaysToDateStr(startDate, Math.floor(days) - 1);
}

export function formatDisplayDate(dateStr: string): string {
  if (!BLUEPRINT_LIMITS.DATE_PATTERN.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

export function formatShortDisplayDate(dateStr: string): string {
  if (!BLUEPRINT_LIMITS.DATE_PATTERN.test(dateStr)) return dateStr;
  const [, m, d] = dateStr.split('-');
  return `${d}/${m}`;
}

export function periodsOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function enumerateDatesInRange(startStr: string, endStr: string): string[] {
  const result: string[] = [];
  if (!BLUEPRINT_LIMITS.DATE_PATTERN.test(startStr) || !BLUEPRINT_LIMITS.DATE_PATTERN.test(endStr)) {
    return result;
  }
  let current = parseDateStrToUTC(startStr);
  const end = parseDateStrToUTC(endStr);
  let guard = 0;
  while (current <= end && guard < 120) {
    result.push(formatUTCDateStr(current));
    current = new Date(current.getTime() + 86400000);
    guard++;
  }
  return result;
}

export function getMonthCalendarWeeks(year: number, monthIndex: number): string[][] {
  const firstDayOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  const startWeekday = firstDayOfMonth.getUTCDay(); // 0 = Sun
  const lastDayOfMonth = new Date(Date.UTC(year, monthIndex + 1, 0));
  const totalDays = lastDayOfMonth.getUTCDate();

  const totalCells = Math.ceil((startWeekday + totalDays) / 7) * 7;
  const gridStart = new Date(Date.UTC(year, monthIndex, 1 - startWeekday));

  const weeks: string[][] = [];
  let currentWeek: string[] = [];

  for (let i = 0; i < totalCells; i++) {
    const cellDate = new Date(gridStart.getTime() + i * 86400000);
    currentWeek.push(formatUTCDateStr(cellDate));
    if (currentWeek.length === 7) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
  }
  return weeks;
}

export function getCollaboratorUsedDays(
  collaboratorUid: string,
  allVacations: VacationRequest[],
  excludeVacationId?: string
): number {
  return allVacations
    .filter(
      (v) =>
        v.collaboratorUid === collaboratorUid &&
        v.status !== 'rejected' &&
        v.id !== excludeVacationId
    )
    .reduce((sum, v) => sum + v.totalDays, 0);
}

export function getCollaboratorExistingPeriods(
  collaboratorUid: string,
  allVacations: VacationRequest[],
  excludeVacationId?: string
): VacationPeriod[] {
  return allVacations
    .filter(
      (v) =>
        v.collaboratorUid === collaboratorUid &&
        v.status !== 'rejected' &&
        v.id !== excludeVacationId
    )
    .flatMap((v) => v.periods);
}

export function getMemberEntitlementPeriods(
  collaboratorUid: string,
  allEntitlementPeriods: EntitlementPeriod[]
): EntitlementPeriod[] {
  return allEntitlementPeriods
    .filter((p) => p.collaboratorUid === collaboratorUid && p.isActive !== false)
    .sort((a, b) => a.minDate.localeCompare(b.minDate));
}

export function getEffectiveCollaboratorBalance(
  member: Pick<TeamMember, 'uid' | 'vacationBalance'>,
  memberPeriods: EntitlementPeriod[]
): number {
  if (memberPeriods.length > 0) {
    return memberPeriods.reduce((sum, p) => sum + p.balanceDays, 0);
  }
  return member.vacationBalance;
}

export function validateVacationSubmission(params: {
  collaboratorUid: string;
  collaboratorName: string;
  team: string;
  type: VacationType;
  periods: VacationPeriod[];
  collaboratorBalance: number;
  memberMinDate?: string;
  memberMaxDate?: string;
  entitlementPeriods?: EntitlementPeriod[];
  allVacations: VacationRequest[];
  settings: GlobalSettings;
  isAdminUser: boolean;
  editingVacationId?: string;
}): ValidationResult {
  const {
    collaboratorUid,
    collaboratorName,
    team,
    type,
    periods,
    collaboratorBalance,
    memberMinDate,
    memberMaxDate,
    entitlementPeriods = [],
    allVacations,
    settings,
    isAdminUser,
    editingVacationId,
  } = params;

  const hasMultiPeriods = entitlementPeriods.length > 0;
  const effectiveWindowStart =
    memberMinDate && BLUEPRINT_LIMITS.DATE_PATTERN.test(memberMinDate)
      ? memberMinDate
      : settings.vacationWindowStart;
  const effectiveWindowEnd =
    memberMaxDate && BLUEPRINT_LIMITS.DATE_PATTERN.test(memberMaxDate)
      ? memberMaxDate
      : settings.vacationWindowEnd;

  const errors: string[] = [];
  const warnings: string[] = [];
  const conflicts: TeamConflictInfo[] = [];

  const trimmedName = collaboratorName.trim();
  const trimmedTeam = team.trim();

  if (trimmedName.length < BLUEPRINT_LIMITS.NAME_MIN || trimmedName.length > BLUEPRINT_LIMITS.NAME_MAX) {
    errors.push(
      `O nome do colaborador deve ter entre ${BLUEPRINT_LIMITS.NAME_MIN} e ${BLUEPRINT_LIMITS.NAME_MAX} caracteres.`
    );
  }

  if (trimmedTeam.length < BLUEPRINT_LIMITS.TEAM_MIN || trimmedTeam.length > BLUEPRINT_LIMITS.TEAM_MAX) {
    errors.push('Dados do colaborador inválidos.');
  }

  if (!collaboratorUid || !BLUEPRINT_LIMITS.ID_PATTERN.test(collaboratorUid)) {
    errors.push('Colaborador selecionado inválido.');
  }

  if (!hasMultiPeriods && collaboratorBalance <= 0) {
    errors.push(
      'Nenhum período de férias com saldo foi cadastrado para este colaborador. Cadastre ao menos um período em "Períodos de férias".'
    );
  }

  // Registration window check
  const todayStr = getTodayDateStr();
  if (todayStr < settings.registrationOpenDate || todayStr > settings.registrationCloseDate) {
    const windowMsg = `O período para cadastro de férias é de ${formatDisplayDate(
      settings.registrationOpenDate
    )} até ${formatDisplayDate(settings.registrationCloseDate)}.`;
    if (isAdminUser) {
      warnings.push(`${windowMsg} (Como administrador, você ainda pode registrar.)`);
    } else {
      errors.push(windowMsg);
    }
  }

  if (periods.length === 0) {
    errors.push('Informe ao menos um período de férias.');
  }

  if (type === 'integral' && periods.length > 1) {
    errors.push('Férias integrais devem possuir exatamente um período.');
  }

  if (type === 'fracionada' && periods.length > BLUEPRINT_LIMITS.MAX_PERIODS) {
    errors.push(`Férias fracionadas permitem no máximo ${BLUEPRINT_LIMITS.MAX_PERIODS} períodos por solicitação.`);
  }

  // Validate individual periods
  let requestedTotalDays = 0;
  periods.forEach((period, index) => {
    const label = periods.length > 1 ? `Período ${index + 1}` : 'Período';
    if (!BLUEPRINT_LIMITS.DATE_PATTERN.test(period.startDate)) {
      errors.push(`${label}: informe a data de início.`);
      return;
    }
    if (!Number.isInteger(period.days) || period.days < 1) {
      errors.push(`${label}: informe uma quantidade válida de dias.`);
      return;
    }
    if (!BLUEPRINT_LIMITS.DATE_PATTERN.test(period.endDate) || period.endDate < period.startDate) {
      errors.push(`${label}: data de término inválida.`);
      return;
    }

    requestedTotalDays += period.days;

    // Vacation window check
    if (hasMultiPeriods) {
      const fitsAnyEntitlement = entitlementPeriods.some(
        (ep) => period.startDate >= ep.minDate && period.endDate <= ep.maxDate
      );
      if (!fitsAnyEntitlement) {
        const formattedRanges = entitlementPeriods
          .map((ep) => `${formatDisplayDate(ep.minDate)} a ${formatDisplayDate(ep.maxDate)}`)
          .join('; ');
        errors.push(
          `${label} (${formatDisplayDate(period.startDate)} – ${formatDisplayDate(
            period.endDate
          )}) está fora dos períodos cadastrados para este colaborador (${formattedRanges}).`
        );
      }
    } else if (period.startDate < effectiveWindowStart || period.endDate > effectiveWindowEnd) {
      errors.push(
        `${label} (${formatDisplayDate(period.startDate)} – ${formatDisplayDate(
          period.endDate
        )}) está fora da janela permitida (${formatDisplayDate(
          effectiveWindowStart
        )} a ${formatDisplayDate(effectiveWindowEnd)}).`
      );
    }

    // Legal minimum per fractional period (5 days)
    if (type === 'fracionada' && period.days < BLUEPRINT_LIMITS.MIN_FRACTION_DAYS) {
      errors.push(
        `${label}: no fracionamento, cada período deve ter no mínimo ${BLUEPRINT_LIMITS.MIN_FRACTION_DAYS} dias corridos.`
      );
    }
  });

  // Balance check
  const alreadyUsedDays = getCollaboratorUsedDays(collaboratorUid, allVacations, editingVacationId);
  const availableBeforeRequest = Math.max(0, collaboratorBalance - alreadyUsedDays);
  const remainingBalanceAfter = availableBeforeRequest - requestedTotalDays;

  if (requestedTotalDays <= 0) {
    errors.push('O total de dias solicitados deve ser maior que zero.');
  } else if (requestedTotalDays > availableBeforeRequest) {
    errors.push(
      `Total solicitado (${requestedTotalDays} dias) ultrapassa o saldo disponível (${availableBeforeRequest} dias).`
    );
  }

  // Legal fractional rule: at least one period >= 14 days
  const existingPeriods = getCollaboratorExistingPeriods(
    collaboratorUid,
    allVacations,
    editingVacationId
  );

  if (type === 'fracionada' && periods.length > 0 && remainingBalanceAfter >= 0) {
    if (entitlementPeriods.length > 1) {
      // Validate per entitlement cycle when multiple entitlement periods are configured
      entitlementPeriods.forEach((ep) => {
        const newInEp = periods.filter(
          (p) => p.startDate >= ep.minDate && p.endDate <= ep.maxDate
        );
        if (newInEp.length === 0) return;

        const existingInEp = existingPeriods.filter(
          (p) => p.startDate >= ep.minDate && p.endDate <= ep.maxDate
        );
        const usedInEp =
          existingInEp.reduce((s, p) => s + p.days, 0) +
          newInEp.reduce((s, p) => s + p.days, 0);

        if (usedInEp > ep.balanceDays) {
          errors.push(
            `No período ${formatDisplayDate(ep.minDate)} – ${formatDisplayDate(
              ep.maxDate
            )}, o total usado (${usedInEp}d) excede o saldo do período (${ep.balanceDays}d).`
          );
          return;
        }

        const remainingInEp = ep.balanceDays - usedInEp;
        const allInEp = [...existingInEp, ...newInEp];
        const has14PlusInEp = allInEp.some(
          (p) => p.days >= BLUEPRINT_LIMITS.MIN_PRIMARY_FRACTION_DAYS
        );

        if (allInEp.length > BLUEPRINT_LIMITS.MAX_PERIODS) {
          errors.push(
            `O período ${formatDisplayDate(ep.minDate)} – ${formatDisplayDate(
              ep.maxDate
            )} permite no máximo ${BLUEPRINT_LIMITS.MAX_PERIODS} fracionamentos.`
          );
        }

        if (remainingInEp < BLUEPRINT_LIMITS.MIN_PRIMARY_FRACTION_DAYS && !has14PlusInEp) {
          errors.push(
            `No período ${formatDisplayDate(ep.minDate)} – ${formatDisplayDate(
              ep.maxDate
            )}, pelo menos um fracionamento deve ter ${BLUEPRINT_LIMITS.MIN_PRIMARY_FRACTION_DAYS} dias ou mais.`
          );
        }

        if (remainingInEp > 0 && remainingInEp < BLUEPRINT_LIMITS.MIN_FRACTION_DAYS) {
          errors.push(
            `O saldo restante (${remainingInEp} dia${remainingInEp > 1 ? 's' : ''}) no período ${formatDisplayDate(
              ep.minDate
            )} – ${formatDisplayDate(ep.maxDate)} ficaria abaixo de ${BLUEPRINT_LIMITS.MIN_FRACTION_DAYS} dias.`
          );
        }
      });
    } else {
      const allCyclePeriods = [...existingPeriods, ...periods];
      const has14PlusPeriod = allCyclePeriods.some(
        (p) => p.days >= BLUEPRINT_LIMITS.MIN_PRIMARY_FRACTION_DAYS
      );
      const totalCycleRequests = allVacations.filter(
        (v) =>
          v.collaboratorUid === collaboratorUid &&
          v.status !== 'rejected' &&
          v.id !== editingVacationId
      ).length;

      if (existingPeriods.length + periods.length > BLUEPRINT_LIMITS.MAX_PERIODS) {
        errors.push(
          `O colaborador já possui ${existingPeriods.length} período(s) cadastrado(s). O limite total é de ${BLUEPRINT_LIMITS.MAX_PERIODS} períodos.`
        );
      }

      if (remainingBalanceAfter < BLUEPRINT_LIMITS.MIN_PRIMARY_FRACTION_DAYS && !has14PlusPeriod) {
        errors.push(
          `Pelo menos um dos períodos fracionados deve ter ${BLUEPRINT_LIMITS.MIN_PRIMARY_FRACTION_DAYS} dias corridos ou mais.`
        );
      } else if (
        periods.length >= 2 &&
        !has14PlusPeriod &&
        totalCycleRequests === 0 &&
        remainingBalanceAfter === 0
      ) {
        errors.push(
          `No fracionamento, pelo menos um período deve ter ${BLUEPRINT_LIMITS.MIN_PRIMARY_FRACTION_DAYS} dias ou mais.`
        );
      }

      if (
        remainingBalanceAfter > 0 &&
        remainingBalanceAfter < BLUEPRINT_LIMITS.MIN_FRACTION_DAYS
      ) {
        errors.push(
          `O saldo restante (${remainingBalanceAfter} dia${remainingBalanceAfter > 1 ? 's' : ''}) ficaria abaixo do mínimo legal de ${BLUEPRINT_LIMITS.MIN_FRACTION_DAYS} dias para um próximo período.`
        );
      }
    }
  }

  // Self-overlap check (within form periods)
  for (let i = 0; i < periods.length; i++) {
    for (let j = i + 1; j < periods.length; j++) {
      const a = periods[i];
      const b = periods[j];
      if (a.startDate && a.endDate && b.startDate && b.endDate && periodsOverlap(a.startDate, a.endDate, b.startDate, b.endDate)) {
        errors.push(`Os períodos ${i + 1} e ${j + 1} estão sobrepostos.`);
      }
    }
  }

  // Self-overlap check against existing non-rejected requests
  for (const newP of periods) {
    if (!newP.startDate || !newP.endDate) continue;
    for (const existingP of existingPeriods) {
      if (periodsOverlap(newP.startDate, newP.endDate, existingP.startDate, existingP.endDate)) {
        errors.push(
          `O período ${formatDisplayDate(newP.startDate)} – ${formatDisplayDate(
            newP.endDate
          )} sobrepõe outro período já cadastrado (${formatDisplayDate(
            existingP.startDate
          )} – ${formatDisplayDate(existingP.endDate)}).`
        );
        break;
      }
    }
  }

  // Simultaneous overlap check across collaborators
  const otherVacations = allVacations.filter(
    (v) =>
      v.status !== 'rejected' &&
      v.collaboratorUid !== collaboratorUid &&
      v.id !== editingVacationId
  );

  // Build daily counts for overlapping collaborators
  const dailyOtherNames = new Map<string, Set<string>>();
  for (const v of otherVacations) {
    for (const p of v.periods) {
      for (const reqP of periods) {
        if (!reqP.startDate || !reqP.endDate) continue;
        if (periodsOverlap(reqP.startDate, reqP.endDate, p.startDate, p.endDate)) {
          const overlapStart = reqP.startDate > p.startDate ? reqP.startDate : p.startDate;
          const overlapEnd = reqP.endDate < p.endDate ? reqP.endDate : p.endDate;
          const alreadyListed = conflicts.some(
            (c) =>
              c.collaboratorName === v.collaboratorName &&
              c.overlapStart === overlapStart &&
              c.overlapEnd === overlapEnd
          );
          if (!alreadyListed) {
            conflicts.push({
              collaboratorName: v.collaboratorName,
              overlapStart,
              overlapEnd,
              status: v.status,
            });
          }
          const days = enumerateDatesInRange(overlapStart, overlapEnd);
          for (const dayStr of days) {
            if (!dailyOtherNames.has(dayStr)) {
              dailyOtherNames.set(dayStr, new Set());
            }
            dailyOtherNames.get(dayStr)!.add(v.collaboratorName);
          }
        }
      }
    }
  }

  let maxConcurrentOthers = 0;
  for (const names of dailyOtherNames.values()) {
    if (names.size > maxConcurrentOthers) {
      maxConcurrentOthers = names.size;
    }
  }

  const maxSimultaneousWithRequest = periods.length > 0 ? maxConcurrentOthers + 1 : maxConcurrentOthers;

  if (conflicts.length > 0) {
    warnings.push(
      `Há sobreposição com ${conflicts.length} período(s) de outros colaboradores (até ${maxSimultaneousWithRequest} pessoas simultaneamente).`
    );
  }

  return {
    errors,
    warnings,
    conflicts,
    maxSimultaneousWithRequest,
    remainingBalanceAfter,
  };
}
