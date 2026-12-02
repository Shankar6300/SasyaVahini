import React, { useState, useEffect } from 'react';
import { useParams, useLocation, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import marketplaceApi from '@/services/marketplaceApi';
import ProductCard from '@/components/buyer/marketplace/ProductCard';
import ProductCompareButton from '@/components/buyer/comparison/ProductCompareButton';
import AddToCartButton from '@/components/buyer/cart/AddToCartButton';
import RequestOrderModal from '@/components/buyer/orders/RequestOrderModal';
import {
  ChevronLeft, MapPin, Sparkles, Building2, User, CheckCircle,
  Clock, ShieldCheck, Leaf, ArrowRight, Package, Info, AlertTriangle,
  ExternalLink, Scale, Navigation, Layers
} from 'lucide-react';
import '@/styles/marketplace.css';

export default function ProductDetailPage({ productId: propProductId }) {
  const params = useParams();
  const location = useLocation();
  const productId =
    propProductId ||
    params.productId ||
    (location.pathname.includes('/products/')
      ? location.pathname.split('/products/')[1]?.split('?')[0]?.split('/')[0]
      : null);
  const navigate = useNavigate();
  const { user } = useAuth();

  const [product, setProduct] = useState(null);
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [imageError, setImageError] = useState(false);
  const [activeDeliveryLocation, setActiveDeliveryLocation] = useState(null);
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);

  // Retrieve stored active delivery location
  useEffect(() => {
    try {
      const raw = localStorage.getItem('sasyavahini_buyer_delivery_location');
      if (raw) {
        setActiveDeliveryLocation(JSON.parse(raw));
      }
    } catch (e) {}
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      try {
        setIsLoading(true);
        setError(null);

        const queryParams = {};
        if (activeDeliveryLocation?.lat != null && activeDeliveryLocation?.lng != null) {
          queryParams.buyerLat = activeDeliveryLocation.lat;
          queryParams.buyerLng = activeDeliveryLocation.lng;
        } else if (activeDeliveryLocation?.district) {
          queryParams.userDistrict = activeDeliveryLocation.district;
        }

        const data = await marketplaceApi.getProductById(productId, queryParams);
        if (isMounted) {
          if (data) {
            setProduct(data);
            setRelatedProducts(data.relatedProduce || []);
          } else {
            setError('Produce listing not found.');
          }
        }
      } catch (err) {
        if (isMounted) {
          setError('Failed to load produce lot details.');
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    if (productId) {
      loadData();
      window.scrollTo(0, 0);
    } else {
      setIsLoading(false);
      setError('Produce lot ID not found in URL.');
    }

    return () => { isMounted = false; };
  }, [productId, activeDeliveryLocation]);

  if (isLoading) {
    return (
      <div className="marketplace-container" style={{ padding: '40px 0' }}>
        <div className="marketplace-skeleton-card" style={{ height: 480 }}>
          <div className="marketplace-skeleton-img" style={{ height: '100%' }} />
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="marketplace-container" style={{ padding: '60px 0' }}>
        <div className="marketplace-empty-state">
          <AlertTriangle size={36} className="text-amber-600 mb-3" />
          <h2 className="text-lg font-bold text-[#202820] mb-2">{error || 'Commodity lot not found'}</h2>
          <p className="text-xs text-[#68736B] mb-5">The requested agricultural commodity lot may have been reserved or withdrawn by the producer.</p>
          <Link to="/buyer/marketplace" className="buyer-btn buyer-btn-primary">
            Back to Marketplace
          </Link>
        </div>
      </div>
    );
  }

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
    minPricePerKg,
    mandiBenchmark = 0,
    savingsPercent = 0,
    totalQuantityKg = 0,
    reservedQty = 0,
    soldQty = 0,
    availableQtyKg = totalQuantityKg,
    minOrderQtyKg = 50,
    shelfLifeDays = 7,
    village,
    district,
    state,
    harvestDate,
    daysSinceHarvest,
    distanceKm,
    distanceType,
    isVerified = false,
    verificationStatus = 'PENDING',
    farmer,
    fpo,
    description,
    imageUrl,
  } = product;

  const supplier = fpo || farmer || {};
  const isFpo = !!fpo?.name;
  const supplierName = supplier.name || 'Agricultural Producer Collective';
  const supplierId = supplier.id || id;
  const buyerType = user?.buyerProfile?.buyerType || 'INDIVIDUAL';

  const assumedGradeLabel = assumedGrade.replace('GRADE_', 'Grade ').replace('_', ' ');

  const effectiveGradeAPrice = gradeAPrice != null ? gradeAPrice : askingPricePerKg;
  const effectiveGradeBPrice = gradeBPrice != null ? gradeBPrice : (minPricePerKg != null ? minPricePerKg : Math.round(askingPricePerKg * 0.9 * 10) / 10);
  const effectiveGradeCPrice = gradeCPrice != null ? gradeCPrice : Math.round(askingPricePerKg * 0.8 * 10) / 10;

  const fallbackSvg = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400"><rect fill="%23E8F0E8" width="600" height="400"/><text fill="%23245C43" font-family="sans-serif" font-size="28" font-weight="bold" x="50%" y="45%" text-anchor="middle">🌱 ${encodeURIComponent(cropName)}</text><text fill="%2368736B" font-family="sans-serif" font-size="16" x="50%" y="58%" text-anchor="middle">SasyaVahini Verified Agricultural Lot</text></svg>`;

  return (
    <div className="marketplace-container">
      {/* ── Breadcrumb Navigation ─────────────────────────────────────────── */}
      <nav className="flex items-center gap-2 text-xs text-[#68736B] mb-6 font-medium" aria-label="Breadcrumb">
        <Link to="/buyer/marketplace" className="hover:text-[#245C43] flex items-center gap-1">
          <ChevronLeft size={14} />
          <span>Marketplace</span>
        </Link>
        <span>/</span>
        <span className="text-[#68736B]">{category}</span>
        <span>/</span>
        <span className="text-[#202820] font-bold">{cropName}</span>
      </nav>

      {/* ── Main Commodity Sourcing Layout ─────────────────────────────────── */}
      <div className="product-detail-layout">
        {/* Left Column: Image & Provenance */}
        <div>
          <div className="product-gallery-main relative rounded-2xl overflow-hidden border border-[#DDE5DC]">
            <img
              src={!imageError && imageUrl ? imageUrl : fallbackSvg}
              alt={cropName}
              onError={() => setImageError(true)}
              className="w-full h-80 object-cover"
            />
            <div className="absolute top-4 left-4 flex gap-2">
              <span className={`marketplace-grade-badge ${isOrganic ? 'organic' : 'grade-a'}`}>
                {isOrganic ? '🌱 Organic Certified' : `Assumed ${assumedGradeLabel}`}
              </span>
              {daysSinceHarvest != null && (
                <span className="marketplace-freshness-badge">
                  <Clock size={12} />
                  <span>{daysSinceHarvest === 0 ? 'Harvested Today' : `${daysSinceHarvest} Days Fresh`}</span>
                </span>
              )}
            </div>
          </div>

          {/* Provenance & Assurance Badges */}
          <div className="grid grid-cols-2 gap-3 mt-4">
            <div className="p-3 bg-[#F8F8F3] border border-[#DDE5DC] rounded-xl flex items-center gap-2.5">
              <ShieldCheck size={18} className="text-emerald-700 flex-shrink-0" />
              <div>
                <p className="text-[11px] font-bold text-[#202820]">
                  {isVerified ? 'Admin-Verified Producer' : 'Verification In Review'}
                </p>
                <p className="text-[10px] text-[#68736B]">
                  {isVerified ? 'Aadhaar / Registration KYC Validated' : 'Preliminary farm registration'}
                </p>
              </div>
            </div>
            <div className="p-3 bg-[#F8F8F3] border border-[#DDE5DC] rounded-xl flex items-center gap-2.5">
              <Leaf size={18} className="text-[#245C43] flex-shrink-0" />
              <div>
                <p className="text-[11px] font-bold text-[#202820]">Pre-Dispatch Assay Ready</p>
                <p className="text-[10px] text-[#68736B]">Quality checked before dispatch</p>
              </div>
            </div>
          </div>

          {/* Delivery Location & Distance Card */}
          <div className="mt-4 p-3.5 bg-[#E8F0E8]/50 border border-[#DDE5DC] rounded-xl flex items-start gap-3">
            <Navigation size={18} className="text-[#245C43] flex-shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#202820]">
                Proximity to Delivery Reference
              </p>
              <p className="text-[11px] text-[#68736B] mt-0.5">
                {activeDeliveryLocation
                  ? `Delivery reference: ${activeDeliveryLocation.name || activeDeliveryLocation.line || activeDeliveryLocation.district}`
                  : 'No delivery address selected. Set an address in the marketplace header for proximity calculations.'}
              </p>
              {distanceKm != null && (
                <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#DDE5DC] rounded-lg text-xs font-bold text-[#245C43]">
                  <MapPin size={12} />
                  <span>
                    {distanceKm <= 10 ? 'Local Farm Gate (≤10 km)' : `Approx. ${distanceKm} km (approx. geographic distance)`}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Pricing, Specs & Supplier */}
        <div className="flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#68736B] uppercase tracking-wider">{category}</span>
            <span className="text-xs text-[#68736B] flex items-center gap-1">
              <MapPin size={13} className="text-[#245C43]" />
              <span>{village ? `${village}, ` : ''}{district}, {state}</span>
            </span>
          </div>

          <h1 className="text-2xl font-black text-[#202820] mb-2">{cropName}</h1>

          <p className="text-xs text-[#68736B] leading-relaxed mb-4">
            {description || 'Direct harvest from agricultural collective. Graded, sorted and ready for institutional agricultural sourcing.'}
          </p>

          {/* ── Version 2: 3-Tier Grade-Based Commodity Pricing ───────────────── */}
          <div className="p-4 bg-[#F8F8F3] border border-[#DDE5DC] rounded-2xl mb-5">
            <div className="flex items-center justify-between mb-2 pb-2 border-b border-[#DDE5DC]">
              <div>
                <span className="text-xs font-bold text-[#202820] flex items-center gap-1.5">
                  <Scale size={14} className="text-[#245C43]" />
                  <span>3-Tier Grade-Based Commodity Pricing</span>
                </span>
                <span className="text-[10px] text-[#68736B] block">
                  Final price locks automatically upon farm-gate quality assay sign-off
                </span>
              </div>
              <span className="text-[10px] font-bold text-[#245C43] bg-white border border-[#DDE5DC] px-2 py-0.5 rounded-full">
                Assumed: {assumedGradeLabel}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center mt-3">
              {/* Grade A */}
              <div className={`p-3 rounded-xl border transition-all ${assumedGrade === 'GRADE_A' ? 'bg-white border-[#245C43] shadow-xs ring-1 ring-[#245C43]' : 'bg-white/60 border-[#DDE5DC]'}`}>
                <span className="block text-[10px] font-bold text-[#68736B] uppercase">Grade A</span>
                <span className="block text-xl font-black text-[#245C43] mt-1">₹{effectiveGradeAPrice}</span>
                <span className="block text-[10px] text-[#68736B]">per {unit}</span>
                <span className="block text-[9px] text-[#68736B] mt-1">Premium / Export</span>
              </div>

              {/* Grade B */}
              <div className={`p-3 rounded-xl border transition-all ${assumedGrade === 'GRADE_B' ? 'bg-white border-[#245C43] shadow-xs ring-1 ring-[#245C43]' : 'bg-white/60 border-[#DDE5DC]'}`}>
                <span className="block text-[10px] font-bold text-[#68736B] uppercase">Grade B</span>
                <span className="block text-xl font-black text-[#202820] mt-1">₹{effectiveGradeBPrice}</span>
                <span className="block text-[10px] text-[#68736B]">per {unit}</span>
                <span className="block text-[9px] text-[#68736B] mt-1">Standard Market</span>
              </div>

              {/* Grade C */}
              <div className={`p-3 rounded-xl border transition-all ${assumedGrade === 'GRADE_C' ? 'bg-white border-[#245C43] shadow-xs ring-1 ring-[#245C43]' : 'bg-white/60 border-[#DDE5DC]'}`}>
                <span className="block text-[10px] font-bold text-[#68736B] uppercase">Grade C</span>
                <span className="block text-xl font-black text-[#202820] mt-1">₹{effectiveGradeCPrice}</span>
                <span className="block text-[10px] text-[#68736B]">per {unit}</span>
                <span className="block text-[9px] text-[#68736B] mt-1">Bulk Processing</span>
              </div>
            </div>

            {mandiBenchmark > 0 && (
              <div className="flex items-center justify-between mt-3 pt-2 border-t border-[#DDE5DC] text-[11px]">
                <span className="text-[#68736B]">APMC Mandi Modal Benchmark:</span>
                <span className="font-bold text-[#202820]">₹{mandiBenchmark}/{unit}</span>
              </div>
            )}
          </div>

          {/* Inventory Stock & Availability */}
          <div className="mb-5 p-3.5 bg-white border border-[#DDE5DC] rounded-xl">
            <div className="flex justify-between items-center text-xs mb-2">
              <span className="text-[#68736B] font-medium">Available Lot Inventory</span>
              <span className="font-bold text-[#202820]">
                {availableQtyKg.toLocaleString('en-IN')} {unit} available / {totalQuantityKg.toLocaleString('en-IN')} {unit} total
              </span>
            </div>
            <div className="marketplace-stock-bar-wrap mb-2">
              <div
                className="marketplace-stock-bar-fill"
                style={{ width: `${Math.min(100, Math.max(10, (availableQtyKg / (totalQuantityKg || 1)) * 100))}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-[#68736B]">
              <span>Reserved in transit: {reservedQty} {unit}</span>
              <span>Available free stock: {availableQtyKg} {unit}</span>
            </div>
          </div>

          {/* Supplier Card */}
          <div className="p-4 bg-white border border-[#DDE5DC] rounded-xl mb-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="marketplace-supplier-avatar" style={{ width: 40, height: 40, fontSize: 16 }}>
                {isFpo ? <Building2 size={18} /> : <User size={18} />}
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h4 className="text-sm font-bold text-[#202820]">{supplierName}</h4>
                  {isVerified && <CheckCircle size={14} className="text-emerald-600" />}
                </div>
                <p className="text-xs text-[#68736B]">
                  {isFpo ? 'Farmer Producer Organization' : 'Direct Farm Producer'} · {district}, {state}
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded border ${isVerified ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-slate-50 text-slate-700 border-slate-200'}`}>
                    {isVerified ? 'Admin KYC Verified' : 'Standard Producer'}
                  </span>
                </div>
              </div>
            </div>

            <Link
              to={`/buyer/marketplace/suppliers/${supplierId}`}
              className="text-xs font-bold text-[#245C43] hover:underline flex items-center gap-1"
            >
              <span>View Profile</span>
              <ExternalLink size={12} />
            </Link>
          </div>

          {/* Primary V2 Phase 3 Action: Request Order */}
          <div className="mb-3">
            <button
              type="button"
              onClick={() => setIsRequestModalOpen(true)}
              disabled={availableQtyKg <= 0}
              className="w-full py-3 px-4 rounded-xl bg-[#245C43] hover:bg-[#173F30] disabled:opacity-50 text-white text-sm font-black flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              <Package size={16} />
              <span>{availableQtyKg > 0 ? 'Request Order' : 'Out of Stock'}</span>
              {availableQtyKg > 0 && <ArrowRight size={15} />}
            </button>
          </div>

          {/* Compare Action (Phase 2 Pathway) */}
          <div className="mb-3">
            <ProductCompareButton product={product} />
          </div>

          {/* Add to Cart Action (Secondary Compatibility Fallback) */}
          <div className="mb-4 opacity-90">
            <AddToCartButton product={product} showQuantitySelector />
          </div>

          <RequestOrderModal
            isOpen={isRequestModalOpen}
            onClose={() => setIsRequestModalOpen(false)}
            product={product}
          />

          {/* Institutional Procurement Assurance */}
          <div className="mt-auto p-3 bg-emerald-50/60 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
            <ShieldCheck size={16} className="text-emerald-700 flex-shrink-0" />
            <span>
              <strong>Version 2 Trading Framework:</strong> Sourcing orders follow pre-dispatch farm-gate quality verification, locked 3-tier pricing, and dual-OTP escrow settlement.
            </span>
          </div>
        </div>
      </div>

      {/* ── Agricultural Lot Specifications Table ──────────────────────────── */}
      <section className="mb-10 bg-white border border-[#DDE5DC] rounded-2xl p-6">
        <h3 className="text-base font-bold text-[#202820] mb-4 flex items-center gap-2">
          <Leaf size={18} className="text-[#245C43]" />
          <span>Agricultural Lot Specifications</span>
        </h3>

        <div className="grid md:grid-cols-2 gap-x-8">
          <table className="product-specs-table">
            <tbody>
              <tr>
                <td className="product-specs-label">Commodity Crop</td>
                <td className="product-specs-value">{cropName}</td>
              </tr>
              <tr>
                <td className="product-specs-label">Category</td>
                <td className="product-specs-value">{category}</td>
              </tr>
              <tr>
                <td className="product-specs-label">Assumed Grade</td>
                <td className="product-specs-value">{assumedGradeLabel} (Initial Producer Assessment)</td>
              </tr>
              <tr>
                <td className="product-specs-label">Organic Cultivation</td>
                <td className="product-specs-value">{isOrganic ? 'Yes (Certified Organic)' : 'Conventional Cultivation'}</td>
              </tr>
              <tr>
                <td className="product-specs-label">Unit of Measurement</td>
                <td className="product-specs-value">{unit}</td>
              </tr>
            </tbody>
          </table>

          <table className="product-specs-table">
            <tbody>
              <tr>
                <td className="product-specs-label">Harvest Date</td>
                <td className="product-specs-value">
                  {harvestDate ? new Date(harvestDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Recent Harvest'}
                </td>
              </tr>
              <tr>
                <td className="product-specs-label">Farm Origin</td>
                <td className="product-specs-value">{village ? `${village}, ` : ''}{district}, {state}</td>
              </tr>
              <tr>
                <td className="product-specs-label">Available Batch Volume</td>
                <td className="product-specs-value">{availableQtyKg.toLocaleString('en-IN')} {unit}</td>
              </tr>
              <tr>
                <td className="product-specs-label">Producer Verification</td>
                <td className="product-specs-value">{isVerified ? 'Verified KYC Documents' : 'Registered Producer'}</td>
              </tr>
              <tr>
                <td className="product-specs-label">Quality Protocol</td>
                <td className="product-specs-value">Pre-Dispatch Moisture & Foreign Matter Physical Assay</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* ── Related Commodity Lots from Same Region / Category ─────────────── */}
      {relatedProducts.length > 0 && (
        <section className="mb-12">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-black text-[#202820]">Related Commodity Lots from Same Region</h3>
            <Link to={`/buyer/marketplace?category=${encodeURIComponent(category)}`} className="text-xs font-bold text-[#245C43] hover:underline flex items-center gap-1">
              <span>View All in {category}</span>
              <ArrowRight size={13} />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {relatedProducts.map((rel) => (
              <ProductCard key={rel.id} product={rel} buyerType={buyerType} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
