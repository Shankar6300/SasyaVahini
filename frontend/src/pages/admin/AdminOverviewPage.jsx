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
  Database,
  Lock,
  FileText,
  Microscope,
  Sliders,
  ThermometerSnowflake,
  Percent,
  CheckCircle,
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
      setError(err.message || 'Unable to load live PostgreSQL metrics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  if (loading && !data) {
    return <PageSpinner message="Loading live PostgreSQL governance metrics..." />;
  }

  const stats = data?.stats || {};
  const userStats = stats.users || {};
  const unverifiedBreakdown = userStats.unverifiedBreakdown || {};
  const inspectorStats = stats.inspectors || { total: 0, verified: 0, pending: 0 };
  const assayStats = stats.qualityAssays || { total: 0, anomalies: 0, pendingAudit: 0, verified: 0 };
  const inventoryStats = stats.inventory || { totalListings: 0, totalQuantityKg: 0 };
  const orderStats = stats.orders || { total: 0, gmvTotal: 0 };
  const logisticsStats = stats.logistics || {
    totalVehicles: 0,
    pendingVehicles: 0,
    verifiedVehicles: 0,
    vehicleSpecsCount: 0,
    totalShipments: 0,
    activeShipments: 0,
    savedDistanceKm: 0,
  };
  const governanceStats = stats.governance || {
    openDisputes: 0,
    farmerPriceRealizationPercent: 0,
    spoilageSavedKg: 0,
  };
  const configSummary = stats.configSummary || { configured: false };

  const formatCurrency = (val) => {
    const num = Number(val || 0);
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(num);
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
                Department of Consumer Affairs (DoCA) • Live PostgreSQL platform metrics, onboarding approvals & rate card governance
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
            {configSummary.configured ? `Rate Card (v${configSummary.version})` : 'Configure Rate Card'}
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
        <Alert variant="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* ─── Actionable Alerts Strip (Live DB Queues) ──────────────────────── */}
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
              <div className="text-xs font-bold text-amber-900">Unverified Users ({userStats.pendingKyc || 0})</div>
              <div className="text-[11px] text-amber-700">
                Drivers: {unverifiedBreakdown.drivers || 0} • FPOs: {unverifiedBreakdown.fpos || 0}
              </div>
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
              <div className="text-xs font-bold text-orange-900">
                Assay Queue ({(assayStats.pendingAudit || 0) + (assayStats.anomalies || 0)})
              </div>
              <div className="text-[11px] text-orange-700">
                {assayStats.anomalies || 0} anomalies • {inspectorStats.pending || 0} pending inspectors
              </div>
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
              <div className="text-[11px] text-sky-700">
                {logisticsStats.verifiedVehicles || 0}/{logisticsStats.totalVehicles || 0} vehicles verified
              </div>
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
              <div className="text-[11px] text-rose-700">Escrow & Ticket Arbitration</div>
            </div>
          </div>
          <ArrowRight size={14} className="text-rose-800 group-hover:translate-x-1 transition-transform" />
        </Link>
      </div>

      {/* ─── 4 Executive KPI Cards (Strict PostgreSQL Values) ─────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Platform GMV (Orders)</span>
            <div className="p-2 rounded-lg bg-blue-50 text-blue-700">
              <TrendingUp size={18} />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900">{formatCurrency(orderStats.gmvTotal || 0)}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {orderStats.total || 0} orders • {((inventoryStats.totalQuantityKg || 0) / 1000).toFixed(2)} MT ({inventoryStats.totalListings || 0} listings)
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
            <span className="flex items-center gap-1">
              <Lock size={11} className="text-emerald-600" /> Escrow Ledger
            </span>
            <span className="font-semibold text-blue-700">PostgreSQL Live</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-emerald-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Farmer Price Realization</span>
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
              <Percent size={18} />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-emerald-800">
              {governanceStats.farmerPriceRealizationPercent ? `${governanceStats.farmerPriceRealizationPercent}%` : '—'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {orderStats.total > 0 ? 'Computed from settled payments' : 'No settled orders in database yet'}
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
            <span>Settled Payout Ratio</span>
            <span className="font-semibold text-emerald-700">{orderStats.total || 0} Orders</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-cyan-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Cold-Chain & Route Savings</span>
            <div className="p-2 rounded-lg bg-cyan-50 text-cyan-700">
              <ThermometerSnowflake size={18} />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900">
              {((governanceStats.spoilageSavedKg || 0) / 1000).toFixed(2)} MT
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {logisticsStats.totalShipments || 0} total shipments • {logisticsStats.activeShipments || 0} in transit
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
            <span>Distance Optimized</span>
            <span className="font-semibold text-cyan-700">{logisticsStats.savedDistanceKm || 0} km</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Registered Database Users</span>
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-700">
              <Users size={18} />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900">{userStats.total || 0}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {logisticsStats.totalVehicles || 0} vehicles • {inspectorStats.total || 0} inspectors • {logisticsStats.vehicleSpecsCount || 0} specs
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
              Buyers: {userStats.byRole?.BUYER || 0}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-slate-100 font-medium text-slate-700">
              Logistics: {userStats.byRole?.LOGISTICS || 0}
            </span>
          </div>
        </div>
      </div>

      {/* ─── Database PlatformConfig & VehicleSpec Snapshot ────────────────── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <Sliders size={14} className="text-emerald-700" />
            Platform Rate Card (PostgreSQL Table)
            {configSummary.configured ? ` — v${configSummary.version}` : ' — Not Yet Configured'}
          </h2>
          <Link
            to="/admin/governance-config"
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
          >
            Manage PlatformConfig & VehicleSpecs <ArrowRight size={12} />
          </Link>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-[10px] font-semibold text-slate-500 uppercase">Base Freight Rate</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {configSummary.baseFreightRatePerKm !== null && configSummary.baseFreightRatePerKm !== undefined
                ? `₹${configSummary.baseFreightRatePerKm}/km`
                : 'Not Set'}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-[10px] font-semibold text-slate-500 uppercase">Platform Fee (platformFeePct)</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {configSummary.platformFeePct !== null && configSummary.platformFeePct !== undefined
                ? `${(configSummary.platformFeePct * 100).toFixed(2)}% (${configSummary.platformFeePct})`
                : 'Not Set'}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-[10px] font-semibold text-slate-500 uppercase">Max FPO Commission</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {configSummary.maxFpoCommissionPercent !== null && configSummary.maxFpoCommissionPercent !== undefined
                ? `${configSummary.maxFpoCommissionPercent}%`
                : 'Not Set'}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-[10px] font-semibold text-slate-500 uppercase">VehicleSpec Classes</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {logisticsStats.vehicleSpecsCount || 0} Defined
            </div>
          </div>

          <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200">
            <div className="text-[10px] font-semibold text-emerald-800 uppercase">MSP Floor Overrides</div>
            <div className="text-base font-bold text-emerald-900 mt-0.5">
              {configSummary.mspOverrideCount || 0} Active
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
                <h3 className="text-sm font-bold text-slate-900">Recent Orders</h3>
                <p className="text-[11px] text-slate-500">Live records from PostgreSQL Order table</p>
              </div>
              <Link to="/admin/disputes" className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1">
                Arbitration Desk <ArrowRight size={12} />
              </Link>
            </div>

            {(data?.recentOrders || []).length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No orders recorded in PostgreSQL yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recentOrders.map((ord) => (
                  <div key={ord.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-slate-800">{ord.orderNumber}</div>
                      <div className="text-[11px] text-slate-500">
                        Buyer: {ord.buyer?.user?.name || '—'} • {ord.totalQuantityKg} kg
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-slate-900">{formatCurrency(ord.agreedPriceTotal)}</div>
                      <div className="mt-0.5">{getOrderStatusBadge(ord.status)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Recent Audit Logs</h3>
                <p className="text-[11px] text-slate-500">Live records from PostgreSQL AuditLog table</p>
              </div>
              <Link to="/admin/audit-logs" className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1">
                View Ledger <ArrowRight size={12} />
              </Link>
            </div>

            {(data?.recentAuditLogs || []).length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No audit log events recorded in PostgreSQL yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recentAuditLogs.map((log) => (
                  <div key={log.id} className="py-2.5 flex items-start gap-2.5 text-xs">
                    <div className="p-1 rounded bg-slate-100 text-slate-600 mt-0.5">
                      <FileText size={12} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 truncate">{log.action}</span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {log.createdAt ? new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {log.entityType} ({log.entityId || 'Platform'}) • By: {log.user?.name || log.user?.email || 'System'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
