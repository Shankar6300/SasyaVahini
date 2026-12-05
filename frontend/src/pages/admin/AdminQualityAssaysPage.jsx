import React, { useState, useEffect, useCallback } from 'react';
import {
  Microscope,
  UserCheck,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Clock,
  RefreshCw,
  Search,
  Eye,
  ShieldCheck,
  Droplets,
  Camera,
  Plus,
  BadgeCheck,
  TrendingDown,
  FileCheck,
} from 'lucide-react';
import adminApi from '../../services/adminApi';
import Alert from '../../components/Alert';

export default function AdminQualityAssaysPage() {
  const [activeTab, setActiveTab] = useState('assays'); // 'assays' | 'inspectors'
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Quality Assays state
  const [assays, setAssays] = useState([]);
  const [assayStats, setAssayStats] = useState({ total: 0, flaggedAnomalies: 0, pendingAudit: 0, auditVerified: 0, gradeDowngrades: 0 });
  const [thresholds, setThresholds] = useState({ maxMoistureTolerancePercent: null, maxForeignMatterPercent: null });
  const [auditFilter, setAuditFilter] = useState('ALL');
  const [anomalyOnly, setAnomalyOnly] = useState(false);
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [inspectedAssay, setInspectedAssay] = useState(null);
  const [auditNotes, setAuditNotes] = useState('');

  // Field Inspectors state
  const [inspectors, setInspectors] = useState([]);
  const [inspectorStats, setInspectorStats] = useState({ total: 0, verified: 0, pending: 0, suspended: 0 });
  const [inspectorStatusFilter, setInspectorStatusFilter] = useState('ALL');
  const [showAddInspector, setShowAddInspector] = useState(false);
  const [newInspector, setNewInspector] = useState({
    name: '',
    email: '',
    phone: '',
    organization: '',
    inspectorType: 'THIRD_PARTY_LAB',
    certificationNo: '',
    assignedDistricts: '',
    cropsCertified: '',
  });

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [assayRes, inspRes] = await Promise.all([
        adminApi.getQualityAssays({
          auditStatus: auditFilter,
          sourceType: sourceFilter,
          anomalyOnly: anomalyOnly ? 'true' : undefined,
          search: searchTerm,
        }),
        adminApi.getInspectors({
          status: inspectorStatusFilter,
          search: searchTerm,
        }),
      ]);

      if (assayRes) {
        setAssays(assayRes.assays || []);
        setAssayStats(assayRes.stats || {});
        if (assayRes.thresholds) setThresholds(assayRes.thresholds);
      }
      if (inspRes) {
        setInspectors(inspRes.inspectors || []);
        setInspectorStats(inspRes.stats || {});
      }
    } catch (err) {
      console.error('Failed to load quality assay & inspector console:', err);
      setFeedback({ type: 'error', message: err.message || 'Failed to retrieve quality assay audit data.' });
    } finally {
      setLoading(false);
    }
  }, [auditFilter, anomalyOnly, sourceFilter, inspectorStatusFilter, searchTerm]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleAuditAssay = async (assayId, targetAuditStatus) => {
    try {
      setActionLoading(true);
      await adminApi.auditQualityAssay(assayId, {
        auditStatus: targetAuditStatus,
        adminAuditNotes: auditNotes || `Admin quality audit verdict: ${targetAuditStatus}`,
      });
      setFeedback({
        type: 'success',
        message: `Assay report updated to ${targetAuditStatus.replace(/_/g, ' ')}.`,
      });
      setInspectedAssay(null);
      setAuditNotes('');
      await fetchData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to update assay audit status.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleInspectorStatus = async (inspector, targetStatus) => {
    try {
      setActionLoading(true);
      await adminApi.updateInspectorStatus(inspector.id, {
        verificationStatus: targetStatus,
        verificationNotes:
          targetStatus === 'VERIFIED'
            ? 'Verified by Admin: Field grading credentials & meter calibration active.'
            : `Inspector marked ${targetStatus} by DoCA Compliance Audit.`,
      });
      setFeedback({
        type: 'success',
        message: `Inspector ${inspector.name} status updated to ${targetStatus}.`,
      });
      await fetchData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Inspector update failed.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateInspector = async (e) => {
    e.preventDefault();
    if (!newInspector.name.trim() || !newInspector.certificationNo.trim()) {
      setFeedback({ type: 'error', message: 'Name and Certification Number are required.' });
      return;
    }
    try {
      setActionLoading(true);
      await adminApi.createInspector(newInspector);
      setFeedback({
        type: 'success',
        message: `Field Quality Inspector ${newInspector.name} accredited and activated.`,
      });
      setShowAddInspector(false);
      setNewInspector({
        name: '',
        email: '',
        phone: '',
        organization: '',
        inspectorType: 'THIRD_PARTY_LAB',
        certificationNo: '',
        assignedDistricts: '',
        cropsCertified: '',
      });
      await fetchData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to register inspector.' });
    } finally {
      setActionLoading(false);
    }
  };

  const getAuditBadge = (status) => {
    switch (status) {
      case 'AUDIT_VERIFIED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
            <CheckCircle size={12} /> AUDIT VERIFIED
          </span>
        );
      case 'FLAGGED_ANOMALY':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800">
            <AlertTriangle size={12} /> ANOMALY FLAGGED
          </span>
        );
      case 'ESCALATED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-800">
            <XCircle size={12} /> ESCALATED
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
            <Clock size={12} /> PENDING AUDIT
          </span>
        );
    }
  };

  const getInspectorBadge = (status) => {
    switch (status) {
      case 'VERIFIED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
            <BadgeCheck size={12} /> VERIFIED BY ADMIN
          </span>
        );
      case 'SUSPENDED':
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800">
            <XCircle size={12} /> {status}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
            <Clock size={12} /> PENDING CERT
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* ─── Header ────────────────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <span className="p-2 rounded-xl bg-emerald-100 text-emerald-800 font-bold">
            <Microscope size={24} />
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Quality Assay Audit & Field Inspector Console</h1>
            <p className="text-xs text-slate-500">
              Monitor farm-gate moisture & photo assay reports, flag sharp grade downgrades, and certify authorized field graders
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('inspectors');
              setShowAddInspector(true);
            }}
            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            <Plus size={14} /> Certify Field Inspector
          </button>
          <button
            type="button"
            onClick={fetchData}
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

      {/* ─── 4 KPI Cards ────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div
          onClick={() => {
            setActiveTab('assays');
            setAnomalyOnly(true);
          }}
          className="bg-rose-50/70 rounded-xl p-4 border border-rose-200 shadow-sm cursor-pointer hover:bg-rose-100/70 transition"
        >
          <div className="flex items-center justify-between text-rose-800 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Assay Anomalies</span>
            <AlertTriangle size={16} />
          </div>
          <div className="text-2xl font-bold text-rose-900">{assayStats.flaggedAnomalies || 0}</div>
          <div className="text-[11px] text-rose-700 mt-0.5">
            {thresholds?.maxMoistureTolerancePercent != null
              ? `Moisture > ${thresholds.maxMoistureTolerancePercent}% or 2-tier drop`
              : 'Configure thresholds in Platform Config'}
          </div>
        </div>

        <div
          onClick={() => {
            setActiveTab('assays');
            setAnomalyOnly(false);
          }}
          className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm cursor-pointer hover:bg-slate-50 transition"
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Grade Downgrades</span>
            <TrendingDown size={16} className="text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{assayStats.gradeDowngrades || 0}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Assumed vs Verified grade shifts</div>
        </div>

        <div
          onClick={() => setActiveTab('assays')}
          className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm cursor-pointer hover:bg-slate-50 transition"
        >
          <div className="flex items-center justify-between text-emerald-700 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Audited Clean</span>
            <FileCheck size={16} />
          </div>
          <div className="text-2xl font-bold text-slate-900">{assayStats.auditVerified || 0} / {assayStats.total || 0}</div>
          <div className="text-[11px] text-emerald-700 mt-0.5">Certificates verified by DoCA</div>
        </div>

        <div
          onClick={() => setActiveTab('inspectors')}
          className="bg-white rounded-xl p-4 border border-sky-200 shadow-sm cursor-pointer hover:bg-sky-50/40 transition"
        >
          <div className="flex items-center justify-between text-sky-700 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Field Inspectors</span>
            <UserCheck size={16} />
          </div>
          <div className="text-2xl font-bold text-slate-900">{inspectorStats.verified || 0} / {inspectorStats.total || 0}</div>
          <div className="text-[11px] text-sky-700 mt-0.5">{inspectorStats.pending || 0} awaiting certification</div>
        </div>
      </div>

      {/* ─── Tabs & Filters Bar ─────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
            <button
              type="button"
              onClick={() => setActiveTab('assays')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'assays' ? 'bg-emerald-700 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Microscope size={14} /> Farm-Gate Assay Feed ({assayStats.total || 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('inspectors')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'inspectors' ? 'bg-emerald-700 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <UserCheck size={14} /> Field Quality Inspectors ({inspectorStats.total || 0})
            </button>
          </div>

          <div className="relative w-full lg:w-72">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder={activeTab === 'assays' ? 'Search cert #, crop, order, inspector...' : 'Search inspector, cert #, district...'}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="form-input pl-8 py-1.5 text-xs w-full rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {activeTab === 'assays' ? (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
            <button
              type="button"
              onClick={() => setAnomalyOnly(!anomalyOnly)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                anomalyOnly ? 'bg-rose-600 text-white border-rose-600' : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
              }`}
            >
              {anomalyOnly ? '✓ Showing Anomalies Only' : 'Highlight Anomalies Only'}
            </button>

            {['ALL', 'DIRECT_ORDER', 'FPO_LOT'].map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setSourceFilter(src)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                  sourceFilter === src ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {src === 'ALL' ? 'All Sources' : src.replace('_', ' ')}
              </button>
            ))}

            {['ALL', 'FLAGGED_ANOMALY', 'PENDING_AUDIT', 'AUDIT_VERIFIED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setAuditFilter(st)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                  auditFilter === st ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st === 'ALL' ? 'Any Audit State' : st.replace(/_/g, ' ')}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
            {['ALL', 'PENDING', 'VERIFIED', 'SUSPENDED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setInspectorStatusFilter(st)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                  inspectorStatusFilter === st ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st === 'ALL' ? 'All Inspectors' : st}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: FARM-GATE QUALITY ASSAY AUDIT FEED                           */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'assays' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-slate-500">
              <RefreshCw size={24} className="animate-spin mx-auto mb-2 text-emerald-600" />
              <p className="text-xs">Loading quality assay reports...</p>
            </div>
          ) : assays.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              <CheckCircle size={32} className="mx-auto text-emerald-600 mb-2" />
              <p className="font-semibold text-sm">No matching quality assay records.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Certificate & Order</th>
                    <th className="py-3 px-4">Crop & Parties</th>
                    <th className="py-3 px-4">3-Tier Grade & Price Lock</th>
                    <th className="py-3 px-4">Moisture & Foreign Matter</th>
                    <th className="py-3 px-4">Anomaly Signals</th>
                    <th className="py-3 px-4">Audit Status</th>
                    <th className="py-3 px-4 text-right">DoCA Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assays.map((a) => {
                    const hasAnomaly = (a.anomalyFlags || []).length > 0;
                    const downgraded = a.assumedGrade !== a.assignedGrade;
                    return (
                      <tr key={a.id} className={`hover:bg-slate-50/80 transition ${hasAnomaly ? 'bg-rose-50/20' : ''}`}>
                        <td className="py-3 px-4">
                          <div className="font-bold font-mono text-slate-900">{a.certificateCode}</div>
                          <div className="text-[10px] text-slate-500">
                            {a.sourceType === 'FPO_LOT' ? 'FPO Lot' : 'Direct Order'}: <span className="font-semibold">{a.orderNumber}</span>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800">{a.cropName} ({a.quantityKg} kg)</div>
                          <div className="text-[11px] text-slate-500">{a.supplierName} → {a.buyerName}</div>
                          <div className="text-[10px] text-slate-400">Inspector: {a.inspectorName}</div>
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1 font-bold">
                            <span className="text-slate-600">{a.assumedGrade}</span>
                            <span>→</span>
                            <span className={downgraded ? 'text-rose-700' : 'text-emerald-700'}>{a.assignedGrade}</span>
                          </div>
                          <div className="text-[11px] text-slate-600">
                            Locked: <strong className="text-slate-900">₹{a.lockedUnitPrice}/kg</strong> (A:₹{a.gradePrices?.GRADE_A} B:₹{a.gradePrices?.GRADE_B} C:₹{a.gradePrices?.GRADE_C})
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <div className={`font-bold flex items-center gap-1 ${a.moisturePercent > thresholds.maxMoistureTolerancePercent ? 'text-rose-700' : 'text-slate-800'}`}>
                            <Droplets size={12} /> {a.moisturePercent}% moisture
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Foreign Matter: {a.foreignMatterPercent}% • Photos: {(a.photoUrls || []).length}
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          {hasAnomaly ? (
                            <div className="flex flex-wrap gap-1 max-w-[200px]">
                              {a.anomalyFlags.map((flag) => (
                                <span key={flag} className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[9px] font-bold">
                                  {flag.replace(/_/g, ' ')}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[11px] text-emerald-700 font-semibold">Within Guardrails ✓</span>
                          )}
                        </td>

                        <td className="py-3 px-4">{getAuditBadge(a.auditStatus)}</td>

                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setInspectedAssay(a);
                              setAuditNotes(a.adminAuditNotes || '');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Eye size={12} /> Audit Report
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* TAB 2: AUTHORIZED FIELD QUALITY INSPECTORS                          */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'inspectors' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-4">Inspector & Organization</th>
                  <th className="py-3 px-4">Accreditation & Role</th>
                  <th className="py-3 px-4">Districts & Crops</th>
                  <th className="py-3 px-4">Assays / Anomaly Rate</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">DoCA Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {inspectors.map((insp) => {
                  const anomalyPct = insp.totalAssaysConducted > 0
                    ? ((insp.anomalyCount / insp.totalAssaysConducted) * 100).toFixed(1)
                    : '0.0';
                  return (
                    <tr key={insp.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{insp.name}</div>
                        <div className="text-[11px] text-slate-500">{insp.organization}</div>
                        <div className="text-[10px] text-slate-400">{insp.email} • {insp.phone}</div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-slate-800">{insp.certificationNo}</div>
                        <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold">
                          {insp.inspectorType}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800">{(insp.assignedDistricts || []).join(', ')}</div>
                        <div className="text-[11px] text-slate-500">Crops: {(insp.cropsCertified || []).join(', ')}</div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{insp.totalAssaysConducted} assays</div>
                        <div className={`text-[11px] font-semibold ${Number(anomalyPct) > 10 ? 'text-rose-700' : 'text-slate-500'}`}>
                          {insp.anomalyCount} anomalies ({anomalyPct}%)
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div>{getInspectorBadge(insp.verificationStatus)}</div>
                        <div className="text-[10px] text-slate-400 max-w-[180px] truncate mt-0.5" title={insp.verificationNotes}>
                          {insp.verificationNotes}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {insp.verificationStatus !== 'VERIFIED' && (
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => handleInspectorStatus(insp, 'VERIFIED')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                            >
                              Verify
                            </button>
                          )}
                          {insp.verificationStatus !== 'SUSPENDED' && (
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => handleInspectorStatus(insp, 'SUSPENDED')}
                              className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold border border-rose-200"
                            >
                              Suspend
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── Assay Inspection Modal ────────────────────────────────────────── */}
      {inspectedAssay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck size={18} className="text-emerald-700" />
                  Farm-Gate Quality Assay Inspection ({inspectedAssay.certificateCode})
                </h3>
                <p className="text-xs text-slate-500">
                  {inspectedAssay.cropName} • {inspectedAssay.quantityKg} kg • {inspectedAssay.district}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedAssay(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            {/* 3-Tier Price Lock Breakdown */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
              <div className="font-bold text-slate-800">3-Tier Price Matrix & Certified Grade Lock</div>
              <div className="grid grid-cols-3 gap-2">
                {['GRADE_A', 'GRADE_B', 'GRADE_C'].map((g) => {
                  const active = inspectedAssay.assignedGrade === g;
                  return (
                    <div
                      key={g}
                      className={`p-2.5 rounded-lg border text-center ${
                        active ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-200' : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="text-[10px] font-bold text-slate-500">{g}</div>
                      <div className="text-base font-bold text-slate-900">₹{inspectedAssay.gradePrices?.[g] ?? '—'}/kg</div>
                      {active && <div className="text-[10px] font-bold text-emerald-700">✓ LOCKED GRADE</div>}
                    </div>
                  );
                })}
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                <div>
                  <span className="text-slate-400 block">Moisture Reading</span>
                  <span className="font-bold text-slate-900">{inspectedAssay.moisturePercent}% (Meter: {inspectedAssay.meterReadingRef})</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Foreign Matter %</span>
                  <span className="font-bold text-slate-900">{inspectedAssay.foreignMatterPercent}%</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Buyer Sign-Off</span>
                  <span className="font-bold text-slate-900">{inspectedAssay.buyerSignOffStatus}</span>
                </div>
              </div>
              <div className="bg-white p-2.5 rounded border border-slate-200">
                <span className="text-slate-400 text-[10px] uppercase font-bold block">Visual Defect Notes</span>
                <p className="text-slate-700 mt-0.5">{inspectedAssay.visualDefectsNotes}</p>
              </div>
            </div>

            {/* Photos */}
            <div>
              <div className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                <Camera size={14} /> Farm-Gate Assay Photographs
              </div>
              {inspectedAssay.photoUrls && inspectedAssay.photoUrls.length > 0 ? (
                <div className="grid grid-cols-2 gap-2">
                  {inspectedAssay.photoUrls.map((url, idx) => (
                    <img key={idx} src={url} alt="Farm-gate produce" className="w-full h-36 object-cover rounded-xl border border-slate-200" />
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                  ⚠ Missing Farm-Gate / Meter Photographs (Anomaly Flag Triggered)
                </div>
              )}
            </div>

            {/* Admin Audit Notes & Action */}
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <label className="text-xs font-bold text-slate-700 block">DoCA Auditor Notes</label>
              <textarea
                rows={2}
                value={auditNotes}
                onChange={(e) => setAuditNotes(e.target.value)}
                placeholder="Record moisture/grade verification decision or reason for flagging anomaly..."
                className="form-input text-xs w-full rounded-lg border border-slate-200 p-2"
              />
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setInspectedAssay(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 text-xs font-semibold"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => handleAuditAssay(inspectedAssay.id, 'FLAGGED_ANOMALY')}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                >
                  Flag Anomaly
                </button>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => handleAuditAssay(inspectedAssay.id, 'AUDIT_VERIFIED')}
                  className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                >
                  Mark Audit Verified
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Add / Certify Field Inspector Modal ───────────────────────────── */}
      {showAddInspector && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <form onSubmit={handleCreateInspector} className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Certify Authorized Field Quality Inspector</h3>
              <button type="button" onClick={() => setShowAddInspector(false)} className="text-slate-400 hover:text-slate-700">✕</button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Full Name *</label>
                <input
                  required
                  value={newInspector.name}
                  onChange={(e) => setNewInspector({ ...newInspector, name: e.target.value })}
                  placeholder="e.g. Rajesh Pawar"
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Certification / Agmark No. *</label>
                <input
                  required
                  value={newInspector.certificationNo}
                  onChange={(e) => setNewInspector({ ...newInspector, certificationNo: e.target.value })}
                  placeholder="AGMARK-MH-2026-104"
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Inspector Category</label>
                <select
                  value={newInspector.inspectorType}
                  onChange={(e) => setNewInspector({ ...newInspector, inspectorType: e.target.value })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs bg-white"
                >
                  <option value="THIRD_PARTY_LAB">Third-Party Accredited Lab</option>
                  <option value="FPO_GRADER">FPO Internal Grader</option>
                  <option value="DOCA_FIELD_OFFICER">DoCA Field Officer</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Organization / FPO</label>
                <input
                  value={newInspector.organization}
                  onChange={(e) => setNewInspector({ ...newInspector, organization: e.target.value })}
                  placeholder="Sahyadri Assay Lab"
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Email</label>
                <input
                  type="email"
                  value={newInspector.email}
                  onChange={(e) => setNewInspector({ ...newInspector, email: e.target.value })}
                  placeholder="grader@agmark.in"
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Phone</label>
                <input
                  value={newInspector.phone}
                  onChange={(e) => setNewInspector({ ...newInspector, phone: e.target.value })}
                  placeholder="+91 98220 00000"
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700 block mb-1">Assigned Districts (comma-separated)</label>
                <input
                  value={newInspector.assignedDistricts}
                  onChange={(e) => setNewInspector({ ...newInspector, assignedDistricts: e.target.value })}
                  placeholder="e.g., Pune, Nashik"
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700 block mb-1">Crops Certified (comma-separated)</label>
                <input
                  value={newInspector.cropsCertified}
                  onChange={(e) => setNewInspector({ ...newInspector, cropsCertified: e.target.value })}
                  placeholder="e.g., Tomato, Onion, Potato"
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowAddInspector(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold">Cancel</button>
              <button type="submit" disabled={actionLoading} className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold">
                Certify & Activate
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
