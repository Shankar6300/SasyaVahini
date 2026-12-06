import React, { useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Scale,
  LayoutDashboard, Search, ShoppingBag, ClipboardList, Truck,
  Heart, MapPin, FileText, Bell, Settings,
  Clock, Leaf, ShieldCheck, CheckCircle,
  Building2, User, ArrowRight, Filter, RefreshCw,
  SlidersHorizontal, Phone, Check, ChevronRight, ChevronLeft, Layers, Navigation, CreditCard
} from 'lucide-react';
import marketplaceApi from '@/services/marketplaceApi';
import directDeliveryApi from '@/services/directDeliveryApi';
import BuyerProfilePage from './BuyerProfilePage';
import BuyerAddressesPage from './BuyerAddressesPage';
import BuyerSettingsPage from './BuyerSettingsPage';
import MarketplacePage from './marketplace/MarketplacePage';
import ProductDetailPage from './marketplace/ProductDetailPage';
import SupplierProfilePage from './marketplace/SupplierProfilePage';
import ComparisonPage from './comparison/ComparisonPage';
import ComparisonSelectionBar from '@/components/buyer/comparison/ComparisonSelectionBar';
import CompareListingsModal from '@/components/buyer/comparison/CompareListingsModal';
import InvoicesPage from './invoices/InvoicesPage';
import TransactionHistoryPage from './transactions/TransactionHistoryPage';
import OrdersPage from './orders/OrdersPage';
import OrderDetailPage from './orders/OrderDetailPage';
import TwoTierLogisticsPage from './orders/TwoTierLogisticsPage';
import OrderRequestsPage from './orders/OrderRequestsPage';
import RequestOrderModal from '@/components/buyer/orders/RequestOrderModal';
import DirectOrderDeliveryView from '@/components/buyer/orders/DirectOrderDeliveryView';
import { useCompare } from '@/context/CompareContext';
import '@/styles/buyer-auth.css';
import '@/styles/marketplace.css';
import '@/styles/payment.css';

/* ── Fallback demo produce lots seeded in database ───────────────────────── */
const DEMO_PRODUCE_FALLBACK = [
  {
    id: 'seed-listing-tomato-001',
    cropName: 'Tomato',
    category: 'Vegetables',
    qualityGrade: 'GRADE_A',
    assumedGrade: 'GRADE_A',
    askingPricePerKg: 24,
    gradeAPrice: 24,
    gradeBPrice: 21.6,
    gradeCPrice: 19.2,
    distanceKm: 14,
    minPricePerKg: 18,
    totalQuantityKg: 2000,
    availableQtyKg: 2000,
    state: 'Maharashtra',
    district: 'Pune',
    village: 'Manchar',
    harvestDate: '2026-11-01',
    description: 'Fresh Grade A vine-ripened tomatoes directly from farm cluster.',
    farmer: { name: 'Ramesh Kulkarni', district: 'Pune', aadhaarVerified: true },
    fpo: { name: 'Pune Sahakari Krishi FPO', district: 'Pune' },
    isVerified: true,
    verificationStatus: 'VERIFIED',
    mandiBenchmark: 28,
    savingsPercent: 14.3,
  },
  {
    id: 'seed-listing-onion-001',
    cropName: 'Onion',
    category: 'Vegetables',
    qualityGrade: 'GRADE_A',
    assumedGrade: 'GRADE_A',
    askingPricePerKg: 20,
    gradeAPrice: 20,
    gradeBPrice: 18,
    gradeCPrice: 16,
    distanceKm: 18,
    minPricePerKg: 16,
    totalQuantityKg: 100,
    availableQtyKg: 100,
    state: 'Maharashtra',
    district: 'Pune',
    village: 'Manchar',
    harvestDate: '2026-11-02',
    description: 'Medium-sized dry red onions, optimal for bulk storage.',
    farmer: { name: 'Ramesh Kulkarni', district: 'Pune', aadhaarVerified: true },
    fpo: { name: 'Pune Sahakari Krishi FPO', district: 'Pune' },
    isVerified: true,
    verificationStatus: 'VERIFIED',
    mandiBenchmark: 24,
    savingsPercent: 16.7,
  },
  {
    id: 'seed-listing-onion-002',
    cropName: 'Onion (Lot B)',
    category: 'Vegetables',
    qualityGrade: 'GRADE_A',
    assumedGrade: 'GRADE_A',
    askingPricePerKg: 25,
    gradeAPrice: 25,
    gradeBPrice: 22.5,
    gradeCPrice: 20,
    distanceKm: 22,
    minPricePerKg: 20,
    totalQuantityKg: 200,
    availableQtyKg: 200,
    state: 'Maharashtra',
    district: 'Pune',
    village: 'Manchar',
    harvestDate: '2026-11-02',
    description: 'Export-grade cured red onions, FPO pooled aggregation lot.',
    farmer: { name: 'Manchar Farmer Collective', district: 'Pune', aadhaarVerified: true },
    fpo: { name: 'Pune Sahakari Krishi FPO', district: 'Pune' },
    isVerified: true,
    verificationStatus: 'VERIFIED',
    mandiBenchmark: 29,
    savingsPercent: 13.8,
  },
  {
    id: 'demo-wheat-001',
    cropName: 'Sharbati Wheat',
    category: 'Grains',
    qualityGrade: 'ORGANIC_PREMIUM',
    assumedGrade: 'GRADE_A',
    askingPricePerKg: 34,
    gradeAPrice: 34,
    gradeBPrice: 30.6,
    gradeCPrice: 27.2,
    distanceKm: 145,
    minPricePerKg: 30,
    totalQuantityKg: 5000,
    availableQtyKg: 5000,
    state: 'Madhya Pradesh',
    district: 'Sehore',
    village: 'Ashta',
    harvestDate: '2026-10-25',
    description: 'Certified organic golden grain wheat, 100% pesticide-free.',
    farmer: { name: 'Devendra Patel', district: 'Sehore', aadhaarVerified: true },
    fpo: { name: 'Narmada Valley Farmers Producer Co.', district: 'Sehore' },
    isVerified: true,
    verificationStatus: 'VERIFIED',
    mandiBenchmark: 40,
    savingsPercent: 15.0,
  },
];

export default function BuyerDashboard() {
  const { count: compareCount, isCompareModalOpen, closeCompareModal } = useCompare();
  const location = useLocation();
  const navigate = useNavigate();

  // Active sub-tab state
  const [activeTab, setActiveTab] = useState('OVERVIEW');
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [selectedRequestId, setSelectedRequestId] = useState(null);
  const [selectedDeliveryId, setSelectedDeliveryId] = useState(null);
  const [trackingOrderId, setTrackingOrderId] = useState(null);
  const [produceListings, setProduceListings] = useState([]);
  const [loadingProduce, setLoadingProduce] = useState(false);
  const [activeDeliveries, setActiveDeliveries] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [requestOrderProduct, setRequestOrderProduct] = useState(null);

  // Sidebar collapsed state with localStorage persistence
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('sasyavahini_buyer_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sasyavahini_buyer_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  // Keyboard shortcut (Ctrl+\ or Cmd+\) to toggle sidebar
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Sync tab with URL
  useEffect(() => {
    const p = location.pathname;
    if (p.includes('/marketplace/products/')) setActiveTab('PRODUCT_DETAIL');
    else if (p.includes('/marketplace/suppliers/')) setActiveTab('SUPPLIER_PROFILE');
    else if (p.includes('/marketplace')) setActiveTab('MARKETPLACE');
    else if (p.includes('/compare')) setActiveTab('COMPARE');
    else if (p.includes('/tracking')) {
      const match = p.match(/\/tracking\/([^/?]+)/);
      setTrackingOrderId(match ? match[1] : null);
      setActiveTab('TRACKING');
    }
    else if (p.includes('/invoices')) setActiveTab('INVOICES');
    else if (p.includes('/transactions')) setActiveTab('TRANSACTIONS');
    else if (p.includes('/deliveries/')) {
      const match = p.match(/\/deliveries\/([^/?]+)/);
      setSelectedDeliveryId(match ? match[1] : null);
      setActiveTab('DIRECT_DELIVERY');
    }
    else if (p.includes('/order-requests')) {
      const match = p.match(/\/order-requests\/([^/?]+)/);
      setSelectedRequestId(match ? match[1] : null);
      setActiveTab('ORDER_REQUESTS');
    }
    else if (p.includes('/orders')) {
      const match = p.match(/\/orders\/([^/?]+)/);
      setSelectedOrderId(match ? match[1] : null);
      setActiveTab('ORDERS');
    }
    else if (p.includes('/profile')) setActiveTab('PROFILE');
    else if (p.includes('/addresses')) setActiveTab('ADDRESSES');
    else if (p.includes('/settings')) setActiveTab('SETTINGS');
    else setActiveTab('OVERVIEW');
  }, [location.pathname]);

  // Load live produce from backend marketplace API
  const loadProduce = async () => {
    try {
      setLoadingProduce(true);
      const res = await marketplaceApi.getProduceListings();
      if (res && res.length > 0) {
        setProduceListings(res);
      } else {
        setProduceListings(DEMO_PRODUCE_FALLBACK);
      }
    } catch {
      setProduceListings(DEMO_PRODUCE_FALLBACK);
    } finally {
      setLoadingProduce(false);
    }
  };

  useEffect(() => {
    loadProduce();
  }, []);

  useEffect(() => {
    if (activeTab === 'OVERVIEW') {
      directDeliveryApi
        .getDeliveries()
        .then((res) => setActiveDeliveries(Array.isArray(res?.deliveries) ? res.deliveries : []))
        .catch(() => setActiveDeliveries([]));
    }
  }, [activeTab]);

  // Filter produce
  const filteredProduce = produceListings.filter((item) => {
    const matchesSearch =
      item.cropName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.district?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.category?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory =
      selectedCategory === 'ALL' || item.category?.toUpperCase() === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="buyer-dashboard-layout">
      {/* ── Left Sidebar Navigation ─────────────────────────────────── */}
      <aside className={`buyer-sidebar ${isSidebarCollapsed ? 'collapsed' : ''}`}>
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
            <button
              onClick={() => { setActiveTab('COMPARE'); navigate('/buyer/compare'); }}
              className={`buyer-sidebar-link${activeTab === 'COMPARE' ? ' active' : ''}`}
            >
              <Scale size={18} className="buyer-sidebar-link-icon" />
              <span>Compare Produce</span>
              {compareCount > 0 && (
                <span className="buyer-sidebar-badge" style={{ background: '#245C43', color: 'white' }}>
                  {compareCount}
                </span>
              )}
            </button>
          </div>

          <div className="buyer-sidebar-section">
            <p className="buyer-sidebar-section-title">Logistics & Orders</p>
            <button
              onClick={() => {
                setSelectedRequestId(null);
                setActiveTab('ORDER_REQUESTS');
                navigate('/buyer/order-requests');
              }}
              className={`buyer-sidebar-link${activeTab === 'ORDER_REQUESTS' ? ' active' : ''}`}
            >
              <Layers size={18} className="buyer-sidebar-link-icon" />
              <span>Order Requests</span>
              <span className="buyer-sidebar-badge" style={{ background: '#E8F5E9', color: '#1B5E20' }}>V2 Direct</span>
            </button>
            <button
              onClick={() => { setActiveTab('ORDERS'); navigate('/buyer/orders'); }}
              className={`buyer-sidebar-link${activeTab === 'ORDERS' ? ' active' : ''}`}
            >
              <ClipboardList size={18} className="buyer-sidebar-link-icon" />
              <span>My Orders</span>
            </button>
            <button
              onClick={() => {
                setTrackingOrderId(null);
                setActiveTab('TRACKING');
                navigate('/buyer/tracking');
              }}
              className={`buyer-sidebar-link${activeTab === 'TRACKING' ? ' active' : ''}`}
            >
              <Truck size={18} className="buyer-sidebar-link-icon" />
              <span>Two-Tier Logistics</span>
              <span className="buyer-sidebar-badge">CVRP</span>
            </button>
          </div>

          <div className="buyer-sidebar-section">
            <p className="buyer-sidebar-section-title">Payments</p>
            <button
              onClick={() => { setActiveTab('TRANSACTIONS'); navigate('/buyer/transactions'); }}
              className={`buyer-sidebar-link${activeTab === 'TRANSACTIONS' ? ' active' : ''}`}
            >
              <CreditCard size={18} className="buyer-sidebar-link-icon" />
              <span>Transactions</span>
              <span className="buyer-sidebar-badge" style={{ background: '#E8F5E9', color: '#1B5E20' }}>HMAC</span>
            </button>
          </div>

          <div className="buyer-sidebar-section">
            <p className="buyer-sidebar-section-title">Account & Locations</p>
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

      {/* ── Elegant Middle Border Sidebar Toggle Arrow ──────────────── */}
      <button
        type="button"
        onClick={toggleSidebar}
        className={`buyer-sidebar-toggle-btn ${isSidebarCollapsed ? 'collapsed' : ''}`}
        aria-label={isSidebarCollapsed ? 'Expand navigation sidebar' : 'Hide navigation sidebar'}
        title={isSidebarCollapsed ? 'Expand sidebar (Ctrl+\\)' : 'Hide sidebar (Ctrl+\\)'}
      >
        {isSidebarCollapsed ? (
          <ChevronRight size={15} />
        ) : (
          <ChevronLeft size={15} />
        )}
        <span className="buyer-sidebar-toggle-tooltip">
          <span>{isSidebarCollapsed ? 'Open Sidebar' : 'Hide Sidebar'}</span>
          <span className="buyer-sidebar-toggle-kbd">Ctrl+\</span>
        </span>
      </button>

      {/* ── Main Content Area ────────────────────────────────────────── */}
      <main className="buyer-main-content">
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
                    Enterprise Verified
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
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchQuery.trim()) {
                      setActiveTab('MARKETPLACE');
                      navigate(`/buyer/marketplace?search=${encodeURIComponent(searchQuery.trim())}`);
                    }
                  }}
                />
              </div>
            </div>

            {/* Top-Right Corner: Compare Action */}
            {compareCount > 0 && (
              <div className="buyer-header-right-badges">
                <button
                  type="button"
                  onClick={() => { setActiveTab('COMPARE'); navigate('/buyer/compare'); }}
                  className="buyer-btn buyer-btn-outline"
                  style={{ padding: '8px 12px', fontSize: 13, gap: 6 }}
                  title="Compare selected produce"
                >
                  <Scale size={15} />
                  <span>Compare ({compareCount})</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* ══════════════════════════════════════════════════════════════
            TAB 1: OVERVIEW
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'OVERVIEW' && (
          <div className="buyer-animate-in">
            {/* ── Version 2 Phase 1: Location-First Delivery Reference Bar on Dashboard ── */}
            <div className="bg-[#E8F0E8] border border-[#DDE5DC] rounded-xl px-4 py-3 mb-6 flex flex-wrap items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#245C43] text-white flex items-center justify-center font-bold">
                  <MapPin size={16} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-[#245C43] uppercase tracking-wider">
                      Delivery Location Reference
                    </span>
                    <span className="text-[9px] bg-white text-[#245C43] font-bold px-1.5 py-0.2 rounded border border-[#DDE5DC]">
                      Pune Agricultural Corridor
                    </span>
                  </div>
                  <p className="text-xs font-bold text-[#202820]">
                    Pune Delivery Hub · <span className="text-[#68736B] font-normal">All listings sorted nearest-to-farthest with 3-tier grade pricing (Grade A/B/C)</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setActiveTab('MARKETPLACE'); navigate('/buyer/marketplace'); }}
                className="px-3.5 py-1.5 bg-[#245C43] hover:bg-[#173F30] text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors shadow-2xs"
              >
                <Search size={13} />
                <span>Explore Full Marketplace →</span>
              </button>
            </div>

            {/* Quick Actions & Recent Sourcing */}
            <div className="buyer-content-grid">
              {/* Featured Produce Cards */}
              <div className="buyer-content-card">
                <div className="buyer-content-card-header">
                  <h3 className="buyer-content-card-title flex items-center gap-2">
                    <Leaf size={18} className="text-emerald-700" />
                    <span>Live Farm Inventory (Direct FPO Supply)</span>
                  </h3>
                  <button
                    onClick={() => { setActiveTab('MARKETPLACE'); navigate('/buyer/marketplace'); }}
                    className="text-xs font-semibold text-[#245C43] hover:underline"
                  >
                    View All Lots →
                  </button>
                </div>
                <div className="buyer-content-card-body">
                  <div className="flex flex-col gap-3">
                    {produceListings.slice(0, 3).map((lot) => {
                      const gradeA = lot.gradeAPrice != null ? lot.gradeAPrice : lot.askingPricePerKg;
                      const gradeB = lot.gradeBPrice != null ? lot.gradeBPrice : Math.round(lot.askingPricePerKg * 0.9 * 10) / 10;
                      const gradeC = lot.gradeCPrice != null ? lot.gradeCPrice : Math.round(lot.askingPricePerKg * 0.8 * 10) / 10;
                      const distanceLabel = lot.distanceKm != null ? `~${Math.round(lot.distanceKm)} km` : (lot.distanceType === 'SAME_DISTRICT' ? 'Local Farm' : `${lot.district}`);
                      const isVerified = lot.isVerified || lot.farmer?.aadhaarVerified || lot.fpo?.registrationCertVerified;

                      return (
                        <div
                          key={lot.id}
                          className="p-3.5 rounded-xl border border-[#DDE5DC] hover:border-[#245C43] transition-all bg-[#F8F8F3] flex flex-col gap-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-[#202820] text-sm">{lot.cropName}</span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                  {lot.qualityGrade?.replace('_', ' ') || 'GRADE A'}
                                </span>
                                {isVerified && (
                                  <span className="text-[10px] font-semibold text-emerald-700 bg-white border border-emerald-300 px-1.5 py-0.5 rounded flex items-center gap-0.5">
                                    <ShieldCheck size={11} className="text-emerald-600" />
                                    <span>Verified</span>
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[#68736B] mt-0.5 flex items-center gap-1.5 flex-wrap">
                                <span>📍 {lot.village ? `${lot.village}, ` : ''}{lot.district} · {lot.farmer?.name || lot.fpo?.name || 'Farmer Batch'}</span>
                                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                                  {distanceLabel}
                                </span>
                              </p>
                            </div>
                            <div className="text-right">
                              <span className="text-xs text-[#68736B]">Assumed Grade Rate</span>
                              <div className="text-base font-black text-[#245C43]">₹{lot.askingPricePerKg}/kg</div>
                            </div>
                          </div>

                          {/* 3-Tier Grade Pricing Table */}
                          <div className="bg-white border border-[#DDE5DC] rounded-lg p-2 grid grid-cols-3 gap-2 text-center text-xs">
                            <div className="border-r border-[#DDE5DC] pr-1">
                              <span className="text-[10px] font-bold text-emerald-800 block">Grade A</span>
                              <span className="font-extrabold text-[#202820]">₹{gradeA}</span>
                              <span className="text-[9px] text-[#68736B] block">Export/Prem</span>
                            </div>
                            <div className="border-r border-[#DDE5DC] pr-1">
                              <span className="text-[10px] font-bold text-blue-800 block">Grade B</span>
                              <span className="font-extrabold text-[#202820]">₹{gradeB}</span>
                              <span className="text-[9px] text-[#68736B] block">Standard</span>
                            </div>
                            <div>
                              <span className="text-[10px] font-bold text-amber-800 block">Grade C</span>
                              <span className="font-extrabold text-[#202820]">₹{gradeC}</span>
                              <span className="text-[9px] text-[#68736B] block">Processing</span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#DDE5DC]">
                            <span className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                              ~14% below APMC Mandi Rate
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => { setActiveTab('PRODUCT_DETAIL'); navigate(`/buyer/marketplace/products/${lot.id}`); }}
                                className="buyer-btn buyer-btn-outline"
                                style={{ padding: '5px 10px', fontSize: 11 }}
                              >
                                View Details
                              </button>
                              <button
                                onClick={() => setRequestOrderProduct(lot)}
                                className="buyer-btn buyer-btn-primary"
                                style={{ padding: '5px 10px', fontSize: 11 }}
                              >
                                Request Order
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Two-Tier Logistics Status Overview */}
              <div className="buyer-content-card">
                <div className="buyer-content-card-header">
                  <h3 className="buyer-content-card-title flex items-center gap-2">
                    <Truck size={18} className="text-blue-700" />
                    <span>Two-Tier Logistics Status</span>
                  </h3>
                  <span className="buyer-feature-badge">
                    {activeDeliveries.length > 0 ? `${activeDeliveries.length} Active` : 'Live Sync'}
                  </span>
                </div>
                <div className="buyer-content-card-body">
                  {activeDeliveries.length === 0 ? (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-3">
                      <p className="font-semibold text-slate-800">No active two-tier shipments right now.</p>
                      <p>Once an order request completes quality approval and escrow funding, live shipment milestones will appear here.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setTrackingOrderId(null);
                          setActiveTab('TRACKING');
                          navigate('/buyer/tracking');
                        }}
                        className="w-full py-2 text-xs font-bold text-[#245C43] bg-[#E8F0E8] hover:bg-[#dce8dc] rounded-lg transition-colors border border-[#DDE5DC]"
                      >
                        Open Two-Tier Logistics →
                      </button>
                    </div>
                  ) : (() => {
                    const latestDel = activeDeliveries[0];
                    const delOrd = latestDel.orderInfo || {};
                    const delInfo = latestDel.deliveryInfo || {};
                    const delPartner = latestDel.deliveryPartner || {};
                    const msList = Array.isArray(latestDel.milestones) ? latestDel.milestones : [];
                    const completedMs = msList.filter((m) => m.state === 'COMPLETED').slice(-2);
                    const inProgressMs = msList.find((m) => m.state === 'IN_PROGRESS');

                    return (
                      <>
                        <div className="p-3 bg-blue-50/50 rounded-lg border border-blue-100 mb-3">
                          <div className="flex justify-between items-center text-xs text-blue-900 font-semibold mb-1">
                            <span>{latestDel.requestNumber} · {delOrd.cropName} ({delOrd.confirmedQuantity} {delOrd.unit})</span>
                            <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded-full font-bold">
                              {String(latestDel.status || '').replace(/_/g, ' ')}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600">
                            {delPartner.assigned
                              ? <>Driver: <strong className="text-slate-800">{delPartner.driverName}</strong>{delPartner.vehicleNumber ? ` (${delPartner.vehicleType || 'Carrier'} · ${delPartner.vehicleNumber})` : ''}</>
                              : <>Route: <strong className="text-slate-800">{delInfo.pickupLocation?.hubName || 'Origin Hub'} → {delInfo.buyerDeliveryAddress}</strong></>}
                          </p>
                        </div>

                        <div className="space-y-3 pl-2 border-l-2 border-emerald-500 my-4 text-xs">
                          {completedMs.map((m) => (
                            <div key={m.key} className="relative pl-3">
                              <div className="absolute -left-[19px] top-0 w-3 h-3 rounded-full bg-emerald-600 ring-2 ring-white" />
                              <p className="font-bold text-slate-800">{m.step}. {m.title}</p>
                              <p className="text-slate-500">{m.message}</p>
                            </div>
                          ))}
                          {inProgressMs && (
                            <div className="relative pl-3">
                              <div className="absolute -left-[19px] top-0 w-3 h-3 rounded-full bg-amber-500 ring-2 ring-white animate-pulse" />
                              <p className="font-bold text-slate-800">{inProgressMs.step}. {inProgressMs.title}</p>
                              <p className="text-slate-500">{inProgressMs.message}</p>
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setTrackingOrderId(latestDel.id);
                            setActiveTab('TRACKING');
                            navigate(`/buyer/tracking/${latestDel.id}`);
                          }}
                          className="w-full mt-2 py-2 text-xs font-bold text-[#245C43] bg-[#E8F0E8] hover:bg-[#dce8dc] rounded-lg transition-colors border border-[#DDE5DC]"
                        >
                          Track Shipment →
                        </button>
                      </>
                    );
                  })()}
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
          trackingOrderId ? (
            <DirectOrderDeliveryView
              orderId={trackingOrderId}
              backLabel="Back to Shipments"
              onBack={() => {
                setTrackingOrderId(null);
                navigate('/buyer/tracking');
              }}
            />
          ) : (
            <TwoTierLogisticsPage
              onTrackShipment={(id) => {
                setTrackingOrderId(id);
                navigate(`/buyer/tracking/${id}`);
              }}
              onBrowseMarketplace={() => {
                setActiveTab('MARKETPLACE');
                navigate('/buyer/marketplace');
              }}
            />
          )
        )}

        {/* ══════════════════════════════════════════════════════════════
            VERSION 2 PHASE 3: DIRECT ORDER REQUESTS & DISCUSSION ROOM
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'ORDER_REQUESTS' && (
          <OrderRequestsPage
            selectedOrderId={selectedRequestId}
            onSelectOrder={(id) => {
              setSelectedRequestId(id);
              navigate(`/buyer/order-requests/${id}`);
            }}
            onBackToList={() => {
              setSelectedRequestId(null);
              navigate('/buyer/order-requests');
            }}
            onOpenDirectDelivery={(id) => {
              setSelectedDeliveryId(id);
              setActiveTab('DIRECT_DELIVERY');
              navigate(`/buyer/deliveries/${id}`);
            }}
            onBrowseMarketplace={() => {
              setActiveTab('MARKETPLACE');
              navigate('/buyer/marketplace');
            }}
          />
        )}

        {/* ══════════════════════════════════════════════════════════════
            VERSION 2 PHASE 5: DIRECT DELIVERY TRACKING, OTP & COMPLETION
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'DIRECT_DELIVERY' && (
          <DirectOrderDeliveryView
            orderId={selectedDeliveryId}
            onBack={() => {
              setSelectedDeliveryId(null);
              setActiveTab('ORDERS');
              navigate('/buyer/orders');
            }}
          />
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 5: ORDER LEDGER & SETTLEMENTS
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'ORDERS' && (
          selectedOrderId ? (
            <OrderDetailPage
              orderId={selectedOrderId}
              onBack={() => {
                setSelectedOrderId(null);
                navigate('/buyer/orders');
              }}
            />
          ) : (
            <OrdersPage
              onSelectOrder={(id) => {
                setSelectedOrderId(id);
                navigate(`/buyer/orders/${id}`);
              }}
              onBrowseMarketplace={() => {
                setActiveTab('MARKETPLACE');
                navigate('/buyer/marketplace');
              }}
            />
          )
        )}

        {activeTab === 'TRANSACTIONS' && <TransactionHistoryPage />}
        {activeTab === 'INVOICES' && <InvoicesPage />}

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
      {requestOrderProduct && (
        <RequestOrderModal
          isOpen={Boolean(requestOrderProduct)}
          onClose={() => setRequestOrderProduct(null)}
          product={requestOrderProduct}
        />
      )}
      {/* Phase 2 Floating Comparison Selection Tray & Modal */}
      {activeTab !== 'COMPARE' && (
        <>
          <ComparisonSelectionBar />
          <CompareListingsModal isOpen={isCompareModalOpen} onClose={closeCompareModal} />
        </>
      )}
    </div>
  );
}
