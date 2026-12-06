import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ShieldAlert, AlertTriangle, Loader2, Plus, Trash2 } from 'lucide-react';
import directDeliveryApi from '@/services/directDeliveryApi';
import { useToast } from '@/components/Toast';

const DELIVERY_ISSUE_CATEGORIES = [
  { value: 'DELIVERY_DELAYED', label: 'Delivery Delayed' },
  { value: 'WRONG_QUANTITY_DELIVERED', label: 'Wrong Quantity Delivered' },
  { value: 'DAMAGED_PRODUCE', label: 'Damaged Produce' },
  { value: 'MISSING_PRODUCE', label: 'Missing Produce' },
  { value: 'DELIVERY_NOT_RECEIVED', label: 'Delivery Not Received' },
  { value: 'OTHER_DELIVERY_ISSUE', label: 'Other Delivery-Related Issue' },
];

/**
 * DeliveryIssueModal — Version 2 Phase 5 Buyer Delivery Issue Submission
 * Submits via shared DisputeTicket pipeline without auto-releasing or refunding funds in React.
 */
export default function DeliveryIssueModal({
  isOpen,
  onClose,
  orderId,
  requestNumber,
  escrowStatus,
  onIssueSubmitted,
}) {
  const toast = useToast();
  const [category, setCategory] = useState('DAMAGED_PRODUCE');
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
      setError('Please enter at least 10 characters explaining the delivery issue.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const ticket = await directDeliveryApi.raiseDeliveryIssue(orderId, {
        category,
        description: trimmed,
        evidenceUrls,
      });
      toast?.warning?.(`Delivery issue ${ticket.ticketNumber} submitted.`);
      onIssueSubmitted?.(ticket);
    } catch (err) {
      const msg =
        err?.response?.data?.error?.message ||
        err?.message ||
        'Failed to submit delivery issue.';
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
      aria-label="Report Delivery Issue"
      style={{ zIndex: 1450 }}
      className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm overflow-y-auto p-3 md:p-6 flex items-start justify-center"
    >
      <div className="bg-white border border-rose-200 rounded-2xl shadow-2xl w-full max-w-xl p-5 md:p-6 my-6">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
          <div className="flex items-start gap-2.5">
            <ShieldAlert size={22} className="text-rose-600 flex-shrink-0 mt-0.5" />
            <div>
              <h2 className="text-lg font-black text-slate-900">Report Delivery Issue</h2>
              <p className="text-xs text-slate-500">
                Order {requestNumber} · Current Escrow: <strong>{escrowStatus}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close delivery issue modal"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
            <AlertTriangle size={15} className="text-amber-600 flex-shrink-0 mt-0.5" />
            <span>
              Submitting a delivery issue logs a formal <strong>DisputeTicket</strong> for Admin review and places delivery/payout safeguards under backend dispute policy.
            </span>
          </div>

          <div>
            <label htmlFor="delivery-issue-category" className="block text-xs font-bold text-slate-800 mb-1">
              Issue Category *
            </label>
            <select
              id="delivery-issue-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
            >
              {DELIVERY_ISSUE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="delivery-issue-description" className="block text-xs font-bold text-slate-800 mb-1">
              Issue Description *
            </label>
            <textarea
              id="delivery-issue-description"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain shortage in quantity, physical crate damage, missing items, or delivery delay..."
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          <div>
            <label htmlFor="delivery-evidence-url" className="block text-xs font-bold text-slate-800 mb-1">
              Supporting Evidence URL (Optional)
            </label>
            <div className="flex gap-2">
              <input
                id="delivery-evidence-url"
                type="text"
                value={evidenceInput}
                onChange={(e) => setEvidenceInput(e.target.value)}
                placeholder="Paste uploaded proof URL"
                className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300"
              />
              <button
                type="button"
                onClick={handleAddEvidence}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center gap-1"
              >
                <Plus size={13} /> Add
              </button>
            </div>
            {evidenceUrls.length > 0 && (
              <ul className="mt-2 space-y-1">
                {evidenceUrls.map((url) => (
                  <li key={url} className="flex items-center justify-between gap-2 text-[11px] bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200">
                    <span className="truncate font-mono">{url}</span>
                    <button
                      type="button"
                      onClick={() => setEvidenceUrls((prev) => prev.filter((u) => u !== url))}
                      aria-label={`Remove ${url}`}
                      className="text-rose-600 hover:text-rose-800"
                    >
                      <Trash2 size={12} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5"
            >
              {submitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Submitting Issue...
                </>
              ) : (
                'Submit Delivery Issue'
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
