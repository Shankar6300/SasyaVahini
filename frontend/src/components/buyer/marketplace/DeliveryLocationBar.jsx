import React, { useState, useEffect, useCallback } from 'react';
import { MapPin, Navigation, ChevronDown, Check, Plus, AlertCircle, Building2, Home, Loader2, X } from 'lucide-react';
import { buyerApi } from '@/services/buyerApi';
import AddressModal from '@/components/buyer/AddressModal';
import { useToast } from '@/components/Toast';

const STORAGE_KEY = 'sasyavahini_buyer_delivery_location';

export default function DeliveryLocationBar({ activeLocation, onLocationChange }) {
  const [addresses, setAddresses] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [isDetectingGeo, setIsDetectingGeo] = useState(false);
  const [geoError, setGeoError] = useState(null);
  const toast = useToast();

  // Load saved buyer addresses
  const loadAddresses = useCallback(async () => {
    try {
      setIsLoading(true);
      const list = await buyerApi.getAddresses();
      const addrList = Array.isArray(list) ? list : [];
      setAddresses(addrList);

      // Check localStorage for previously selected location
      let savedSelection = null;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) savedSelection = JSON.parse(raw);
      } catch (e) {
        // Ignore parse error
      }

      // Priority 1: Previously chosen saved address if still valid
      if (savedSelection?.addressId) {
        const match = addrList.find((a) => a.id === savedSelection.addressId);
        if (match) {
          applyAddressSelection(match);
          return;
        }
      }

      // Priority 2: Default saved address
      const defaultAddr = addrList.find((a) => a.isDefault);
      if (defaultAddr) {
        applyAddressSelection(defaultAddr);
        return;
      }

      // Priority 3: First saved address if any
      if (addrList.length > 0) {
        applyAddressSelection(addrList[0]);
        return;
      }

      // Priority 4: Device geolocation from previous session if stored
      if (savedSelection?.source === 'GEOLOCATION' && savedSelection.lat && savedSelection.lng) {
        onLocationChange(savedSelection);
        return;
      }

      // No delivery location available
      onLocationChange(null);
    } catch (err) {
      console.error('Failed to load saved addresses for location bar:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  // Apply saved address as active delivery reference
  const applyAddressSelection = (address) => {
    const loc = {
      source: 'SAVED_ADDRESS',
      addressId: address.id,
      name: `${address.recipientName} (${address.addressType || 'Delivery'})`,
      line: `${address.addressLine1}${address.locality ? ', ' + address.locality : ''}, ${address.city}`,
      district: address.city || address.district,
      state: address.state,
      postalCode: address.postalCode,
      lat: address.latitude || null,
      lng: address.longitude || null,
    };

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(loc));
      window.dispatchEvent(new Event('storage'));
    } catch (e) {}

    onLocationChange(loc);
    setIsDropdownOpen(false);
  };

  // Request browser geolocation (opt-in with clear disclosure)
  const handleDetectDeviceLocation = () => {
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser.');
      return;
    }

    setIsDetectingGeo(true);
    setGeoError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const loc = {
          source: 'GEOLOCATION',
          addressId: null,
          name: 'Current Device Location (GPS)',
          line: `${latitude.toFixed(4)}° N, ${longitude.toFixed(4)}° E`,
          district: null,
          state: null,
          postalCode: null,
          lat: latitude,
          lng: longitude,
        };

        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(loc));
        } catch (e) {}

        onLocationChange(loc);
        setIsDetectingGeo(false);
        setIsDropdownOpen(false);
        if (toast?.addToast) {
          toast.addToast('Location updated to device GPS coordinates.', 'success');
        }
      },
      (err) => {
        setIsDetectingGeo(false);
        let msg = 'Unable to retrieve location.';
        if (err.code === 1) msg = 'Location access denied. Please select a saved address instead.';
        else if (err.code === 2) msg = 'Location unavailable. Please select a saved address.';
        else if (err.code === 3) msg = 'Location request timed out.';
        setGeoError(msg);
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  const handleCreateAddress = async (payload) => {
    try {
      const created = await buyerApi.createAddress(payload);
      setIsAddressModalOpen(false);
      await loadAddresses();
      if (created) applyAddressSelection(created);
      if (toast?.addToast) toast.addToast('New delivery address added and set as active.', 'success');
    } catch (err) {
      if (toast?.addToast) toast.addToast('Failed to save address.', 'error');
    }
  };

  if (isLoading) {
    return (
      <div className="bg-[#E8F0E8] border border-[#DDE5DC] rounded-xl px-4 py-2.5 flex items-center justify-between animate-pulse mb-4">
        <div className="flex items-center gap-2">
          <MapPin size={16} className="text-[#245C43]" />
          <span className="text-xs text-[#68736B]">Resolving delivery reference point...</span>
        </div>
      </div>
    );
  }

  // State: No delivery address or location configured
  if (!activeLocation && addresses.length === 0) {
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center flex-shrink-0 text-amber-700">
            <AlertCircle size={18} />
          </div>
          <div>
            <p className="text-xs font-bold text-[#202820]">
              No Delivery Location Configured
            </p>
            <p className="text-[11px] text-[#68736B]">
              Add a delivery address to order listings from nearest to farthest and view true farm-gate distances.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleDetectDeviceLocation}
            disabled={isDetectingGeo}
            className="px-3 py-1.5 bg-white border border-[#DDE5DC] hover:border-[#245C43] text-xs font-semibold text-[#202820] rounded-lg flex items-center gap-1.5 transition-colors"
          >
            {isDetectingGeo ? <Loader2 size={13} className="animate-spin text-[#245C43]" /> : <Navigation size={13} className="text-[#245C43]" />}
            <span>Use Device GPS</span>
          </button>
          <button
            type="button"
            onClick={() => setIsAddressModalOpen(true)}
            className="px-3 py-1.5 bg-[#245C43] hover:bg-[#173F30] text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors shadow-sm"
          >
            <Plus size={13} />
            <span>Add Delivery Address</span>
          </button>
        </div>

        {geoError && (
          <p className="w-full text-[11px] text-amber-800 font-medium mt-1">
            {geoError}
          </p>
        )}

        {isAddressModalOpen && (
          <AddressModal
            isOpen={isAddressModalOpen}
            onClose={() => setIsAddressModalOpen(false)}
            onSave={handleCreateAddress}
          />
        )}
      </div>
    );
  }

  return (
    <div className="relative mb-5">
      <div className="bg-[#E8F0E8] border border-[#DDE5DC] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#245C43] flex items-center justify-center text-white flex-shrink-0">
            <MapPin size={14} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold text-[#245C43] uppercase tracking-wider">
                Delivery Location Reference
              </span>
              {activeLocation?.source === 'SAVED_ADDRESS' && (
                <span className="text-[9px] bg-white text-[#245C43] font-bold px-1.5 py-0.2 rounded border border-[#DDE5DC]">
                  Saved Address
                </span>
              )}
              {activeLocation?.source === 'GEOLOCATION' && (
                <span className="text-[9px] bg-blue-50 text-blue-700 font-bold px-1.5 py-0.2 rounded border border-blue-200">
                  GPS Coordinates
                </span>
              )}
            </div>
            <p className="text-xs font-bold text-[#202820] truncate">
              {activeLocation?.name || 'Selected Destination'} —{' '}
              <span className="text-[#68736B] font-normal">
                {activeLocation?.line || `${activeLocation?.district || ''}, ${activeLocation?.state || ''}`}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => setIsDropdownOpen((prev) => !prev)}
            className="px-3 py-1.5 bg-white border border-[#DDE5DC] hover:border-[#245C43] text-xs font-bold text-[#202820] rounded-lg flex items-center gap-1.5 transition-colors shadow-2xs"
          >
            <span>Change Location</span>
            <ChevronDown size={13} className={`text-[#68736B] transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {/* Dropdown Menu for Saved Addresses & GPS Selection */}
      {isDropdownOpen && (
        <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-[#DDE5DC] rounded-xl shadow-lg z-30 p-3 animate-in fade-in slide-in-from-top-1 duration-150">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#DDE5DC]">
            <span className="text-xs font-bold text-[#202820]">Select Delivery Destination</span>
            <button
              type="button"
              onClick={() => setIsDropdownOpen(false)}
              className="text-[#68736B] hover:text-[#202820] p-1"
            >
              <X size={14} />
            </button>
          </div>

          <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1 mb-3">
            {addresses.map((addr) => {
              const isSelected = activeLocation?.addressId === addr.id;
              const isHome = addr.addressType === 'HOME';
              return (
                <div
                  key={addr.id}
                  onClick={() => applyAddressSelection(addr)}
                  className={`p-2.5 rounded-lg border text-left cursor-pointer transition-all flex items-start justify-between gap-2 ${
                    isSelected
                      ? 'border-[#245C43] bg-[#E8F0E8]/50 ring-1 ring-[#245C43]'
                      : 'border-[#DDE5DC] hover:border-[#245C43]/50 hover:bg-[#F8F8F3]'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <div className="mt-0.5 text-[#68736B]">
                      {isHome ? <Home size={14} /> : <Building2 size={14} />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-[#202820] truncate">
                          {addr.recipientName}
                        </span>
                        {addr.isDefault && (
                          <span className="text-[9px] bg-emerald-100 text-emerald-800 font-bold px-1.5 rounded">
                            Default
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#68736B] truncate">
                        {addr.addressLine1}{addr.locality ? `, ${addr.locality}` : ''}, {addr.city} - {addr.postalCode}
                      </p>
                    </div>
                  </div>
                  {isSelected && (
                    <div className="w-5 h-5 rounded-full bg-[#245C43] text-white flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Check size={12} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-2 border-t border-[#DDE5DC] flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleDetectDeviceLocation}
              disabled={isDetectingGeo}
              className="px-2.5 py-1.5 bg-[#F8F8F3] hover:bg-[#E8F0E8] border border-[#DDE5DC] text-[11px] font-semibold text-[#202820] rounded-lg flex items-center gap-1.5 transition-colors"
            >
              {isDetectingGeo ? <Loader2 size={12} className="animate-spin text-[#245C43]" /> : <Navigation size={12} className="text-[#245C43]" />}
              <span>Detect Device GPS</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsDropdownOpen(false);
                setIsAddressModalOpen(true);
              }}
              className="px-2.5 py-1.5 bg-[#245C43] hover:bg-[#173F30] text-white text-[11px] font-bold rounded-lg flex items-center gap-1 transition-colors"
            >
              <Plus size={12} />
              <span>Add New Address</span>
            </button>
          </div>

          {geoError && (
            <p className="text-[10px] text-rose-600 font-medium mt-2">
              {geoError}
            </p>
          )}
        </div>
      )}

      {isAddressModalOpen && (
        <AddressModal
          isOpen={isAddressModalOpen}
          onClose={() => setIsAddressModalOpen(false)}
          onSave={handleCreateAddress}
        />
      )}
    </div>
  );
}
