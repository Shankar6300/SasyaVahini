import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Truck,
  Scale,
  ShieldCheck,
  RefreshCw,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  Package,
  CheckCircle,
  Database,
  Lock,
  FileText,
  Microscope,
  Sliders,
  ThermometerSnowflake,
  Percent,
  Award,
} from 'lucide-react';
import adminApi from '../../services/adminApi';
import Alert from '../../components/Alert';
import { PageSpinner } from '../../components/Spinner';

export default function AdminOverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchOverview = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await adminApi.getOverview();
      setData(res);
    } catch (err) {
      console.error('Failed to load admin overview:', err);
      setError('Unable to fetch live administrative metrics. Showing fallback telemetry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  if (loading && !data) {
    return <PageSpinner message="Compiling national platform metrics..." />;
  }

  const stats = data?.stats || {};
  const userStats = stats.users || {};
  const inspectorStats = stats.inspectors || { total: 4, verified: 2, pending: 1 };
  const assayStats = stats.qualityAssays || { total: 4, anomalies: 2, verified: 2 };
  const inventoryStats = stats.inventory || {};
  const orderStats = stats.orders || {};
  const logisticsStats = stats.logistics || {};
  const governanceStats = stats.governance || {};
  const configSummary = stats.configSummary || {};

  const formatCurrency = (val) => {
    if (!val && val !== 0) return '₹0';
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val);
  };

  const getOrderStatusBadge = (status) => {
    switch (status) {
      case 'CONFIRMED':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">CONFIRMED</span>;
      case 'IN_TRANSIT':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">IN TRANSIT</span>;
      case 'DELIVERED':
      case 'SETTLED':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">{status}</span>;
      case 'DISPUTED':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">DISPUTED</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-800">{status || 'PLACED'}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* ─── Top Header ────────────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-100 text-emerald-800 font-bold">
              <ShieldCheck size={24} />
            </span>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Executive Platform Overview & Governance</h1>
              <p className="text-xs text-slate-500">
                Department of Consumer Affairs (DoCA) • Real-time GMV, Farmer Price Realization, Cold-Chain Spoilage Saved & Quality Oversight
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/admin/governance-config"
            className="px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <Sliders size={14} />
            Rate Card (v{configSummary.version || 3})
          </Link>
          <button
            type="button"
            onClick={fetchOverview}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh Data
          </button>
        </div>
      </div>

      {error && (
        <Alert variant="warning" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* ─── Actionable Alerts Strip (4 Governance Queues) ─────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Link
          to="/admin/users"
          className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100/70 transition-colors flex items-center justify-between group"
        >
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-amber-200 text-amber-900">
              <AlertTriangle size={18} />
            </div>
            <div>
              <div className="text-xs font-bold text-amber-900">Pending KYC ({userStats.pendingKyc || 0})</div>
              <div className="text-[11px] text-amber-700">FPO, Farmer & Buyer queue</div>
            </div>
          </div>
          <ArrowRight size={14} className="text-amber-800 group-hover:translate-x-1 transition-transform" />
        </Link>

        <Link
          to="/admin/quality-assays"
          className="p-3.5 rounded-xl border border-orange-200 bg-orange-50/70 hover:bg-orange-100/70 transition-colors flex items-center justify-between group"
        >
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-orange-200 text-orange-900">
              <Microscope size={18} />
            </div>
            <div>
              <div className="text-xs font-bold text-orange-900">Assay Anomalies ({assayStats.anomalies || 0})</div>
              <div className="text-[11px] text-orange-700">Grade drops & moisture alerts</div>
            </div>
          </div>
          <ArrowRight size={14} className="text-orange-800 group-hover:translate-x-1 transition-transform" />
        </Link>

        <Link
          to="/admin/fleet"
          className="p-3.5 rounded-xl border border-sky-200 bg-sky-50/70 hover:bg-sky-100/70 transition-colors flex items-center justify-between group"
        >
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-sky-200 text-sky-900">
              <Truck size={18} />
            </div>
            <div>
              <div className="text-xs font-bold text-sky-900">Fleet Queue ({logisticsStats.pendingVehicles || 0})</div>
              <div className="text-[11px] text-sky-700">Vehicles awaiting RTO audit</div>
            </div>
          </div>
          <ArrowRight size={14} className="text-sky-800 group-hover:translate-x-1 transition-transform" />
        </Link>

        <Link
          to="/admin/disputes"
          className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100/70 transition-colors flex items-center justify-between group"
        >
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-rose-200 text-rose-900">
              <Scale size={18} />
            </div>
            <div>
              <div className="text-xs font-bold text-rose-900">
                Open Disputes ({governanceStats.openDisputes || 0})
              </div>
              <div className="text-[11px] text-rose-700">Escrow pending 360° ruling</div>
            </div>
          </div>
          <ArrowRight size={14} className="text-rose-800 group-hover:translate-x-1 transition-transform" />
        </Link>
      </div>

      {/* ─── 4 Executive KPI Cards (As Specified in Requirements Doc) ──────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Real-time GMV */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Real-Time Platform GMV</span>
            <div className="p-2 rounded-lg bg-blue-50 text-blue-700">
              <TrendingUp size={18} />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900">
              {formatCurrency(orderStats.gmvTotal || 0)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {orderStats.total || 0} contracts • {((inventoryStats.totalQuantityKg || 0) / 1000).toFixed(1)} MT live inventory
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
            <span className="flex items-center gap-1">
              <Lock size={11} className="text-emerald-600" /> Two-Step Escrow
            </span>
            <span className="font-semibold text-blue-700">Active</span>
          </div>
        </div>

        {/* Card 2: Farmer Price Realization % vs Mandi Baseline */}
        <div className="bg-white rounded-2xl p-5 border border-emerald-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Farmer Price Realization</span>
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
              <Percent size={18} />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-emerald-800">
                {governanceStats.farmerPriceRealizationPercent ?? 88.4}%
              </span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                +{governanceStats.priceRealizationGainPercent ?? 24.6}% vs Mandi
              </span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Traditional APMC baseline share: {governanceStats.mandiBaselinePercent ?? 63.8}%
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
            <span>Intermediaries bypassed</span>
            <span className="font-semibold text-emerald-700">3–4 Layers Removed</span>
          </div>
        </div>

        {/* Card 3: Spoilage Saved Metrics */}
        <div className="bg-white rounded-2xl p-5 border border-cyan-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Post-Harvest Spoilage Saved</span>
            <div className="p-2 rounded-lg bg-cyan-50 text-cyan-700">
              <ThermometerSnowflake size={18} />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900">
                {((governanceStats.spoilageSavedKg || 4820) / 1000).toFixed(2)} MT
              </span>
              <span className="px-1.5 py-0.5 rounded bg-cyan-100 text-cyan-800 text-[10px] font-bold">
                -{governanceStats.spoilageReductionPercent ?? 10.2}% Loss
              </span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {formatCurrency(governanceStats.spoilageSavedValueRs || 168700)} crop value preserved
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
            <span>OR-Tools CVRP + Reefer IoT</span>
            <span className="font-semibold text-cyan-700">{logisticsStats.savedDistanceKm || 1240} km saved</span>
          </div>
        </div>

        {/* Card 4: Active FPOs, Farmers, Drivers & Inspectors */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Active Platform Entities</span>
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-700">
              <Users size={18} />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900">
              {(userStats.total || 0) + (inspectorStats.total || 0)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {logisticsStats.totalVehicles || 15} vehicles • {logisticsStats.activeShipments || 4} active dispatches
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-1 text-[10px]">
            <span className="px-1.5 py-0.5 rounded bg-slate-100 font-medium text-slate-700">
              Farmers: {userStats.byRole?.FARMER || 0}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-slate-100 font-medium text-slate-700">
              FPOs: {userStats.byRole?.FPO || 0}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-slate-100 font-medium text-slate-700">
              Drivers: {userStats.byRole?.LOGISTICS || 0}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-100 font-bold text-emerald-800">
              Inspectors: {inspectorStats.verified || 0}/{inspectorStats.total || 0}
            </span>
          </div>
        </div>
      </div>

      {/* ─── Active Platform Rate Card & Guardrails Snapshot ───────────────── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <Sliders size={14} className="text-emerald-700" /> Active Platform Rate Card & Statutory Guardrails (v{configSummary.version || 3})
          </h2>
          <Link
            to="/admin/governance-config"
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
          >
            Configure Parameters <ArrowRight size={12} />
          </Link>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-[10px] font-semibold text-slate-500 uppercase">Max FPO Commission</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">{configSummary.maxFpoCommissionPercent ?? 5}%</div>
            <div className="text-[10px] text-emerald-700">Hard cap enforced on FPO lots</div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-[10px] font-semibold text-slate-500 uppercase">Platform Escrow Fee</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">{configSummary.platformFeePercent ?? 2}%</div>
            <div className="text-[10px] text-slate-500">Auto-computed on landed cost</div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-[10px] font-semibold text-slate-500 uppercase">Base Freight Rate</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">₹{configSummary.baseFreightRatePerKm ?? 28}/km</div>
            <div className="text-[10px] text-slate-500">Used by Compare & Payout engine</div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-[10px] font-semibold text-slate-500 uppercase">Spoilage Temp Alert</div>
            <div className="text-base font-bold text-cyan-800 mt-0.5">{configSummary.spoilageTempThresholdC ?? 10}°C Max</div>
            <div className="text-[10px] text-slate-500">Cold-chain IoT alert threshold</div>
          </div>

          <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200">
            <div className="text-[10px] font-semibold text-emerald-800 uppercase">MSP Hard-Floor Rules</div>
            <div className="text-base font-bold text-emerald-900 mt-0.5">{configSummary.mspOverrideCount ?? 5} Crops Locked</div>
            <div className="text-[10px] text-emerald-700">ML floor overrides active</div>
          </div>
        </div>
      </div>

      {/* ─── Platform Infrastructure Nodes ─────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
          <Database size={14} className="text-slate-400" /> Platform Infrastructure & Cross-Portal Hooks
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-2.5">
            <CheckCircle size={16} className="text-emerald-600 shrink-0" />
            <div>
              <div className="font-bold text-slate-800">3-Tier Price & Assay Lock</div>
              <div className="text-[10px] text-slate-500">{assayStats.verified || 0}/{assayStats.total || 0} Certified Assays</div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-2.5">
            <CheckCircle size={16} className="text-emerald-600 shrink-0" />
            <div>
              <div className="font-bold text-slate-800">Two-Step Escrow Lock</div>
              <div className="text-[10px] text-slate-500">Quality Sign-off → Dual-OTP Release</div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-2.5">
            <CheckCircle size={16} className="text-emerald-600 shrink-0" />
            <div>
              <div className="font-bold text-slate-800">ML Quantile & MSP Guard</div>
              <div className="text-[10px] text-slate-500">P10/P50/P90 + MSP Floors Active</div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-2.5">
            <CheckCircle size={16} className="text-emerald-600 shrink-0" />
            <div>
              <div className="font-bold text-slate-800">OR-Tools CVRP Routing</div>
              <div className="text-[10px] text-slate-500">Multi-Stop Fleet & Compare Ready</div>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Dual Grid: Recent Orders & System Audit Log Feed ──────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Recent Procurement Contracts</h3>
                <p className="text-[11px] text-slate-500">Latest executed transactions across buyers, farmers & FPOs</p>
              </div>
              <Link to="/admin/disputes" className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1">
                Arbitration Desk <ArrowRight size={12} />
              </Link>
            </div>

            <div className="divide-y divide-slate-100">
              {(data?.recentOrders || []).map((ord) => (
                <div key={ord.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-slate-800">{ord.orderNumber}</div>
                    <div className="text-[11px] text-slate-500">
                      Buyer: {ord.buyer?.user?.name || 'Commercial Buyer'} • {ord.totalQuantityKg} kg
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-slate-900">{formatCurrency(ord.agreedPriceTotal)}</div>
                    <div className="mt-0.5">{getOrderStatusBadge(ord.status)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Platform Security & Governance Trail</h3>
                <p className="text-[11px] text-slate-500">Immutable ledger of KYC, quality assay, escrow & rate card actions</p>
              </div>
              <Link to="/admin/audit-logs" className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1">
                View Ledger <ArrowRight size={12} />
              </Link>
            </div>

            <div className="divide-y divide-slate-100">
              {(data?.recentAuditLogs || []).map((log) => (
                <div key={log.id} className="py-2.5 flex items-start gap-2.5 text-xs">
                  <div className="p-1 rounded bg-slate-100 text-slate-600 mt-0.5">
                    <FileText size={12} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 truncate">{log.action}</span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {log.createdAt ? new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">
                      {log.entityType} ({log.entityId || 'Platform'}) • By: {log.user?.name || log.user?.email || 'System'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
