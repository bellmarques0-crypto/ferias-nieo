import React, { useState } from 'react';
import { CheckCircle2, Clock, X } from 'lucide-react';
import { VacationPeriod, VacationRequest } from '../types/vacation';
import {
  formatDisplayDate,
  getMonthCalendarWeeks,
  getTodayDateStr,
  WEEKDAY_SHORT_PT,
} from '../utils/vacationUtils';

interface CalendarMonthViewProps {
  year: number;
  month: number;
  vacations: VacationRequest[];
  onSelectVacation: (vacation: VacationRequest) => void;
}

interface WeekSegment {
  vacation: VacationRequest;
  period: VacationPeriod;
  periodIndex: number;
  startCol: number; // 0..6
  spanCols: number; // 1..7
  continuesBefore: boolean;
  continuesAfter: boolean;
  lane: number;
}

const MAX_VISIBLE_LANES = 4;

export const CalendarMonthView: React.FC<CalendarMonthViewProps> = ({
  year,
  month,
  vacations,
  onSelectVacation,
}) => {
  const [dayOverflowDate, setDayOverflowDate] = useState<string | null>(null);

  const weeks = getMonthCalendarWeeks(year, month);
  const todayStr = getTodayDateStr();

  // Only approved and pending vacations appear on the calendar
  const calendarVacations = vacations.filter(
    (v) => v.status === 'approved' || v.status === 'pending'
  );

  // Build segments per week with non-overlapping lane assignment
  const weekSegmentsList: WeekSegment[][] = weeks.map((weekDays) => {
    const weekStart = weekDays[0];
    const weekEnd = weekDays[6];

    const rawSegments: Omit<WeekSegment, 'lane'>[] = [];

    for (const v of calendarVacations) {
      v.periods.forEach((period, periodIndex) => {
        if (period.endDate < weekStart || period.startDate > weekEnd) return;

        const clampedStart = period.startDate < weekStart ? weekStart : period.startDate;
        const clampedEnd = period.endDate > weekEnd ? weekEnd : period.endDate;

        const startCol = weekDays.indexOf(clampedStart);
        const endCol = weekDays.indexOf(clampedEnd);
        if (startCol === -1 || endCol === -1) return;

        rawSegments.push({
          vacation: v,
          period,
          periodIndex,
          startCol,
          spanCols: endCol - startCol + 1,
          continuesBefore: period.startDate < weekStart,
          continuesAfter: period.endDate > weekEnd,
        });
      });
    }

    // Sort by startCol, then longer span first, then approved before pending, then name
    rawSegments.sort((a, b) => {
      if (a.startCol !== b.startCol) return a.startCol - b.startCol;
      if (b.spanCols !== a.spanCols) return b.spanCols - a.spanCols;
      if (a.vacation.status !== b.vacation.status) {
        return a.vacation.status === 'approved' ? -1 : 1;
      }
      return a.vacation.collaboratorName.localeCompare(b.vacation.collaboratorName);
    });

    // Greedy lane packing
    const lanesEndCol: number[] = [];
    const placed: WeekSegment[] = [];

    for (const seg of rawSegments) {
      let assignedLane = -1;
      for (let i = 0; i < lanesEndCol.length; i++) {
        if (lanesEndCol[i] < seg.startCol) {
          assignedLane = i;
          lanesEndCol[i] = seg.startCol + seg.spanCols - 1;
          break;
        }
      }
      if (assignedLane === -1) {
        assignedLane = lanesEndCol.length;
        lanesEndCol.push(seg.startCol + seg.spanCols - 1);
      }
      placed.push({ ...seg, lane: assignedLane });
    }

    return placed;
  });

  const dayVacationsForModal = dayOverflowDate
    ? calendarVacations.filter((v) =>
        v.periods.some((p) => p.startDate <= dayOverflowDate && p.endDate >= dayOverflowDate)
      )
    : [];

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Weekday Header */}
      <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/70">
        {WEEKDAY_SHORT_PT.map((dayName) => (
          <div
            key={dayName}
            className="py-2.5 px-2 text-center text-xs font-medium text-slate-500 border-r last:border-r-0 border-slate-200"
          >
            {dayName}
          </div>
        ))}
      </div>

      {/* Calendar Weeks */}
      <div className="divide-y divide-slate-200">
        {weeks.map((weekDays, weekIdx) => {
          const segments = weekSegmentsList[weekIdx];
          const maxLaneUsed = segments.reduce((max, s) => Math.max(max, s.lane), -1);
          const visibleLaneCount = Math.min(maxLaneUsed + 1, MAX_VISIBLE_LANES);
          const visibleSegments = segments.filter((s) => s.lane < MAX_VISIBLE_LANES);

          // Count hidden segments per day column
          const hiddenCountsByCol = weekDays.map((_, colIdx) =>
            segments.filter(
              (s) =>
                s.lane >= MAX_VISIBLE_LANES &&
                colIdx >= s.startCol &&
                colIdx < s.startCol + s.spanCols
            ).length
          );

          const hasAnyOverflow = hiddenCountsByCol.some((c) => c > 0);
          const rowMinHeight = Math.max(
            108,
            36 + visibleLaneCount * 24 + (hasAnyOverflow ? 22 : 8)
          );

          return (
            <div
              key={weekDays[0]}
              className="relative"
              style={{ minHeight: `${rowMinHeight}px` }}
            >
              {/* Background Day Cells */}
              <div className="grid grid-cols-7 h-full absolute inset-0">
                {weekDays.map((dateStr, colIdx) => {
                  const [y, m, d] = dateStr.split('-').map(Number);
                  const isCurrentMonth = y === year && m - 1 === month;
                  const isToday = dateStr === todayStr;
                  const isWeekend = colIdx === 0 || colIdx === 6;

                  return (
                    <div
                      key={dateStr}
                      className={`border-r last:border-r-0 border-slate-200 p-1.5 flex flex-col justify-between ${
                        isWeekend ? 'bg-slate-50/50' : 'bg-white'
                      }`}
                    >
                      <div className="flex justify-end sm:justify-start">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 text-xs tabular-nums rounded-full ${
                            isToday
                              ? 'bg-blue-600 text-white font-semibold'
                              : isCurrentMonth
                              ? 'text-slate-700 font-medium'
                              : 'text-slate-300'
                          }`}
                        >
                          {d}
                        </span>
                      </div>

                      {hiddenCountsByCol[colIdx] > 0 && (
                        <button
                          type="button"
                          onClick={() => setDayOverflowDate(dateStr)}
                          className="relative z-20 text-[11px] font-medium text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded px-1 py-0.5 text-left transition-colors cursor-pointer"
                        >
                          +{hiddenCountsByCol[colIdx]} mais
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Spanning Vacation Event Bars */}
              <div className="relative z-10 pt-8 pb-1 pointer-events-none">
                {Array.from({ length: visibleLaneCount }).map((_, laneIdx) => {
                  const laneSegs = visibleSegments.filter((s) => s.lane === laneIdx);
                  return (
                    <div key={laneIdx} className="grid grid-cols-7 h-[22px] mb-0.5 px-0.5">
                      {laneSegs.map((seg) => {
                        const isApproved = seg.vacation.status === 'approved';
                        return (
                          <button
                            key={`${seg.vacation.id}-${seg.periodIndex}-${seg.startCol}`}
                            type="button"
                            onClick={() => onSelectVacation(seg.vacation)}
                            style={{
                              gridColumn: `${seg.startCol + 1} / span ${seg.spanCols}`,
                            }}
                            title={`${seg.vacation.collaboratorName} · ${
                              isApproved ? 'Aprovado' : 'Pendente'
                            } · ${formatDisplayDate(seg.period.startDate)} – ${formatDisplayDate(
                              seg.period.endDate
                            )}`}
                            className={`pointer-events-auto mx-0.5 px-2 h-[20px] flex items-center gap-1.5 text-left text-[11px] font-medium border transition-colors truncate cursor-pointer ${
                              seg.continuesBefore ? 'rounded-l-none ml-0' : 'rounded-l'
                            } ${seg.continuesAfter ? 'rounded-r-none mr-0' : 'rounded-r'} ${
                              isApproved
                                ? 'bg-emerald-100 hover:bg-emerald-200/80 text-emerald-950 border-emerald-200'
                                : 'bg-amber-100 hover:bg-amber-200/80 text-amber-950 border-amber-200'
                            }`}
                          >
                            {isApproved ? (
                              <CheckCircle2 className="w-3 h-3 text-emerald-700 shrink-0" />
                            ) : (
                              <Clock className="w-3 h-3 text-amber-700 shrink-0" />
                            )}
                            <span className="truncate">{seg.vacation.collaboratorName}</span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Overflow Day Popover Modal */}
      {dayOverflowDate && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setDayOverflowDate(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 shadow-lg space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Férias em {formatDisplayDate(dayOverflowDate)}
              </h3>
              <button
                type="button"
                onClick={() => setDayOverflowDate(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {dayVacationsForModal.map((v) => {
                const isApproved = v.status === 'approved';
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setDayOverflowDate(null);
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
