import React, { useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Scale,
  LayoutDashboard, Search, ShoppingCart, ShoppingBag, ClipboardList, Truck,
  Heart, MapPin, FileText, Bell, Settings,
  Package, TrendingUp, Clock, Leaf, ShieldCheck, CheckCircle,
  Building2, User, ArrowRight, Sparkles, Filter, RefreshCw,
  SlidersHorizontal, Phone, Check, ChevronRight, Layers, Navigation
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import RoleBadge from '@/components/RoleBadge';
import MarketIntelligenceWidget from '@/components/ml/MarketIntelligenceWidget';
import BuyerMarketplaceIntelligence from '@/components/buyer/BuyerMarketplaceIntelligence';
import marketplaceApi from '@/services/marketplaceApi';
import buyerApi, { getBuyerCart, saveBuyerCart, addLotToBuyerCart } from '@/services/buyerApi';
import BuyerProfilePage from './BuyerProfilePage';
import BuyerAddressesPage from './BuyerAddressesPage';
import BuyerSettingsPage from './BuyerSettingsPage';
import MarketplacePage from './marketplace/MarketplacePage';
import ProductDetailPage from './marketplace/ProductDetailPage';
import SupplierProfilePage from './marketplace/SupplierProfilePage';
import ComparisonPage from './comparison/ComparisonPage';
import ComparisonSelectionBar from '@/components/buyer/comparison/ComparisonSelectionBar';
import { useCompare } from '@/context/CompareContext';
import '@/styles/buyer-auth.css';
import '@/styles/marketplace.css';

export default function BuyerDashboard() {
  const { user } = useAuth();
  const { count: compareCount } = useCompare();
  const location = useLocation();
  const navigate = useNavigate();

  // Active sub-tab state
  const [activeTab, setActiveTab] = useState('OVERVIEW');
  const [produceListings, setProduceListings] = useState([]);
  const [orders, setOrders] = useState([]);
  const [cartItems, setCartItems] = useState(() => getBuyerCart());
  const [searchQuery, setSearchQuery] = useState('');
  const [notification, setNotification] = useState(null);
  const [errorBanner, setErrorBanner] = useState(null);
  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false);
  const [deliveryAddressInput, setDeliveryAddressInput] = useState('');
  const [disputeModalOrder, setDisputeModalOrder] = useState(null);
  const [disputeForm, setDisputeForm] = useState({
    disputeReason: 'WEIGHT_SHORTAGE',
    deliveredWeightKg: '',
    reportedGrade: 'GRADE_B',
    disputeDescription: '',
  });
  const [disputeSubmitting, setDisputeSubmitting] = useState(false);

  // Sync tab with URL
  useEffect(() => {
    const p = location.pathname;
    if (p.includes('/marketplace/products/')) setActiveTab('PRODUCT_DETAIL');
    else if (p.includes('/marketplace/suppliers/')) setActiveTab('SUPPLIER_PROFILE');
    else if (p.includes('/marketplace')) setActiveTab('MARKETPLACE');
    else if (p.includes('/compare')) setActiveTab('COMPARE');
    else if (p.includes('/tracking')) setActiveTab('TRACKING');
    else if (p.includes('/cart')) setActiveTab('CART');
    else if (p.includes('/orders')) setActiveTab('ORDERS');
    else if (p.includes('/profile')) setActiveTab('PROFILE');
    else if (p.includes('/addresses')) setActiveTab('ADDRESSES');
    else if (p.includes('/settings')) setActiveTab('SETTINGS');
    else setActiveTab('OVERVIEW');
  }, [location.pathname]);

  useEffect(() => {
    if (activeTab === 'OVERVIEW' || activeTab === 'ORDERS') {
      loadDashboardData();
    }
  }, [activeTab]);

  // Load live produce and live orders from PostgreSQL
  const loadDashboardData = async () => {
    try {
      const [prodRes, ordRes] = await Promise.all([
        marketplaceApi.getProduceListings(),
        buyerApi.getOrders().catch(() => []),
      ]);
      setProduceListings(Array.isArray(prodRes) ? prodRes : []);
      setOrders(Array.isArray(ordRes) ? ordRes : []);
    } catch {
      setProduceListings([]);
    }
  };

  useEffect(() => {
    loadDashboardData();
    const syncCart = () => setCartItems(getBuyerCart());
    window.addEventListener('sv:cart-updated', syncCart);
    return () => window.removeEventListener('sv:cart-updated', syncCart);
  }, []);

  const showToast = (msg, isErr = false) => {
    if (isErr) {
      setErrorBanner(msg);
      setTimeout(() => setErrorBanner(null), 5000);
    } else {
      setNotification(msg);
      setTimeout(() => setNotification(null), 4000);
    }
  };

  const handleAddToCart = (produce) => {
    const updated = addLotToBuyerCart(produce, Math.min(Number(produce.availableQtyKg ?? produce.totalQuantityKg ?? 100), 100));
    setCartItems(updated);
    showToast(`Added ${produce.cropName} to order cart!`);
  };

  const handleCheckoutSubmit = async () => {
    if (cartItems.length === 0 || checkoutSubmitting) return;
    try {
      setCheckoutSubmitting(true);
      const res = await buyerApi.checkoutOrder({
        items: cartItems.map((it) => ({
          listingId: it.id,
          quantityKg: Number(it.orderQtyKg || 100),
        })),
        deliveryAddress: deliveryAddressInput.trim() || undefined,
      });
      saveBuyerCart([]);
      setCartItems([]);
      setDeliveryAddressInput('');
      await loadDashboardData();
      showToast(res?.message || 'Procurement order placed & escrow funded!');
      setActiveTab('ORDERS');
      navigate('/buyer/orders');
    } catch (err) {
      showToast(err.message || 'Checkout failed. Check stock availability.', true);
    } finally {
      setCheckoutSubmitting(false);
    }
  };

  const handleConfirmDelivery = async (orderId) => {
    try {
      const res = await buyerApi.confirmDelivery(orderId);
      await loadDashboardData();
      showToast(res?.message || 'Delivery confirmed & escrow released to seller.');
    } catch (err) {
      showToast(err.message || 'Could not confirm delivery.', true);
    }
  };

  const handleRaiseDisputeSubmit = async (e) => {
    e.preventDefault();
    if (!disputeModalOrder || disputeSubmitting) return;
    try {
      setDisputeSubmitting(true);
      const res = await buyerApi.raiseDispute(disputeModalOrder.id, {
        disputeReason: disputeForm.disputeReason,
        disputeDescription: disputeForm.disputeDescription,
        deliveredWeightKg: disputeForm.deliveredWeightKg ? Number(disputeForm.deliveredWeightKg) : undefined,
        reportedGrade: disputeForm.reportedGrade || undefined,
      });
      setDisputeModalOrder(null);
      setDisputeForm({
        disputeReason: 'WEIGHT_SHORTAGE',
        deliveredWeightKg: '',
        reportedGrade: 'GRADE_B',
        disputeDescription: '',
      });
      await loadDashboardData();
      showToast(res?.message || 'Dispute raised and sent to Admin Escrow Resolution.');
    } catch (err) {
      showToast(err.message || 'Failed to submit dispute.', true);
    } finally {
      setDisputeSubmitting(false);
    }
  };

  const cartTotalAmount = cartItems.reduce(
    (sum, item) => sum + Number(item.askingPricePerKg || 0) * Number(item.orderQtyKg || 0),
    0
  );
  const totalAvailableProduceKg = produceListings.reduce(
    (sum, p) => sum + Number(p.availableQtyKg ?? p.totalQuantityKg ?? 0),
    0
  );
  const activeOrdersCount = orders.filter((o) => !['SETTLED', 'CANCELLED'].includes(o.status)).length;

  return (
    <div className="buyer-dashboard-layout">
      {/* ── Left Sidebar Navigation ─────────────────────────────────── */}
      <aside className="buyer-sidebar">
        <div className="buyer-sidebar-header">
          <p className="buyer-sidebar-greeting">Signed in as,</p>
          <p className="buyer-sidebar-name">{user?.name || 'Verified Buyer'}</p>
          <div className="buyer-sidebar-role flex items-center gap-2 mt-2">
            <RoleBadge role="BUYER" />
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                user?.status === 'ACTIVE'
                  ? 'text-emerald-800 bg-emerald-100 border-emerald-300'
                  : user?.status === 'SUSPENDED'
                  ? 'text-rose-800 bg-rose-100 border-rose-300'
                  : 'text-amber-800 bg-amber-100 border-amber-300'
              }`}
            >
              {user?.status === 'ACTIVE'
                ? 'KYC Verified'
                : user?.status === 'SUSPENDED'
                ? 'Suspended'
                : 'Pending KYC'}
            </span>
          </div>
        </div>

        <nav className="buyer-sidebar-nav">
          <div className="buyer-sidebar-section">
            <p className="buyer-sidebar-section-title">Overview</p>
            <button
              onClick={() => { setActiveTab('OVERVIEW'); navigate('/buyer'); }}
              className={`buyer-sidebar-link${activeTab === 'OVERVIEW' ? ' active' : ''}`}
            >
              <LayoutDashboard size={18} className="buyer-sidebar-link-icon" />
              <span>Dashboard Overview</span>
            </button>
            <button
              onClick={() => { setActiveTab('MARKETPLACE'); navigate('/buyer/marketplace'); }}
              className={`buyer-sidebar-link${activeTab === 'MARKETPLACE' ? ' active' : ''}`}
            >
              <Search size={18} className="buyer-sidebar-link-icon" />
              <span>Browse Marketplace</span>
              <span className="buyer-sidebar-badge">Live</span>
            </button>
          </div>

          <div className="buyer-sidebar-section">
            <p className="buyer-sidebar-section-title">Procurement & Intelligence</p>
            <NavLink
              to="/market-intelligence"
              className="buyer-sidebar-link"
            >
              <TrendingUp size={18} className="buyer-sidebar-link-icon" />
              <span>AI Mandi Price Brain</span>
              <span className="buyer-sidebar-badge" style={{ background: '#FEF6EE', color: '#B54708' }}>Gowtham ML</span>
            </NavLink>
            <button
              onClick={() => { setActiveTab('CART'); navigate('/buyer/cart'); }}
              className={`buyer-sidebar-link${activeTab === 'CART' ? ' active' : ''}`}
            >
              <ShoppingCart size={18} className="buyer-sidebar-link-icon" />
              <span>Procurement Cart</span>
              {cartItems.length > 0 && (
                <span className="buyer-sidebar-badge" style={{ background: '#245C43', color: 'white' }}>
                  {cartItems.length}
                </span>
              )}
            </button>
          </div>

          <div className="buyer-sidebar-section">
            <p className="buyer-sidebar-section-title">Logistics & Orders</p>
            <button
              onClick={() => { setActiveTab('ORDERS'); navigate('/buyer/orders'); }}
              className={`buyer-sidebar-link${activeTab === 'ORDERS' ? ' active' : ''}`}
            >
              <ClipboardList size={18} className="buyer-sidebar-link-icon" />
              <span>My Orders</span>
            </button>
            <button
              onClick={() => { setActiveTab('TRACKING'); navigate('/buyer/tracking'); }}
              className={`buyer-sidebar-link${activeTab === 'TRACKING' ? ' active' : ''}`}
            >
              <Truck size={18} className="buyer-sidebar-link-icon" />
              <span>Two-Tier Logistics</span>
              <span className="buyer-sidebar-badge">CVRP</span>
            </button>
          </div>

          <div className="buyer-sidebar-section">
            <p className="buyer-sidebar-section-title">Account & Locations (Phase 2)</p>
            <button
              onClick={() => { setActiveTab('PROFILE'); navigate('/buyer/profile'); }}
              className={`buyer-sidebar-link${activeTab === 'PROFILE' ? ' active' : ''}`}
            >
              <User size={18} className="buyer-sidebar-link-icon" />
              <span>My Profile</span>
            </button>
            <button
              onClick={() => { setActiveTab('ADDRESSES'); navigate('/buyer/addresses'); }}
              className={`buyer-sidebar-link${activeTab === 'ADDRESSES' ? ' active' : ''}`}
            >
              <MapPin size={18} className="buyer-sidebar-link-icon" />
              <span>Saved Addresses</span>
            </button>
            <button
              onClick={() => { setActiveTab('SETTINGS'); navigate('/buyer/settings'); }}
              className={`buyer-sidebar-link${activeTab === 'SETTINGS' ? ' active' : ''}`}
            >
              <Settings size={18} className="buyer-sidebar-link-icon" />
              <span>Account Settings</span>
            </button>
          </div>
        </nav>
      </aside>

      {/* ── Main Content Area ────────────────────────────────────────── */}
      <main className="buyer-main-content">
        {/* Floating Notifications */}
        {notification && (
          <div className="buyer-alert buyer-alert-success buyer-animate-in mb-4" style={{ position: 'sticky', top: 10, zIndex: 50, boxShadow: '0 4px 14px rgba(0,0,0,0.1)' }}>
            <CheckCircle size={18} className="buyer-alert-icon" />
            <span>{notification}</span>
          </div>
        )}
        {errorBanner && (
          <div className="buyer-alert buyer-alert-error buyer-animate-in mb-4" style={{ position: 'sticky', top: 10, zIndex: 50, boxShadow: '0 4px 14px rgba(0,0,0,0.1)' }}>
            <span>{errorBanner}</span>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            DEDICATED BUYER DASHBOARD TOP HEADER BAR
            (Prominently positioned at the top corner & top middle)
            ══════════════════════════════════════════════════════════════ */}
        <header className="buyer-dashboard-top-header" role="banner" aria-label="Buyer Dashboard Header">
          {/* Top Row: Left Brand/Title + Middle Search + Right Badges */}
          <div className="buyer-top-header-row">
            {/* Top-Left Corner: Portal Identification */}
            <div className="buyer-header-branding">
              <div className="buyer-header-portal-icon">
                <ShoppingBag size={24} />
              </div>
              <div className="buyer-header-title-wrap">
                <h1>
                  <span>Buyer Operations Hub</span>
                  <span className="text-xs font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-300">
                    Phase 1 Verified
                  </span>
                </h1>
                <p className="buyer-header-subtitle">
                  Direct Farm-to-Buyer Procurement · Verified FPO Lots · Transparent Cost Ledgers
                </p>
              </div>
            </div>

            {/* Top-Middle: Search Bar */}
            <div className="buyer-header-middle-controls">
              <div className="buyer-header-search-wrapper">
                <Search size={16} className="buyer-header-search-icon" />
                <input
                  type="text"
                  className="buyer-header-search-input"
                  placeholder="Search crops, grades, or FPO hubs (e.g. Pune Grade A Tomatoes)..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            {/* Top-Right Corner: Ticker & Status */}
            <div className="buyer-header-right-badges">
              <div className="buyer-live-ticker-badge" title="Real-time Agmarknet / e-NAM benchmark comparison">
                <span className="buyer-live-indicator-dot" />
                <span>APMC Pune Avg: ₹28.5/kg · Farm Direct Savings: ~14.5%</span>
              </div>
              <button
                onClick={() => { setActiveTab('CART'); navigate('/buyer/cart'); }}
                className="buyer-btn buyer-btn-secondary"
                style={{ padding: '8px 14px', fontSize: 13 }}
              >
                <ShoppingCart size={15} />
                <span>Cart ({cartItems.length})</span>
              </button>
            </div>
          </div>

          {/* Bottom Row: Top Navigation Pills / Tabs in the Middle */}
          <div className="buyer-top-nav-tabs" role="tablist">
            <button
              role="tab"
              aria-selected={activeTab === 'OVERVIEW'}
              onClick={() => { setActiveTab('OVERVIEW'); navigate('/buyer'); }}
              className={`buyer-nav-tab-btn${activeTab === 'OVERVIEW' ? ' active' : ''}`}
            >
              <LayoutDashboard size={15} />
              <span>Overview</span>
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'MARKETPLACE'}
              onClick={() => { setActiveTab('MARKETPLACE'); navigate('/buyer/marketplace'); }}
              className={`buyer-nav-tab-btn${activeTab === 'MARKETPLACE' ? ' active' : ''}`}
            >
              <Search size={15} />
              <span>Live Produce Marketplace</span>
              <span className="text-[10px] font-bold px-1.5 py-0.2 bg-white/20 rounded">
                {produceListings.length} Lots
              </span>
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'COMPARE'}
              onClick={() => { setActiveTab('COMPARE'); navigate('/buyer/compare'); }}
              className={`buyer-nav-tab-btn${activeTab === 'COMPARE' ? ' active' : ''}`}
            >
              <Scale size={15} />
              <span>Compare Produce</span>
              {compareCount > 0 && (
                <span className="text-[10px] font-bold px-1.5 py-0.2 bg-[#245C43] text-white rounded-full">
                  {compareCount}
                </span>
              )}
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'TRACKING'}
              onClick={() => { setActiveTab('TRACKING'); navigate('/buyer/tracking'); }}
              className={`buyer-nav-tab-btn${activeTab === 'TRACKING' ? ' active' : ''}`}
            >
              <Truck size={15} />
              <span>Two-Tier Logistics Tracking</span>
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'CART'}
              onClick={() => { setActiveTab('CART'); navigate('/buyer/cart'); }}
              className={`buyer-nav-tab-btn${activeTab === 'CART' ? ' active' : ''}`}
            >
              <ShoppingCart size={15} />
              <span>Order Cart ({cartItems.length})</span>
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'ORDERS'}
              onClick={() => { setActiveTab('ORDERS'); navigate('/buyer/orders'); }}
              className={`buyer-nav-tab-btn${activeTab === 'ORDERS' ? ' active' : ''}`}
            >
              <ClipboardList size={15} />
              <span>Order Ledger</span>
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'PROFILE'}
              onClick={() => { setActiveTab('PROFILE'); navigate('/buyer/profile'); }}
              className={`buyer-nav-tab-btn${activeTab === 'PROFILE' ? ' active' : ''}`}
            >
              <User size={15} />
              <span>My Profile</span>
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'ADDRESSES'}
              onClick={() => { setActiveTab('ADDRESSES'); navigate('/buyer/addresses'); }}
              className={`buyer-nav-tab-btn${activeTab === 'ADDRESSES' ? ' active' : ''}`}
            >
              <MapPin size={15} />
              <span>Addresses</span>
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'SETTINGS'}
              onClick={() => { setActiveTab('SETTINGS'); navigate('/buyer/settings'); }}
              className={`buyer-nav-tab-btn${activeTab === 'SETTINGS' ? ' active' : ''}`}
            >
              <Settings size={15} />
              <span>Settings</span>
            </button>
            <NavLink
              to="/market-intelligence"
              className="buyer-nav-tab-btn ml-auto text-amber-800 bg-amber-50 border-amber-200"
            >
              <Sparkles size={14} className="text-amber-600" />
              <span>Gowtham's AI Pricing Brain</span>
            </NavLink>
          </div>
        </header>

        {/* ══════════════════════════════════════════════════════════════
            TAB 1: OVERVIEW & STATS
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'OVERVIEW' && (
          <div className="buyer-animate-in">
            {/* Stats Row */}
            <div className="buyer-stats-grid">
              <div className="buyer-stat-card">
                <div className="buyer-stat-card-header">
                  <p className="buyer-stat-card-label">Active Orders</p>
                  <div className="buyer-stat-card-icon" style={{ background: '#E8F0E8', color: '#245C43' }}>
                    <Package size={18} />
                  </div>
                </div>
                <p className="buyer-stat-card-value">{activeOrdersCount}</p>
                <p className="buyer-stat-card-change text-emerald-700 font-medium">{orders.length} total buyer orders</p>
              </div>

              <div className="buyer-stat-card">
                <div className="buyer-stat-card-header">
                  <p className="buyer-stat-card-label">Farm Produce Available</p>
                  <div className="buyer-stat-card-icon" style={{ background: '#F5F0E4', color: '#C7A96B' }}>
                    <TrendingUp size={18} />
                  </div>
                </div>
                <p className="buyer-stat-card-value">{totalAvailableProduceKg.toLocaleString('en-IN')} kg</p>
                <p className="buyer-stat-card-change">Across {produceListings.length} live verified lots</p>
              </div>

              <div className="buyer-stat-card">
                <div className="buyer-stat-card-header">
                  <p className="buyer-stat-card-label">Direct Farm Savings</p>
                  <div className="buyer-stat-card-icon" style={{ background: '#EFF6FF', color: '#2563EB' }}>
                    <Sparkles size={18} />
                  </div>
                </div>
                <p className="buyer-stat-card-value">14.5%</p>
                <p className="buyer-stat-card-change">Compared to APMC terminal mandis</p>
              </div>

              <div className="buyer-stat-card">
                <div className="buyer-stat-card-header">
                  <p className="buyer-stat-card-label">Escrow Security</p>
                  <div className="buyer-stat-card-icon" style={{ background: '#ECFDF3', color: '#247A48' }}>
                    <ShieldCheck size={18} />
                  </div>
                </div>
                <p className="buyer-stat-card-value">100%</p>
                <p className="buyer-stat-card-change">Delivery-verified payout release</p>
              </div>
            </div>

            {/* Teammate Integration Showcase: Gowtham's AI Pricing Brain */}
            <div style={{ marginBottom: 24 }}>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Sparkles size={18} className="text-indigo-600" />
                  <h3 className="font-bold text-[#202820] text-base">
                    Gowtham's AI Buyer Procurement Optimizer & Landed Cost Intelligence
                  </h3>
                </div>
                <span className="text-xs text-[#68736B]">102-D Quantile Model (v0.5.0) • Valley Detector</span>
              </div>
              <BuyerMarketplaceIntelligence initialDestination="Mumbai" />
            </div>

            {/* Quick Actions & Recent Sourcing */}
            <div className="buyer-content-grid">
              {/* Featured Produce Cards */}
              <div className="buyer-content-card">
                <div className="buyer-content-card-header">
                  <h3 className="buyer-content-card-title flex items-center gap-2">
                    <Leaf size={18} className="text-emerald-700" />
                    <span>Live Farm Inventory (Shankar's Supply Engine)</span>
                  </h3>
                  <button
                    onClick={() => { setActiveTab('MARKETPLACE'); navigate('/buyer/marketplace'); }}
                    className="text-xs font-semibold text-[#245C43] hover:underline"
                  >
                    View All Lots →
                  </button>
                </div>
                <div className="buyer-content-card-body">
                  {produceListings.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-500">
                      No active farmer produce lots in PostgreSQL yet.
                    </div>
                  ) : (
                  <div className="flex flex-col gap-3">
                    {produceListings.slice(0, 3).map((lot) => (
                      <div
                        key={lot.id}
                        className="p-3 rounded-lg border border-[#DDE5DC] hover:border-[#245C43] transition-all bg-[#F8F8F3] flex items-center justify-between"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#202820]">{lot.cropName}</span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                              {lot.qualityGrade}
                            </span>
                          </div>
                          <p className="text-xs text-[#68736B] mt-0.5">
                            📍 {lot.village ? `${lot.village}, ` : ''}{lot.district} · {lot.farmer?.name || 'Farmer Batch'}
                          </p>
                          <div className="mt-1 flex items-center gap-2">
                            <span className="text-sm font-black text-[#245C43]">₹{lot.askingPricePerKg}/kg</span>
                            <span className="text-[11px] font-bold text-slate-600">
                              {(lot.availableQtyKg ?? lot.totalQuantityKg)?.toLocaleString('en-IN')} kg avail
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => { setActiveTab('PRODUCT_DETAIL'); navigate(`/buyer/marketplace/products/${lot.id}`); }}
                            className="buyer-btn buyer-btn-outline"
                            style={{ padding: '6px 12px', fontSize: 12 }}
                          >
                            View Lot
                          </button>
                          <button
                            onClick={() => handleAddToCart(lot)}
                            className="buyer-btn buyer-btn-primary"
                            style={{ padding: '6px 12px', fontSize: 12 }}
                          >
                            Add Lot
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  )}
                </div>
              </div>

              {/* Shanmukhananda's Logistics Overview */}
              <div className="buyer-content-card">
                <div className="buyer-content-card-header">
                  <h3 className="buyer-content-card-title flex items-center gap-2">
                    <Truck size={18} className="text-blue-700" />
                    <span>Two-Tier Logistics Status (Shanmukhananda's Routing)</span>
                  </h3>
                  <span className="buyer-feature-badge">Active Shipment</span>
                </div>
                <div className="buyer-content-card-body">
                  <div className="p-3 bg-blue-50/50 rounded-lg border border-blue-100 mb-3">
                    <div className="flex justify-between items-center text-xs text-blue-900 font-semibold mb-1">
                      <span>Shipment #SV-2026-00101</span>
                      <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded-full font-bold">IN TRANSIT</span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Vehicle: <strong className="text-slate-800">MH-12-QX-4012 (2.5T Refrigerated)</strong>
                    </p>
                  </div>

                  {/* 3-Tier Route Timeline */}
                  <div className="space-y-3 pl-2 border-l-2 border-emerald-500 my-4 text-xs">
                    <div className="relative pl-3">
                      <div className="absolute -left-[19px] top-0 w-3 h-3 rounded-full bg-emerald-600 ring-2 ring-white" />
                      <p className="font-bold text-slate-800">1. Farm Gate Pickup (Manchar Village)</p>
                      <p className="text-slate-500">Collected 1,500 kg Tomatoes · Verified with Farmer OTP</p>
                    </div>
                    <div className="relative pl-3">
                      <div className="absolute -left-[19px] top-0 w-3 h-3 rounded-full bg-blue-600 ring-2 ring-white" />
                      <p className="font-bold text-slate-800">2. FPO Hub Aggregation (Chakan Center)</p>
                      <p className="text-slate-500">Quality-grade sorting & cross-docking complete</p>
                    </div>
                    <div className="relative pl-3">
                      <div className="absolute -left-[19px] top-0 w-3 h-3 rounded-full bg-amber-500 ring-2 ring-white animate-pulse" />
                      <p className="font-bold text-slate-800">3. Terminal Buyer Delivery (Pune FreshBasket Hub)</p>
                      <p className="text-slate-500">ETA: 45 minutes · Delivery OTP Handshake required</p>
                    </div>
                  </div>

                  <button
                    onClick={() => setActiveTab('TRACKING')}
                    className="w-full mt-2 py-2 text-xs font-bold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors border border-blue-200"
                  >
                    View Real-Time Fleet Map & Telematics →
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 2: AGRICULTURAL MARKETPLACE (PHASE 3)
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'MARKETPLACE' && (
          <div className="buyer-animate-in">
            <MarketplacePage />
          </div>
        )}

        {/* Phase 3 Dedicated Product Detail Page */}
        {activeTab === 'PRODUCT_DETAIL' && (
          <div className="buyer-animate-in">
            <ProductDetailPage productId={location.pathname.split('/products/')[1]?.split('?')[0]?.split('/')[0]} />
          </div>
        )}

        {/* Phase 3 Dedicated Supplier Profile Page */}
        {activeTab === 'SUPPLIER_PROFILE' && (
          <div className="buyer-animate-in">
            <SupplierProfilePage supplierId={location.pathname.split('/suppliers/')[1]?.split('?')[0]?.split('/')[0]} />
          </div>
        )}

        {/* Phase 4 Dedicated Supplier & Price Comparison Page */}
        {activeTab === 'COMPARE' && (
          <div className="buyer-animate-in">
            <ComparisonPage />
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 3: TWO-TIER LOGISTICS TRACKING
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'TRACKING' && (
          <div className="buyer-animate-in space-y-6">
            <div className="p-5 bg-white rounded-xl border border-[#DDE5DC]">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-lg font-bold text-[#202820] flex items-center gap-2">
                    <Truck size={22} className="text-[#245C43]" />
                    <span>Shanmukhananda's Two-Tier Logistics Network & CVRP Routing</span>
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Multi-stop pickup from rural farmers → FPO cold storage consolidation → Direct terminal delivery
                  </p>
                </div>
                <span className="px-3 py-1 bg-emerald-100 text-emerald-800 font-bold text-xs rounded-full border border-emerald-300">
                  Microservice Active (Port 8001)
                </span>
              </div>

              {/* Active Route Blueprint */}
              <div className="p-4 bg-[#F8F8F3] rounded-xl border border-[#DDE5DC] grid md:grid-cols-3 gap-4 mb-4">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase">Dispatch ID</p>
                  <p className="text-sm font-bold text-slate-800">DISP-2026-MH-9102</p>
                  <p className="text-xs text-slate-600">Order: SV-2026-00101</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase">Assigned Fleet Vehicle</p>
                  <p className="text-sm font-bold text-slate-800">MH-12-QX-4012 (Refrigerated)</p>
                  <p className="text-xs text-slate-600">Capacity: 2,500 kg · Driver: Santosh Gaikwad</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase">CVRP Optimization Gain</p>
                  <p className="text-sm font-bold text-emerald-700">22.4 km Saved (OR-Tools)</p>
                  <p className="text-xs text-slate-600">Estimated transit fuel saved: ₹380</p>
                </div>
              </div>

              {/* Progress Milestones */}
              <div className="grid md:grid-cols-4 gap-3 py-2">
                <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs mb-1">
                    <CheckCircle size={16} /> 1. Farm Collection
                  </div>
                  <p className="text-[11px] text-emerald-700">Collected from Ramesh Kulkarni (Manchar)</p>
                  <span className="text-[10px] text-slate-500">OTP Verified 10:15 AM</span>
                </div>
                <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs mb-1">
                    <CheckCircle size={16} /> 2. FPO Hub Check
                  </div>
                  <p className="text-[11px] text-emerald-700">Chakan Aggregation Facility QC passed</p>
                  <span className="text-[10px] text-slate-500">Sorted 11:30 AM</span>
                </div>
                <div className="p-3 bg-blue-50 rounded-lg border border-blue-200 ring-2 ring-blue-500/30">
                  <div className="flex items-center gap-2 text-blue-800 font-bold text-xs mb-1">
                    <Navigation size={16} className="animate-spin" /> 3. City Transit
                  </div>
                  <p className="text-[11px] text-blue-700">En route on NH-60 towards Pune Hub</p>
                  <span className="text-[10px] text-blue-600 font-semibold">Speed: 42 km/h · Temp: 4°C</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 opacity-60">
                  <div className="flex items-center gap-2 text-slate-600 font-bold text-xs mb-1">
                    <Clock size={16} /> 4. Buyer Handover
                  </div>
                  <p className="text-[11px] text-slate-500">Delivery verification & Escrow Release</p>
                  <span className="text-[10px] text-slate-400">Handshake PIN: 492810</span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200 flex justify-between items-center text-xs">
                <span className="text-slate-500">
                  Need custom route planning for bulk institutional procurement?
                </span>
                <NavLink
                  to="/logistics"
                  className="font-bold text-[#245C43] hover:underline flex items-center gap-1"
                >
                  Open Full Logistics Operations Console <ArrowRight size={14} />
                </NavLink>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 4: PROCUREMENT CART & LIVE ESCROW CHECKOUT
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'CART' && (
          <div className="buyer-animate-in">
            {cartItems.length === 0 ? (
              <div className="p-12 bg-white rounded-xl border border-[#DDE5DC] text-center">
                <ShoppingCart size={48} className="mx-auto text-slate-300 mb-3" />
                <h3 className="text-base font-bold text-slate-700 mb-1">Your Procurement Cart is Empty</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mb-4">
                  Browse fresh farmer-aggregated lots from the marketplace and add them to your bulk order.
                </p>
                <button
                  onClick={() => { setActiveTab('MARKETPLACE'); navigate('/buyer/marketplace'); }}
                  className="buyer-btn buyer-btn-primary"
                >
                  Browse Marketplace Lots
                </button>
              </div>
            ) : (
              <div className="grid md:grid-cols-3 gap-6">
                <div className="md:col-span-2 space-y-4">
                  <div className="p-5 bg-white rounded-xl border border-[#DDE5DC]">
                    <h3 className="font-bold text-base text-slate-800 mb-3">Selected Farm Produce Batches</h3>
                    <div className="divide-y divide-slate-100">
                      {cartItems.map((item) => (
                        <div key={item.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="font-bold text-slate-800">{item.cropName}</p>
                            <p className="text-xs text-slate-500">
                              📍 {item.district} · Grade: {item.qualityGrade} · Available: {item.availableQtyKg ?? item.totalQuantityKg} kg
                            </p>
                            <span className="text-xs font-semibold text-emerald-700">
                              ₹{item.askingPricePerKg} / kg
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <input
                              type="number"
                              min={1}
                              max={Number(item.availableQtyKg ?? item.totalQuantityKg ?? 10000)}
                              value={item.orderQtyKg}
                              onChange={(e) => {
                                const val = Math.max(1, Number(e.target.value));
                                const next = cartItems.map((c) => (c.id === item.id ? { ...c, orderQtyKg: val } : c));
                                saveBuyerCart(next);
                                setCartItems(next);
                              }}
                              className="w-20 px-2 py-1 text-xs font-bold border border-slate-300 rounded"
                            />
                            <span className="text-xs font-semibold text-slate-600">kg</span>
                            <span className="text-sm font-black text-slate-800">
                              ₹{(Number(item.askingPricePerKg) * Number(item.orderQtyKg)).toLocaleString('en-IN')}
                            </span>
                            <button
                              onClick={() => {
                                const next = cartItems.filter((i) => i.id !== item.id);
                                saveBuyerCart(next);
                                setCartItems(next);
                              }}
                              className="text-xs text-red-600 hover:underline"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Live Escrow Checkout Summary */}
                <div className="p-5 bg-white rounded-xl border border-[#DDE5DC] h-fit space-y-3">
                  <h3 className="font-bold text-base text-slate-800">Escrow Order Summary</h3>
                  <div className="space-y-2 text-xs border-b border-slate-200 pb-3">
                    <div className="flex justify-between text-slate-600">
                      <span>Produce Subtotal (Held in Escrow):</span>
                      <span className="font-bold text-slate-800">₹{cartTotalAmount.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Taxes (Raw Produce GST Exempt):</span>
                      <span>₹0</span>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Delivery Address (Optional override)
                    </label>
                    <input
                      type="text"
                      value={deliveryAddressInput}
                      onChange={(e) => setDeliveryAddressInput(e.target.value)}
                      placeholder="Defaults to saved primary address"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="flex justify-between text-sm font-black text-slate-900">
                    <span>Escrow Deposit Total:</span>
                    <span>₹{cartTotalAmount.toLocaleString('en-IN')}</span>
                  </div>

                  <button
                    type="button"
                    disabled={checkoutSubmitting}
                    onClick={handleCheckoutSubmit}
                    className="w-full buyer-btn buyer-btn-primary"
                  >
                    {checkoutSubmitting ? 'Placing Order...' : 'Submit Procurement Order (Hold Escrow)'}
                  </button>
                  <p className="text-[11px] text-slate-500 text-center">
                    Reserves inventory in PostgreSQL and locks buyer funds in escrow until delivery is confirmed.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 5: LIVE ORDER LEDGER, ESCROW & DISPUTES
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'ORDERS' && (
          <div className="buyer-animate-in">
            <div className="p-5 bg-white rounded-xl border border-[#DDE5DC]">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-800">Buyer Order History & Escrow Tracking</h3>
                  <p className="text-xs text-slate-500">
                    Live PostgreSQL orders synced with Farmer inventory & Admin Payment/Escrow Resolution
                  </p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-full border border-emerald-300">
                  Escrow Protected
                </span>
              </div>

              {orders.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <ClipboardList size={40} className="mx-auto text-slate-300" />
                  <p className="text-sm font-bold text-slate-700">No orders placed yet</p>
                  <p className="text-xs text-slate-500">Add a live produce lot to your cart and submit an order to test escrow protection.</p>
                </div>
              ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8F8F3] text-slate-600 font-bold border-y border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Order Number</th>
                      <th className="py-2.5 px-3">Produce & Qty</th>
                      <th className="py-2.5 px-3">Supplier</th>
                      <th className="py-2.5 px-3">Escrow Amount</th>
                      <th className="py-2.5 px-3">Order Status</th>
                      <th className="py-2.5 px-3">Escrow Status</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orders.map((ord) => {
                      const esc = ord.escrowStatus || ord.payment?.status || 'ESCROW_HELD';
                      const canAct = !['SETTLED', 'CANCELLED', 'DISPUTED'].includes(ord.status);
                      return (
                        <tr key={ord.id} className="hover:bg-slate-50">
                          <td className="py-3 px-3 font-mono font-bold text-slate-800">
                            <div>{ord.orderNumber}</div>
                            {ord.disputeTicket && (
                              <div className="text-[10px] text-rose-600 font-normal">{ord.disputeTicket.ticketNumber}</div>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-semibold text-slate-800">{ord.cropName}</span>
                            <p className="text-[11px] text-slate-500">{ord.totalQuantityKg?.toLocaleString('en-IN')} kg</p>
                          </td>
                          <td className="py-3 px-3 text-slate-700">{ord.supplierName}</td>
                          <td className="py-3 px-3 font-bold text-slate-800">₹{Number(ord.agreedPriceTotal || 0).toLocaleString('en-IN')}</td>
                          <td className="py-3 px-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              ord.status === 'SETTLED' ? 'bg-emerald-100 text-emerald-800'
                                : ord.status === 'DISPUTED' ? 'bg-rose-100 text-rose-800'
                                : ord.status === 'CANCELLED' ? 'bg-purple-100 text-purple-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}>
                              {ord.status}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              esc === 'RELEASED' ? 'bg-emerald-100 text-emerald-800'
                                : esc === 'DISPUTED' ? 'bg-rose-100 text-rose-800'
                                : esc === 'REFUNDED' ? 'bg-purple-100 text-purple-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}>
                              {esc}
                            </span>
                            {ord.disputeTicket?.arbitrationVerdict && (
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {ord.disputeTicket.arbitrationVerdict.replace(/_/g, ' ')}
                                {ord.disputeTicket.splitBuyerPercent ? ` (${ord.disputeTicket.splitBuyerPercent}% refund)` : ''}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right">
                            {canAct ? (
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDelivery(ord.id)}
                                  className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                                >
                                  Confirm Delivery
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDisputeModalOrder(ord)}
                                  className="px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold"
                                >
                                  Raise Dispute
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400 italic">
                                {ord.status === 'DISPUTED' ? 'Under Admin Review' : 'Completed'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              )}
            </div>

            {disputeModalOrder && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                <form onSubmit={handleRaiseDisputeSubmit} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
                  <div className="border-b border-slate-200 pb-3">
                    <h3 className="text-base font-bold text-slate-900">Raise Quality / Weight Dispute</h3>
                    <p className="text-xs text-slate-500">Order {disputeModalOrder.orderNumber} · {disputeModalOrder.cropName}</p>
                  </div>
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Dispute Reason</label>
                      <select
                        value={disputeForm.disputeReason}
                        onChange={(e) => setDisputeForm({ ...disputeForm, disputeReason: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 p-2 text-xs bg-white"
                      >
                        <option value="WEIGHT_SHORTAGE">Weight Shortage</option>
                        <option value="QUALITY_MISMATCH">Quality Grade Mismatch</option>
                        <option value="SPOILAGE_IN_TRANSIT">Spoilage in Transit</option>
                        <option value="OTHER">Other Discrepancy</option>
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Actual Delivered Weight (kg, optional)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={disputeForm.deliveredWeightKg}
                        onChange={(e) => setDisputeForm({ ...disputeForm, deliveredWeightKg: e.target.value })}
                        placeholder={`Contracted: ${disputeModalOrder.totalQuantityKg} kg`}
                        className="w-full rounded-lg border border-slate-300 p-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Discrepancy Details *</label>
                      <textarea
                        required
                        minLength={5}
                        rows={3}
                        value={disputeForm.disputeDescription}
                        onChange={(e) => setDisputeForm({ ...disputeForm, disputeDescription: e.target.value })}
                        placeholder="Describe weight shortage or produce quality issue..."
                        className="w-full rounded-lg border border-slate-300 p-2 text-xs"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setDisputeModalOrder(null)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={disputeSubmitting}
                      className="px-4 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold"
                    >
                      {disputeSubmitting ? 'Submitting...' : 'Submit Dispute to Admin'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            PHASE 2: BUYER PROFILE
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'PROFILE' && <BuyerProfilePage />}

        {/* ══════════════════════════════════════════════════════════════
            PHASE 2: ADDRESS MANAGEMENT
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'ADDRESSES' && <BuyerAddressesPage />}

        {/* ══════════════════════════════════════════════════════════════
            PHASE 2: ACCOUNT SETTINGS
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'SETTINGS' && <BuyerSettingsPage />}
      </main>
      {/* Phase 4 Floating Comparison Selection Tray */}
      <ComparisonSelectionBar />
    </div>
  );
}
