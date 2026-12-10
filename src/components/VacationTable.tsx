import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Pencil, Search, Trash2, XCircle } from 'lucide-react';
import { VacationRequest, VacationStatus } from '../types/vacation';
import { formatDisplayDate } from '../utils/vacationUtils';

interface VacationTableProps {
  vacations: VacationRequest[];
  isAdmin: boolean;
  currentUid: string;
  onSelectVacation: (vacation: VacationRequest) => void;
  onEditVacation: (vacation: VacationRequest) => void;
  onApproveVacation: (vacation: VacationRequest) => Promise<void>;
  onRejectVacation: (vacation: VacationRequest) => void;
  onDeleteVacation: (vacation: VacationRequest) => Promise<void>;
  onOpenCreateModal: () => void;
}

export const VacationTable: React.FC<VacationTableProps> = ({
  vacations,
  isAdmin,
  currentUid,
  onSelectVacation,
  onEditVacation,
  onApproveVacation,
  onRejectVacation,
  onDeleteVacation,
  onOpenCreateModal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | VacationStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filteredVacations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vacations
      .filter((v) => {
        if (q && !v.collaboratorName.toLowerCase().includes(q)) return false;
        if (statusFilter !== 'all' && v.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const aStart = a.periods[0]?.startDate || '';
        const bStart = b.periods[0]?.startDate || '';
        return aStart.localeCompare(bStart);
      });
  }, [vacations, searchQuery, statusFilter]);

  const handleQuickApprove = async (v: VacationRequest) => {
    setBusyId(v.id);
    try {
      await onApproveVacation(v);
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickDelete = async (v: VacationRequest) => {
    setBusyId(v.id);
    try {
      await onDeleteVacation(v);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      id="listagem-ferias"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Listagem de solicitações
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {filteredVacations.length} registro{filteredVacations.length === 1 ? '' : 's'}{' '}
            exibido{filteredVacations.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Name Search */}
          <div className="relative min-w-[200px] flex-1 sm:flex-none">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrar por nome..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Status Segmented Filter */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { value: 'all', label: 'Todos' },
                { value: 'pending', label: 'Pendentes' },
                { value: 'approved', label: 'Aprovados' },
                { value: 'rejected', label: 'Recusados' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === opt.value
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filteredVacations.length === 0 ? (
        <div className="p-10 text-center space-y-3">
          <p className="text-sm text-slate-600">
            {vacations.length === 0
              ? 'Nenhuma solicitação de férias cadastrada ainda.'
              : 'Nenhuma solicitação encontrada com os filtros aplicados.'}
          </p>
          {vacations.length === 0 && (
            <button
              type="button"
              onClick={onOpenCreateModal}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
            >
              Cadastrar primeiras férias
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4 whitespace-nowrap">Colaborador</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Tipo de férias</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Períodos solicitados</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Dias</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredVacations.map((v) => {
                const isOwner = v.collaboratorUid === currentUid;
                const canModify = isAdmin || (isOwner && v.status === 'pending');

                return (
                  <tr
                    key={v.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectVacation(v)}
                        className="hover:text-blue-600 transition-colors text-left cursor-pointer"
                      >
                        {v.collaboratorName}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {v.type === 'integral' ? 'Integral' : 'Fracionada'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-col gap-0.5 text-xs font-mono tabular-nums text-slate-700">
                        {v.periods.map((p, idx) => (
                          <span key={idx} className="whitespace-nowrap">
                            {formatDisplayDate(p.startDate)} – {formatDisplayDate(p.endDate)} ({p.days}d)
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {v.totalDays}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {v.status === 'approved' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Aprovado
                        </span>
                      )}
                      {v.status === 'pending' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                          <Clock className="w-3.5 h-3.5" />
                          Pendente
                        </span>
                      )}
                      {v.status === 'rejected' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700">
                          <XCircle className="w-3.5 h-3.5" />
                          Recusado
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {isAdmin && v.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === v.id}
                              onClick={() => handleQuickApprove(v)}
                              className="px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 border border-emerald-200 rounded transition-colors cursor-pointer"
                            >
                              Aprovar
                            </button>
                            <button
                              type="button"
                              disabled={busyId === v.id}
                              onClick={() => onRejectVacation(v)}
                              className="px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 border border-rose-200 rounded transition-colors cursor-pointer"
                            >
                              Recusar
                            </button>
                          </>
                        )}

                        {canModify && (
                          <>
                            <button
                              type="button"
                              onClick={() => onEditVacation(v)}
                              title="Editar"
                              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busyId === v.id}
                              onClick={() => handleQuickDelete(v)}
                              title="Excluir"
                              className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
