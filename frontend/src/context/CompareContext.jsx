/**
 * SasyaVahini — Agricultural Produce Comparison Context (Version 2 — Phase 2)
 *
 * Manages the buyer's 2-listing comparison tray across marketplace cards,
 * product detail pages, the CompareListingsModal, and /buyer/compare.
 *
 * Rules:
 * - Strictly allows a maximum of 2 distinct listings.
 * - Prevents duplicate listing selection.
 * - Requires at least 2 listings to enable comparison.
 * - Synchronizes with browser sessionStorage.
 * - Validates minimal required comparison fields before accepting a listing.
 *
 * Owner: Member 3 (Buyer Portal)
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const CompareContext = createContext(null);
const STORAGE_KEY = 'sasyavahini_buyer_compare_v2';
const MAX_COMPARISON_LIMIT = 2;

export function CompareProvider({ children }) {
  const [selectedListings, setSelectedListings] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        const saved = window.sessionStorage.getItem(STORAGE_KEY);
        const parsed = saved ? JSON.parse(saved) : [];
        return Array.isArray(parsed) ? parsed.slice(0, MAX_COMPARISON_LIMIT) : [];
      }
    } catch {
      // sessionStorage unavailable or corrupt
    }
    return [];
  });

  const [limitAlert, setLimitAlert] = useState(null);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);

  // Persist to sessionStorage on state changes
  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(selectedListings));
      }
    } catch {
      // ignore storage quota issues
    }
  }, [selectedListings]);

  // Close modal automatically if selections drop below 2
  useEffect(() => {
    if (selectedListings.length < 2 && isCompareModalOpen) {
      setIsCompareModalOpen(false);
    }
  }, [selectedListings.length, isCompareModalOpen]);

  const dismissLimitAlert = useCallback(() => {
    setLimitAlert(null);
  }, []);

  const isInCompare = useCallback(
    (id) => selectedListings.some((item) => item.id === id),
    [selectedListings]
  );

  const addToCompare = useCallback(
    (product) => {
      if (!product || !product.id || !product.cropName) {
        return {
          success: false,
          reason: 'INVALID_PRODUCT',
          message: 'This listing does not contain the required details for comparison.',
        };
      }

      if (isInCompare(product.id)) {
        return {
          success: false,
          reason: 'ALREADY_EXISTS',
          message: 'This listing is already selected for comparison.',
        };
      }

      if (selectedListings.length >= MAX_COMPARISON_LIMIT) {
        const msg = `You can compare a maximum of ${MAX_COMPARISON_LIMIT} listings at a time. Please remove one of your current selections first.`;
        setLimitAlert(msg);
        return {
          success: false,
          reason: 'LIMIT_REACHED',
          message: msg,
        };
      }

      const availableQtyKg =
        product.availableQtyKg != null
          ? Number(product.availableQtyKg)
          : product.totalQuantityKg != null
          ? Number(product.totalQuantityKg)
          : null;

      if (availableQtyKg == null || Number.isNaN(availableQtyKg) || availableQtyKg <= 0) {
        return {
          success: false,
          reason: 'UNAVAILABLE_INVENTORY',
          message: 'This listing has no available inventory to compare.',
        };
      }

      const minimalItem = {
        id: product.id,
        cropName: product.cropName,
        category: product.category || 'Commodity',
        qualityGrade: product.qualityGrade || 'GRADE_A',
        assumedGrade: product.assumedGrade || product.qualityGrade || 'GRADE_A',
        gradeAPrice: product.gradeAPrice ?? null,
        gradeBPrice: product.gradeBPrice ?? null,
        gradeCPrice: product.gradeCPrice ?? null,
        askingPricePerKg: product.askingPricePerKg ?? null,
        unit: product.unit || 'kg',
        isOrganic: !!product.isOrganic,
        availableQtyKg,
        totalQuantityKg: product.totalQuantityKg ?? availableQtyKg,
        village: product.village || '',
        district: product.district || '',
        state: product.state || '',
        isVerified: Boolean(product.isVerified || product.farmer?.aadhaarVerified || product.fpo?.registrationCertVerified),
        supplierName: product.fpo?.name || product.farmer?.name || 'Registered Producer',
        imageUrl: product.imageUrl || null,
        harvestDate: product.harvestDate || null,
      };

      let notice = null;
      if (selectedListings.length > 0) {
        const firstCrop = selectedListings[0].cropName.toLowerCase().replace(/\([^)]*\)/g, '').trim();
        const newCrop = minimalItem.cropName.toLowerCase().replace(/\([^)]*\)/g, '').trim();
        if (firstCrop !== newCrop) {
          notice = `Notice: "${minimalItem.cropName}" differs from "${selectedListings[0].cropName}". Comparison will display each commodity's metrics independently.`;
        }
      }

      setLimitAlert(null);
      setSelectedListings((prev) => [...prev, minimalItem]);
      return {
        success: true,
        message: `Added ${minimalItem.cropName} to comparison (${selectedListings.length + 1}/${MAX_COMPARISON_LIMIT}).`,
        notice,
      };
    },
    [selectedListings, isInCompare]
  );

  const removeFromCompare = useCallback((id) => {
    setLimitAlert(null);
    setSelectedListings((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toggleCompare = useCallback(
    (product) => {
      if (!product || !product.id) return { success: false };
      if (isInCompare(product.id)) {
        removeFromCompare(product.id);
        return { success: true, action: 'REMOVED', message: `Removed ${product.cropName || 'listing'} from comparison.` };
      }
      const res = addToCompare(product);
      return { ...res, action: res.success ? 'ADDED' : res.reason };
    },
    [isInCompare, removeFromCompare, addToCompare]
  );

  const clearCompare = useCallback(() => {
    setLimitAlert(null);
    setIsCompareModalOpen(false);
    setSelectedListings([]);
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }, []);

  const openCompareModal = useCallback(() => {
    if (selectedListings.length === 2) {
      setIsCompareModalOpen(true);
      return true;
    }
    return false;
  }, [selectedListings.length]);

  const closeCompareModal = useCallback(() => {
    setIsCompareModalOpen(false);
  }, []);

  const selectedIds = selectedListings.map((l) => l.id);
  const count = selectedListings.length;
  const canCompare = count === MAX_COMPARISON_LIMIT;

  const value = {
    selectedListings,
    selectedIds,
    count,
    canCompare,
    maxLimit: MAX_COMPARISON_LIMIT,
    limitAlert,
    dismissLimitAlert,
    isCompareModalOpen,
    openCompareModal,
    closeCompareModal,
    isInCompare,
    addToCompare,
    removeFromCompare,
    toggleCompare,
    clearCompare,
  };

  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}

export function useCompare() {
  const context = useContext(CompareContext);
  if (!context) {
    return {
      selectedListings: [],
      selectedProducts: [],
      selectedIds: [],
      count: 0,
      canCompare: false,
      maxLimit: MAX_COMPARISON_LIMIT,
      limitAlert: null,
      dismissLimitAlert: () => {},
      isCompareModalOpen: false,
      openCompareModal: () => false,
      closeCompareModal: () => {},
      isInCompare: () => false,
      addToCompare: () => ({ success: false }),
      removeFromCompare: () => {},
      toggleCompare: () => ({ action: 'NONE' }),
      clearCompare: () => {},
    };
  }
  return context;
}

export default CompareContext;
