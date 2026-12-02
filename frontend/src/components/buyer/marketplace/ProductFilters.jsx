import React from 'react';
import { Filter, RotateCcw, MapPin, ShieldCheck, Scale, Layers, Sparkles } from 'lucide-react';

const DISTANCE_RADIUS_OPTIONS = [
  { value: '', label: 'Any Distance' },
  { value: '25', label: 'Within 25 km' },
  { value: '50', label: 'Within 50 km' },
  { value: '100', label: 'Within 100 km' },
  { value: '250', label: 'Within 250 km' },
];

const ASSUMED_GRADES = [
  { value: 'ALL', label: 'All Grades' },
  { value: 'GRADE_A', label: 'Grade A' },
  { value: 'GRADE_B', label: 'Grade B' },
  { value: 'GRADE_C', label: 'Grade C' },
  { value: 'ORGANIC_PREMIUM', label: 'Organic Premium' },
];

const MIN_QUANTITY_OPTIONS = [
  { value: '', label: 'Any Lot Size' },
  { value: '50', label: '≥ 50 kg' },
  { value: '200', label: '≥ 200 kg' },
  { value: '500', label: '≥ 500 kg' },
  { value: '1000', label: '≥ 1,000 kg' },
  { value: '5000', label: '≥ 5,000 kg' },
];

export default function ProductFilters({
  filters,
  onChangeFilter,
  onResetFilters,
  totalResults = 0,
}) {
  return (
    <aside className="marketplace-filter-panel" aria-label="Agricultural commodity filters">
      <div className="marketplace-filter-header">
        <div className="marketplace-filter-title flex items-center gap-1.5 font-black text-sm text-[#202820]">
          <Filter size={16} className="text-[#245C43]" />
          <span>Commodity Filters</span>
        </div>
        <button
          type="button"
          onClick={onResetFilters}
          className="marketplace-filter-reset flex items-center gap-1 text-xs text-[#68736B] hover:text-[#245C43] transition-colors"
        >
          <RotateCcw size={12} />
          <span>Reset All</span>
        </button>
      </div>

      {/* ── 1. Distance Radius Filter (km) ─────────────────────────────────── */}
      <div className="marketplace-filter-group">
        <div className="flex items-center gap-1.5 mb-2">
          <MapPin size={13} className="text-[#245C43]" />
          <h4 className="marketplace-filter-group-title text-xs font-bold text-[#202820] m-0">
            Distance Radius
          </h4>
        </div>
        <div className="marketplace-pill-options">
          {DISTANCE_RADIUS_OPTIONS.map((opt) => {
            const active = (filters.radiusKm || '') === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeFilter('radiusKm', opt.value)}
                className={`marketplace-filter-pill ${active ? 'active' : ''}`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <p className="text-[10px] text-[#68736B] mt-1.5">
          Filters from your active delivery location reference.
        </p>
      </div>

      {/* ── 2. Assumed Initial Grade Filter ─────────────────────────────────── */}
      <div className="marketplace-filter-group">
        <div className="flex items-center gap-1.5 mb-1">
          <Scale size={13} className="text-[#245C43]" />
          <h4 className="marketplace-filter-group-title text-xs font-bold text-[#202820] m-0">
            Quality Grade
          </h4>
        </div>
        <p className="text-[10px] text-[#68736B] mb-2">
          Assumed grade (preliminary seller assessment pending farm-gate assay).
        </p>
        <div className="marketplace-pill-options">
          {ASSUMED_GRADES.map((grade) => {
            const active = (filters.assumedGrade || filters.qualityGrade || 'ALL') === grade.value;
            return (
              <button
                key={grade.value}
                type="button"
                onClick={() => {
                  onChangeFilter('assumedGrade', grade.value);
                  onChangeFilter('qualityGrade', grade.value);
                }}
                className={`marketplace-filter-pill ${active ? 'active' : ''}`}
              >
                {grade.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── 3. Minimum Available Quantity ──────────────────────────────────── */}
      <div className="marketplace-filter-group">
        <div className="flex items-center gap-1.5 mb-2">
          <Layers size={13} className="text-[#245C43]" />
          <h4 className="marketplace-filter-group-title text-xs font-bold text-[#202820] m-0">
            Minimum Quantity
          </h4>
        </div>
        <div className="marketplace-pill-options">
          {MIN_QUANTITY_OPTIONS.map((opt) => {
            const active = (filters.minQuantity || '') === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeFilter('minQuantity', opt.value)}
                className={`marketplace-filter-pill ${active ? 'active' : ''}`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── 4. Price Range Filter (₹/kg) ───────────────────────────────────── */}
      <div className="marketplace-filter-group">
        <h4 className="marketplace-filter-group-title text-xs font-bold text-[#202820] mb-2">
          Price Range (₹/kg)
        </h4>
        <div className="marketplace-price-inputs flex gap-2">
          <div className="flex-1">
            <label className="text-[10px] text-[#68736B] block mb-1">Min ₹</label>
            <input
              type="number"
              min="0"
              placeholder="0"
              value={filters.minPrice || ''}
              onChange={(e) => onChangeFilter('minPrice', e.target.value)}
              className="marketplace-price-input w-full text-xs p-2 border border-[#DDE5DC] rounded-lg outline-none focus:border-[#245C43]"
            />
          </div>
          <div className="flex-1">
            <label className="text-[10px] text-[#68736B] block mb-1">Max ₹</label>
            <input
              type="number"
              min="0"
              placeholder="500"
              value={filters.maxPrice || ''}
              onChange={(e) => onChangeFilter('maxPrice', e.target.value)}
              className="marketplace-price-input w-full text-xs p-2 border border-[#DDE5DC] rounded-lg outline-none focus:border-[#245C43]"
            />
          </div>
        </div>
      </div>

      {/* ── 5. Admin-Verified Supplier Filter ────────────────────────────────── */}
      <div className="marketplace-filter-group">
        <label className="flex items-center gap-2.5 cursor-pointer select-none p-2.5 bg-[#F8F8F3] border border-[#DDE5DC] rounded-xl hover:border-[#245C43] transition-colors">
          <input
            type="checkbox"
            checked={!!filters.verifiedOnly}
            onChange={(e) => onChangeFilter('verifiedOnly', e.target.checked)}
            className="w-4 h-4 accent-[#245C43] rounded"
          />
          <div className="flex items-center gap-1.5 min-w-0">
            <ShieldCheck size={15} className="text-emerald-700 flex-shrink-0" />
            <div>
              <span className="text-xs font-bold text-[#202820] block">
                Verified Suppliers Only
              </span>
              <span className="text-[10px] text-[#68736B] block">
                FPO / Aadhaar & Bank KYC verified
              </span>
            </div>
          </div>
        </label>
      </div>

      {/* ── 6. Organic Certified Toggle ──────────────────────────────────────── */}
      <div className="marketplace-filter-group">
        <label className="flex items-center gap-2.5 cursor-pointer select-none p-2.5 bg-[#F8F8F3] border border-[#DDE5DC] rounded-xl hover:border-[#245C43] transition-colors">
          <input
            type="checkbox"
            checked={!!filters.isOrganic}
            onChange={(e) => onChangeFilter('isOrganic', e.target.checked)}
            className="w-4 h-4 accent-[#245C43] rounded"
          />
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles size={14} className="text-amber-600 flex-shrink-0" />
            <span className="text-xs font-bold text-[#202820]">
              Organic Certified Only
            </span>
          </div>
        </label>
      </div>
    </aside>
  );
}
