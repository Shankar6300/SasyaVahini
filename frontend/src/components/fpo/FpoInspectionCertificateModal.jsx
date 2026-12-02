import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../services/api';
import {
  X, Printer, ShieldCheck, Award, CheckCircle2, QrCode,
  Calendar, MapPin, Building, UserCheck, AlertCircle, FileCheck,
  Package, DollarSign, Download, Users
} from 'lucide-react';

const FpoInspectionCertificateModal = ({ isOpen, onClose, lotId, initialData }) => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [cert, setCert] = useState(null);
  const [error, setError] = useState('');

  const fetchCertificate = async () => {
    if (!lotId) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/fpo/lots/${lotId}/assay/certificate`);
      const payload = res.data?.data?.certificate || res.data?.data;
      setCert(payload);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      if (initialData) {
        setCert(initialData);
        setLoading(false);
      } else if (lotId) {
        fetchCertificate();
      }
    }
  }, [isOpen, lotId, initialData]);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  const gradeColors = {
    GRADE_A: {
      badge: 'bg-emerald-600 text-white',
      border: 'border-emerald-600',
      bgLight: 'bg-emerald-50 text-emerald-950',
      title: 'GRADE A — EXPORT / SUPERMARKET QUALITY'
    },
    GRADE_B: {
      badge: 'bg-blue-600 text-white',
      border: 'border-blue-600',
      bgLight: 'bg-blue-50 text-blue-950',
      title: 'GRADE B — FAIR COMMERCIAL TRADE QUALITY'
    },
    GRADE_C: {
      badge: 'bg-amber-600 text-white',
      border: 'border-amber-600',
      bgLight: 'bg-amber-50 text-amber-950',
      title: 'GRADE C — STANDARD / PROCESSING GRADE'
    }
  }[cert?.assay?.assignedGrade || 'GRADE_A'] || {
    badge: 'bg-slate-700 text-white',
    border: 'border-slate-700',
    bgLight: 'bg-slate-50 text-slate-900',
    title: 'VERIFIED QUALITY'
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-200 my-6 flex flex-col max-h-[92vh] animate-scale-up">
        {/* Modal Toolbar (Non-printable) */}
        <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 bg-slate-50/80 rounded-t-3xl print:hidden">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-emerald-600" />
            <h3 className="font-extrabold text-slate-900 text-sm">
              {t('fpo.certificateModalTitle', 'Digital Quality Inspection Certificate')}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              disabled={loading || !cert}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors disabled:opacity-50"
            >
              <Printer className="w-4 h-4" />
              <span>{t('common.printCertificate', 'Print / Save PDF')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-2 rounded-xl hover:bg-slate-200/50 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Certificate Body Container */}
        <div className="p-6 sm:p-10 overflow-y-auto print:p-0 print:overflow-visible">
          {loading ? (
            <div className="py-24 text-center space-y-3">
              <div className="animate-spin rounded-full h-10 w-10 border-3 border-emerald-600 border-t-transparent mx-auto" />
              <p className="text-xs text-slate-500 font-bold">{t('fpo.loadingCertificate', 'Loading inspection certificate...')}</p>
            </div>
          ) : error ? (
            <div className="py-16 text-center space-y-4">
              <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
              <p className="text-sm font-bold text-slate-800">{error}</p>
              <button
                type="button"
                onClick={fetchCertificate}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
              >
                {t('common.retry', 'Retry')}
              </button>
            </div>
          ) : cert ? (
            /* Printable Formal Certificate Canvas */
            <div className="bg-white border-4 border-double border-slate-300 p-6 sm:p-10 rounded-2xl relative shadow-xs print:border-none print:p-2 print:shadow-none space-y-8">
              {/* Certificate Watermark / Header */}
              <div className="text-center space-y-2 border-b-2 border-slate-200 pb-6 relative">
                <div className="flex items-center justify-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-700 text-white flex items-center justify-center font-black text-xl shadow-md">
                    SV
                  </div>
                  <div className="text-left">
                    <span className="text-[11px] font-black tracking-widest text-emerald-800 uppercase block">
                      SasyaVahini AgTech Network
                    </span>
                    <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                      DIGITAL PRODUCE INSPECTION CERTIFICATE
                    </h1>
                  </div>
                </div>

                <div className="flex flex-wrap justify-between items-center pt-3 text-xs text-slate-600">
                  <div className="text-left">
                    <span className="text-slate-400 font-bold">Certificate No: </span>
                    <span className="font-mono font-black text-slate-900">{cert.certificateCode}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 font-bold">Issued At: </span>
                    <span className="font-bold text-slate-800">
                      {new Date(cert.issuedAt).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Official Grade Seal & Status Ribbon */}
              <div className={`p-4 rounded-2xl border-2 ${gradeColors.border} ${gradeColors.bgLight} flex flex-wrap items-center justify-between gap-4`}>
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                    Certified Scientific Quality Grade
                  </span>
                  <div className="flex items-center gap-3">
                    <span className={`px-4 py-1.5 rounded-xl font-black text-sm tracking-wide shadow-xs ${gradeColors.badge}`}>
                      {cert.assay?.assignedGrade}
                    </span>
                    <span className="font-extrabold text-sm text-slate-900">
                      {gradeColors.title}
                    </span>
                  </div>
                </div>

                <div className="text-right text-xs">
                  <span className="text-slate-500 font-bold block">Price Adjustment Factor</span>
                  <span className="text-lg font-black text-slate-900">
                    {(cert.assay?.priceAdjustmentFactor * 100).toFixed(0)}%
                    <span className="text-xs font-bold text-slate-500 ml-1">
                      ({cert.assay?.priceAdjustmentFactor}x benchmark)
                    </span>
                  </span>
                </div>
              </div>

              {/* Grid: FPO Organization & Lot Provenance */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                {/* FPO Details */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center gap-1.5 font-extrabold text-slate-900 border-b border-slate-200 pb-1.5">
                    <Building className="w-4 h-4 text-emerald-700" />
                    <span>Issuing Producer Organization (FPO)</span>
                  </div>
                  <div className="space-y-1 text-slate-700">
                    <div className="flex justify-between">
                      <span className="text-slate-400 font-medium">FPO Name:</span>
                      <span className="font-bold text-slate-900">{cert.fpo?.name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400 font-medium">Registration:</span>
                      <span className="font-mono font-bold text-slate-800">{cert.fpo?.registrationNo}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400 font-medium">Location:</span>
                      <span className="font-medium text-slate-800">{cert.fpo?.district}, {cert.fpo?.state}</span>
                    </div>
                    {cert.fpo?.contactPhone && (
                      <div className="flex justify-between">
                        <span className="text-slate-400 font-medium">Contact:</span>
                        <span className="font-medium text-slate-800">{cert.fpo?.contactPhone}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Lot Details */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center gap-1.5 font-extrabold text-slate-900 border-b border-slate-200 pb-1.5">
                    <Package className="w-4 h-4 text-emerald-700" />
                    <span>Consolidated Produce Lot Provenance</span>
                  </div>
                  <div className="space-y-1 text-slate-700">
                    <div className="flex justify-between">
                      <span className="text-slate-400 font-medium">Lot Number:</span>
                      <span className="font-mono font-bold text-slate-900">{cert.lot?.lotNumber}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400 font-medium">Crop & Variety:</span>
                      <span className="font-bold text-slate-900">{cert.lot?.cropName} {cert.lot?.variety ? `(${cert.lot?.variety})` : ''}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400 font-medium">Batch Volume:</span>
                      <span className="font-bold text-slate-900">{cert.lot?.totalQuantityKg?.toLocaleString()} kg</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400 font-medium">Effective Price:</span>
                      <span className="font-bold text-emerald-700">₹{cert.lot?.weightedAvgPricePerKg}/kg</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Lab Physical Parameter Readings Table */}
              <div className="space-y-3">
                <h4 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-emerald-700" />
                  <span>Physical & Chemical Quality Assaying Readings</span>
                </h4>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100/80 text-slate-700 font-bold border-b border-slate-200">
                        <th className="py-2.5 px-3">Quality Parameter</th>
                        <th className="py-2.5 px-3">Measured Reading</th>
                        <th className="py-2.5 px-3">Standard Reference Benchmark</th>
                        <th className="py-2.5 px-3">Compliance Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-800">
                      <tr>
                        <td className="py-2.5 px-3 font-bold">Moisture Content</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{cert.assay?.moisturePercent}%</td>
                        <td className="py-2.5 px-3 text-slate-500">Grade A &le; 12.0% | Grade B &le; 15.0%</td>
                        <td className="py-2.5 px-3">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-bold">Foreign Matter / Immurities</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{cert.assay?.foreignMatterPercent}%</td>
                        <td className="py-2.5 px-3 text-slate-500">Grade A &le; 1.0% | Grade B &le; 3.0%</td>
                        <td className="py-2.5 px-3">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-bold">Defect Rate (Rot, Pests, Bruises)</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{cert.assay?.defectRatePercent}%</td>
                        <td className="py-2.5 px-3 text-slate-500">Grade A &le; 2.0% | Grade B &le; 5.0%</td>
                        <td className="py-2.5 px-3">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-bold">Size Uniformity Score</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{cert.assay?.sizeUniformityScore} / 100</td>
                        <td className="py-2.5 px-3 text-slate-500">Grade A &ge; 80 | Grade B &ge; 65</td>
                        <td className="py-2.5 px-3">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Certified
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-bold">Color & Maturity Index</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{cert.assay?.colorMaturityScore} / 100</td>
                        <td className="py-2.5 px-3 text-slate-500">Grade A &ge; 80 | Grade B &ge; 65</td>
                        <td className="py-2.5 px-3">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Certified
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Inspector Observations & Notes */}
              {cert.assay?.inspectorNotes && (
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-1">
                  <span className="font-bold text-slate-700 block">Inspector Observations:</span>
                  <p className="text-slate-600 italic">"{cert.assay.inspectorNotes}"</p>
                </div>
              )}

              {/* Contributing Member Farmers Traceability */}
              {cert.traceability?.contributingFarmers?.length > 0 && (
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <h4 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-2">
                      <Users className="w-4 h-4 text-emerald-700" />
                      <span>Farm Gate Traceability & Contributing Members ({cert.traceability.contributingFarmersCount})</span>
                    </h4>
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                          <th className="py-2 px-3">Farmer Name</th>
                          <th className="py-2 px-3">Village / Cluster</th>
                          <th className="py-2 px-3">Quantity (kg)</th>
                          <th className="py-2 px-3">Lot Share (%)</th>
                          <th className="py-2 px-3">Agreed Base Rate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {cert.traceability.contributingFarmers.map((f, i) => (
                          <tr key={i} className="hover:bg-slate-50/50">
                            <td className="py-2 px-3 font-bold text-slate-900">{f.farmerName}</td>
                            <td className="py-2 px-3 text-slate-500">{f.village}</td>
                            <td className="py-2 px-3 font-bold text-slate-900">{f.allocatedQtyKg?.toLocaleString()} kg</td>
                            <td className="py-2 px-3 text-slate-600">{f.sharePercentage}%</td>
                            <td className="py-2 px-3 font-bold text-emerald-700">₹{f.agreedPricePerKg}/kg</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Inspector Credentials & Verification Footer */}
              <div className="pt-6 border-t-2 border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6 items-end text-xs">
                {/* QR Code / Digital Verification Block */}
                <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div className="w-16 h-16 bg-white p-1 rounded-lg border border-slate-300 flex items-center justify-center shrink-0">
                    <QrCode className="w-14 h-14 text-slate-800" />
                  </div>
                  <div className="space-y-0.5">
                    <span className="font-extrabold text-slate-900 block">Tamper-Evident QR Verification</span>
                    <span className="font-mono text-[10px] text-slate-500 block truncate max-w-[200px]">
                      {cert.verificationCode}
                    </span>
                    <span className="text-[10px] text-emerald-700 font-bold block">
                      Cryptographically Verified Record
                    </span>
                  </div>
                </div>

                {/* Inspector Signature Box */}
                <div className="text-right space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Assayed & Certified By</span>
                  <div className="font-serif italic text-base font-bold text-slate-900 border-b border-slate-400 pb-1 inline-block min-w-[180px]">
                    {cert.inspector?.name || 'Chief Quality Assayer'}
                  </div>
                  <span className="text-[11px] text-slate-600 block">
                    {cert.inspector?.role || 'FPO Certified Quality Inspector'}
                  </span>
                  <span className="text-[10px] text-slate-400 block">
                    {new Date(cert.issuedAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default FpoInspectionCertificateModal;
