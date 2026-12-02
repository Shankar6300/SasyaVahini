import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCompare } from '@/context/CompareContext';
import { useToast } from '@/components/Toast';
import marketplaceApi from '@/services/marketplaceApi';
import { buyerApi } from '@/services/buyerApi';
import RequestOrderModal from '@/components/buyer/orders/RequestOrderModal';
import {
  Scale, X, ArrowLeft, RefreshCw, AlertTriangle,
  Truck, ShieldCheck, MapPin, Building2, User, Sparkles, TrendingUp,
  Info, AlertCircle, Package, Trash2, Calendar
} from 'lucide-react';
import '@/styles/marketplace.css';

const LOCATION_STORAGE_KEY = 'sasyavahini_buyer_delivery_location';
const UNIT_TO_KG = { kg: 1, quintal: 100, tonne: 1000 };
const GRADE_OPTIONS = [
  { key: 'GRADE_A', label: 'Grade A', field: 'gradeA' },
  { key: 'GRADE_B', label: 'Grade B', field: 'gradeB' },
  { key: 'GRADE_C', label: 'Grade C', field: 'gradeC' },
];

function formatInr(amount) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return 'Unavailable';
  return `₹${Number(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function getFallbackSvg(cropName) {
  return `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><rect fill="%23E8F0E8" width="320" height="180"/><text fill="%23245C43" font-family="sans-serif" font-size="16" font-weight="bold" x="50%" y="46%" text-anchor="middle">${encodeURIComponent(cropName || 'Commodity Lot')}</text><text fill="%2368736B" font-family="sans-serif" font-size="11" x="50%" y="64%" text-anchor="middle">SasyaVahini Direct Sourcing</text></svg>`;
}

/**
 * CompareListingsModal (Version 2 — Phase 2)
 * Two-Listing Logistics-Aware Procurement Comparison Engine.
 * Supports modal overlay (from marketplace) and inline rendering (/buyer/compare).
 */
export default function CompareListingsModal({ isOpen = true, onClose, inline = false, urlIds = [] }) {
  const navigate = useNavigate();
  const { selectedListings, selectedIds, removeFromCompare, clearCompare } = useCompare();
  const toast = useToast();

  const effectiveIds = selectedIds.length === 2 ? selectedIds : urlIds.slice(0, 2);

  // Delivery location synced with Phase 1 DeliveryLocationBar
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [deliveryLocation, setDeliveryLocation] = useState(() => {
    try {
      const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  // Comparison inputs
  const [quantityInput, setQuantityInput] = useState('100');
  const [unit, setUnit] = useState('kg');
  const [selectedGrades, setSelectedGrades] = useState({});
  const [validationError, setValidationError] = useState(null);

  // Comparison API response state
  const [comparisonData, setComparisonData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState(null);

  const abortRef = useRef(null);
  const [requestOrderTarget, setRequestOrderTarget] = useState(null);

  // Load buyer saved addresses for location switcher
  useEffect(() => {
    if (!inline && !isOpen) return;
    let mounted = true;
    buyerApi
      .getAddresses()
      .then((list) => {
        if (!mounted || !Array.isArray(list)) return;
        setSavedAddresses(list);
        setDeliveryLocation((prevLoc) => {
          if (prevLoc || list.length === 0) return prevLoc;
          const def = list.find((a) => a.isDefault) || list[0];
          return {
            source: 'SAVED_ADDRESS',
            addressId: def.id,
            name: `${def.recipientName} (${def.addressType || 'Delivery'})`,
            line: `${def.addressLine1}${def.locality ? ', ' + def.locality : ''}, ${def.city}`,
            district: def.city,
            state: def.state,
            postalCode: def.postalCode,
            lat: def.latitude ?? null,
            lng: def.longitude ?? null,
          };
        });
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [isOpen, inline]);

  // Keep synced with localStorage updates from DeliveryLocationBar
  useEffect(() => {
    if (!inline && !isOpen) return;
    try {
      const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        setDeliveryLocation(parsed);
      }
    } catch {
      // ignore
    }
  }, [isOpen, inline]);

  const handleSelectSavedAddress = (addressId) => {
    const addr = savedAddresses.find((a) => a.id === addressId);
    if (!addr) return;
    const loc = {
      source: 'SAVED_ADDRESS',
      addressId: addr.id,
      name: `${addr.recipientName} (${addr.addressType || 'Delivery'})`,
      line: `${addr.addressLine1}${addr.locality ? ', ' + addr.locality : ''}, ${addr.city}`,
      district: addr.city,
      state: addr.state,
      postalCode: addr.postalCode,
      lat: addr.latitude ?? null,
      lng: addr.longitude ?? null,
    };
    setDeliveryLocation(loc);
    try {
      localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(loc));
    } catch {
      // ignore
    }
  };

  // Validate quantity & unit before calling comparison backend
  const validateInputs = useCallback(
    (qtyStr, activeUnit) => {
      if (!UNIT_TO_KG[activeUnit]) {
        return `Unsupported unit "${activeUnit}". Choose kg, quintal, or tonne.`;
      }
      const trimmed = String(qtyStr ?? '').trim();
      if (!trimmed) {
        return 'Please enter a purchase quantity greater than 0.';
      }
      const num = Number(trimmed);
      if (!Number.isFinite(num) || num <= 0) {
        return 'Purchase quantity must be a valid positive number greater than 0.';
      }
      const requestedKg = num * UNIT_TO_KG[activeUnit];
      const maxSelectedStock = selectedListings.length > 0
        ? Math.max(...selectedListings.map((l) => Number(l.availableQtyKg || 0)))
        : null;
      if (maxSelectedStock != null && maxSelectedStock > 0 && requestedKg > maxSelectedStock) {
        return `Requested ${requestedKg.toLocaleString('en-IN')} kg exceeds the maximum available inventory across selected listings (${maxSelectedStock.toLocaleString('en-IN')} kg). Reduce the quantity.`;
      }
      return null;
    },
    [selectedListings]
  );

  // Sync with external DeliveryLocationBar changes
  useEffect(() => {
    const syncLocation = () => {
      try {
        const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
        if (raw) setDeliveryLocation(JSON.parse(raw));
      } catch {
        // ignore
      }
    };
    window.addEventListener('storage', syncLocation);
    return () => window.removeEventListener('storage', syncLocation);
  }, []);

  const idA = effectiveIds[0] || '';
  const idB = effectiveIds[1] || '';
  const selectedGradesKey = JSON.stringify(selectedGrades);
  const deliveryAddrId = deliveryLocation?.addressId || '';
  const deliveryLat = deliveryLocation?.lat ?? null;
  const deliveryLng = deliveryLocation?.lng ?? null;

  // Execute POST /api/buyer/listings/compare with cancellation of stale requests
  const fetchComparison = useCallback(async () => {
    if ((!inline && !isOpen) || !idA || !idB) return;

    const valErr = validateInputs(quantityInput, unit);
    setValidationError(valErr);
    if (valErr) return;

    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      setIsLoading(true);
      setApiError(null);

      const parsedGrades = JSON.parse(selectedGradesKey);
      const payload = {
        listingIds: [idA, idB],
        quantity: Number(quantityInput),
        unit,
        selectedGrades: Object.keys(parsedGrades).length > 0 ? parsedGrades : undefined,
        buyerAddressId: deliveryAddrId || undefined,
        deliveryLocation: !deliveryAddrId && deliveryLat != null && deliveryLng != null
          ? { lat: deliveryLat, lng: deliveryLng }
          : undefined,
      };

      const data = await marketplaceApi.compareListings(payload, { signal: controller.signal });
      if (!controller.signal.aborted) {
        setComparisonData(data);
      }
    } catch (err) {
      if (err.name === 'CanceledError' || err.name === 'AbortError' || err.code === 'ERR_CANCELED') {
        return;
      }
      setApiError(
        err.response?.data?.error?.message ||
          err.message ||
          'Unable to calculate logistics-aware comparison right now.'
      );
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [
    isOpen,
    inline,
    idA,
    idB,
    quantityInput,
    unit,
    selectedGradesKey,
    deliveryAddrId,
    deliveryLat,
    deliveryLng,
    validateInputs,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchComparison();
    }, 180);
    return () => {
      clearTimeout(timer);
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, [fetchComparison]);

  if (!inline && !isOpen) return null;

  const handleClose = () => {
    if (typeof onClose === 'function') onClose();
    else navigate('/buyer/marketplace');
  };

  const handleGradeSelect = (listingId, gradeKey) => {
    setSelectedGrades((prev) => ({ ...prev, [listingId]: gradeKey }));
  };

  const handleRemoveListing = (listingId) => {
    removeFromCompare(listingId);
    toast.info('Removed listing from comparison.');
    if (selectedIds.length <= 2 && typeof onClose === 'function') {
      onClose();
    }
  };

  const renderEmptyState = () => (
    <div className="comparison-empty-panel my-6">
      <div className="comparison-empty-icon">
        <Scale size={40} className="text-[#245C43]" />
      </div>
      <h2 className="text-xl font-bold text-[#202820] mb-2">
        Select Exactly Two Listings to Compare
      </h2>
      <p className="text-sm text-[#68736B] max-w-md mx-auto mb-6">
        Choose two agricultural produce listings from the marketplace to inspect grade-based pricing,
        exact road distance, available verified vehicles, spoilage risk, and estimated total landed cost.
      </p>
      <button
        type="button"
        onClick={() => {
          if (typeof onClose === 'function') onClose();
          navigate('/buyer/marketplace');
        }}
        className="buyer-btn buyer-btn-primary"
      >
        Back to Marketplace
      </button>
    </div>
  );

  const listings = comparisonData?.listings || [];
  const listingA = listings[0];
  const listingB = listings[1];
  const summary = comparisonData?.summary;

  const content = (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DDE5DC] pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <button
              type="button"
              onClick={handleClose}
              className="text-xs font-semibold text-[#245C43] hover:underline flex items-center gap-1"
            >
              <ArrowLeft size={14} /> Back to Marketplace
            </button>
            <span className="text-slate-300">•</span>
            <span className="text-[11px] font-bold text-[#245C43] uppercase tracking-wider">
              Phase 2 · Logistics-Aware Comparison
            </span>
          </div>
          <h2 className="text-xl md:text-2xl font-black text-[#202820] flex items-center gap-2">
            <Scale size={22} className="text-[#245C43]" />
            <span>Compare Agricultural Listings</span>
          </h2>
          <p className="text-xs text-[#68736B] mt-1">
            Side-by-side institutional sourcing comparison across grade pricing, routing distance, verified fleet availability, and total landed cost.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              clearCompare();
              handleClose();
            }}
            className="buyer-btn buyer-btn-outline text-xs"
            style={{ padding: '7px 12px' }}
          >
            <Trash2 size={13} />
            <span>Clear Both</span>
          </button>
          {!inline && (
            <button
              type="button"
              onClick={handleClose}
              className="p-2 rounded-lg border border-[#DDE5DC] bg-white text-[#68736B] hover:text-[#202820]"
              aria-label="Close comparison modal"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {effectiveIds.length < 2 ? (
        renderEmptyState()
      ) : (
        <>
          {/* Delivery Destination & Quantity Control Bar */}
          <section className="bg-[#F8F8F3] border border-[#DDE5DC] rounded-2xl p-4 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-end">
              {/* Active Delivery Destination */}
              <div>
                <label
                  htmlFor="compare-delivery-address"
                  className="block text-[11px] font-bold text-[#245C43] uppercase tracking-wider mb-1.5"
                >
                  <MapPin size={12} className="inline mr-1" />
                  Buyer Delivery Location
                </label>
                {savedAddresses.length > 0 ? (
                  <select
                    id="compare-delivery-address"
                    value={deliveryLocation?.addressId || ''}
                    onChange={(e) => handleSelectSavedAddress(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#DDE5DC] rounded-lg text-xs font-semibold text-[#202820] focus:border-[#245C43] outline-none"
                  >
                    {!deliveryLocation?.addressId && (
                      <option value="">
                        {deliveryLocation?.line || deliveryLocation?.name || 'Active Delivery Location'}
                      </option>
                    )}
                    {savedAddresses.map((addr) => (
                      <option key={addr.id} value={addr.id}>
                        {addr.recipientName} — {addr.addressLine1}, {addr.city} ({addr.postalCode})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="px-3 py-2 bg-white border border-[#DDE5DC] rounded-lg text-xs text-[#202820] font-medium">
                    {comparisonData?.deliveryLocation?.formattedAddress ||
                      deliveryLocation?.line ||
                      deliveryLocation?.name ||
                      'Using default saved delivery address'}
                  </div>
                )}
              </div>

              {/* Required Purchase Quantity & Unit */}
              <div>
                <label
                  htmlFor="compare-quantity-input"
                  className="block text-[11px] font-bold text-[#245C43] uppercase tracking-wider mb-1.5"
                >
                  <Package size={12} className="inline mr-1" />
                  Required Purchase Quantity
                </label>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center flex-1 min-w-[180px]">
                    <input
                      id="compare-quantity-input"
                      type="number"
                      min="1"
                      step="any"
                      value={quantityInput}
                      onChange={(e) => setQuantityInput(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-[#DDE5DC] rounded-l-lg text-sm font-bold text-[#202820] focus:border-[#245C43] outline-none"
                      aria-invalid={Boolean(validationError)}
                    />
                    <select
                      aria-label="Purchase quantity unit"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      className="px-3 py-2 bg-white border border-l-0 border-[#DDE5DC] rounded-r-lg text-xs font-bold text-[#245C43] focus:border-[#245C43] outline-none"
                    >
                      <option value="kg">kg</option>
                      <option value="quintal">quintal (100 kg)</option>
                      <option value="tonne">tonne (1,000 kg)</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-1">
                    {[50, 100, 250, 500].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setUnit('kg');
                          setQuantityInput(String(preset));
                        }}
                        className={`px-2 py-1.5 rounded-md text-[11px] font-bold border transition-colors ${
                          unit === 'kg' && Number(quantityInput) === preset
                            ? 'bg-[#245C43] text-white border-[#245C43]'
                            : 'bg-white text-[#202820] border-[#DDE5DC] hover:border-[#245C43]'
                        }`}
                      >
                        {preset} kg
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {validationError && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center gap-2"
              >
                <AlertCircle size={15} className="text-red-600 flex-shrink-0" />
                <span>{validationError}</span>
              </div>
            )}

            {comparisonData?.unitComparison?.unitConversionApplied && (
              <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-xs flex items-center gap-2">
                <Info size={15} className="text-blue-700 flex-shrink-0" />
                <span>{comparisonData.unitComparison.note}</span>
              </div>
            )}
          </section>

          {/* Loading State */}
          {isLoading && (
            <div className="p-8 bg-white border border-[#DDE5DC] rounded-2xl text-center" role="status">
              <RefreshCw size={26} className="animate-spin text-[#245C43] mx-auto mb-2" />
              <p className="text-sm font-bold text-[#202820]">Calculating Logistics-Aware Comparison...</p>
              <p className="text-xs text-[#68736B] mt-1">
                Fetching routing distance, verified fleet availability, ML price guidance, and total landed cost.
              </p>
            </div>
          )}

          {/* Error State */}
          {!isLoading && apiError && (
            <div className="p-6 bg-red-50 border border-red-200 rounded-2xl text-center" role="alert">
              <AlertTriangle size={32} className="text-red-600 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-red-900 mb-1">Comparison Request Failed</h3>
              <p className="text-xs text-red-700 mb-4">{apiError}</p>
              <div className="flex justify-center gap-3">
                <button
                  type="button"
                  onClick={fetchComparison}
                  className="buyer-btn buyer-btn-primary text-xs"
                >
                  <RefreshCw size={13} /> Retry Comparison
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="buyer-btn buyer-btn-outline text-xs"
                >
                  Back to Marketplace
                </button>
              </div>
            </div>
          )}

          {/* Two Side-by-Side Comparison Columns */}
          {!isLoading && !apiError && listingA && listingB && (
            <>
              <div className="v2-compare-two-col-grid">
                {[listingA, listingB].map((item, idx) => {
                  const slotLabel = idx === 0 ? 'Listing A' : 'Listing B';
                  const isLowerTotal = summary?.lowerTotalLandedCostListingId === item.id;
                  const { supplier, inventory, gradePricing, costs, logistics, mlGuidance } = item;

                  return (
                    <article
                      key={item.id}
                      aria-label={`${slotLabel}: ${item.cropName}`}
                      className={`bg-white rounded-2xl border p-5 flex flex-col gap-4 shadow-2xs ${
                        isLowerTotal ? 'border-[#245C43] ring-1 ring-[#245C43]/30' : 'border-[#DDE5DC]'
                      }`}
                    >
                      {/* Slot Header + Remove Action */}
                      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#DDE5DC]">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-black px-2 py-0.5 rounded bg-[#E8F0E8] text-[#245C43]">
                            {slotLabel}
                          </span>
                          {isLowerTotal && summary?.comparableTotalsComplete && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300">
                              Lower Estimated Total Landed Cost
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveListing(item.id)}
                          className="text-xs font-semibold text-red-700 hover:bg-red-50 px-2 py-1 rounded-md flex items-center gap-1 transition-colors"
                        >
                          <X size={13} />
                          <span>Remove from Comparison</span>
                        </button>
                      </div>

                      {/* A. Product & Supplier Information */}
                      <div className="flex gap-3 items-start">
                        <img
                          src={item.imageUrl || getFallbackSvg(item.cropName)}
                          alt={item.cropName}
                          className="w-20 h-20 object-cover rounded-xl border border-[#DDE5DC] flex-shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#245C43]">
                              {item.category}
                            </span>
                            {item.isOrganic && (
                              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800">
                                Organic
                              </span>
                            )}
                          </div>
                          <h3 className="text-lg font-black text-[#202820] leading-tight mt-0.5">
                            {item.cropName}
                          </h3>
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap text-xs">
                            {supplier.type === 'FPO' ? (
                              <Building2 size={13} className="text-[#245C43]" />
                            ) : (
                              <User size={13} className="text-[#245C43]" />
                            )}
                            <span className="font-bold text-[#202820]">{supplier.name}</span>
                            {supplier.isVerified ? (
                              <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200 inline-flex items-center gap-0.5">
                                <ShieldCheck size={11} /> Verified
                              </span>
                            ) : (
                              <span className="text-[10px] font-medium text-slate-600 bg-slate-100 px-1.5 py-0.2 rounded">
                                Verification Pending
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#68736B] mt-1 flex items-center gap-1 flex-wrap">
                            <MapPin size={12} className="text-[#245C43] flex-shrink-0" />
                            <span>
                              {supplier.location.village ? `${supplier.location.village}, ` : ''}
                              {supplier.location.district}, {supplier.location.state}
                            </span>
                          </p>
                          <div className="flex items-center gap-3 mt-1 text-[11px] text-[#68736B] flex-wrap">
                            <span>
                              Available:{' '}
                              <strong className="text-[#202820]">
                                {inventory.availableInListingUnit != null
                                  ? `${inventory.availableInListingUnit.toLocaleString('en-IN')} ${inventory.unit}`
                                  : `${inventory.availableQtyKg.toLocaleString('en-IN')} kg`}
                              </strong>
                              {inventory.unit !== 'kg' && ` (${inventory.availableQtyKg.toLocaleString('en-IN')} kg)`}
                            </span>
                            {item.harvestDate && (
                              <span className="inline-flex items-center gap-1">
                                <Calendar size={11} /> Harvest: {item.harvestDate}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Inventory Warning if Insufficient */}
                      {!inventory.sufficient && (
                        <div
                          role="alert"
                          className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center gap-2"
                        >
                          <AlertTriangle size={14} className="text-red-600 flex-shrink-0" />
                          <span>
                            Insufficient inventory: Requested {inventory.requestedQuantityKg} kg exceeds available{' '}
                            {inventory.availableQtyKg} kg (Shortfall: {inventory.shortfallKg} kg).
                          </span>
                        </div>
                      )}

                      {/* B. Grade-Based Pricing Table + Grade Selector */}
                      <div className="bg-[#F8F8F3] border border-[#DDE5DC] rounded-xl p-3">
                        <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                          <span className="text-[11px] font-bold text-[#202820] uppercase tracking-wider">
                            Grade-Based Pricing ({gradePricing.unit})
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-[#DDE5DC] text-[#245C43]">
                            Assumed: {String(gradePricing.assumedGrade || '').replace('_', ' ')}
                          </span>
                        </div>

                        <p className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1 mb-2">
                          {gradePricing.assumedGradeNote} Final grade verified at dispatch assay.
                        </p>

                        <table className="w-full text-xs border-collapse bg-white rounded-lg overflow-hidden border border-[#DDE5DC]">
                          <thead>
                            <tr className="bg-[#F4F7F4] text-[#68736B] text-[10px] uppercase">
                              <th className="py-1.5 px-2.5 text-left">Grade</th>
                              <th className="py-1.5 px-2.5 text-right">Actual Price</th>
                              <th className="py-1.5 px-2.5 text-right">Select</th>
                            </tr>
                          </thead>
                          <tbody>
                            {GRADE_OPTIONS.map((g) => {
                              const rawVal = gradePricing[g.field];
                              const isSelected = gradePricing.selectedGrade === g.key;
                              return (
                                <tr
                                  key={g.key}
                                  className={`border-t border-[#DDE5DC] ${isSelected ? 'bg-[#E8F0E8]/60' : ''}`}
                                >
                                  <td className="py-1.5 px-2.5 font-bold text-[#202820]">{g.label}</td>
                                  <td className="py-1.5 px-2.5 text-right font-bold text-[#245C43]">
                                    {rawVal != null
                                      ? `₹${Number(rawVal).toLocaleString('en-IN')}/${gradePricing.unit}`
                                      : <span className="text-slate-400 font-normal">Unavailable</span>}
                                  </td>
                                  <td className="py-1.5 px-2.5 text-right">
                                    <button
                                      type="button"
                                      onClick={() => handleGradeSelect(item.id, g.key)}
                                      className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                                        isSelected
                                          ? 'bg-[#245C43] text-white border-[#245C43]'
                                          : 'bg-white text-[#202820] border-[#DDE5DC] hover:border-[#245C43]'
                                      }`}
                                    >
                                      {isSelected ? 'Selected' : 'Use'}
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* C & D. Logistics-Aware Details */}
                      <div className="bg-white border border-[#DDE5DC] rounded-xl p-3 space-y-2.5 text-xs">
                        <h4 className="text-[11px] font-bold text-[#245C43] uppercase tracking-wider flex items-center gap-1.5">
                          <Truck size={13} /> Logistics, Routing & Guidance
                        </h4>

                        <div className="flex justify-between items-start gap-2 border-b border-slate-100 pb-2">
                          <span className="text-[#68736B]">Exact Road Distance:</span>
                          <div className="text-right">
                            {logistics.routing.available ? (
                              <>
                                <span className="font-bold text-[#202820]">
                                  {logistics.routing.exactRoadDistanceKm} km
                                </span>
                                <span className="block text-[10px] text-[#68736B]">
                                  Routing Service ({logistics.routing.routeMode || 'HIGHWAY'})
                                </span>
                              </>
                            ) : (
                              <span className="font-semibold text-amber-800">
                                Unavailable ({logistics.routing.message || 'Route calculation unavailable'})
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex justify-between items-start gap-2 border-b border-slate-100 pb-2">
                          <span className="text-[#68736B]">Nearest Available Vehicle:</span>
                          <div className="text-right">
                            {logistics.vehicle.available ? (
                              <>
                                <span className="font-bold text-[#202820]">
                                  {logistics.vehicle.vehicleType} ({logistics.vehicle.capacityKg.toLocaleString('en-IN')} kg)
                                </span>
                                <span className="block text-[10px] text-emerald-700 font-semibold">
                                  {logistics.vehicle.vehicleNumber} · {logistics.vehicle.availabilityStatus} · Admin{' '}
                                  {logistics.vehicle.verificationStatus}
                                </span>
                              </>
                            ) : (
                              <span className="font-semibold text-red-700">
                                {logistics.vehicle.message || 'No suitable vehicle currently available'}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex justify-between items-center gap-2 border-b border-slate-100 pb-2">
                          <span className="text-[#68736B]">Estimated Transit Time:</span>
                          <span className="font-bold text-[#202820]">
                            {logistics.routing.available && logistics.routing.transitTimeDisplay
                              ? logistics.routing.transitTimeDisplay
                              : <span className="text-slate-500 font-normal">Unavailable</span>}
                          </span>
                        </div>

                        <div className="flex justify-between items-center gap-2 border-b border-slate-100 pb-2">
                          <span className="text-[#68736B]">Crop Spoilage Risk:</span>
                          {logistics.spoilageRisk.available ? (
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                                logistics.spoilageRisk.category === 'LOW'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : logistics.spoilageRisk.category === 'MEDIUM'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-red-50 text-red-800 border-red-200'
                              }`}
                            >
                              {logistics.spoilageRisk.category} RISK
                            </span>
                          ) : (
                            <span className="text-slate-500">Risk information unavailable</span>
                          )}
                        </div>

                        <div className="flex justify-between items-start gap-2">
                          <span className="text-[#68736B]">ML Fair-Price Guidance:</span>
                          <div className="text-right">
                            {mlGuidance?.available ? (
                              <>
                                {mlGuidance.badge && (
                                  <span
                                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border ${
                                      mlGuidance.badge === 'Above Mandi Forecast'
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    }`}
                                  >
                                    <TrendingUp size={10} />
                                    <span>{mlGuidance.badge}</span>
                                  </span>
                                )}
                                <span className="block text-[10px] text-[#68736B] mt-0.5">
                                  Ref: ₹{mlGuidance.recommendedPricePerKg}/kg
                                  {mlGuidance.priceRangeMin != null && mlGuidance.priceRangeMax != null
                                    ? ` (Band: ₹${mlGuidance.priceRangeMin}–₹${mlGuidance.priceRangeMax})`
                                    : ''}
                                </span>
                              </>
                            ) : (
                              <span className="text-slate-500">Unavailable</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* E. Total Landed Cost Breakdown */}
                      <div className="bg-[#F8FAF8] border border-[#DDE5DC] rounded-xl p-3.5 text-xs space-y-2 mt-auto">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-[#245C43] uppercase tracking-wider">
                            Total Landed Cost Breakdown (Estimated)
                          </span>
                          <span className="text-[10px] font-semibold text-[#68736B]">INR (₹)</span>
                        </div>

                        <div className="flex justify-between">
                          <span className="text-[#68736B]">
                            Produce Cost {costs.produceCost.formula ? `(${costs.produceCost.formula})` : ''}:
                          </span>
                          <span className="font-bold text-[#202820]">
                            {costs.produceCost.amount != null ? formatInr(costs.produceCost.amount) : 'Unavailable'}
                          </span>
                        </div>

                        <div className="flex justify-between">
                          <span className="text-[#68736B]">Estimated Logistics Cost (Freight):</span>
                          <span className="font-bold text-[#202820]">
                            {costs.logisticsCost.available
                              ? `${formatInr(costs.logisticsCost.cost)} (Est.)`
                              : 'Unavailable'}
                          </span>
                        </div>

                        <div className="flex justify-between">
                          <span className="text-[#68736B]">
                            Platform Fee {costs.platformFee.feePct != null ? `(${costs.platformFee.feePct}%)` : ''}:
                          </span>
                          <span className="font-bold text-[#202820]">
                            {costs.platformFee.available ? formatInr(costs.platformFee.cost) : 'Unavailable'}
                          </span>
                        </div>

                        <div className="pt-2 border-t border-[#DDE5DC] flex justify-between items-baseline">
                          <span className="font-black text-[#202820]">Total Landed Cost:</span>
                          {costs.totalLandedCost.isComplete ? (
                            <div className="text-right">
                              <span className="text-lg font-black text-[#245C43]">
                                {formatInr(costs.totalLandedCost.amount)}
                              </span>
                              <span className="block text-[10px] text-[#68736B]">
                                Est. {formatInr(costs.totalLandedCost.effectivePerKg)}/kg landed
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                              Incomplete Estimate
                            </span>
                          )}
                        </div>

                        {!costs.totalLandedCost.isComplete && costs.totalLandedCost.incompleteReasons?.length > 0 && (
                          <ul className="text-[11px] text-amber-800 list-disc pl-4 pt-1 space-y-0.5">
                            {costs.totalLandedCost.incompleteReasons.map((reason, rIdx) => (
                              <li key={rIdx}>{reason}</li>
                            ))}
                          </ul>
                        )}

                        {/* V2 Phase 3: Direct Order Request Entry Point */}
                        <div className="pt-2.5 border-t border-[#DDE5DC]">
                          <button
                            type="button"
                            onClick={() => {
                              setRequestOrderTarget({
                                product: {
                                  id: item.id,
                                  cropName: item.cropName,
                                  category: item.category,
                                  unit: item.inventory?.unit || 'kg',
                                  assumedGrade: item.gradePricing?.assumedGrade,
                                  gradeAPrice: item.gradePricing?.gradeA,
                                  gradeBPrice: item.gradePricing?.gradeB,
                                  gradeCPrice: item.gradePricing?.gradeC,
                                  availableQtyKg: item.inventory?.availableInListingUnit ?? item.inventory?.availableQtyKg,
                                  village: item.supplier?.location?.village,
                                  district: item.supplier?.location?.district,
                                  state: item.supplier?.location?.state,
                                  farmer: item.supplier?.type === 'FARMER' ? { name: item.supplier?.name } : null,
                                  fpo: item.supplier?.type === 'FPO' ? { name: item.supplier?.name } : null,
                                },
                                initialQuantity: item.inventory?.qtyInListingUnit || quantityInput,
                                initialGrade: item.gradePricing?.selectedGrade || item.gradePricing?.assumedGrade,
                              });
                            }}
                            className="w-full py-2 px-3 rounded-xl bg-[#245C43] hover:bg-[#173F30] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Package size={13} />
                            <span>Request Order ({slotLabel})</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* F. Bottom Side-by-Side Comparison Summary */}
              <section
                aria-label="Comparison Summary"
                className="bg-white border border-[#DDE5DC] rounded-2xl p-5 shadow-2xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-base font-black text-[#202820] flex items-center gap-2">
                      <Sparkles size={16} className="text-[#245C43]" />
                      <span>Comparison Summary</span>
                    </h3>
                    <p className="text-xs text-[#68736B] mt-0.5">{summary?.neutralNote}</p>
                  </div>
                  {summary?.comparableTotalsComplete && summary?.lowerTotalLandedCostListingId && (
                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#E8F0E8] text-[#245C43] border border-[#DDE5DC]">
                      {summary.lowerTotalLandedCostListingId === listingA.id ? 'Listing A' : 'Listing B'} has ₹
                      {Number(summary.totalCostDifference || 0).toLocaleString('en-IN')} lower estimated landed cost
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F8F8F3] border-y border-[#DDE5DC] text-[#202820]">
                        <th className="py-2.5 px-3 text-left font-bold">Comparison Metric</th>
                        <th className="py-2.5 px-3 text-left font-bold">
                          Listing A: {listingA.cropName} ({listingA.supplier.name})
                        </th>
                        <th className="py-2.5 px-3 text-left font-bold">
                          Listing B: {listingB.cropName} ({listingB.supplier.name})
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DDE5DC]">
                      <tr>
                        <td className="py-2 px-3 font-semibold text-[#68736B]">Produce Cost</td>
                        <td className="py-2 px-3 font-bold text-[#202820]">
                          {formatInr(listingA.costs.produceCost.amount)}
                        </td>
                        <td className="py-2 px-3 font-bold text-[#202820]">
                          {formatInr(listingB.costs.produceCost.amount)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-semibold text-[#68736B]">Freight Cost (Estimated)</td>
                        <td className="py-2 px-3 font-bold text-[#202820]">
                          {listingA.costs.logisticsCost.available ? formatInr(listingA.costs.logisticsCost.cost) : 'Unavailable'}
                        </td>
                        <td className="py-2 px-3 font-bold text-[#202820]">
                          {listingB.costs.logisticsCost.available ? formatInr(listingB.costs.logisticsCost.cost) : 'Unavailable'}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-semibold text-[#68736B]">Platform Fee</td>
                        <td className="py-2 px-3 font-bold text-[#202820]">
                          {listingA.costs.platformFee.available ? formatInr(listingA.costs.platformFee.cost) : 'Unavailable'}
                        </td>
                        <td className="py-2 px-3 font-bold text-[#202820]">
                          {listingB.costs.platformFee.available ? formatInr(listingB.costs.platformFee.cost) : 'Unavailable'}
                        </td>
                      </tr>
                      <tr className="bg-[#F8FAF8]">
                        <td className="py-2.5 px-3 font-black text-[#202820]">Total Landed Cost (Estimated)</td>
                        <td className="py-2.5 px-3 font-black text-[#245C43]">
                          {listingA.costs.totalLandedCost.isComplete
                            ? formatInr(listingA.costs.totalLandedCost.amount)
                            : 'Incomplete'}
                        </td>
                        <td className="py-2.5 px-3 font-black text-[#245C43]">
                          {listingB.costs.totalLandedCost.isComplete
                            ? formatInr(listingB.costs.totalLandedCost.amount)
                            : 'Incomplete'}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-semibold text-[#68736B]">Road Distance</td>
                        <td className="py-2 px-3">
                          {listingA.logistics.routing.available
                            ? `${listingA.logistics.routing.exactRoadDistanceKm} km`
                            : 'Unavailable'}
                        </td>
                        <td className="py-2 px-3">
                          {listingB.logistics.routing.available
                            ? `${listingB.logistics.routing.exactRoadDistanceKm} km`
                            : 'Unavailable'}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-semibold text-[#68736B]">Estimated Transit Time</td>
                        <td className="py-2 px-3">
                          {listingA.logistics.routing.available && listingA.logistics.routing.transitTimeDisplay
                            ? listingA.logistics.routing.transitTimeDisplay
                            : 'Unavailable'}
                        </td>
                        <td className="py-2 px-3">
                          {listingB.logistics.routing.available && listingB.logistics.routing.transitTimeDisplay
                            ? listingB.logistics.routing.transitTimeDisplay
                            : 'Unavailable'}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-semibold text-[#68736B]">Vehicle Availability</td>
                        <td className="py-2 px-3">
                          {listingA.logistics.vehicle.available
                            ? `${listingA.logistics.vehicle.vehicleType} (${listingA.logistics.vehicle.capacityKg} kg) — Available`
                            : 'No suitable vehicle currently available'}
                        </td>
                        <td className="py-2 px-3">
                          {listingB.logistics.vehicle.available
                            ? `${listingB.logistics.vehicle.vehicleType} (${listingB.logistics.vehicle.capacityKg} kg) — Available`
                            : 'No suitable vehicle currently available'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 pt-3 border-t border-[#DDE5DC] flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[11px] text-[#68736B]">
                    Evaluate price alongside distance, transit time, vehicle capacity, and spoilage risk before procuring.
                  </p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleRemoveListing(listingA.id)}
                      className="buyer-btn buyer-btn-outline text-xs"
                      style={{ padding: '6px 12px' }}
                    >
                      Remove Listing A
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveListing(listingB.id)}
                      className="buyer-btn buyer-btn-outline text-xs"
                      style={{ padding: '6px 12px' }}
                    >
                      Remove Listing B
                    </button>
                    <button
                      type="button"
                      onClick={handleClose}
                      className="buyer-btn buyer-btn-primary text-xs"
                      style={{ padding: '6px 14px' }}
                    >
                      Back to Marketplace
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}
        </>
      )}
      {requestOrderTarget && (
        <RequestOrderModal
          isOpen={Boolean(requestOrderTarget)}
          onClose={() => setRequestOrderTarget(null)}
          product={requestOrderTarget.product}
          initialQuantity={requestOrderTarget.initialQuantity}
          initialGrade={requestOrderTarget.initialGrade}
        />
      )}
    </div>
  );

  if (inline) {
    return <div className="marketplace-container" style={{ padding: '28px 0 60px' }}>{content}</div>;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Compare Agricultural Listings"
      style={{ zIndex: 1200 }}
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm overflow-y-auto p-3 md:p-6 flex items-start justify-center"
    >
      <div className="bg-[#FAFBF9] border border-[#DDE5DC] rounded-2xl shadow-2xl w-full max-w-6xl p-4 md:p-6 my-4">
        {content}
      </div>
    </div>
  );
}
