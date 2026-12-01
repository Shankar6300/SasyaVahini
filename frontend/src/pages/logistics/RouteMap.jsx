import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  MapPin,
  Truck,
  Package,
  Thermometer,
  Clock,
  Navigation,
  CheckCircle2,
  RotateCw,
  Compass,
  Lock,
  Unlock,
  ExternalLink,
  AlertTriangle,
  ShieldCheck,
  Check,
  Fuel,
  DollarSign,
  AlertCircle,
  ShieldAlert,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import logisticsApi from '../../services/logisticsApi';
import LiveMap from '../../components/logistics/LiveMap';
import LogisticsSubnav from '../../components/logistics/LogisticsSubnav';
import DisputeModal from '../../components/logistics/DisputeModal';

const DEVIATION_REASONS = [
  { value: 'ROAD_CLOSED', label: 'Road Closed / Construction' },
  { value: 'FLOOD', label: 'Monsoon Flooding / Waterlogging' },
  { value: 'ACCIDENT', label: 'Traffic Accident / Severe Congestion' },
  { value: 'WEIGHT_LIMIT', label: 'Vehicle Weight / Bridge Limit' },
  { value: 'OTHER', label: 'Other Operational Deviation' },
];

/**
 * SasyaVahini — Live Route Map, Multi-Route Navigation & Fleet Tracking
 *
 * Owner: Member 4
 */
export default function RouteMap() {
  const [searchParams] = useSearchParams();
  const queryShipmentId = searchParams.get('shipmentId');
  const queryLegId = searchParams.get('legId');
  const { user } = useAuth();

  const isBuyer = user?.role === 'BUYER';
  const isDriverOrAdmin = !user || user?.role === 'LOGISTICS' || user?.role === 'ADMIN' || user?.role === 'TRANSPORTER';

  const [loading, setLoading] = useState(true);
  const [trackingData, setTrackingData] = useState(null);
  const [fleetVehicles, setFleetVehicles] = useState([]);
  const [shipmentId, setShipmentId] = useState(queryShipmentId || '');
  const [legId, setLegId] = useState(queryLegId || 'leg_demo_101');
  const [gpsTracking, setGpsTracking] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const gpsWatchIdRef = React.useRef(null);

  // Multi-route state
  const [routes, setRoutes] = useState([]);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [isLocked, setIsLocked] = useState(false);
  const [lockLoading, setLockLoading] = useState(false);

  // Deviation modal
  const [showDeviationModal, setShowDeviationModal] = useState(false);
  const [pendingRouteIndex, setPendingRouteIndex] = useState(null);
  const [deviationReason, setDeviationReason] = useState('ROAD_CLOSED');

  // Dual-OTP Verification & Milestone State
  const [pickupOtpInput, setPickupOtpInput] = useState('');
  const [pickupOtpSubmitting, setPickupOtpSubmitting] = useState(false);
  const [pickupOtpError, setPickupOtpError] = useState('');
  const [transitSubmitting, setTransitSubmitting] = useState(false);

  const [otpInput, setOtpInput] = useState('');
  const [otpSubmitting, setOtpSubmitting] = useState(false);
  const [otpSuccess, setOtpSuccess] = useState(false);
  const [otpError, setOtpError] = useState('');

  // Cold-Chain IoT Telemetry State
  const [iotForm, setIotForm] = useState({ temperatureC: '13.8', humidityPercent: '72', ethylenePpm: '1.2' });
  const [iotSubmitting, setIotSubmitting] = useState(false);
  const [iotNotice, setIotNotice] = useState(null);
  const [rateCard, setRateCard] = useState(null);

  // Dispute Modal State
  const [showDisputeModal, setShowDisputeModal] = useState(false);

  const fetchTracking = async () => {
    try {
      setLoading(true);
      try {
        const vehicles = await logisticsApi.getVehicles();
        setFleetVehicles(Array.isArray(vehicles) ? vehicles : []);
      } catch {
        setFleetVehicles([]);
      }
      let targetId = shipmentId;
      if (!queryShipmentId) {
        try {
          const listRes = await logisticsApi.getShipments({ limit: 5 });
          const userShipments = listRes?.shipments || [];
          const active = userShipments.find((s) => s.status !== 'DELIVERED') || userShipments[0];
          if (active?.id) {
            targetId = active.id;
            setShipmentId(active.id);
          }
        } catch {
          // ignore
        }
      }

      const [data, cfg] = await Promise.all([
        logisticsApi.getShipmentTracking(targetId),
        logisticsApi.getPlatformRateCard().catch(() => null),
      ]);
      if (cfg) setRateCard(cfg);
      setTrackingData(data);
      if (data?.coldChain) {
        setIotForm({
          temperatureC: String(data.coldChain.currentTempC ?? 13.8),
          humidityPercent: String(data.coldChain.humidityPercent ?? 72),
          ethylenePpm: String(data.coldChain.ethylenePpm ?? 1.2),
        });
      }
      if (data.shipmentId && data.shipmentId !== shipmentId) {
        setShipmentId(data.shipmentId);
      }

      const trackingRoutes = (data.routes && data.routes.length > 0)
        ? data.routes
        : (data.route?.routes && data.route.routes.length > 0)
        ? data.route.routes
        : data.route?.primaryRoute
        ? [
            { ...data.route.primaryRoute, routeIndex: 0 },
            ...(data.route.alternativeRoute ? [{ ...data.route.alternativeRoute, routeIndex: 1 }] : []),
          ]
        : data.primaryRoute
        ? [
            { ...data.primaryRoute, routeIndex: 0 },
            ...(data.alternativeRoute ? [{ ...data.alternativeRoute, routeIndex: 1 }] : []),
          ]
        : [];

      if (trackingRoutes.length > 0) {
        setRoutes(trackingRoutes);
      } else if (logisticsApi.PREVIEW_ROUTES && logisticsApi.PREVIEW_ROUTES.length > 0) {
        setRoutes(logisticsApi.PREVIEW_ROUTES);
      }

      if (data.selectedRouteIndex != null) {
        setSelectedRouteIndex(data.selectedRouteIndex);
      }
      if (data.isLocked != null) {
        setIsLocked(data.isLocked);
      }
      if (data.legId) {
        setLegId(data.legId);
      }
    } catch (err) {
      console.error('Failed to load tracking data', err);
      if (logisticsApi.PREVIEW_ROUTES && logisticsApi.PREVIEW_ROUTES.length > 0) {
        setRoutes(logisticsApi.PREVIEW_ROUTES);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTracking();
  }, [shipmentId]);

  useEffect(() => () => {
    if (gpsWatchIdRef.current !== null) {
      navigator.geolocation?.clearWatch(gpsWatchIdRef.current);
    }
  }, []);

  const stopGpsTracking = () => {
    if (gpsWatchIdRef.current !== null) {
      navigator.geolocation?.clearWatch(gpsWatchIdRef.current);
      gpsWatchIdRef.current = null;
    }
    setGpsTracking(false);
  };

  const startGpsTracking = () => {
    if (!navigator.geolocation) {
      setGpsError('This phone or browser does not support GPS location.');
      return;
    }

    const vehicleId =
      trackingData?.vehicle?.vehicleId ||
      trackingData?.vehicleId ||
      'veh_patil_7434';

    setGpsError('');
    if (gpsWatchIdRef.current !== null) {
      navigator.geolocation.clearWatch(gpsWatchIdRef.current);
    }

    gpsWatchIdRef.current = navigator.geolocation.watchPosition(
      async (position) => {
        const { latitude, longitude, accuracy, speed } = position.coords;
        const speedKmh = Number.isFinite(speed) && speed >= 0 ? speed * 3.6 : 0;

        setTrackingData((previous) => previous ? {
          ...previous,
          currentLocation: {
            ...(previous.currentLocation || {}),
            latitude,
            longitude,
            speedKmh,
            accuracyMeters: accuracy,
            lastPingAt: new Date().toISOString(),
          },
        } : previous);

        try {
          await logisticsApi.updateVehicleLocation(vehicleId, {
            latitude,
            longitude,
            speedKmh,
          });
        } catch (error) {
          setGpsError(error.response?.data?.message || 'Unable to send the latest GPS position.');
        }
      },
      (error) => {
        setGpsTracking(false);
        setGpsError(
          error.code === error.PERMISSION_DENIED
            ? 'GPS permission is required. Enable location access and try again.'
            : 'Unable to read the phone GPS position.',
        );
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      },
    );
    setGpsTracking(true);
  };

  // Handle route selection attempt
  const handleSelectRoute = (index) => {
    if (index === selectedRouteIndex) return;

    if (isLocked) {
      // Prompt for deviation reason
      setPendingRouteIndex(index);
      setShowDeviationModal(true);
    } else {
      setSelectedRouteIndex(index);
    }
  };

  // Lock or switch route
  const handleLockRoute = async (routeIdxToLock, reason = null) => {
    try {
      setLockLoading(true);
      const payload = {
        selectedRouteIndex: Number(routeIdxToLock),
      };
      if (reason) {
        payload.deviationReason = reason;
      }
      await logisticsApi.selectLegRoute(legId, payload);
      setSelectedRouteIndex(routeIdxToLock);
      setIsLocked(true);
      setShowDeviationModal(false);
      setPendingRouteIndex(null);
      await fetchTracking();
    } catch (err) {
      console.error('Failed to lock route', err);
      alert(err.response?.data?.message || err.message || 'Failed to lock route');
    } finally {
      setLockLoading(false);
    }
  };

  // Confirm deviation from modal
  const handleConfirmDeviation = () => {
    if (pendingRouteIndex == null) return;
    handleLockRoute(pendingRouteIndex, deviationReason);
  };

  // Farm-Gate Dual-OTP Step 1: Verify Farmer 4-digit Pickup OTP -> Clear payment & unlock Start Transit
  const handleVerifyPickupOtp = async (e) => {
    e.preventDefault();
    const cleaned = pickupOtpInput.trim();
    if (!/^\d{4,6}$/.test(cleaned)) {
      setPickupOtpError('Please enter the 4-digit Pickup OTP from the farmer');
      return;
    }

    try {
      setPickupOtpSubmitting(true);
      setPickupOtpError('');
      await logisticsApi.verifyPickupOtp(shipmentId, {
        otp: cleaned,
        temperatureC: Number(iotForm.temperatureC) || 13.8,
        humidityPercent: Number(iotForm.humidityPercent) || 72,
        ethylenePpm: Number(iotForm.ethylenePpm) || 1.2,
      });
      setActionNotice('Pickup OTP verified! Buyer payment clearance confirmed and Start Transit is unlocked.');
      setPickupOtpInput('');
      await fetchTracking();
    } catch (err) {
      setPickupOtpError(err.response?.data?.message || err.message || 'Pickup OTP verification failed');
    } finally {
      setPickupOtpSubmitting(false);
    }
  };

  const handleStartTransit = async () => {
    try {
      setTransitSubmitting(true);
      await logisticsApi.updateMilestone(shipmentId, {
        milestone: 'TRANSIT',
        temperatureC: Number(iotForm.temperatureC) || 13.8,
        humidityPercent: Number(iotForm.humidityPercent) || 72,
        ethylenePpm: Number(iotForm.ethylenePpm) || 1.2,
        notes: 'Buyer payment cleared. Driver started transit to buyer destination.',
      });
      setActionNotice('Transit started! Cold-chain telemetry monitoring active.');
      await fetchTracking();
    } catch (err) {
      setActionNotice(null);
      alert(err.response?.data?.message || err.message || 'Unable to start transit');
    } finally {
      setTransitSubmitting(false);
    }
  };

  const handleLogColdChainIoT = async (e) => {
    e.preventDefault();
    try {
      setIotSubmitting(true);
      setIotNotice(null);
      const ping = await logisticsApi.recordColdChainTelemetry(shipmentId, {
        latitude: trackingData?.currentLocation?.latitude || 18.7606,
        longitude: trackingData?.currentLocation?.longitude || 73.8636,
        speedKmh: trackingData?.currentLocation?.speedKmh || 44,
        temperatureC: Number(iotForm.temperatureC),
        humidityPercent: Number(iotForm.humidityPercent),
        ethylenePpm: Number(iotForm.ethylenePpm),
      });
      setIotNotice(
        ping?.spoilageAlert
          ? `⚠️ Spoilage Alert Triggered: ${ping.spoilageNotes || 'Sensor out of threshold'}`
          : '✅ Cold-chain IoT reading logged & synced cleanly.'
      );
      await fetchTracking();
    } catch (err) {
      setIotNotice(err.response?.data?.message || err.message || 'Failed to log IoT telemetry');
    } finally {
      setIotSubmitting(false);
    }
  };

  // Verify delivery OTP (4 or 6 digits)
  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!otpInput || !/^\d{4,6}$/.test(otpInput.trim())) {
      setOtpError('Please enter the 4-digit numeric Delivery OTP from the buyer');
      return;
    }

    try {
      setOtpSubmitting(true);
      setOtpError('');
      await logisticsApi.verifyDeliveryOtp(shipmentId, otpInput.trim());
      setOtpSuccess(true);
      await fetchTracking();
    } catch (err) {
      setOtpError(err.response?.data?.message || err.message || 'OTP verification failed');
    } finally {
      setOtpSubmitting(false);
    }
  };

  const activeRoute = routes[selectedRouteIndex] || routes[0] || trackingData?.primaryRoute;
  const [actionNotice, setActionNotice] = useState(null);



  // Google Maps navigation URL builder fallback
  const getGoogleMapsNavUrl = (route) => {
    if (route?.googleMapsUrl) return route.googleMapsUrl;
    const dest = trackingData?.stops?.find((s) => s.stopType === 'DELIVERY') || { latitude: 18.5089, longitude: 73.9260 };
    const origin = trackingData?.currentLocation || { latitude: 18.9880, longitude: 73.9400 };
    return `https://www.google.com/maps/dir/?api=1&origin=${origin.latitude},${origin.longitude}&destination=${dest.latitude},${dest.longitude}&travelmode=driving`;
  };

  const pickupStops = trackingData?.stops?.filter((s) => s.stopType === 'PICKUP') || [];
  const deliveryStop = trackingData?.stops?.find((s) => s.stopType === 'DELIVERY') || {
    stopName: 'Hadapsar APMC Buyer Terminal',
    latitude: 18.5089,
    longitude: 73.9260,
  };

  return (
    <div className="main-content space-y-6">
      <LogisticsSubnav activePage="map" />
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="heading-2 flex items-center gap-2">
            <Navigation size={24} style={{ color: 'var(--color-primary)' }} />
            Multi-Route Navigation & Live Tracking
          </h1>
          <p className="text-secondary text-sm">
            Tracking {trackingData?.trackingNumber || shipmentId} — Google Maps-style live navigation, route comparison & telemetry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/logistics/shipments"
            className="btn btn-secondary text-xs flex items-center gap-1.5 font-bold text-emerald-800 bg-emerald-50 border-emerald-300 hover:bg-emerald-100"
          >
            <Package size={13} /> Shipment Dispatch Center
          </Link>
          <button
            type="button"
            onClick={() => setShowDisputeModal(true)}
            className="btn btn-secondary text-xs text-rose-700 border-rose-300 hover:bg-rose-50 flex items-center gap-1.5 font-bold"
          >
            <ShieldAlert size={13} /> Report Gate / Delivery Issue
          </button>
          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
            <span className="w-2 h-2 rounded-full bg-emerald-500" /> Live Tracking Active
          </span>
          <button
            type="button"
            onClick={fetchTracking}
            className="btn btn-secondary text-xs flex items-center gap-1"
            title="Refresh route telemetry"
          >
            <RotateCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* Buyer Delivery OTP Banner (Visible to buyer only) */}
      {isBuyer && (
        <div className="card p-4 rounded-xl bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 border border-emerald-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-full bg-emerald-600 text-white shadow-sm mt-0.5">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h3 className="font-bold text-sm text-emerald-950 flex items-center gap-2">
                Secure Delivery Handover OTP
                <span className="text-[11px] font-normal px-2 py-0.5 rounded bg-emerald-200/60 text-emerald-800">
                  Buyer Confidential
                </span>
              </h3>
              <p className="text-xs text-emerald-900/80 mt-0.5 max-w-xl">
                Inspect fresh produce quality and weight upon arrival at destination. Provide this 6-digit OTP to the driver to complete delivery handover and release payment.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 bg-white px-4 py-2.5 rounded-lg border border-emerald-300 shadow-sm self-start md:self-auto">
            <span className="text-xs text-secondary font-medium">Delivery OTP:</span>
            <span className="font-mono text-xl font-extrabold tracking-widest text-emerald-700">
              {trackingData?.deliveryOtp || 'Not generated'}
            </span>
          </div>
        </div>
      )}

      {actionNotice && (
        <div className="p-3 bg-emerald-100 border border-emerald-300 rounded-lg text-emerald-900 font-bold text-xs flex items-center gap-2">
          <CheckCircle2 size={16} className="text-emerald-700" />
          {actionNotice}
        </div>
      )}

      {/* Telemetry Status Bar */}
      {trackingData && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* Driver Payout Card */}
          <div className="card p-3 rounded-lg bg-emerald-50 border border-emerald-300">
            <div className="text-emerald-800 text-xs font-bold flex items-center gap-1">
              <DollarSign size={14} className="text-emerald-600" /> Trip Freight Payout:
            </div>
            <div className="text-lg font-black mt-0.5 text-emerald-950">
              ₹{(trackingData.driverPayoutRs || 1442).toLocaleString()}
            </div>
            <div className="text-[10px] text-emerald-700 font-medium">Guaranteed Escrow DBT</div>
          </div>

          <div className="card p-3 rounded-lg bg-white border" style={{ borderColor: 'var(--color-border)' }}>
            <div className="text-secondary text-xs flex items-center gap-1">
              <Truck size={14} /> Assigned Vehicle:
            </div>
            <div className="text-base font-bold mt-1 text-gray-900">
              {trackingData.vehicle?.vehicleNumber || 'MH-14-AZ-7434'}
            </div>
            <div className="text-xs text-secondary">{trackingData.vehicle?.driverName || 'Kailash Jadhav'}</div>
          </div>

          <div className={`card p-3 rounded-lg border ${trackingData.coldChain?.spoilageAlert ? 'bg-rose-50 border-rose-300' : 'bg-white'}`} style={!trackingData.coldChain?.spoilageAlert ? { borderColor: 'var(--color-border)' } : undefined}>
            <div className="text-secondary text-xs flex items-center gap-1">
              <Thermometer size={14} className="text-purple-600" /> Cold-Chain IoT:
            </div>
            <div className={`text-base font-bold mt-1 ${trackingData.coldChain?.spoilageAlert ? 'text-rose-700' : 'text-purple-700'}`}>
              {trackingData.coldChain?.currentTempC ?? 13.8}°C · {trackingData.coldChain?.humidityPercent ?? 72}% RH
            </div>
            <div className={`text-[11px] font-semibold ${trackingData.coldChain?.spoilageAlert ? 'text-rose-700' : 'text-emerald-600'}`}>
              {trackingData.coldChain?.spoilageAlert
                ? `⚠️ Alert (> ${rateCard?.spoilageTempThresholdC ?? 18}°C)`
                : `Ethylene: ${trackingData.coldChain?.ethylenePpm ?? 1.2} ppm (Optimal)`}
            </div>
          </div>

          <div className="card p-3 rounded-lg bg-white border" style={{ borderColor: 'var(--color-border)' }}>
            <div className="text-secondary text-xs flex items-center gap-1">
              <Clock size={14} className="text-blue-600" /> Time Remaining:
            </div>
            <div className="text-base font-bold mt-1 text-blue-700">
              {activeRoute?.etaMin || activeRoute?.etaMinutes || trackingData.route?.etaMinutes || 110} mins
            </div>
            <div className="text-xs text-secondary">
              Distance: {activeRoute?.distanceKm || trackingData.route?.totalDistanceKm || 96} km
            </div>
          </div>

          <div className="card p-3 rounded-lg bg-white border" style={{ borderColor: 'var(--color-border)' }}>
            <div className="text-secondary text-xs flex items-center gap-1">
              <Navigation size={14} className="text-emerald-600" /> Velocity:
            </div>
            <div className="text-base font-bold mt-1 text-emerald-700">
              {trackingData.currentLocation?.speedKmh || 44} km/h
            </div>
            <div className="text-xs text-secondary">Pune-Nashik Highway</div>
          </div>
        </div>
      )}

      {/* ─── LIVE ROUTE MAP & CORRIDOR FOCUS (FRONT & CENTER) ─── */}
      <div className="card p-4 rounded-xl bg-white border space-y-3 shadow-sm" style={{ borderColor: 'var(--color-border)' }}>
        {/* Map Header Bar: Status, Commercial Vehicle, GPS & Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b pb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-900 border border-emerald-300">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 animate-pulse" />
              LIVE ROAD ROUTE · IN TRANSIT
            </span>
            <span className="text-xs font-bold text-gray-800 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200 flex items-center gap-1.5">
              <Truck size={14} className="text-emerald-700" />
              {trackingData?.vehicle?.vehicleNumber || 'MH-14-AZ-7434'} ({trackingData?.vehicle?.driverName || 'Kailash Jadhav'})
            </span>
            <span className="text-xs text-slate-500 font-mono">
              Order: {trackingData?.orderId || 'SV-2026-00101'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Strictly Commercial Agri-Logistics Transport Mode */}
            <span className="px-2.5 py-1.5 rounded-lg font-bold text-xs bg-blue-50 text-[#1A73E8] border border-blue-200 flex items-center gap-1.5">
              <Truck size={13} /> Commercial Truck (MCV)
            </span>

            {/* Google Maps External Navigation Link */}
            <a
              href={getGoogleMapsNavUrl(activeRoute)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary text-xs flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100 font-bold"
            >
              <ExternalLink size={13} />
              Google Maps
            </a>

            {/* Lock Route & Start Trip button */}
            {isLocked ? (
              <button
                type="button"
                onClick={() => {
                  setPendingRouteIndex((selectedRouteIndex + 1) % (routes.length || 3));
                  setShowDeviationModal(true);
                }}
                className="btn text-xs flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-300 font-bold hover:bg-emerald-100"
              >
                <Lock size={13} className="text-emerald-600" />
                Route Locked
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleLockRoute(selectedRouteIndex)}
                disabled={lockLoading}
                className="btn btn-primary text-xs flex items-center gap-1.5 px-3.5 py-1.5 font-bold shadow-sm"
              >
                {lockLoading ? <RotateCw size={13} className="animate-spin" /> : <Lock size={13} />}
                Lock Route
              </button>
            )}

            {/* Live Phone GPS Button */}
            {isDriverOrAdmin && (
              <button
                type="button"
                onClick={gpsTracking ? stopGpsTracking : startGpsTracking}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold text-white flex items-center gap-1.5 transition ${
                  gpsTracking ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                <Navigation size={13} />
                {gpsTracking ? 'Stop GPS' : 'Start GPS'}
              </button>
            )}
          </div>
        </div>

        {gpsError && (
          <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs font-semibold">
            {gpsError}
          </div>
        )}

        {/* 100% Real Road-Snapped Live Map */}
        <LiveMap
          farmers={trackingData?.stops?.filter((s) => s.stopType === 'PICKUP') || []}
          buyer={trackingData?.stops?.find((s) => s.stopType === 'DELIVERY') || { lat: 18.5089, lng: 73.9260, name: 'Hadapsar APMC Buyer Terminal' }}
          vehicle={trackingData?.currentLocation ? { ...trackingData.currentLocation, vehicleNumber: trackingData.vehicle?.vehicleNumber || 'MH-14-AZ-7434', driverName: trackingData.vehicle?.driverName || 'Kailash Jadhav' } : null}
          routes={routes}
          selectedRouteIndex={selectedRouteIndex}
          onSelectRoute={handleSelectRoute}
          isEstimated={activeRoute?.isEstimated || false}
          height="540px"
        />
      </div>

      {/* ─── Corridors & Stops Detail Grid ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 Cols): Origin / Destination & Route Corridors */}
        <div className="lg:col-span-2 space-y-4">
          {/* Origin & Destination Bar */}
          <div className="card p-4 rounded-xl bg-white border space-y-2" style={{ borderColor: 'var(--color-border)' }}>
            <h3 className="font-bold text-xs text-gray-500 uppercase tracking-wider mb-2">Agricultural Corridor Waypoints</h3>
            <div className="space-y-1.5">
              {pickupStops.map((s, idx) => (
                <div key={s.id || idx} className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="w-4 h-4 rounded-full border-2 border-emerald-600 bg-white flex items-center justify-center shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  </span>
                  <span className="font-bold text-gray-900">
                    Stop {s.sequence}: {s.stopName}
                  </span>
                  <span className="font-mono text-[11px] text-emerald-800 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    📍 GPS: {Number(s.latitude || 18.9880).toFixed(4)}, {Number(s.longitude || 73.9400).toFixed(4)}
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">({s.quantityKg} kg load)</span>
                </div>
              ))}

              <div className="flex flex-wrap items-center gap-2 text-xs pt-1 border-t border-slate-100">
                <span className="w-4 h-4 rounded-full border-2 border-rose-600 bg-white flex items-center justify-center shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                </span>
                <span className="font-bold text-gray-900">
                  Destination: {deliveryStop.stopName}
                </span>
                <span className="font-mono text-[11px] text-rose-800 font-bold bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                  📍 GPS: {Number(deliveryStop.latitude || 18.5089).toFixed(4)}, {Number(deliveryStop.longitude || 73.9260).toFixed(4)}
                </span>
              </div>
            </div>
          </div>

          {/* 3 Real Route Comparison Cards */}
          <div className="card p-4 rounded-xl bg-white border space-y-3" style={{ borderColor: 'var(--color-border)' }}>
            <h3 className="font-bold text-xs text-gray-500 uppercase tracking-wider">Alternative Road Corridors</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {routes.map((r, idx) => {
                const isSelected = selectedRouteIndex === idx;
                const roadType = (r.mode || (idx === 0 ? 'HIGHWAY' : idx === 1 ? 'MAIN_ROAD' : 'RURAL')).toUpperCase();

                const roadConfig = roadType === 'HIGHWAY'
                  ? { icon: '🛣️', label: 'Highway Corridor', color: '#1A73E8', borderActive: 'border-l-4 border-l-[#1A73E8] border-blue-400 bg-blue-50/30 ring-1 ring-blue-200' }
                  : roadType === 'MAIN_ROAD' || roadType === 'STATE_HIGHWAY'
                  ? { icon: '🚗', label: 'Main Road (SH-54)', color: '#0284C7', borderActive: 'border-l-4 border-l-[#0284C7] border-sky-400 bg-sky-50/30 ring-1 ring-sky-200' }
                  : { icon: '🚜', label: 'Rural Route', color: '#D97706', borderActive: 'border-l-4 border-l-[#D97706] border-amber-400 bg-amber-50/30 ring-1 ring-amber-200' };

                return (
                  <div
                    key={idx}
                    onClick={() => handleSelectRoute(idx)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? `${roadConfig.borderActive} shadow-sm`
                        : 'border-gray-200 hover:border-gray-300 bg-white hover:bg-slate-50/50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="flex items-center gap-1.5 font-bold text-xs text-gray-900">
                          <span className="text-sm">{roadConfig.icon}</span>
                          {r.label || `Route ${idx + 1}`}
                        </span>
                        <div className="flex items-center gap-1">
                          <span
                            className="text-[10px] font-bold px-1.5 py-0.5 rounded text-white"
                            style={{ backgroundColor: roadConfig.color }}
                          >
                            {roadConfig.label}
                          </span>
                          {isSelected && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-900 text-white">
                              ACTIVE
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-baseline justify-between mt-2">
                        <p className="text-[11px] text-secondary line-clamp-1 pr-2">
                          {r.description || (idx === 0 ? 'Fastest highway corridor' : idx === 1 ? 'Balanced state highway' : 'Rural direct')}
                        </p>
                        <div className="text-right shrink-0">
                          <span className="text-sm font-extrabold" style={{ color: isSelected ? roadConfig.color : '#111827' }}>
                            {r.etaMin || r.etaMinutes} min
                          </span>
                          <div className="text-[11px] text-gray-500 font-medium">
                            {r.distanceKm} km
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 mt-3 pt-2 border-t border-gray-100 text-xs">
                        <div>
                          <span className="text-secondary text-[11px]">Fuel:</span>
                          <div className="font-semibold text-gray-800">
                            {r.fuelLitres} L (₹{r.fuelCostRs})
                          </div>
                        </div>
                        <div>
                          <span className="text-secondary text-[11px]">Tolls:</span>
                          <div className="font-semibold text-gray-800">
                            ₹{r.tollsRs || 0}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Driver Net Payout Pill */}
                    <div className="mt-3 pt-2.5 border-t border-gray-200/80 flex items-center justify-between">
                      <span className="text-[11px] font-medium text-gray-600">Net Driver Payout:</span>
                      <span className="text-sm font-extrabold text-emerald-700">
                        ₹{r.driverNetEarningsRs != null ? r.driverNetEarningsRs : (4500 - (r.fuelCostRs || 2200) - (r.tollsRs || 0))}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column (1 Col): Stops Sequence & Handover OTP */}
        <div className="card p-4 rounded-xl bg-white border flex flex-col justify-between" style={{ borderColor: 'var(--color-border)' }}>
          <div>
            <h3 className="font-bold text-sm text-gray-900 mb-3 flex items-center justify-between">
              <span>Pickup & Delivery Stops</span>
              <span className="text-xs text-secondary">
                {trackingData?.stops?.filter((s) => s.status === 'COMPLETED').length || 0} /{' '}
                {trackingData?.stops?.length || 0} Completed
              </span>
            </h3>

            <div className="space-y-3">
              {trackingData?.stops?.map((stop, idx) => {
                const isCompleted = stop.status === 'COMPLETED';
                const isDelivery = stop.stopType === 'DELIVERY';

                return (
                  <div
                    key={idx}
                    className={`p-3 rounded-lg border text-xs ${
                      isCompleted ? 'bg-emerald-50/50 border-emerald-200' : 'bg-gray-50 border-gray-200'
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span className="flex items-center gap-1.5">
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] text-white font-bold ${
                            isDelivery ? 'bg-blue-600' : 'bg-emerald-600'
                          }`}
                        >
                          {isDelivery ? '🏬' : stop.sequence}
                        </span>
                        {stop.stopName}
                      </span>
                      {isCompleted ? (
                        <span className="text-emerald-700 font-bold flex items-center gap-1">
                          <CheckCircle2 size={13} /> Completed
                        </span>
                      ) : (
                        <span className="text-secondary">En Route</span>
                      )}
                    </div>
                    <div className="mt-1 pl-6 text-secondary flex justify-between">
                      <span>{isDelivery ? 'Delivery Load:' : 'Collected:'} <b>{stop.quantityKg} kg</b></span>
                      {stop.grade && <span>Grade: <b>{stop.grade}</b></span>}
                    </div>
                    {!isDelivery && (
                      <div className="mt-1 pl-6 flex items-center justify-between text-[11px]">
                        <span className="font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          💰 Farmer Amount: ₹{Math.round((Number(stop.quantityKg) || 0) * (Number(stop.pricePerKg) || 22)).toLocaleString()}
                        </span>
                        <span className="text-slate-500 font-medium">Rate: ₹{stop.pricePerKg || 22}/kg</span>
                      </div>
                    )}
                    <div className="mt-1 pl-6 flex items-center justify-between text-[11px]">
                      <span className="font-mono text-emerald-800 font-semibold bg-emerald-100/70 px-1.5 py-0.5 rounded border border-emerald-200">
                        📍 GPS: {Number(stop.latitude || (isDelivery ? 18.5089 : 18.9880)).toFixed(4)}, {Number(stop.longitude || (isDelivery ? 73.9260 : 73.9400)).toFixed(4)}
                      </span>
                      {stop.village && <span className="text-slate-500 font-medium">Village: {stop.village}</span>}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Step-by-Step Dual-OTP Handshake & Cold-Chain IoT Controls */}
            {isDriverOrAdmin && (
              <div className="mt-5 space-y-3">
                {/* Escrow / Payment Clearance Status Pill */}
                <div className={`p-2.5 rounded-lg border text-xs flex items-center justify-between ${
                  trackingData?.paymentCleared
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-blue-50 border-blue-200 text-blue-900'
                }`}>
                  <span className="font-bold flex items-center gap-1.5">
                    <ShieldCheck size={14} />
                    Escrow: {trackingData?.escrowStatus || 'ESCROW_HELD'}
                  </span>
                  <span className="text-[11px] font-bold">
                    {trackingData?.paymentCleared ? '✅ Payment Cleared' : '🔒 Held Until Pickup'}
                  </span>
                </div>

                {/* STEP 1: ASSIGNED -> Farm Gate 4-digit Pickup OTP */}
                {trackingData?.status === 'ASSIGNED' && (
                  <div className="p-3.5 rounded-lg border border-blue-300 bg-blue-50/60 text-xs space-y-2">
                    <div className="font-bold text-blue-950 flex items-center gap-1.5">
                      <Lock size={14} className="text-blue-700" />
                      Step 1: Enter Farmer Pickup OTP (Farm Gate)
                    </div>
                    <p className="text-blue-900/80 text-[11px]">
                      Collect the 4-digit Pickup OTP from the farmer after weighing & loading produce. This confirms buyer payment clearance & unlocks Start Transit.
                    </p>
                    <form onSubmit={handleVerifyPickupOtp} className="flex gap-2 pt-1">
                      <input
                        type="text"
                        maxLength={6}
                        placeholder="4-digit Pickup OTP"
                        value={pickupOtpInput}
                        onChange={(e) => setPickupOtpInput(e.target.value.replace(/\D/g, ''))}
                        className="flex-1 px-3 py-1.5 rounded border border-blue-300 text-xs font-mono font-bold tracking-wider"
                      />
                      <button
                        type="submit"
                        disabled={pickupOtpSubmitting || pickupOtpInput.length < 4}
                        className="btn btn-primary text-xs px-3 py-1.5 font-bold"
                      >
                        {pickupOtpSubmitting ? 'Verifying...' : 'Confirm Pickup'}
                      </button>
                    </form>
                    {pickupOtpError && <p className="text-red-600 font-semibold text-[11px]">{pickupOtpError}</p>}
                  </div>
                )}

                {/* STEP 2: PICKUP -> Start Transit Clearance Button */}
                {trackingData?.status === 'PICKUP' && (
                  <div className="p-3.5 rounded-lg border border-emerald-300 bg-emerald-50 text-xs space-y-2">
                    <div className="font-bold text-emerald-950 flex items-center gap-1.5">
                      <CheckCircle2 size={15} className="text-emerald-700" />
                      Pickup Verified · Payment Cleared
                    </div>
                    <p className="text-emerald-800 text-[11px]">
                      Produce loaded & buyer escrow payment cleared. You are cleared to depart for the buyer drop-off location.
                    </p>
                    <button
                      type="button"
                      onClick={handleStartTransit}
                      disabled={transitSubmitting}
                      className="btn btn-primary w-full text-xs py-2 font-bold flex items-center justify-center gap-1.5"
                      style={{ backgroundColor: '#07875B', borderColor: '#07875B' }}
                    >
                      <ArrowRight size={14} />
                      {transitSubmitting ? 'Starting Transit...' : 'Start Transit to Buyer Location →'}
                    </button>
                  </div>
                )}

                {/* STEP 3: TRANSIT / DELIVERED -> Buyer 4-digit Delivery OTP */}
                {trackingData?.status !== 'DELIVERED' && trackingData?.status !== 'ASSIGNED' && trackingData?.status !== 'PICKUP' && (
                  <div className="p-3.5 rounded-lg border border-amber-200 bg-amber-50/60 text-xs space-y-2">
                    <div className="font-bold text-amber-900 flex items-center gap-1.5">
                      <ShieldCheck size={15} /> Step 2: Confirm Delivery via Buyer OTP
                    </div>
                    <p className="text-amber-800 text-[11px]">
                      Collect the 4-digit (or 6-digit) verification OTP from the buyer upon safe unloading to complete the trip and settle driver freight payout.
                    </p>
                    <form onSubmit={handleVerifyOtp} className="flex gap-2 pt-1">
                      <input
                        type="text"
                        maxLength={6}
                        placeholder="Enter 4-digit OTP"
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                        className="flex-1 px-3 py-1.5 rounded border border-amber-300 text-xs font-mono font-bold tracking-wider"
                      />
                      <button
                        type="submit"
                        disabled={otpSubmitting || otpInput.length < 4}
                        className="btn btn-primary text-xs px-3 py-1.5 font-bold"
                      >
                        {otpSubmitting ? 'Verifying...' : 'Verify'}
                      </button>
                    </form>
                    {otpError && <p className="text-red-600 font-semibold text-[11px]">{otpError}</p>}
                    {otpSuccess && (
                      <p className="text-emerald-700 font-bold text-[11px] flex items-center gap-1">
                        <CheckCircle2 size={13} /> Delivery verified & freight payout settled!
                      </p>
                    )}
                  </div>
                )}

                {trackingData?.status === 'DELIVERED' && (
                  <div className="p-3.5 rounded-lg border border-emerald-300 bg-emerald-50 text-xs flex items-center gap-2 font-bold text-emerald-900">
                    <CheckCircle2 size={16} className="text-emerald-700 shrink-0" />
                    <span>Delivery Completed via Buyer OTP · Freight Payout Settled</span>
                  </div>
                )}

                {/* Live Cold-Chain IoT Sensor Telemetry Bridge */}
                <div className="p-3.5 rounded-lg border border-purple-200 bg-purple-50/40 text-xs space-y-2.5">
                  <div className="font-bold text-purple-950 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Thermometer size={14} className="text-purple-700" />
                      Cold-Chain IoT Container Telemetry
                    </span>
                    <span className="text-[10px] font-semibold text-purple-800">
                      Max {rateCard?.spoilageTempThresholdC ?? 18}°C
                    </span>
                  </div>
                  <form onSubmit={handleLogColdChainIoT} className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] text-secondary block mb-0.5">Temp (°C)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={iotForm.temperatureC}
                        onChange={(e) => setIotForm((f) => ({ ...f, temperatureC: e.target.value }))}
                        className="w-full px-2 py-1 rounded border text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-secondary block mb-0.5">Humidity (%)</label>
                      <input
                        type="number"
                        step="1"
                        value={iotForm.humidityPercent}
                        onChange={(e) => setIotForm((f) => ({ ...f, humidityPercent: e.target.value }))}
                        className="w-full px-2 py-1 rounded border text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-secondary block mb-0.5">Ethylene (ppm)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={iotForm.ethylenePpm}
                        onChange={(e) => setIotForm((f) => ({ ...f, ethylenePpm: e.target.value }))}
                        className="w-full px-2 py-1 rounded border text-xs font-mono"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={iotSubmitting}
                      className="col-span-3 btn btn-secondary text-xs py-1.5 font-bold bg-white hover:bg-purple-50 border-purple-300 text-purple-900"
                    >
                      {iotSubmitting ? 'Syncing IoT Telemetry...' : 'Log Cold-Chain IoT Reading'}
                    </button>
                  </form>
                  {iotNotice && (
                    <p className={`text-[11px] font-semibold ${iotNotice.includes('Alert') ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {iotNotice}
                    </p>
                  )}
                </div>

                {/* Admin Integration Hook: Report Gate / Delivery Issue */}
                <button
                  type="button"
                  onClick={() => setShowDisputeModal(true)}
                  className="w-full btn btn-secondary text-xs py-2 text-rose-700 border-rose-200 hover:bg-rose-50 flex items-center justify-center gap-1.5 font-bold whitespace-normal text-center"
                >
                  <ShieldAlert size={14} className="shrink-0" /> Report Gate / Delivery Issue
                </button>
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t text-xs text-secondary" style={{ borderColor: 'var(--color-border)' }}>
            <span className="font-medium text-gray-700">Driver Contact:</span>{' '}
            {trackingData?.vehicle?.driverPhone || '+91 98220 14012'}
          </div>
        </div>
      </div>

      {/* Route Deviation Reason Modal */}
      {showDeviationModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl border space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-full bg-amber-100 text-amber-700">
                <AlertTriangle size={22} />
              </div>
              <div>
                <h3 className="font-bold text-base text-gray-900">
                  Route Locked · Deviation Reason Required
                </h3>
                <p className="text-xs text-secondary mt-1">
                  This trip's route is locked. Switching to Route {(pendingRouteIndex ?? 0) + 1} requires logging a valid operational deviation reason.
                </p>
              </div>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-900 space-y-1">
              <div className="font-semibold flex items-center gap-1">
                <Check size={14} className="text-blue-700" /> Statutory Payout Protection
              </div>
              <p className="text-[11px] text-blue-800">
                The agreed buyer price is fixed and immutable. Transporter earnings are fully protected.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Select Deviation Reason:
              </label>
              <select
                value={deviationReason}
                onChange={(e) => setDeviationReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border text-xs focus:ring-2 focus:ring-emerald-500"
              >
                {DEVIATION_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => {
                  setShowDeviationModal(false);
                  setPendingRouteIndex(null);
                }}
                className="btn btn-secondary text-xs px-3 py-1.5"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeviation}
                disabled={lockLoading}
                className="btn btn-primary text-xs px-4 py-1.5 font-bold"
              >
                {lockLoading ? 'Saving...' : 'Confirm Reroute'}
              </button>
            </div>
          </div>
        </div>
      )}
      <DisputeModal
        isOpen={showDisputeModal}
        onClose={() => setShowDisputeModal(false)}
        shipmentId={shipmentId}
        orderId={trackingData?.orderId}
        trackingNumber={trackingData?.trackingNumber}
        onSuccess={(ticket) => {
          setActionNotice(`Dispute ticket ${ticket.id} created and routed to Admin Dispute Resolution Desk.`);
        }}
      />
    </div>
  );
}
