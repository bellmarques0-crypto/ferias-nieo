import React, { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Pencil,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { BLUEPRINT_LIMITS, VacationRequest } from '../types/vacation';
import { formatDisplayDate } from '../utils/vacationUtils';

interface VacationDetailModalProps {
  vacation: VacationRequest | null;
  onClose: () => void;
  isAdmin: boolean;
  currentUid: string;
  onApprove: (vacation: VacationRequest) => Promise<void>;
  onReject: (vacation: VacationRequest, reason: string) => Promise<void>;
  onEdit: (vacation: VacationRequest) => void;
  onDelete: (vacation: VacationRequest) => Promise<void>;
}

export const VacationDetailModal: React.FC<VacationDetailModalProps> = ({
  vacation,
  onClose,
  isAdmin,
  currentUid,
  onApprove,
  onReject,
  onEdit,
  onDelete,
}) => {
  const [rejectingMode, setRejectingMode] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!vacation) return null;

  const isOwner = vacation.collaboratorUid === currentUid;
  const canEditOrDelete = isAdmin || (isOwner && vacation.status === 'pending');

  const handleApprove = async () => {
    setBusy(true);
    try {
      await onApprove(vacation);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onReject(vacation, rejectionReason.trim().slice(0, BLUEPRINT_LIMITS.REASON_MAX));
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await onDelete(vacation);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              {vacation.collaboratorName}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Férias {vacation.type === 'integral' ? 'Integral' : 'Fracionada'} ·{' '}
              <span className="font-mono tabular-nums">{vacation.totalDays} dias</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status */}
        <div className="flex items-center gap-2 text-sm font-medium">
          {vacation.status === 'approved' && (
            <span className="inline-flex items-center gap-1.5 text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              Aprovado
            </span>
          )}
          {vacation.status === 'pending' && (
            <span className="inline-flex items-center gap-1.5 text-amber-700">
              <Clock className="w-4 h-4" />
              Pendente de aprovação
            </span>
          )}
          {vacation.status === 'rejected' && (
            <span className="inline-flex items-center gap-1.5 text-rose-700">
              <XCircle className="w-4 h-4" />
              Recusado
            </span>
          )}
        </div>

        {vacation.status === 'rejected' && vacation.rejectionReason && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
            <strong>Motivo da recusa:</strong> {vacation.rejectionReason}
          </div>
        )}

        {/* Periods */}
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-700">Períodos solicitados</h3>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {vacation.periods.map((period, idx) => (
              <div
                key={idx}
                className="px-4 py-2.5 flex items-center justify-between gap-3 text-sm bg-white"
              >
                <div className="flex items-center gap-2.5 text-slate-800">
                  <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="font-mono tabular-nums text-xs sm:text-sm">
                    {formatDisplayDate(period.startDate)} – {formatDisplayDate(period.endDate)}
                  </span>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-600 font-medium">
                  {period.days} dia{period.days === 1 ? '' : 's'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Rejection Form */}
        {rejectingMode && (
          <form onSubmit={handleReject} className="space-y-3 pt-2 border-t border-slate-200">
            <label className="block text-xs font-medium text-slate-700">
              Motivo da recusa (opcional)
            </label>
            <textarea
              rows={2}
              maxLength={BLUEPRINT_LIMITS.REASON_MAX}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Ex.: Conflito com entrega crítica do time neste período."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectingMode(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
              >
                {busy ? 'Recusando...' : 'Confirmar recusa'}
              </button>
            </div>
          </form>
        )}

        {/* Delete Confirmation */}
        {confirmDelete && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-between gap-3">
            <span className="text-xs text-rose-800">
              Excluir permanentemente esta solicitação?
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded cursor-pointer"
              >
                Não
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleDelete}
                className="px-2.5 py-1 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded cursor-pointer"
              >
                {busy ? 'Excluindo...' : 'Sim, excluir'}
              </button>
            </div>
          </div>
        )}

        {/* Actions */}
        {!rejectingMode && !confirmDelete && (
          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {canEditOrDelete && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEdit(vacation);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Excluir
                  </button>
                </>
              )}
            </div>

            {isAdmin && (
              <div className="flex items-center gap-2">
                {vacation.status !== 'rejected' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setRejectingMode(true)}
                    className="px-3.5 py-1.5 text-xs font-medium text-rose-700 border border-rose-200 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                  >
                    Recusar
                  </button>
                )}
                {vacation.status !== 'approved' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleApprove}
                    className="px-4 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer"
                  >
                    {busy ? 'Aprovando...' : 'Aprovar'}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
