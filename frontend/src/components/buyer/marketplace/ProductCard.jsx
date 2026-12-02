import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import ProductCompareButton from '@/components/buyer/comparison/ProductCompareButton';
import AddToCartButton from '@/components/buyer/cart/AddToCartButton';
import RequestOrderModal from '@/components/buyer/orders/RequestOrderModal';
import {
  MapPin, Sparkles, Building2, User, CheckCircle, Clock,
  ArrowRight, ShieldCheck, Layers, BadgeCheck, AlertCircle, Package
} from 'lucide-react';

/**
 * ProductCard Component (Version 2 — Phase 1)
 * Institutional Agricultural Commodity Sourcing Card.
 * Prioritizes: Commodity, Supplier Identity & Verification, Proximity,
 * 3-Tier Grade-Based Pricing, and Available Quantity.
 */
export default function ProductCard({ product, buyerType = 'INDIVIDUAL' }) {
  const [imageError, setImageError] = useState(false);
  const [isRequestOpen, setIsRequestOpen] = useState(false);

  if (!product) return null;

  const {
    id,
    cropName,
    category,
    qualityGrade = 'GRADE_A',
    assumedGrade = qualityGrade || 'GRADE_A',
    isOrganic = false,
    unit = 'kg',
    hasTieredPricing = false,
    gradeAPrice,
    gradeBPrice,
    gradeCPrice,
    askingPricePerKg = 0,
    mandiBenchmark = 0,
    savingsPercent = 0,
    totalQuantityKg = 0,
    availableQtyKg = totalQuantityKg,
    village,
    district,
    state,
    harvestDate,
    daysSinceHarvest,
    distanceKm,
    distanceType,
    isVerified = false,
    farmer,
    fpo,
    imageUrl,
  } = product;

  // Grade color styling
  const getGradeClass = (grade) => {
    if (grade === 'ORGANIC_PREMIUM' || isOrganic) return 'organic';
    if (grade === 'GRADE_A') return 'grade-a';
    if (grade === 'GRADE_B') return 'grade-b';
    return 'grade-c';
  };

  const assumedGradeLabel = assumedGrade.replace('GRADE_', 'Grade ').replace('_', ' ');

  // Stock percentage
  const stockRatio = totalQuantityKg > 0 ? (availableQtyKg / totalQuantityKg) * 100 : 0;
  const isLowStock = availableQtyKg < 200 && availableQtyKg > 0;

  // Fallback crop image placeholder using SVG
  const fallbackSvg = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200"><rect fill="%23E8F0E8" width="320" height="200"/><text fill="%23245C43" font-family="sans-serif" font-size="16" font-weight="bold" x="50%" y="45%" text-anchor="middle">🌱 ${encodeURIComponent(cropName || 'Commodity Lot')}</text><text fill="%2368736B" font-family="sans-serif" font-size="11" x="50%" y="60%" text-anchor="middle">SasyaVahini Farm Gate Lot</text></svg>`;

  const isB2B = buyerType === 'BUSINESS';
  const supplierName = fpo?.name || farmer?.name || 'Agricultural Producer Collective';
  const supplierId = fpo?.id || farmer?.id || id;
  const isFpo = !!fpo?.name;

  // Tier pricing fallbacks if not yet specified
  const effectiveGradeAPrice = gradeAPrice != null ? gradeAPrice : askingPricePerKg;
  const effectiveGradeBPrice = gradeBPrice != null ? gradeBPrice : (Math.round(askingPricePerKg * 0.9 * 10) / 10);
  const effectiveGradeCPrice = gradeCPrice != null ? gradeCPrice : (Math.round(askingPricePerKg * 0.8 * 10) / 10);

  return (
    <article className="marketplace-product-card transition-shadow hover:shadow-md" aria-label={`${cropName} commodity lot card`}>
      {/* ── Image & Freshness Badges ────────────────────────────────────────── */}
      <div className="marketplace-card-image-wrap relative">
        <img
          src={!imageError && imageUrl ? imageUrl : fallbackSvg}
          alt={cropName}
          className="marketplace-card-img"
          onError={() => setImageError(true)}
          loading="lazy"
        />

        <div className="marketplace-card-badges">
          <span className={`marketplace-grade-badge ${getGradeClass(assumedGrade)}`} title="Assumed initial grade assessed by seller prior to dispatch inspection">
            {isOrganic ? '🌱 Organic' : qualityGrade.replace('_', ' ')}
          </span>

          {daysSinceHarvest != null && (
            <span className="marketplace-freshness-badge">
              <Clock size={11} />
              <span>{daysSinceHarvest === 0 ? 'Harvested Today' : `${daysSinceHarvest}d Fresh`}</span>
            </span>
          )}
        </div>
      </div>

      {/* ── Card Content ─────────────────────────────────────────────────────── */}
      <div className="marketplace-card-body">
        {/* Category & Lot Badges */}
        <div className="flex items-center justify-between gap-1 mb-1">
          <span className="marketplace-card-category">{category || 'Commodity'}</span>
          <div className="flex items-center gap-1">
            {isVerified && (
              <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 flex items-center gap-0.5" title="Admin-verified producer documents & bank account">
                <ShieldCheck size={11} className="text-emerald-700" />
                <span>Verified</span>
              </span>
            )}
            {isB2B && (
              <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                Bulk Lot
              </span>
            )}
          </div>
        </div>

        {/* Commodity Title */}
        <h3 className="marketplace-card-title text-base font-black text-[#202820]">
          {cropName}
        </h3>

        {/* APMC Mandi Savings Badge */}
        {savingsPercent > 0 && (
          <div className="marketplace-mandi-savings flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 mb-1.5">
            <Sparkles size={11} className="text-amber-600 flex-shrink-0" />
            <span>Save <strong>{savingsPercent}%</strong> vs APMC Mandi</span>
          </div>
        )}

        {/* Origin & Approximate Distance */}
        <div className="marketplace-card-origin flex items-center justify-between gap-1 mb-2">
          <div className="flex items-center gap-1 min-w-0">
            <MapPin size={12} className="text-[#245C43] flex-shrink-0" />
            <span className="truncate text-xs text-[#68736B]">
              {village ? `${village}, ` : ''}{district ? `${district}, ` : ''}{state || 'India'}
            </span>
          </div>

          {distanceKm != null ? (
            <span
              className="text-[10px] font-bold text-emerald-900 bg-emerald-100/70 px-2 py-0.5 rounded-full border border-emerald-200 flex-shrink-0"
              title="Approximate geographic distance calculated from your delivery reference location"
            >
              {distanceKm <= 10 ? '📍 Local Farm' : `📍 ~${distanceKm} km`}
            </span>
          ) : (
            <span className="text-[10px] text-slate-400 flex-shrink-0">
              Location unmapped
            </span>
          )}
        </div>

        {/* Supplier Attribution */}
        <Link
          to={`/buyer/marketplace/suppliers/${supplierId}`}
          className="marketplace-card-supplier hover:border-[#245C43] transition-colors mb-2.5 p-2 bg-[#F8F8F3] rounded-lg flex items-center gap-2 border border-[#DDE5DC]"
          title={`View supplier profile: ${supplierName}`}
        >
          <div className="marketplace-supplier-avatar w-6 h-6 rounded-md bg-white border border-[#DDE5DC] flex items-center justify-center flex-shrink-0 text-[#245C43]">
            {isFpo ? <Building2 size={12} /> : <User size={12} />}
          </div>
          <div className="marketplace-supplier-info min-w-0 flex-1">
            <p className="marketplace-supplier-name flex items-center gap-1 text-xs font-bold text-[#202820] truncate">
              <span className="truncate">{supplierName}</span>
              {isVerified && <CheckCircle size={11} className="text-emerald-600 flex-shrink-0" />}
            </p>
            <p className="text-[10px] text-[#68736B] truncate">
              {isFpo ? 'Farmer Producer Organization' : 'Direct Farm Producer'}
            </p>
          </div>
        </Link>

        {/* ── Version 2: 3-Tier Grade-Based Pricing Table ──────────────────────── */}
        <div className="bg-[#F8F8F3] border border-[#DDE5DC] rounded-xl p-2.5 mb-2.5">
          <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-[#DDE5DC]/70">
            <span className="text-[10px] font-bold text-[#68736B] uppercase tracking-wider">
              3-Tier Grade Pricing ({unit})
            </span>
            <span className="text-[10px] font-semibold text-[#245C43] bg-white px-1.5 py-0.2 rounded border border-[#DDE5DC]">
              Assumed: {assumedGradeLabel}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1 text-center">
            {/* Grade A */}
            <div className={`p-1.5 rounded-lg border ${assumedGrade === 'GRADE_A' ? 'bg-white border-[#245C43] shadow-2xs' : 'border-transparent'}`}>
              <span className="block text-[9px] font-bold text-[#68736B] uppercase">Grade A</span>
              <span className="block text-xs font-black text-[#202820]">₹{effectiveGradeAPrice}</span>
              <span className="block text-[9px] text-[#68736B]">/{unit}</span>
            </div>

            {/* Grade B */}
            <div className={`p-1.5 rounded-lg border ${assumedGrade === 'GRADE_B' ? 'bg-white border-[#245C43] shadow-2xs' : 'border-transparent'}`}>
              <span className="block text-[9px] font-bold text-[#68736B] uppercase">Grade B</span>
              <span className="block text-xs font-black text-[#202820]">₹{effectiveGradeBPrice}</span>
              <span className="block text-[9px] text-[#68736B]">/{unit}</span>
            </div>

            {/* Grade C */}
            <div className={`p-1.5 rounded-lg border ${assumedGrade === 'GRADE_C' ? 'bg-white border-[#245C43] shadow-2xs' : 'border-transparent'}`}>
              <span className="block text-[9px] font-bold text-[#68736B] uppercase">Grade C</span>
              <span className="block text-xs font-black text-[#202820]">₹{effectiveGradeCPrice}</span>
              <span className="block text-[9px] text-[#68736B]">/{unit}</span>
            </div>
          </div>

          {!hasTieredPricing && (
            <p className="text-[9px] text-[#68736B] text-center mt-1 italic">
              *Tiers estimated from asking price ₹{askingPricePerKg}/{unit} until farm-gate assay
            </p>
          )}
        </div>

        {/* Available Stock Indicator */}
        <div className="marketplace-stock-block mb-3">
          <div className="marketplace-stock-header flex justify-between text-xs mb-1">
            <span className="text-[#68736B]">Available Inventory</span>
            <span className="font-bold text-[#202820]">
              {availableQtyKg.toLocaleString('en-IN')} {unit}
            </span>
          </div>
          <div className="marketplace-stock-bar-wrap">
            <div
              className={`marketplace-stock-bar-fill ${isLowStock ? 'low' : ''}`}
              style={{ width: `${Math.min(100, Math.max(10, stockRatio))}%` }}
            />
          </div>
        </div>

        {/* ── Footer: Actions (Primary: Request Order & View Details) ────────── */}
        <div className="marketplace-card-footer pt-2 border-t border-[#DDE5DC] flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <ProductCompareButton product={product} compact />
              <AddToCartButton product={product} compact />
            </div>

            <Link
              to={`/buyer/marketplace/products/${id}`}
              className="py-1.5 px-2.5 border border-[#245C43] text-[#245C43] hover:bg-[#E8F0E8] text-xs font-bold rounded-lg flex items-center justify-center gap-1 transition-colors"
              title="Inspect agricultural commodity lot details, grade prices and supplier specifications"
            >
              <span>View Details</span>
              <ArrowRight size={12} />
            </Link>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsRequestOpen(true);
            }}
            disabled={availableQtyKg <= 0}
            className="w-full py-1.5 px-3 bg-[#245C43] hover:bg-[#173F30] disabled:opacity-50 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
          >
            <Package size={13} />
            <span>{availableQtyKg > 0 ? 'Request Order' : 'Out of Stock'}</span>
          </button>
        </div>
      </div>

      {isRequestOpen && (
        <RequestOrderModal
          isOpen={isRequestOpen}
          onClose={() => setIsRequestOpen(false)}
          product={product}
        />
      )}
    </article>
  );
}
