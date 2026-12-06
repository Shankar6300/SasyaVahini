import React from 'react';
import { ArrowUpDown, UserCheck, Building, MapPin } from 'lucide-react';

const SORT_OPTIONS = [
  { value: 'nearest', label: 'Nearest to Delivery Location (Default)' },
  { value: 'farthest', label: 'Farthest First' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'qty_desc', label: 'Available Quantity: High to Low' },
  { value: 'recent', label: 'Recently Listed Lots' },
];

export default function ProductSorting({
  sortBy = 'nearest',
  onChangeSort,
  totalCount = 0,
  buyerType = 'INDIVIDUAL',
}) {
  const isB2B = buyerType === 'BUSINESS';

  return (
    <div className="marketplace-content-header">
      <div className="flex items-center gap-3">
        <p className="marketplace-result-count">
          Showing <strong>{totalCount}</strong> verified commodity {totalCount === 1 ? 'lot' : 'lots'}
        </p>

        {/* Buyer View Context Pill */}
        <span className={`marketplace-buyer-context ${isB2B ? 'b2b' : 'b2c'}`}>
          {isB2B ? (
            <>
              <Building size={12} />
              <span>B2B Institutional Wholesale Mode</span>
            </>
          ) : (
            <>
              <UserCheck size={12} />
              <span>Direct Farm Procurement Mode</span>
            </>
          )}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <label htmlFor="sort-by-select" className="text-xs font-bold text-[#68736B] flex items-center gap-1">
          <ArrowUpDown size={13} />
          <span>Sort By:</span>
        </label>
        <select
          id="sort-by-select"
          value={sortBy}
          onChange={(e) => onChangeSort(e.target.value)}
          className="marketplace-sort-select text-xs font-bold text-[#202820] bg-white border border-[#DDE5DC] rounded-lg px-2.5 py-1.5 focus:border-[#245C43] outline-none"
        >
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
