import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, X, ShieldAlert } from 'lucide-react';
import logisticsApi from '../../services/logisticsApi';

const ISSUE_CATEGORIES = [
  { value: 'FARM_GATE_DELAY', label: 'Farm-Gate Delay / Loading Not Ready' },
  { value: 'QUALITY_MISMATCH', label: 'Produce Quality / Grade Mismatch at Gate' },
  { value: 'QUANTITY_SHORTAGE', label: 'Weight / Crate Quantity Shortage' },
  { value: 'BUYER_UNLOADING_DELAY', label: 'Buyer Drop-Off Unloading Delay' },
  { value: 'PAYMENT_DISPUTE', label: 'Escrow / Payment Clearance Issue' },
  { value: 'ROAD_INCIDENT', label: 'Highway Closure / Breakdown / Spoilage Risk' },
  { value: 'OTHER', label: 'Other Operational Dispute' },
];

export default function DisputeModal({ isOpen, onClose, shipmentId = null, orderId = null, trackingNumber = null, onSuccess }) {
  const [category, setCategory] = useState('FARM_GATE_DELAY');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdTicket, setCreatedTicket] = useState(null);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!description || description.trim().length < 10) {
      setError('Please describe the issue in at least 10 characters so Admin Governance can investigate.');
      return;
    }

    try {
      setSubmitting(true);
      setError('');
      const ticket = await logisticsApi.createDisputeTicket({
        shipmentId: shipmentId || undefined,
        orderId: orderId || undefined,
        category,
        description: description.trim(),
      });
      setCreatedTicket(ticket);
      onSuccess?.(ticket);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to submit dispute ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setCreatedTicket(null);
    setDescription('');
    setError('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border space-y-4">
        <div className="flex items-start justify-between border-b pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-rose-100 text-rose-700">
              <ShieldAlert size={20} />
            </div>
            <div>
              <h3 className="font-bold text-base text-gray-900">Report Gate / Delivery Issue</h3>
              <p className="text-xs text-secondary">
                Escalates directly to Admin Dispute & Escrow Desk
                {trackingNumber ? ` · ${trackingNumber}` : ''}
              </p>
            </div>
          </div>
          <button type="button" onClick={handleClose} className="text-gray-400 hover:text-gray-700 p-1">
            <X size={18} />
          </button>
        </div>

        {createdTicket ? (
          <div className="space-y-4 py-2">
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
              <CheckCircle2 size={20} className="text-emerald-700 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-bold text-emerald-950">Dispute Ticket Submitted (Status: {createdTicket.status || 'OPEN'})</p>
                <p className="text-emerald-800">
                  Ticket Reference: <span className="font-mono font-bold">{createdTicket.id}</span>
                </p>
                <p className="text-emerald-700">
                  Admin Governance Desk has received your report along with shipment GPS, IoT telemetry, and escrow logs.
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={handleClose} className="btn btn-primary text-xs px-4 py-2 font-bold">
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
            {(trackingNumber || orderId) && (
              <div className="px-3 py-2 rounded-lg bg-slate-50 border text-[11px] text-slate-700 flex flex-wrap gap-3">
                {trackingNumber && <span>Shipment: <strong>{trackingNumber}</strong></span>}
                {orderId && <span>Order: <strong className="font-mono">{orderId}</strong></span>}
              </div>
            )}

            <div>
              <label className="font-bold text-gray-800 block mb-1">Issue Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="form-select w-full text-xs"
              >
                {ISSUE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-bold text-gray-800 block mb-1">Incident Details *</label>
              <textarea
                rows={4}
                required
                placeholder="Describe what happened at the farm gate or buyer drop-off (wait time, quality/weight variance, road block, payment hold)..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="form-input w-full text-xs"
              />
            </div>

            {error && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-center gap-1.5">
                <AlertTriangle size={14} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t">
              <button type="button" onClick={handleClose} className="btn btn-secondary text-xs px-3 py-1.5">
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn text-xs px-4 py-1.5 font-bold bg-rose-600 hover:bg-rose-700 text-white"
              >
                {submitting ? 'Submitting Ticket...' : 'Submit Issue to Admin'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
