import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Package,
  Truck,
  CheckCircle2,
  DollarSign,
  AlertTriangle,
  Lock,
  Unlock,
  Clock,
  MapPin,
  ShieldCheck,
  ShieldAlert,
  Navigation,
  Phone,
} from 'lucide-react';
import logisticsApi from '../../services/logisticsApi';
import DisputeModal from '../../components/logistics/DisputeModal';

const formatDuration = (minutes) => {
  const mins = Math.max(15, Number(minutes) || 90);
  if (mins >= 1440) {
    const days = Math.floor(mins / 1440);
    const hrs = Math.round((mins % 1440) / 60);
    return `${days}d ${hrs}h`;
  }
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return hrs > 0 ? `${hrs} hr ${rem} min` : `${rem} min`;
};

export default function ShipmentList() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('OFFERS'); // 'OFFERS' | 'MY_TRIPS'
  const [offers, setOffers] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [partnerProfile, setPartnerProfile] = useState(null);
  const [selectedVehicleByOffer, setSelectedVehicleByOffer] = useState({});
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [actionNotice, setActionNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [disputeTarget, setDisputeTarget] = useState(null);

  const loadDispatchData = async () => {
    try {
      setLoading(true);
      const [offersRes, shpRes, vehRes, profRes] = await Promise.all([
        logisticsApi.getAvailableShipments().catch(() => []),
        logisticsApi.getShipments({
          status: filterStatus === 'ALL' ? undefined : filterStatus,
        }).catch(() => ({ shipments: [] })),
        logisticsApi.getVehicles().catch(() => []),
        logisticsApi.getProfile().catch(() => null),
      ]);

      const vehList = Array.isArray(vehRes) ? vehRes : [];
      setVehicles(vehList);
      setPartnerProfile(profRes?.profile || profRes || null);
      const offerList = Array.isArray(offersRes) ? offersRes : [];
      setOffers(offerList);
      setShipments(shpRes?.shipments || []);

      const verifiedOnline = vehList.find(
        (v) => v.verificationStatus === 'VERIFIED' && v.isOnline !== false && v.status === 'AVAILABLE'
      ) || vehList.find((v) => v.verificationStatus === 'VERIFIED') || vehList[0];

      if (verifiedOnline) {
        setSelectedVehicleByOffer((prev) => {
          const next = { ...prev };
          offerList.forEach((o) => {
            if (!next[o.id]) next[o.id] = verifiedOnline.id;
          });
          return next;
        });
      }
    } catch (err) {
      console.error('Failed to fetch dispatch center data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDispatchData();
  }, [filterStatus]);

  const handleAcceptShipment = async (offer) => {
    const verifiedVehicles = vehicles.filter((v) => v.verificationStatus === 'VERIFIED');
    const vehicleId = selectedVehicleByOffer[offer.id] || verifiedVehicles[0]?.id || vehicles[0]?.id;
    try {
      setActionError(null);
      setActionNotice(null);
      await logisticsApi.acceptShipment(offer.id, {
        vehicleId,
        driverNotes: 'Accepted trip offer via Logistics Dispatch Center',
      });
      setActionNotice(
        `Trip ${offer.trackingNumber} accepted! Exact farm gate coordinates & farmer phone unlocked. Proceed to Live Route Map for Pickup OTP handshake.`
      );
      setActiveTab('MY_TRIPS');
      await loadDispatchData();
    } catch (err) {
      setActionError(
        err?.response?.data?.message || err?.message || 'Unable to accept trip offer. Ensure KYC & vehicle verification are active.'
      );
    }
  };

  const handleDeclineShipment = async (offerId) => {
    try {
      await logisticsApi.declineShipment(offerId, 'Driver declined from nearby offer queue');
      setOffers((prev) => prev.filter((o) => o.id !== offerId));
      setActionNotice('Trip offer declined and returned to nearby dispatch pool.');
    } catch (err) {
      setActionError(err?.response?.data?.message || err?.message || 'Failed to decline offer');
    }
  };

  const getStatusBadge = (status) => {
    switch ((status || '').toUpperCase()) {
      case 'OFFERED':
      case 'UNASSIGNED':
        return (
          <span className="badge font-bold px-2 py-0.5 text-xs bg-amber-600 text-white">
            NEARBY OFFER
          </span>
        );
      case 'ASSIGNED':
        return <span className="badge badge-info">ASSIGNED · EN ROUTE PICKUP</span>;
      case 'PICKUP':
        return <span className="badge badge-warning">PICKUP COMPLETED · PAYMENT CLEARED</span>;
      case 'TRANSIT':
      case 'IN_TRANSIT':
        return <span className="badge" style={{ backgroundColor: '#059669', color: '#fff' }}>IN TRANSIT</span>;
      case 'DELIVERED':
        return <span className="badge badge-success">DELIVERED · SETTLED</span>;
      default:
        return <span className="badge badge-neutral">{status}</span>;
    }
  };

  const eligibleVehicles = vehicles.filter((v) => v.verificationStatus !== 'REJECTED');
  const verifiedVehiclesCount = vehicles.filter((v) => v.verificationStatus === 'VERIFIED').length;
  const isProfilePending = partnerProfile && partnerProfile.verificationStatus && partnerProfile.verificationStatus !== 'VERIFIED';

  return (
    <div className="main-content space-y-6">
      {(isProfilePending || (!loading && verifiedVehiclesCount === 0)) && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-semibold flex items-start gap-2.5">
          <AlertTriangle size={16} className="text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            {isProfilePending ? (
              <p>
                <strong>DoCA Verification Pending:</strong> Your Logistics Partner account is currently{' '}
                <span className="font-mono">{partnerProfile.verificationStatus}</span>. Have an Admin approve your profile &amp; vehicle in{' '}
                <strong>Admin Portal (/admin/fleet)</strong> before accepting shipments.
              </p>
            ) : (
              <p>
                <strong>No Verified Vehicle Available:</strong> Add a vehicle in <strong>Logistics Fleet</strong> and have Admin approve it in{' '}
                <strong>/admin/fleet</strong> before accepting trips.
              </p>
            )}
          </div>
        </div>
      )}
      {actionNotice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-700 shrink-0" />
            <span>{actionNotice}</span>
          </div>
          <button type="button" onClick={() => setActionNotice(null)} className="text-emerald-700 underline text-[11px]">
            Dismiss
          </button>
        </div>
      )}

      {actionError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="text-rose-600 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button type="button" onClick={() => setActionError(null)} className="text-rose-700 underline text-[11px]">
            Dismiss
          </button>
        </div>
      )}

      {/* Primary Section Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--color-border)' }}>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('OFFERS')}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition ${
              activeTab === 'OFFERS'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'bg-white text-gray-700 border hover:bg-gray-50'
            }`}
          >
            🔔 Nearby Trip Offers
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${activeTab === 'OFFERS' ? 'bg-emerald-500 text-gray-950' : 'bg-amber-100 text-amber-800'}`}>
              {offers.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('MY_TRIPS')}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition ${
              activeTab === 'MY_TRIPS'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'bg-white text-gray-700 border hover:bg-gray-50'
            }`}
          >
            🚛 My Active & Completed Trips
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${activeTab === 'MY_TRIPS' ? 'bg-emerald-500 text-gray-950' : 'bg-slate-100 text-slate-700'}`}>
              {shipments.length}
            </span>
          </button>
        </div>

        {activeTab === 'MY_TRIPS' && (
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {['ALL', 'ASSIGNED', 'PICKUP', 'TRANSIT', 'DELIVERED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold transition ${
                  filterStatus === st
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-gray-700 border hover:bg-gray-50'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ─── TAB 1: NEARBY TRIP OFFER CARDS (Privacy Shielded Until Accepted) ─── */}
      {activeTab === 'OFFERS' && (
        <div className="space-y-4">
          {loading ? (
            <div className="p-8 text-center text-secondary text-sm">Scanning nearby farmer delivery requests...</div>
          ) : offers.length === 0 ? (
            <div className="card p-10 text-center text-secondary">
              <Package size={36} className="mx-auto mb-2 opacity-40" />
              <p className="font-semibold text-gray-800">No pending nearby trip offers right now.</p>
              <p className="text-xs mt-1">Keep your verified vehicle Online in Fleet Operations to receive incoming farm-gate requests.</p>
            </div>
          ) : (
            offers.map((offer) => {
              const payout = offer.driverPayoutRs || 1442;
              const driverToPickup = offer.driverToPickupKm ?? 14.2;
              const pickupToBuyer = offer.pickupToBuyerKm ?? offer.totalDistanceKm ?? 65.2;
              const totalTripKm = offer.totalTripKm ?? Math.round((driverToPickup + pickupToBuyer) * 10) / 10;
              const pickupStop = offer.stops?.find((s) => s.stopType === 'PICKUP') || offer.stops?.[0];
              const deliveryStop = offer.stops?.find((s) => s.stopType === 'DELIVERY') || offer.stops?.[offer.stops?.length - 1];

              return (
                <div
                  key={offer.id}
                  className="card p-5 rounded-xl bg-white border-2 border-amber-300 shadow-sm space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-base text-emerald-800">{offer.trackingNumber}</span>
                      {getStatusBadge(offer.status)}
                      <span className="px-2 py-0.5 rounded text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 flex items-center gap-1">
                        <DollarSign size={13} /> Guaranteed Payout: ₹{Number(payout).toLocaleString('en-IN')}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-teal-50 text-teal-800 border border-teal-200 flex items-center gap-1">
                        <ShieldCheck size={12} /> {offer.escrowStatus === 'ESCROW_HELD' ? 'Escrow Funded' : offer.escrowStatus || 'Escrow Held'}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-800">
                        {offer.cropName || 'Produce'} • {offer.verifiedGrade || 'GRADE_A'} Verified
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-slate-600">
                      <Clock size={14} className="text-blue-600" />
                      <span>
                        Est. Trip Duration: <strong>{formatDuration(offer.estimatedMinutes)}</strong>
                      </span>
                      {offer.scheduledPickupAt && (
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 font-medium">
                          Pickup: {new Date(offer.scheduledPickupAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Route Distance Breakdown (Driver -> Farmer Pickup -> Buyer Drop-off) */}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border text-xs">
                    <div>
                      <span className="text-[11px] text-secondary block">Driver → Farmer Gate</span>
                      <span className="font-bold text-gray-900">{driverToPickup} km deadhead</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-secondary block">Farmer → Buyer Drop</span>
                      <span className="font-bold text-gray-900">{pickupToBuyer} km haul</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-secondary block">Total Route Distance</span>
                      <span className="font-extrabold text-emerald-700">{totalTripKm} km total</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-secondary block">Payload Requirement</span>
                      <span className="font-bold text-gray-900">{offer.totalWeightKg} kg</span>
                    </div>
                  </div>

                  {/* Privacy Shield Banner & Masked Waypoints */}
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 p-3 rounded-lg bg-amber-50/70 border border-amber-200 text-xs">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="font-bold text-amber-950 flex items-center gap-1.5">
                        <Lock size={13} className="text-amber-700" />
                        Privacy Shield Active Until Trip Accepted
                      </div>
                      <div className="text-[11px] text-amber-900 flex flex-wrap gap-4">
                        <span>
                          <MapPin size={12} className="inline mr-1" />
                          Pickup Cluster: <strong>{pickupStop?.stopName || 'Agricultural Zone'}</strong> ({Number(pickupStop?.latitude || 19.0).toFixed(2)}, {Number(pickupStop?.longitude || 73.9).toFixed(2)})
                        </span>
                        <span>
                          <Phone size={12} className="inline mr-1" />
                          Farmer Phone: <strong className="font-mono">{pickupStop?.farmerPhone || '********XXXX'}</strong>
                        </span>
                        <span>
                          🏬 Drop-off: <strong>{deliveryStop?.stopName || 'Buyer Hub'}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {eligibleVehicles.length > 0 && (
                        <select
                          value={selectedVehicleByOffer[offer.id] || ''}
                          onChange={(e) =>
                            setSelectedVehicleByOffer((prev) => ({ ...prev, [offer.id]: e.target.value }))
                          }
                          className="form-select text-xs py-1.5"
                          aria-label="Select vehicle for trip"
                        >
                          {eligibleVehicles.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.vehicleNumber} ({v.capacityKg} kg {v.isOnline === false ? '· Offline' : '· Online'})
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => handleAcceptShipment(offer)}
                        className="btn btn-primary text-xs font-bold flex items-center gap-1.5 shadow-sm"
                        style={{ backgroundColor: '#07875B', borderColor: '#07875B' }}
                      >
                        <Unlock size={13} /> Accept Trip & Unlock GPS
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeclineShipment(offer.id)}
                        className="btn btn-secondary text-xs text-rose-700 border-rose-300 hover:bg-rose-50"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        onClick={() => setDisputeTarget(offer)}
                        className="btn btn-secondary text-xs text-slate-700 flex items-center gap-1"
                        title="Report gate or offer issue"
                      >
                        <ShieldAlert size={13} className="text-rose-600" /> Report Issue
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ─── TAB 2: MY ASSIGNED & ACTIVE TRIPS ─── */}
      {activeTab === 'MY_TRIPS' && (
        <div className="space-y-4">
          {loading ? (
            <div className="p-8 text-center text-secondary text-sm">Loading assigned shipments...</div>
          ) : shipments.length === 0 ? (
            <div className="card p-10 text-center text-secondary">
              <Truck size={36} className="mx-auto mb-2 opacity-40" />
              <p className="font-semibold text-gray-800">No assigned trips in {filterStatus} status.</p>
            </div>
          ) : (
            shipments.map((s) => {
              const payout = s.driverPayoutRs || (s.sourcingMode === 'BULK' ? 1184 : 1442);
              const pickupStop = s.stops?.find((st) => st.stopType === 'PICKUP') || s.stops?.[0];

              return (
                <div
                  key={s.id}
                  className="card p-5 rounded-xl bg-white border hover:shadow-md transition-shadow flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4"
                  style={{ borderColor: 'var(--color-border)' }}
                >
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-base text-emerald-800">{s.trackingNumber}</span>
                      {getStatusBadge(s.status)}
                      <span className="text-xs bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                        <DollarSign size={13} /> Freight Payout: ₹{Number(payout).toLocaleString('en-IN')}
                      </span>
                      <span className="text-[11px] font-mono text-secondary">Order: {s.orderId}</span>
                      {s.paymentCleared && (
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-teal-100 text-teal-900">
                          ✅ Buyer Payment Cleared
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-secondary flex flex-wrap items-center gap-4">
                      <span>📦 Load: <strong className="text-gray-900">{s.totalWeightKg} kg</strong></span>
                      <span>🛣️ Distance: <strong className="text-gray-900">{s.totalDistanceKm || 0} km</strong></span>
                      <span>🚚 Vehicle: <strong className="text-gray-900">{s.vehicleNumber || 'Assigned'}</strong></span>
                      {s.driverName && <span>👤 Driver: <strong>{s.driverName}</strong></span>}
                      {pickupStop?.latitude && (
                        <span className="font-mono text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          📍 Unlocked Gate GPS: {Number(pickupStop.latitude).toFixed(4)}, {Number(pickupStop.longitude).toFixed(4)}
                        </span>
                      )}
                      {pickupStop?.farmerPhone && (
                        <span className="font-mono text-blue-800 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          📞 Farmer: {pickupStop.farmerPhone}
                        </span>
                      )}
                    </div>

                    {s.stops && s.stops.length > 0 && (
                      <div className="text-xs text-secondary pt-1 flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-gray-700">Stops:</span>
                        {s.stops.map((stop, idx) => (
                          <span
                            key={idx}
                            className={`px-2 py-0.5 rounded text-[11px] font-mono ${
                              stop.stopType === 'DELIVERY'
                                ? 'bg-rose-50 text-rose-800 font-bold border border-rose-200'
                                : stop.status === 'COMPLETED'
                                ? 'bg-emerald-50 text-emerald-800 font-medium'
                                : 'bg-gray-100 text-gray-700'
                            }`}
                          >
                            {stop.sequence}. {stop.stopType === 'DELIVERY' ? '🏬 ' : '🟢 '}{stop.stopName}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 self-end lg:self-center">
                    <button
                      type="button"
                      onClick={() => setDisputeTarget(s)}
                      className="btn btn-secondary text-xs text-rose-700 border-rose-200 hover:bg-rose-50 flex items-center gap-1"
                    >
                      <ShieldAlert size={13} /> Report Issue
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/logistics/map?shipmentId=${s.id}`)}
                      className="btn btn-primary text-xs font-bold flex items-center gap-1.5"
                    >
                      <Navigation size={13} />
                      {s.status === 'ASSIGNED'
                        ? 'Navigate & Enter Pickup OTP →'
                        : s.status === 'PICKUP'
                        ? 'Start Transit →'
                        : s.status === 'TRANSIT'
                        ? 'IoT & Delivery OTP →'
                        : 'View Trip Record →'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      <DisputeModal
        isOpen={Boolean(disputeTarget)}
        onClose={() => setDisputeTarget(null)}
        shipmentId={disputeTarget?.id}
        orderId={disputeTarget?.orderId}
        trackingNumber={disputeTarget?.trackingNumber}
        onSuccess={(ticket) => {
          setActionNotice(`Dispute ticket ${ticket.id} created and escalated to Admin Governance Desk.`);
        }}
      />
    </div>
  );
}
