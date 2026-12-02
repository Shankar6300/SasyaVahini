import React from 'react';
import { useCompare } from '@/context/CompareContext';
import { useToast } from '@/components/Toast';
import { Scale, Check } from 'lucide-react';

/**
 * ProductCompareButton Component (Version 2 — Phase 2)
 * Allows buyers to select up to 2 listings into the side-by-side comparison tray.
 */
export default function ProductCompareButton({ product, compact = false, className = '' }) {
  const { isInCompare, toggleCompare, count, maxLimit } = useCompare();
  const toast = useToast();

  if (!product || !product.id) return null;

  const isSelected = isInCompare(product.id);
  const isAtLimit = !isSelected && count >= maxLimit;

  const handleClick = (e) => {
    e.preventDefault();
    e.stopPropagation();

    const res = toggleCompare(product);
    if (res.action === 'ADDED') {
      toast.success(res.message);
      if (res.notice) {
        toast.info(res.notice, 6000);
      }
    } else if (res.action === 'REMOVED') {
      toast.info(res.message);
    } else if (res.reason === 'LIMIT_REACHED' || res.message) {
      toast.warning(res.message || 'Remove one selected listing before adding another.');
    }
  };

  if (compact) {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={`comparison-toggle-btn compact ${isSelected ? 'active' : ''} ${className}`}
        title={
          isSelected
            ? 'Remove from comparison'
            : isAtLimit
            ? `Maximum ${maxLimit} listings selected — remove one to compare this listing`
            : 'Select for 2-listing comparison'
        }
        aria-pressed={isSelected}
        aria-label={isSelected ? `Remove ${product.cropName} from comparison` : `Compare ${product.cropName}`}
      >
        {isSelected ? <Check size={13} className="text-emerald-700" /> : <Scale size={13} />}
        <span>{isSelected ? 'In Compare' : 'Compare'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`comparison-toggle-btn standard ${isSelected ? 'active' : ''} ${className}`}
      title={
        isSelected
          ? 'Remove from comparison'
          : isAtLimit
          ? `Maximum ${maxLimit} listings selected — remove one to compare this listing`
          : 'Select for 2-listing comparison'
      }
      aria-pressed={isSelected}
      aria-label={isSelected ? `Remove ${product.cropName} from comparison` : `Compare ${product.cropName}`}
    >
      {isSelected ? <Check size={15} className="text-emerald-700" /> : <Scale size={15} />}
      <span>{isSelected ? 'Selected for Comparison' : 'Compare'}</span>
    </button>
  );
}
