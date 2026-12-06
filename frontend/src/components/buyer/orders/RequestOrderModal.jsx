import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Send,
  ShieldCheck,
  MapPin,
  Scale,
  Package,
  Truck,
  Clock,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ArrowRight,
  Plus,
  ExternalLink,
} from 'lucide-react';
import directOrderApi from '@/services/directOrderApi';
import marketplaceApi from '@/services/marketplaceApi';
import { buyerApi } from '@/services/buyerApi';
import { useToast } from '@/components/Toast';
import AddressModal from '@/components/buyer/AddressModal';

const LOT_SIZE_KG = 10;
const MIN_LOTS = 1;
const MIN_ORDER_KG = LOT_SIZE_KG * MIN_LOTS;

function generateIdempotencyKey(prefix = 'v2req') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getTierPrices(listing) {
  if (!listing) return { GRADE_A: null, GRADE_B: null, GRADE_C: null };
  const gradeA = listing.gradeAPrice != null ? Number(listing.gradeAPrice) : (listing.askingPricePerKg != null ? Number(listing.askingPricePerKg) : null);
  const gradeB = listing.gradeBPrice != null ? Number(listing.gradeBPrice) : null;
  const gradeC = listing.gradeCPrice != null ? Number(listing.gradeCPrice) : null;
  return { GRADE_A: gradeA, GRADE_B: gradeB, GRADE_C: gradeC };
}

/**
 * RequestOrderModal — Version 2 Phase 3 Buyer Order Request Entry Form
 *
 * Collects quantity, preferred grade, delivery address, scheduling preference,
 * packaging, loading expectations, and instructions, and initiates a 15-minute
 * server-authoritative soft inventory reservation without collecting payment.
 */
export default function RequestOrderModal({
  isOpen,
  onClose,
  product,
  initialQuantity = '',
  initialGrade = '',
  onSuccess,
}) {
  const navigate = useNavigate();
  const toast = useToast();

  const [listing, setListing] = useState(product || null);
  const [loadingListing, setLoadingListing] = useState(false);
  const [addresses, setAddresses] = useState([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);

  const [quantity, setQuantity] = useState('');
  const [preferredGrade, setPreferredGrade] = useState('GRADE_A');
  const [deliveryAddressId, setDeliveryAddressId] = useState('');
  const [schedulingPreference, setSchedulingPreference] = useState('Dispatch within 48 hours of agreement confirmation');
  const [packagingRequirements, setPackagingRequirements] = useState('Ventilated agricultural crates / 50 kg jute sacks');
  const [loadingExpectations, setLoadingExpectations] = useState('Farm-gate loading by supplier crew');
  const [additionalInstructions, setAdditionalInstructions] = useState('');

  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey());
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [createdOrder, setCreatedOrder] = useState(null);
  const [isAddAddressOpen, setIsAddAddressOpen] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressModalError, setAddressModalError] = useState('');
  const skipNextSubmitRef = useRef(false);

  const loadSavedAddresses = useCallback(async (selectAddressId = '') => {
    setLoadingAddresses(true);
    try {
      const addrList = await buyerApi.getAddresses();
      const list = Array.isArray(addrList) ? addrList : [];
      setAddresses(list);
      let storedAddrId = '';
      try {
        const saved = JSON.parse(localStorage.getItem('sasyavahini_buyer_delivery_location') || 'null');
        storedAddrId = saved?.addressId || '';
      } catch {
        storedAddrId = '';
      }
      const preferred =
        (selectAddressId && list.find((a) => a.id === selectAddressId)) ||
        list.find((a) => a.id === storedAddrId) ||
        list.find((a) => a.isDefault) ||
        list[0];
      if (preferred?.id) {
        setDeliveryAddressId(preferred.id);
      } else {
        setDeliveryAddressId('');
      }
      return list;
    } catch {
      return [];
    } finally {
      setLoadingAddresses(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen || !product?.id) return;
    let active = true;

    setFormError('');
    setCreatedOrder(null);
    setIdempotencyKey(generateIdempotencyKey());

    const avail = Number(product.availableQtyKg || product.totalQuantityKg || 50);
    const defaultQty =
      initialQuantity && Number(initialQuantity) > 0
        ? String(initialQuantity)
        : String(
            avail >= MIN_ORDER_KG
              ? Math.min(100, Math.max(MIN_ORDER_KG, Math.floor(avail / LOT_SIZE_KG) * LOT_SIZE_KG))
              : avail,
          );
    setQuantity(defaultQty);
    setPreferredGrade(initialGrade || product.assumedGrade || product.qualityGrade || 'GRADE_A');
    setListing(product);

    // Load fresh authoritative listing details
    setLoadingListing(true);
    marketplaceApi
      .getProductById(product.id)
      .then((res) => {
        if (!active) return;
        const fresh = res?.product || res;
        if (fresh?.id) {
          setListing(fresh);
          const freshGrades = getTierPrices(fresh);
          const candidateGrade = initialGrade || fresh.assumedGrade || fresh.qualityGrade || 'GRADE_A';
          if (freshGrades[candidateGrade] != null) {
            setPreferredGrade(candidateGrade);
          } else if (freshGrades.GRADE_A != null) {
            setPreferredGrade('GRADE_A');
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingListing(false);
      });

    // Load buyer saved addresses
    loadSavedAddresses();

    return () => {
      active = false;
    };
  }, [isOpen, product, initialQuantity, initialGrade, loadSavedAddresses]);

  const handleInstantAddressCreate = async (addressPayload) => {
    setSavingAddress(true);
    setAddressModalError('');
    try {
      const created = await buyerApi.createAddress(addressPayload);
      await loadSavedAddresses(created?.id || '');
      setIsAddAddressOpen(false);
      toast?.success?.('Address saved to Saved Addresses and selected.');
    } catch (err) {
      const msg = err?.response?.data?.error?.message || err?.message || 'Failed to save address.';
      setAddressModalError(msg);
      toast?.error?.(msg);
    } finally {
      setSavingAddress(false);
    }
  };

  const tierPrices = useMemo(() => getTierPrices(listing), [listing]);
  const availableQty = useMemo(() => {
    if (!listing) return 0;
    if (listing.availableQtyKg != null) return Number(listing.availableQtyKg);
    return Math.max(0, Number(listing.totalQuantityKg || 0) - Number(listing.reservedQty || 0) - Number(listing.soldQty || 0));
  }, [listing]);

  const unit = listing?.unit || 'kg';
  const supplierName =
    listing?.fpo?.fpoName ||
    listing?.fpo?.name ||
    listing?.farmer?.user?.name ||
    listing?.farmer?.name ||
    'Agricultural Producer';
  const supplierLocation = [listing?.village, listing?.district, listing?.state].filter(Boolean).join(', ');
  const selectedUnitPrice = tierPrices[preferredGrade];

  const qtyNum = Number(quantity);
  const minQtyAllowed = availableQty >= MIN_ORDER_KG ? MIN_ORDER_KG : 1;
  const isQtyBelowMin = quantity === '' || !Number.isFinite(qtyNum) || qtyNum < minQtyAllowed;
  const maxLots = Math.floor(availableQty / LOT_SIZE_KG);
  const currentLots = Number.isFinite(qtyNum) && qtyNum > 0 ? qtyNum / LOT_SIZE_KG : 0;
  const isWholeLot = Number.isFinite(qtyNum) && qtyNum >= MIN_ORDER_KG && qtyNum % LOT_SIZE_KG === 0;
  const estimatedProduceAmount =
    Number.isFinite(qtyNum) && qtyNum > 0 && selectedUnitPrice != null
      ? Math.round((qtyNum * selectedUnitPrice + Number.EPSILON) * 100) / 100
      : null;

  const adjustLots = (deltaLots) => {
    const baseLots = Number.isFinite(qtyNum) && qtyNum > 0 ? Math.round(qtyNum / LOT_SIZE_KG) : MIN_LOTS;
    const nextLots = Math.max(MIN_LOTS, Math.min(Math.max(MIN_LOTS, maxLots), baseLots + deltaLots));
    setQuantity(String(nextLots * LOT_SIZE_KG));
    setFormError('');
  };

  if (!isOpen || !product) return null;

  const validateForm = () => {
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      return 'Please enter a requested quantity greater than 0.';
    }
    if (qtyNum > availableQty) {
      return `Requested quantity (${qtyNum} ${unit}) exceeds available stock (${availableQty} ${unit}).`;
    }
    if (availableQty >= MIN_ORDER_KG && qtyNum < MIN_ORDER_KG) {
      return `Minimum order quantity is ${MIN_LOTS} lot (${MIN_ORDER_KG} ${unit}).`;
    }
    if (availableQty >= MIN_ORDER_KG && qtyNum % LOT_SIZE_KG !== 0) {
      return `Please enter quantity in multiples of ${LOT_SIZE_KG} ${unit}.`;
    }
    if (selectedUnitPrice == null || selectedUnitPrice <= 0) {
      return `Selected grade (${preferredGrade.replace('GRADE_', 'Grade ')}) does not have an active price on this listing.`;
    }
    if (!schedulingPreference.trim()) {
      return 'Please specify your expected pickup or delivery schedule preference.';
    }
    if (!packagingRequirements.trim()) {
      return 'Please specify packaging requirements.';
    }
    if (!loadingExpectations.trim()) {
      return 'Please specify loading/unloading expectations.';
    }
    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (skipNextSubmitRef.current) {
      skipNextSubmitRef.current = false;
      return;
    }
    if (submitting) return;

    const err = validateForm();
    if (err) {
      setFormError(err);
      return;
    }

    setFormError('');
    setSubmitting(true);
    try {
      const response = await directOrderApi.createOrderRequest({
        listingId: listing.id,
        quantity: qtyNum,
        unit,
        preferredGrade,
        deliveryAddressId: deliveryAddressId || null,
        schedulingPreference: schedulingPreference.trim(),
        packagingRequirements: packagingRequirements.trim(),
        loadingExpectations: loadingExpectations.trim(),
        additionalInstructions: additionalInstructions.trim() || null,
        idempotencyKey,
      });

      const order = response?.order || response;
      setCreatedOrder(order);
      toast?.success?.(`Order Request ${order.requestNumber} sent to farmer. 15-minute soft lock active.`);
      if (typeof onSuccess === 'function') {
        onSuccess(order);
      }
    } catch (apiErr) {
      const msg =
        apiErr?.response?.data?.error?.message ||
        apiErr?.message ||
        'Could not submit order request. Please try again.';
      setFormError(msg);
      toast?.error?.(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Request Agricultural Order"
      style={{ zIndex: 1300 }}
      className="fixed inset-0 bg-slate-900/65 backdrop-blur-sm overflow-y-auto p-3 md:p-6 flex items-start justify-center"
    >
      <div className="bg-[#FAFBF9] border border-[#DDE5DC] rounded-2xl shadow-2xl w-full max-w-3xl p-5 md:p-6 my-4">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#DDE5DC]">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#245C43] border border-emerald-200 mb-1.5">
              <ShieldCheck size={12} /> Version 2 · Phase 3 Direct Order Request
            </span>
            <h2 className="text-xl font-black text-[#202820]">
              Request Produce Order from Producer
            </h2>
            <p className="text-xs text-[#68736B] mt-0.5">
              Submitting sends your requirement to the farmer and holds a 15-minute soft inventory reservation. No payment is collected here.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order request dialog"
            className="p-1.5 rounded-lg border border-[#DDE5DC] bg-white hover:bg-slate-50 text-[#68736B]"
          >
            <X size={18} />
          </button>
        </div>

        {/* Success Screen after Request Created */}
        {createdOrder ? (
          <div className="py-6 space-y-5">
            <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-3">
              <div className="flex items-center gap-2.5 text-emerald-900">
                <CheckCircle2 size={24} className="text-emerald-700 flex-shrink-0" />
                <div>
                  <h3 className="text-base font-black">
                    Order Request Submitted ({createdOrder.requestNumber})
                  </h3>
                  <p className="text-xs text-emerald-800">
                    Status: <strong>Pending Farmer Response</strong> · 15-minute soft lock reserved {createdOrder.requestedQty} {createdOrder.unit}.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
                <div className="bg-white p-2.5 rounded-xl border border-emerald-200">
                  <span className="text-[10px] text-[#68736B] block">Commodity</span>
                  <strong className="text-[#202820]">{createdOrder.cropName}</strong>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-emerald-200">
                  <span className="text-[10px] text-[#68736B] block">Requested Qty</span>
                  <strong className="text-[#202820]">{createdOrder.requestedQty} {createdOrder.unit}</strong>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-emerald-200">
                  <span className="text-[10px] text-[#68736B] block">Proposed Rate</span>
                  <strong className="text-[#202820]">₹{createdOrder.proposedUnitPrice}/{createdOrder.unit}</strong>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-emerald-200">
                  <span className="text-[10px] text-[#68736B] block">Reservation Window</span>
                  <strong className="text-emerald-700 flex items-center gap-1">
                    <Clock size={12} /> 15 mins active
                  </strong>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-[#DDE5DC] bg-white text-xs font-bold text-[#202820] hover:bg-slate-50"
              >
                Continue Browsing
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate(`/buyer/order-requests/${createdOrder.id}`);
                }}
                className="px-4 py-2 rounded-xl bg-[#245C43] hover:bg-[#173F30] text-white text-xs font-bold flex items-center gap-1.5"
              >
                <span>Track Request & Status</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        ) : (
          <form noValidate onSubmit={handleSubmit} className="space-y-5 mt-4">
            {/* A. Read-Only Listing Information */}
            <section aria-label="Listing Information" className="bg-white border border-[#DDE5DC] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#245C43] flex items-center gap-1.5">
                  <Scale size={14} /> A. Listing Information (Read-Only)
                </h3>
                {loadingListing && (
                  <span className="text-[11px] text-[#68736B] flex items-center gap-1">
                    <Loader2 size={12} className="animate-spin" /> Syncing live stock...
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-[10px] text-[#68736B] block">Commodity / Crop</span>
                  <strong className="text-[#202820]">{listing.cropName}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-[#68736B] block">Farmer / FPO</span>
                  <strong className="text-[#202820]">{supplierName}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-[#68736B] block">Listing ID</span>
                  <span className="font-mono text-[11px] text-[#202820] break-all">{listing.id}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#68736B] block">Supplier Location</span>
                  <span className="text-[#202820] flex items-center gap-1">
                    <MapPin size={11} className="text-[#245C43] flex-shrink-0" />
                    {supplierLocation || 'Mapped Farm Origin'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#68736B] block">Assumed Grade</span>
                  <strong className="text-[#245C43]">
                    {(listing.assumedGrade || listing.qualityGrade || 'GRADE_A').replace('GRADE_', 'Grade ')}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] text-[#68736B] block">Available Stock</span>
                  <strong className="text-[#202820]">
                    {availableQty.toLocaleString('en-IN')} {unit}
                  </strong>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#DDE5DC] text-center text-xs">
                <div className="p-2 rounded-lg bg-[#F8FAF8] border border-[#DDE5DC]">
                  <span className="text-[10px] text-[#68736B] block">Grade A</span>
                  <strong className="text-[#202820]">{tierPrices.GRADE_A != null ? `₹${tierPrices.GRADE_A}/${unit}` : 'Unavailable'}</strong>
                </div>
                <div className="p-2 rounded-lg bg-[#F8FAF8] border border-[#DDE5DC]">
                  <span className="text-[10px] text-[#68736B] block">Grade B</span>
                  <strong className="text-[#202820]">{tierPrices.GRADE_B != null ? `₹${tierPrices.GRADE_B}/${unit}` : 'Unavailable'}</strong>
                </div>
                <div className="p-2 rounded-lg bg-[#F8FAF8] border border-[#DDE5DC]">
                  <span className="text-[10px] text-[#68736B] block">Grade C</span>
                  <strong className="text-[#202820]">{tierPrices.GRADE_C != null ? `₹${tierPrices.GRADE_C}/${unit}` : 'Unavailable'}</strong>
                </div>
              </div>
            </section>

            {/* B. Buyer Order Details */}
            <section aria-label="Buyer Order Details" className="bg-white border border-[#DDE5DC] rounded-xl p-4 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#245C43] flex items-center gap-1.5">
                <Package size={14} /> B. Buyer Order Details
              </h3>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="v2-req-qty" className="block text-xs font-bold text-[#202820]">
                      Required Quantity ({unit}) *
                    </label>
                    <span className="text-[10px] font-bold text-[#245C43] bg-[#E8F0E8] px-2 py-0.5 rounded-full border border-[#DDE5DC]">
                      Min: 1 lot ({MIN_ORDER_KG} {unit})
                    </span>
                  </div>
                  <div className="flex items-stretch gap-1.5">
                    <button
                      type="button"
                      onClick={() => adjustLots(-1)}
                      disabled={!Number.isFinite(qtyNum) || qtyNum <= minQtyAllowed}
                      className="px-2.5 py-2 rounded-lg border border-[#DDE5DC] bg-[#F8FAF8] hover:bg-[#E8F0E8] disabled:opacity-40 text-xs font-bold text-[#245C43] flex-shrink-0 cursor-pointer"
                      aria-label="Decrease by 1 lot (10 kg)"
                      title="Decrease by 1 lot (10 kg)"
                    >
                      − 1 lot
                    </button>
                    <input
                      id="v2-req-qty"
                      type="number"
                      min={minQtyAllowed}
                      max={availableQty || undefined}
                      step={LOT_SIZE_KG}
                      value={quantity}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        if (nextVal !== '' && Number(nextVal) < 0) return;
                        setQuantity(nextVal);
                      }}
                      onBlur={() => {
                        if (quantity === '' || !Number.isFinite(qtyNum) || qtyNum < minQtyAllowed) {
                          setQuantity(String(minQtyAllowed));
                        }
                      }}
                      className={`w-full min-w-0 px-3 py-2 text-sm font-semibold border rounded-lg focus:outline-none ${
                        isQtyBelowMin
                          ? 'border-red-400 focus:border-red-600'
                          : 'border-[#DDE5DC] focus:border-[#245C43]'
                      }`}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => adjustLots(1)}
                      disabled={availableQty < MIN_ORDER_KG || (Number.isFinite(qtyNum) && qtyNum + LOT_SIZE_KG > availableQty)}
                      className="px-2.5 py-2 rounded-lg border border-[#DDE5DC] bg-[#F8FAF8] hover:bg-[#E8F0E8] disabled:opacity-40 text-xs font-bold text-[#245C43] flex-shrink-0 cursor-pointer"
                      aria-label="Increase by 1 lot (10 kg)"
                      title="Increase by 1 lot (10 kg)"
                    >
                      + 1 lot
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-[#68736B] mt-1">
                    <span className={isQtyBelowMin ? 'text-red-700 font-semibold' : ''}>
                      {isQtyBelowMin
                        ? `Minimum order quantity is ${MIN_LOTS} lot (${minQtyAllowed} ${unit}).`
                        : isWholeLot
                          ? `${currentLots} ${currentLots === 1 ? 'lot' : 'lots'} (${qtyNum} ${unit})`
                          : `Min: 1 lot (${MIN_ORDER_KG} ${unit})`}
                    </span>
                    <span>
                      Max available: {availableQty} {unit} ({maxLots} lots)
                    </span>
                  </div>
                </div>

                <div>
                  <label htmlFor="v2-req-grade" className="block text-xs font-bold text-[#202820] mb-1">
                    Preferred Quality Grade *
                  </label>
                  <select
                    id="v2-req-grade"
                    value={preferredGrade}
                    onChange={(e) => setPreferredGrade(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#DDE5DC] rounded-lg bg-white focus:outline-none focus:border-[#245C43]"
                  >
                    <option value="GRADE_A" disabled={tierPrices.GRADE_A == null}>
                      Grade A {tierPrices.GRADE_A != null ? `(₹${tierPrices.GRADE_A}/${unit})` : '(Unavailable)'}
                    </option>
                    <option value="GRADE_B" disabled={tierPrices.GRADE_B == null}>
                      Grade B {tierPrices.GRADE_B != null ? `(₹${tierPrices.GRADE_B}/${unit})` : '(Unavailable)'}
                    </option>
                    <option value="GRADE_C" disabled={tierPrices.GRADE_C == null}>
                      Grade C {tierPrices.GRADE_C != null ? `(₹${tierPrices.GRADE_C}/${unit})` : '(Unavailable)'}
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="v2-req-address" className="block text-xs font-bold text-[#202820]">
                    Preferred Delivery Address
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      onClose?.();
                      navigate('/buyer/addresses');
                    }}
                    className="text-[11px] font-semibold text-[#245C43] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Saved Addresses ({addresses.length})</span>
                    <ExternalLink size={11} />
                  </button>
                </div>

                <div className="flex items-stretch gap-2">
                  <select
                    id="v2-req-address"
                    value={deliveryAddressId}
                    onChange={(e) => setDeliveryAddressId(e.target.value)}
                    disabled={loadingAddresses}
                    className="flex-1 min-w-0 px-3 py-2 text-xs border border-[#DDE5DC] rounded-lg bg-white focus:outline-none focus:border-[#245C43]"
                  >
                    {loadingAddresses ? (
                      <option value="">Loading saved addresses...</option>
                    ) : addresses.length === 0 ? (
                      <option value="">No saved addresses — click Add Address</option>
                    ) : (
                      addresses.map((addr) => (
                        <option key={addr.id} value={addr.id}>
                          [{addr.addressType || 'DELIVERY'}] {addr.recipientName} — {addr.addressLine1}
                          {addr.locality ? `, ${addr.locality}` : ''}, {addr.city}, {addr.state} ({addr.postalCode})
                          {addr.isDefault ? ' ★ Default' : ''}
                        </option>
                      ))
                    )}
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      setAddressModalError('');
                      setIsAddAddressOpen(true);
                    }}
                    className="px-3 py-2 rounded-lg bg-[#E8F0E8] hover:bg-[#d7e6d7] border border-[#245C43]/30 text-[#245C43] text-xs font-bold inline-flex items-center gap-1.5 flex-shrink-0 transition-colors cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>Add Address</span>
                  </button>
                </div>

                <p className="text-[10px] text-[#68736B] mt-1">
                  All addresses from your Saved Addresses book appear here. Add a new address anytime without leaving this order request.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="v2-req-schedule" className="block text-xs font-bold text-[#202820] mb-1">
                    Pickup / Delivery Scheduling Preference *
                  </label>
                  <input
                    id="v2-req-schedule"
                    type="text"
                    value={schedulingPreference}
                    onChange={(e) => setSchedulingPreference(e.target.value)}
                    placeholder="e.g. Morning pickup 7 AM–11 AM within 48 hours"
                    className="w-full px-3 py-2 text-xs border border-[#DDE5DC] rounded-lg focus:outline-none focus:border-[#245C43]"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="v2-req-packaging" className="block text-xs font-bold text-[#202820] mb-1">
                    Packaging Requirements *
                  </label>
                  <input
                    id="v2-req-packaging"
                    type="text"
                    value={packagingRequirements}
                    onChange={(e) => setPackagingRequirements(e.target.value)}
                    placeholder="e.g. 25 kg ventilated plastic crates"
                    className="w-full px-3 py-2 text-xs border border-[#DDE5DC] rounded-lg focus:outline-none focus:border-[#245C43]"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="v2-req-loading" className="block text-xs font-bold text-[#202820] mb-1">
                  Loading / Unloading Expectations *
                </label>
                <input
                  id="v2-req-loading"
                  type="text"
                  value={loadingExpectations}
                  onChange={(e) => setLoadingExpectations(e.target.value)}
                  placeholder="e.g. Farm-gate loading included; dock ramp available at buyer hub"
                  className="w-full px-3 py-2 text-xs border border-[#DDE5DC] rounded-lg focus:outline-none focus:border-[#245C43]"
                  required
                />
              </div>

              <div>
                <label htmlFor="v2-req-notes" className="block text-xs font-bold text-[#202820] mb-1">
                  Additional Instructions for the Farmer
                </label>
                <textarea
                  id="v2-req-notes"
                  rows={2}
                  value={additionalInstructions}
                  onChange={(e) => setAdditionalInstructions(e.target.value)}
                  placeholder="Optional sorting, moisture, or weighbridge instructions..."
                  className="w-full px-3 py-2 text-xs border border-[#DDE5DC] rounded-lg focus:outline-none focus:border-[#245C43]"
                />
              </div>
            </section>

            {/* C. Estimated Order Amount (Proposed — No Payment Collected) */}
            <section
              aria-label="Estimated Produce Amount"
              className="p-4 bg-[#F8FAF8] border border-[#DDE5DC] rounded-xl flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#245C43] block">
                  C. Estimated Produce Amount (Proposed · Pre-Assay)
                </span>
                <p className="text-[11px] text-[#68736B] mt-0.5">
                  Final grade & unit price lock only after Discussion Room mutual confirmation. No payment collected now.
                </p>
              </div>
              <div className="text-right">
                <span className="text-xl font-black text-[#245C43]">
                  {estimatedProduceAmount != null
                    ? `₹${estimatedProduceAmount.toLocaleString('en-IN')}`
                    : '—'}
                </span>
                {selectedUnitPrice != null && qtyNum > 0 && (
                  <span className="block text-[10px] text-[#68736B]">
                    {qtyNum} {unit}
                    {isWholeLot ? ` (${currentLots} ${currentLots === 1 ? 'lot' : 'lots'})` : ''} × ₹{selectedUnitPrice}/{unit}
                  </span>
                )}
              </div>
            </section>

            {formError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center gap-2"
              >
                <AlertCircle size={15} className="flex-shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#DDE5DC]">
              <span className="text-[11px] text-[#68736B] flex items-center gap-1.5">
                <Truck size={13} className="text-[#245C43]" />
                Applies a 15-minute server-authoritative inventory lock
              </span>
              <div
                className="flex items-center gap-2"
                onMouseDownCapture={() => {
                  skipNextSubmitRef.current = isQtyBelowMin;
                }}
              >
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-[#DDE5DC] bg-white text-xs font-bold text-[#68736B] hover:text-[#202820]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || isQtyBelowMin}
                  className="px-5 py-2.5 rounded-xl bg-[#245C43] hover:bg-[#173F30] disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center gap-2 shadow-sm"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Submitting Request...</span>
                    </>
                  ) : (
                    <>
                      <Send size={14} />
                      <span>Submit Order Request</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );

  const fullContent = (
    <>
      {modalNode}
      <AddressModal
        isOpen={isAddAddressOpen}
        onClose={() => setIsAddAddressOpen(false)}
        onSubmit={handleInstantAddressCreate}
        isSubmitting={savingAddress}
        submitError={addressModalError}
        zIndex={1400}
      />
    </>
  );

  if (typeof document !== 'undefined' && document.body) {
    return (
      <>
        {createPortal(modalNode, document.body)}
        <AddressModal
          isOpen={isAddAddressOpen}
          onClose={() => setIsAddAddressOpen(false)}
          onSubmit={handleInstantAddressCreate}
          isSubmitting={savingAddress}
          submitError={addressModalError}
          zIndex={1400}
        />
      </>
    );
  }
  return fullContent;
}
