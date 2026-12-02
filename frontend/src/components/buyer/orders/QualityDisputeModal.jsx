import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  AlertTriangle,
  ShieldAlert,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import qualityEscrowApi from '@/services/qualityEscrowApi';
import { useToast } from '@/components/Toast';

const DISPUTE_CATEGORIES = [
  { value: 'MOISTURE_LEVEL_CONCERN', label: 'Moisture Level Concern' },
  { value: 'FOREIGN_MATTER_CONCERN', label: 'Foreign Matter Concern' },
  { value: 'INCORRECT_ASSIGNED_GRADE', label: 'Incorrect Assigned Grade' },
  { value: 'VISIBLE_PRODUCE_DAMAGE', label: 'Visible Produce Damage' },
  { value: 'QUALITY_REPORT_INCONSISTENCY', label: 'Quality Report Inconsistency' },
  { value: 'OTHER_QUALITY_CONCERN', label: 'Other Quality-Related Concern' },
];

/**
 * QualityDisputeModal — Version 2 Phase 4 Quality Rejection & Dispute Ticket Form
 */
export default function QualityDisputeModal({
  isOpen,
  onClose,
  orderId,
  requestNumber,
  qualityReportId,
  certificateCode,
  escrowStatus = 'UNFUNDED',
  onDisputeRaised,
}) {
  const toast = useToast();
  const [category, setCategory] = useState('INCORRECT_ASSIGNED_GRADE');
  const [description, setDescription] = useState('');
  const [evidenceInput, setEvidenceInput] = useState('');
  const [evidenceUrls, setEvidenceUrls] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleAddEvidence = () => {
    const trimmed = evidenceInput.trim();
    if (!trimmed) return;
    if (!evidenceUrls.includes(trimmed)) {
      setEvidenceUrls((prev) => [...prev, trimmed]);
    }
    setEvidenceInput('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    const trimmed = description.trim();
    if (trimmed.length < 10) {
      setError('Please enter at least 10 characters explaining the quality concern.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const ticket = await qualityEscrowApi.raiseQualityDispute(orderId, {
        qualityReportId,
        category,
        description: trimmed,
        evidenceUrls,
      });
      toast?.warning?.(`Dispute ${ticket.ticketNumber} submitted to Admin review.`);
      onDisputeRaised?.(ticket);
    } catch (err) {
      const msg =
        err?.response?.data?.error?.message ||
        err?.message ||
        'Failed to submit quality dispute.';
      setError(msg);
      toast?.error?.(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Reject Quality and Raise Dispute"
      style={{ zIndex: 1400 }}
      className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm overflow-y-auto p-3 md:p-6 flex items-start justify-center"
    >
      <div className="bg-white border border-rose-200 rounded-2xl shadow-2xl w-full max-w-xl p-5 md:p-6 my-6">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
          <div className="flex items-start gap-2.5">
            <ShieldAlert size={22} className="text-rose-600 flex-shrink-0 mt-0.5" />
            <div>
              <h2 className="text-lg font-black text-slate-900">Reject Quality & Raise Dispute</h2>
              <p className="text-xs text-slate-600">
                Order {requestNumber} · Report Cert: <strong className="font-mono">{certificateCode || qualityReportId}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close dispute dialog"
            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800"
          >
            <X size={16} />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="space-y-4 mt-4 text-xs">
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 flex items-start gap-2">
            <AlertTriangle size={15} className="text-amber-600 flex-shrink-0 mt-0.5" />
            <span>
              <strong>Escrow Safeguard Active:</strong> Submitting a dispute halts escrow funding ({escrowStatus === 'ESCROW_HELD' ? 'existing funds remain frozen' : 'no escrow funds will be charged'}) and escalates to Admin arbitration.
            </span>
          </div>

          <div>
            <label htmlFor="v2-dispute-cat" className="block font-bold text-slate-800 mb-1">
              Dispute Category *
            </label>
            <select
              id="v2-dispute-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              {DISPUTE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="v2-dispute-desc" className="block font-bold text-slate-800 mb-1">
              Description of Quality Issue *
            </label>
            <textarea
              id="v2-dispute-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain exact discrepancies between the agreed grade, inspection readings, and physical evidence..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
              required
            />
          </div>

          <div>
            <label htmlFor="v2-dispute-ev" className="block font-bold text-slate-800 mb-1">
              Supporting Evidence URLs (Optional)
            </label>
            <div className="flex gap-2">
              <input
                id="v2-dispute-ev"
                type="url"
                value={evidenceInput}
                onChange={(e) => setEvidenceInput(e.target.value)}
                placeholder="https://... or /uploads/evidence-photo.jpg"
                className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={handleAddEvidence}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 font-bold text-slate-700 flex items-center gap-1"
              >
                <Plus size={13} /> Add
              </button>
            </div>
            {evidenceUrls.length > 0 && (
              <ul className="mt-2 space-y-1">
                {evidenceUrls.map((u, idx) => (
                  <li key={idx} className="flex items-center justify-between gap-2 px-2.5 py-1 bg-slate-50 rounded border border-slate-200">
                    <span className="truncate font-mono text-[11px]">{u}</span>
                    <button
                      type="button"
                      onClick={() => setEvidenceUrls((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-600 hover:text-rose-800"
                      aria-label={`Remove evidence ${idx + 1}`}
                    >
                      <Trash2 size={12} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-700"
            >
              Back to Report
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold flex items-center gap-1.5"
            >
              {submitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Submitting Dispute...
                </>
              ) : (
                'Submit Quality Dispute'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modal, document.body);
  }
  return modal;
}
