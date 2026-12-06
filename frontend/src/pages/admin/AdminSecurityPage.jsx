import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Activity,
  Users,
  Truck,
  Scale,
  RefreshCw,
  ArrowRight,
  Lock,
  UserPlus,
  FileText,
  Download,
  Search,
  Eye,
  X,
  CheckCircle,
  AlertOctagon,
  Database,
} from 'lucide-react';
import adminApi from '../../services/adminApi';
import { useAuth } from '../../context/AuthContext';
import Alert from '../../components/Alert';
import { PageSpinner } from '../../components/Spinner';

const formatCurrency = (val) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(
    Number(val || 0),
  );

export default function AdminSecurityPage() {
  const { user: currentUser } = useAuth();
  const [overview, setOverview] = useState(null);
  const [admins, setAdmins] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Financial override & security audit filters
  const [logCategory, setLogCategory] = useState('ALL'); // 'ALL' | 'FINANCIAL_OVERRIDES' | 'SECURITY'
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [inspectLog, setInspectLog] = useState(null);

  // Add Admin modal
  const [showAddAdmin, setShowAddAdmin] = useState(false);
  const [newAdmin, setNewAdmin] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    designation: 'Governance Officer',
  });

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 250);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [ovRes, adminsRes, logsRes] = await Promise.all([
        adminApi.getOverview(),
        adminApi.getAdmins(),
        adminApi.getAuditLogs({ category: logCategory, search: debouncedSearch || undefined }),
      ]);
      setOverview(ovRes);
      setAdmins(Array.isArray(adminsRes) ? adminsRes : []);
      setLogs(logsRes?.logs || []);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to load security & health telemetry.' });
    } finally {
      setLoading(false);
    }
  }, [logCategory, debouncedSearch]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    if (!newAdmin.name.trim() || !newAdmin.email.trim() || !newAdmin.phone.trim() || newAdmin.password.length < 8) {
      setFeedback({ type: 'error', message: 'All fields are required (password minimum 8 characters).' });
      return;
    }
    try {
      setActionLoading(true);
      const res = await adminApi.createAdmin(newAdmin);
      setFeedback({ type: 'success', message: res?.message || 'Admin account created.' });
      setShowAddAdmin(false);
      setNewAdmin({ name: '', email: '', phone: '', password: '', designation: 'Governance Officer' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to create Admin account.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleAdminStatus = async (adm, targetStatus) => {
    try {
      setActionLoading(true);
      const res = await adminApi.updateAdminStatus(adm.id, { status: targetStatus });
      setFeedback({ type: 'success', message: res?.message || `Updated ${adm.name} to ${targetStatus}.` });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to update Admin role status.' });
    } finally {
      setActionLoading(false);
    }
  };

  const exportCsv = () => {
    const header = 'Timestamp,Action,Entity,EntityID,Actor,Email,Role\n';
    const rows = logs
      .map(
        (l) =>
          `"${l.createdAt || ''}","${l.action}","${l.entityType}","${l.entityId}","${l.user?.name || 'System'}","${l.user?.email || '—'}","${l.user?.role || '—'}"`,
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `admin-financial-overrides-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !overview) {
    return <PageSpinner message="Loading System Security & Platform Health..." />;
  }

  const health = overview?.health || {};
  const stats = overview?.stats || {};
  const onboarding = stats.onboarding || {};
  const fleet = stats.fleet || {};
  const escrow = stats.escrow || {};

  return (
    <div className="space-y-6">
      {/* ─── Header ──────────────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2.5">
          <span className="p-2 rounded-xl bg-emerald-100 text-emerald-800">
            <ShieldCheck size={24} />
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900">System Security &amp; Access Management</h1>
            <p className="text-xs text-slate-500">
              Manage administrator roles, monitor live platform health, and track financial override records.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddAdmin(true)}
            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            <UserPlus size={14} /> Add Admin Role
          </button>
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
          {feedback.message}
        </Alert>
      )}

      {/* ─── Platform Health & Core Queues Summary ───────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-emerald-200 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Platform Health</span>
            <Activity size={16} className="text-emerald-600" />
          </div>
          <div className="text-lg font-bold text-emerald-800 flex items-center gap-1.5">
            <Database size={16} />
            {health.database === 'CONNECTED' ? 'Operational' : 'Check DB'}
          </div>
          <div className="text-[11px] text-slate-500">
            DB Latency: {health.dbLatencyMs ?? '—'} ms • Uptime: {health.uptimeSeconds ?? 0}s
          </div>
        </div>

        <Link
          to="/admin/users"
          className="bg-white rounded-2xl p-4 border border-amber-200 hover:bg-amber-50/40 shadow-sm space-y-2 transition group"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-amber-800">
            <span>Onboarding &amp; KYC Queue</span>
            <Users size={16} />
          </div>
          <div className="text-2xl font-bold text-slate-900">{onboarding.pendingKyc || 0}</div>
          <div className="text-[11px] text-slate-500 flex items-center justify-between">
            <span>{onboarding.totalStakeholders || 0} total partners registered</span>
            <ArrowRight size={13} className="group-hover:translate-x-1 transition-transform" />
          </div>
        </Link>

        <Link
          to="/admin/fleet"
          className="bg-white rounded-2xl p-4 border border-sky-200 hover:bg-sky-50/40 shadow-sm space-y-2 transition group"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-sky-800">
            <span>Fleet &amp; Driver Eligibility</span>
            <Truck size={16} />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {(fleet.pendingVehicles || 0) + (fleet.pendingDrivers || 0)}
          </div>
          <div className="text-[11px] text-slate-500 flex items-center justify-between">
            <span>
              {fleet.pendingVehicles || 0} vehicles • {fleet.pendingDrivers || 0} drivers pending
            </span>
            <ArrowRight size={13} className="group-hover:translate-x-1 transition-transform" />
          </div>
        </Link>

        <Link
          to="/admin/disputes"
          className="bg-white rounded-2xl p-4 border border-rose-200 hover:bg-rose-50/40 shadow-sm space-y-2 transition group"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-rose-800">
            <span>Payment &amp; Escrow Resolution</span>
            <Scale size={16} />
          </div>
          <div className="text-2xl font-bold text-slate-900">{escrow.openDisputes || 0} Open</div>
          <div className="text-[11px] text-slate-500 flex items-center justify-between">
            <span>Held: {formatCurrency(escrow.heldAmount || 0)}</span>
            <ArrowRight size={13} className="group-hover:translate-x-1 transition-transform" />
          </div>
        </Link>
      </div>

      {/* ─── Admin Roles & Access Control Table ──────────────────────────── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Lock size={15} className="text-emerald-700" />
              Administrator Accounts &amp; Role Access ({admins.length})
            </h2>
            <p className="text-xs text-slate-500">Only ACTIVE Admin accounts may access this isolated portal.</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-2.5 px-4">Administrator</th>
                <th className="py-2.5 px-4">Email &amp; Phone</th>
                <th className="py-2.5 px-4">Department / Designation</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Access Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {admins.map((adm) => {
                const isSelf = adm.id === currentUser?.id;
                return (
                  <tr key={adm.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-bold text-slate-900">
                      {adm.name} {isSelf && <span className="text-[10px] text-emerald-700">(You)</span>}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">
                      <div>{adm.email}</div>
                      <div className="text-[11px] text-slate-400">{adm.phone}</div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">
                      {adm.adminProfile?.department || 'DoCA'} • {adm.adminProfile?.designation || 'Administrator'}
                    </td>
                    <td className="py-2.5 px-4">
                      {adm.status === 'ACTIVE' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                          <CheckCircle size={11} /> ACTIVE
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800">
                          <AlertOctagon size={11} /> {adm.status}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {isSelf ? (
                        <span className="text-[11px] text-slate-400 italic">Current Session</span>
                      ) : adm.status === 'ACTIVE' ? (
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => handleToggleAdminStatus(adm, 'SUSPENDED')}
                          className="px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold border border-rose-200"
                        >
                          Revoke Access
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => handleToggleAdminStatus(adm, 'ACTIVE')}
                          className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                        >
                          Restore Access
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── Basic Record of Financial Overrides & Security Events ───────── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <FileText size={15} className="text-emerald-700" />
              Financial Overrides &amp; Security Audit Record
            </h2>
            <p className="text-xs text-slate-500">
              Chronological record of escrow overrides, releases, refunds, KYC approvals, and admin role changes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: 'ALL', label: 'All Events' },
              { key: 'FINANCIAL_OVERRIDES', label: 'Financial Overrides & Escrow' },
              { key: 'SECURITY', label: 'Security & Roles' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setLogCategory(tab.key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                  logCategory === tab.key
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}

            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search actor or entity ID..."
                className="pl-7 pr-2.5 py-1 text-xs rounded-lg border border-slate-200 w-44"
              />
            </div>

            <button
              type="button"
              onClick={exportCsv}
              className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1"
            >
              <Download size={12} /> CSV
            </button>
          </div>
        </div>

        {logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No financial override or security events recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-4">Entity</th>
                  <th className="py-2.5 px-4">Actor</th>
                  <th className="py-2.5 px-4">Summary</th>
                  <th className="py-2.5 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                      {log.createdAt ? new Date(log.createdAt).toLocaleString('en-IN') : '—'}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-800">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="font-semibold text-slate-800">{log.entityType}</span>
                      <div className="text-[10px] font-mono text-slate-400 truncate max-w-[160px]">{log.entityId}</div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-800">{log.user?.name || 'System'}</div>
                      <div className="text-[10px] text-slate-400">{log.user?.email || '—'}</div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {log.metadata?.action || log.metadata?.verdict || log.metadata?.remarks || '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setInspectLog(log)}
                        className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Eye size={12} /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ─── Add Admin Role Modal ────────────────────────────────────────── */}
      {showAddAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <form onSubmit={handleCreateAdmin} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Create New Administrator Role</h3>
              <button type="button" onClick={() => setShowAddAdmin(false)} className="text-slate-400 hover:text-slate-700">
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Full Name *</label>
                <input
                  required
                  value={newAdmin.name}
                  onChange={(e) => setNewAdmin({ ...newAdmin, name: e.target.value })}
                  placeholder="e.g. Ops Admin"
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Email Address *</label>
                <input
                  required
                  type="email"
                  value={newAdmin.email}
                  onChange={(e) => setNewAdmin({ ...newAdmin, email: e.target.value })}
                  placeholder="ops@sasyavahini.in"
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Phone Number *</label>
                <input
                  required
                  value={newAdmin.phone}
                  onChange={(e) => setNewAdmin({ ...newAdmin, phone: e.target.value })}
                  placeholder="+919800000010"
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Designation</label>
                <input
                  value={newAdmin.designation}
                  onChange={(e) => setNewAdmin({ ...newAdmin, designation: e.target.value })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Initial Password * (min 8 chars)</label>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={newAdmin.password}
                  onChange={(e) => setNewAdmin({ ...newAdmin, password: e.target.value })}
                  placeholder="••••••••"
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddAdmin(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                {actionLoading ? 'Creating...' : 'Create Admin Account'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ─── Audit Log Details Modal ─────────────────────────────────────── */}
      {inspectLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Override &amp; Security Event Details</h3>
              <button type="button" onClick={() => setInspectLog(null)} className="text-slate-400 hover:text-slate-700">
                <X size={16} />
              </button>
            </div>
            <pre className="p-3 rounded-xl bg-slate-900 text-emerald-300 text-[11px] overflow-x-auto max-h-80">
              {JSON.stringify(inspectLog, null, 2)}
            </pre>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInspectLog(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
