import React, { useState } from 'react';
import { CheckCircle2, Clock, X } from 'lucide-react';
import { VacationRequest } from '../types/vacation';
import {
  formatDisplayDate,
  getMonthCalendarWeeks,
  getTodayDateStr,
  MONTH_NAMES_PT,
  WEEKDAY_INITIAL_PT,
} from '../utils/vacationUtils';

interface CalendarYearViewProps {
  year: number;
  vacations: VacationRequest[];
  onSelectMonth: (monthIndex: number) => void;
  onSelectVacation: (vacation: VacationRequest) => void;
}

export const CalendarYearView: React.FC<CalendarYearViewProps> = ({
  year,
  vacations,
  onSelectMonth,
  onSelectVacation,
}) => {
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const todayStr = getTodayDateStr();

  const calendarVacations = vacations.filter(
    (v) => v.status === 'approved' || v.status === 'pending'
  );

  // Precompute day -> vacations map for the whole year
  const dayStatusMap = new Map<
    string,
    { approved: VacationRequest[]; pending: VacationRequest[] }
  >();

  for (const v of calendarVacations) {
    for (const p of v.periods) {
      if (p.endDate < `${year}-01-01` || p.startDate > `${year}-12-31`) continue;
      // Walk clamped range
      const start = p.startDate < `${year}-01-01` ? `${year}-01-01` : p.startDate;
      const end = p.endDate > `${year}-12-31` ? `${year}-12-31` : p.endDate;
      const [sy, sm, sd] = start.split('-').map(Number);
      const [ey, em, ed] = end.split('-').map(Number);
      let cursor = Date.UTC(sy, sm - 1, sd);
      const endMs = Date.UTC(ey, em - 1, ed);

      while (cursor <= endMs) {
        const dt = new Date(cursor);
        const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(
          2,
          '0'
        )}-${String(dt.getUTCDate()).padStart(2, '0')}`;
        if (!dayStatusMap.has(key)) {
          dayStatusMap.set(key, { approved: [], pending: [] });
        }
        const entry = dayStatusMap.get(key)!;
        if (v.status === 'approved') {
          if (!entry.approved.some((x) => x.id === v.id)) entry.approved.push(v);
        } else {
          if (!entry.pending.some((x) => x.id === v.id)) entry.pending.push(v);
        }
        cursor += 86400000;
      }
    }
  }

  const selectedDayInfo = selectedDay ? dayStatusMap.get(selectedDay) : undefined;
  const selectedDayList = selectedDayInfo
    ? [...selectedDayInfo.approved, ...selectedDayInfo.pending]
    : [];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {MONTH_NAMES_PT.map((monthName, monthIndex) => {
          const weeks = getMonthCalendarWeeks(year, monthIndex);
          const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
          const monthVacationNames = new Set<string>();
          calendarVacations.forEach((v) => {
            if (
              v.periods.some(
                (p) =>
                  p.startDate.slice(0, 7) <= monthPrefix &&
                  p.endDate.slice(0, 7) >= monthPrefix
              )
            ) {
              monthVacationNames.add(v.collaboratorName);
            }
          });

          return (
            <div
              key={monthName}
              className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <button
                    type="button"
                    onClick={() => onSelectMonth(monthIndex)}
                    className="font-display text-sm font-semibold text-slate-900 hover:text-blue-600 transition-colors cursor-pointer"
                  >
                    {monthName}
                  </button>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {monthVacationNames.size > 0
                      ? `${monthVacationNames.size} pessoa${
                          monthVacationNames.size > 1 ? 's' : ''
                        }`
                      : 'Sem férias'}
                  </span>
                </div>

                <div className="grid grid-cols-7 gap-y-1 text-center">
                  {WEEKDAY_INITIAL_PT.map((w, i) => (
                    <div key={i} className="text-[10px] font-medium text-slate-400 pb-1">
                      {w}
                    </div>
                  ))}
                  {weeks.flat().map((dateStr) => {
                    const [y, m, d] = dateStr.split('-').map(Number);
                    const inMonth = y === year && m - 1 === monthIndex;
                    if (!inMonth) {
                      return <div key={dateStr} className="h-7" />;
                    }

                    const info = dayStatusMap.get(dateStr);
                    const hasApproved = (info?.approved.length || 0) > 0;
                    const hasPending = (info?.pending.length || 0) > 0;
                    const isToday = dateStr === todayStr;

                    let cellStyle = 'text-slate-700 hover:bg-slate-100';
                    if (isToday) {
                      cellStyle = 'bg-blue-600 text-white font-semibold';
                    } else if (hasApproved && hasPending) {
                      cellStyle =
                        'bg-emerald-100 text-emerald-950 ring-1 ring-inset ring-amber-400 font-semibold';
                    } else if (hasApproved) {
                      cellStyle = 'bg-emerald-100 text-emerald-900 font-semibold hover:bg-emerald-200';
                    } else if (hasPending) {
                      cellStyle = 'bg-amber-100 text-amber-900 font-semibold hover:bg-amber-200';
                    }

                    const tooltipParts: string[] = [];
                    info?.approved.forEach((v) =>
                      tooltipParts.push(`${v.collaboratorName} (Aprovado)`)
                    );
                    info?.pending.forEach((v) =>
                      tooltipParts.push(`${v.collaboratorName} (Pendente)`)
                    );

                    return (
                      <button
                        key={dateStr}
                        type="button"
                        title={tooltipParts.length > 0 ? tooltipParts.join('\n') : undefined}
                        onClick={() => {
                          if (hasApproved || hasPending) {
                            setSelectedDay(dateStr);
                          } else {
                            onSelectMonth(monthIndex);
                          }
                        }}
                        className={`h-7 w-7 mx-auto rounded-full text-[11px] tabular-nums flex items-center justify-center transition-colors cursor-pointer ${cellStyle}`}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </div>

              {monthVacationNames.size > 0 && (
                <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 truncate">
                  {Array.from(monthVacationNames).join(', ')}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Selected Day Modal */}
      {selectedDay && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setSelectedDay(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 shadow-lg space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Férias em {formatDisplayDate(selectedDay)}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedDay(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {selectedDayList.map((v) => {
                const isApproved = v.status === 'approved';
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSelectedDay(null);
                      onSelectVacation(v);
                    }}
                    className="w-full py-2.5 px-2 flex items-center justify-between gap-3 hover:bg-slate-50 rounded-lg text-left transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {v.collaboratorName}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {v.type === 'integral' ? 'Integral' : 'Fracionada'} · {v.totalDays} dias
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${
                        isApproved ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {isApproved ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      {isApproved ? 'Aprovado' : 'Pendente'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
