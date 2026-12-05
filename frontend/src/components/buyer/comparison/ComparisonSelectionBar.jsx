import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useCompare } from '@/context/CompareContext';
import { Scale, X, ArrowRight, Trash2, AlertCircle, AlertTriangle } from 'lucide-react';

const HIDDEN_COMPARE_TRAY_PREFIXES = [
  '/buyer/order-requests',
  '/buyer/orders',
  '/buyer/deliveries',
  '/buyer/checkout',
  '/buyer/cart',
  '/buyer/invoices',
  '/buyer/transactions',
  '/buyer/profile',
  '/buyer/settings',
];

/**
 * ComparisonSelectionBar Component (Version 2 — Phase 2)
 * Floating bottom tray displayed when 1 or 2 produce listings are selected for comparison.
 * Enables "Compare Listings" strictly when exactly 2 distinct listings are selected.
 */
export default function ComparisonSelectionBar({ onOpenModal }) {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    selectedListings,
    removeFromCompare,
    clearCompare,
    canCompare,
    maxLimit,
    limitAlert,
    dismissLimitAlert,
    openCompareModal,
    isCompareModalOpen,
  } = useCompare();

  const isHiddenRoute = HIDDEN_COMPARE_TRAY_PREFIXES.some((prefix) =>
    location.pathname.startsWith(prefix),
  );

  if (isHiddenRoute || isCompareModalOpen || !selectedListings || selectedListings.length === 0) return null;

  const handleCompareClick = () => {
    if (!canCompare) return;
    if (typeof onOpenModal === 'function') {
      onOpenModal();
    } else if (!openCompareModal()) {
      navigate('/buyer/compare');
    }
  };

  return (
    <div
      className="comparison-floating-bar"
      role="region"
      aria-label="Produce comparison tray"
    >
      {limitAlert && (
        <div
          role="alert"
          className="mb-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold flex items-center justify-between gap-2 shadow-sm"
        >
          <span className="flex items-center gap-1.5">
            <AlertTriangle size={14} className="text-amber-600 flex-shrink-0" />
            <span>{limitAlert}</span>
          </span>
          <button
            type="button"
            onClick={dismissLimitAlert}
            className="text-amber-800 hover:text-amber-950 p-0.5 rounded"
            aria-label="Dismiss selection limit warning"
          >
            <X size={13} />
          </button>
        </div>
      )}

      <div className="comparison-bar-container">
        {/* Left: Indicator & Count */}
        <div className="comparison-bar-info">
          <div className="comparison-bar-badge">
            <Scale size={18} className="text-[#245C43]" />
            <span>
              Compare Listings (<strong>{selectedListings.length}</strong>/{maxLimit})
            </span>
          </div>
          {!canCompare ? (
            <p className="comparison-bar-hint">
              <AlertCircle size={12} className="inline mr-1 text-amber-600" />
              Select 1 more listing (2 listings required to compare).
            </p>
          ) : (
            <p className="text-[11px] font-medium text-emerald-700">
              2 listings selected — ready for logistics-aware comparison.
            </p>
          )}
        </div>

        {/* Center: Selected Produce Chips */}
        <div className="comparison-bar-items">
          {selectedListings.map((item, idx) => {
            const unit = item.unit || 'kg';
            const displayPrice = item.gradeAPrice ?? item.askingPricePerKg;
            return (
              <div key={item.id} className="comparison-bar-chip">
                <span className="text-[10px] font-black text-[#245C43] bg-emerald-100 px-1.5 py-0.2 rounded">
                  {idx === 0 ? 'A' : 'B'}
                </span>
                <span className="comparison-chip-crop">{item.cropName}</span>
                {displayPrice != null && (
                  <span className="comparison-chip-price">₹{displayPrice}/{unit}</span>
                )}
                <button
                  type="button"
                  onClick={() => removeFromCompare(item.id)}
                  className="comparison-chip-remove"
                  title={`Remove ${item.cropName} from comparison`}
                  aria-label={`Remove ${item.cropName}`}
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}
        </div>

        {/* Right: Actions */}
        <div className="comparison-bar-actions">
          <button
            type="button"
            onClick={clearCompare}
            className="comparison-bar-btn-clear"
            title="Clear all selected listings"
          >
            <Trash2 size={14} />
            <span>Clear</span>
          </button>

          <button
            type="button"
            disabled={!canCompare}
            onClick={handleCompareClick}
            className={`comparison-bar-btn-compare ${!canCompare ? 'disabled' : ''}`}
            title={canCompare ? 'Open side-by-side comparison' : 'Select exactly 2 listings to compare'}
          >
            <span>Compare Listings</span>
            <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
