import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { CompareProvider, useCompare } from '../context/CompareContext';
import { ToastProvider } from '../components/Toast';
import ProductCompareButton from '../components/buyer/comparison/ProductCompareButton';
import ComparisonSelectionBar from '../components/buyer/comparison/ComparisonSelectionBar';
import CompareListingsModal from '../components/buyer/comparison/CompareListingsModal';
import marketplaceApi from '../services/marketplaceApi';
import { buyerApi } from '../services/buyerApi';

vi.mock('../services/marketplaceApi', () => ({
  default: {
    compareListings: vi.fn(),
  },
}));

vi.mock('../services/buyerApi', () => ({
  buyerApi: {
    getAddresses: vi.fn(),
  },
}));

const sampleListingA = {
  id: 'listing-tomato-a',
  cropName: 'Tomato',
  category: 'Vegetables',
  qualityGrade: 'GRADE_A',
  assumedGrade: 'GRADE_A',
  gradeAPrice: 24,
  gradeBPrice: 21.6,
  gradeCPrice: 19.2,
  askingPricePerKg: 24,
  unit: 'kg',
  availableQtyKg: 2000,
  totalQuantityKg: 2000,
  village: 'Manchar',
  district: 'Pune',
  state: 'Maharashtra',
  fpo: { name: 'Pune Sahakari Krishi FPO', registrationCertVerified: true },
};

const sampleListingB = {
  id: 'listing-onion-b',
  cropName: 'Onion (Quintal)',
  category: 'Vegetables',
  qualityGrade: 'GRADE_B',
  assumedGrade: 'GRADE_B',
  gradeAPrice: 2400,
  gradeBPrice: 2100,
  gradeCPrice: null,
  askingPricePerKg: 24,
  unit: 'quintal',
  availableQtyKg: 500,
  totalQuantityKg: 500,
  village: 'Lasalgaon',
  district: 'Nashik',
  state: 'Maharashtra',
  farmer: { name: 'Ramesh Kulkarni', aadhaarVerified: true },
};

const sampleListingC = {
  id: 'listing-wheat-c',
  cropName: 'Sharbati Wheat',
  category: 'Grains',
  qualityGrade: 'GRADE_A',
  assumedGrade: 'GRADE_A',
  gradeAPrice: 34,
  gradeBPrice: 30.6,
  gradeCPrice: 27.2,
  askingPricePerKg: 34,
  unit: 'kg',
  availableQtyKg: 5000,
  totalQuantityKg: 5000,
  village: 'Shirur',
  district: 'Pune',
  state: 'Maharashtra',
};

function makeSuccessResponse(overrides = {}) {
  return {
    deliveryLocation: {
      addressId: 'addr-pune-1',
      recipientName: 'FreshBasket Pune Hub',
      formattedAddress: 'Hadapsar, Pune, Maharashtra - 411028',
      district: 'Pune',
      lat: 18.5204,
      lng: 73.8567,
    },
    requestedQuantity: { value: 100, unit: 'kg', equivalentKg: 100 },
    unitComparison: {
      unitConversionApplied: true,
      listingAUnit: 'kg',
      listingBUnit: 'quintal',
      note: 'Listings are priced in different native units (kg vs quintal). Standardized conversion applied (1 quintal = 100 kg, 1 tonne = 1,000 kg) before calculating produce cost and landed total.',
    },
    listings: [
      {
        id: 'listing-tomato-a',
        cropName: 'Tomato',
        category: 'Vegetables',
        isOrganic: false,
        harvestDate: '2026-11-20',
        supplier: {
          id: 'fpo-1',
          name: 'Pune Sahakari Krishi FPO',
          type: 'FPO',
          isVerified: true,
          location: { village: 'Manchar', district: 'Pune', state: 'Maharashtra' },
        },
        inventory: {
          unit: 'kg',
          availableQtyKg: 2000,
          availableInListingUnit: 2000,
          requestedQty: 100,
          requestedUnit: 'kg',
          requestedQuantityKg: 100,
          sufficient: true,
          shortfallKg: 0,
        },
        gradePricing: {
          unit: 'kg',
          assumedGrade: 'GRADE_A',
          assumedGradeNote: 'Producer-declared assumed grade prior to physical dispatch quality assay.',
          selectedGrade: 'GRADE_A',
          gradeA: 24,
          gradeB: 21.6,
          gradeC: 19.2,
          selectedUnitPrice: 24,
        },
        costs: {
          currency: 'INR',
          produceCost: { available: true, amount: 2400, formula: '₹24/kg × 100 kg' },
          logisticsCost: { available: true, cost: 1351.4, status: 'ESTIMATED', isEstimated: true },
          platformFee: { available: true, cost: 48, feePct: 2, status: 'ESTIMATED' },
          totalLandedCost: {
            isComplete: true,
            amount: 3799.4,
            effectivePerKg: 37.99,
            incompleteReasons: [],
          },
        },
        logistics: {
          routing: {
            available: true,
            exactRoadDistanceKm: 47.3,
            transitTimeDisplay: '52 mins',
            routeMode: 'HIGHWAY',
          },
          vehicle: {
            available: true,
            vehicleType: 'Tempo',
            vehicleNumber: 'MH-14-GH-1290',
            capacityKg: 1500,
            availabilityStatus: 'AVAILABLE',
            verificationStatus: 'VERIFIED',
          },
          spoilageRisk: { available: true, category: 'LOW' },
        },
        mlGuidance: {
          available: true,
          badge: 'Below Mandi Forecast',
          recommendedPricePerKg: 28.5,
          priceRangeMin: 25,
          priceRangeMax: 32,
        },
      },
      {
        id: 'listing-onion-b',
        cropName: 'Onion (Quintal)',
        category: 'Vegetables',
        isOrganic: false,
        harvestDate: '2026-11-21',
        supplier: {
          id: 'farmer-1',
          name: 'Ramesh Kulkarni',
          type: 'FARMER',
          isVerified: true,
          location: { village: 'Lasalgaon', district: 'Nashik', state: 'Maharashtra' },
        },
        inventory: {
          unit: 'quintal',
          availableQtyKg: 500,
          availableInListingUnit: 5,
          requestedQty: 100,
          requestedUnit: 'kg',
          requestedQuantityKg: 100,
          sufficient: true,
          shortfallKg: 0,
        },
        gradePricing: {
          unit: 'quintal',
          assumedGrade: 'GRADE_B',
          assumedGradeNote: 'Producer-declared assumed grade prior to physical dispatch quality assay.',
          selectedGrade: 'GRADE_B',
          gradeA: 2400,
          gradeB: 2100,
          gradeC: null,
          selectedUnitPrice: 2100,
        },
        costs: {
          currency: 'INR',
          produceCost: { available: true, amount: 2100, formula: '₹2,100/quintal × 1 quintal' },
          logisticsCost: { available: true, cost: 4280, status: 'ESTIMATED', isEstimated: true },
          platformFee: { available: true, cost: 42, feePct: 2, status: 'ESTIMATED' },
          totalLandedCost: {
            isComplete: true,
            amount: 6422,
            effectivePerKg: 64.22,
            incompleteReasons: [],
          },
        },
        logistics: {
          routing: {
            available: true,
            exactRoadDistanceKm: 210,
            transitTimeDisplay: '4 hrs 15 mins',
            routeMode: 'HIGHWAY',
          },
          vehicle: {
            available: true,
            vehicleType: 'Tempo',
            vehicleNumber: 'MH-14-GH-1290',
            capacityKg: 1500,
            availabilityStatus: 'AVAILABLE',
            verificationStatus: 'VERIFIED',
          },
          spoilageRisk: { available: true, category: 'MEDIUM' },
        },
        mlGuidance: {
          available: true,
          badge: 'Fair Price',
          recommendedPricePerKg: 21,
          priceRangeMin: 19,
          priceRangeMax: 24,
        },
      },
    ],
    summary: {
      comparableTotalsComplete: true,
      lowerTotalLandedCostListingId: 'listing-tomato-a',
      totalCostDifference: 2622.6,
      neutralNote: 'Total Landed Cost = Produce Cost + Estimated Freight + Platform Fee.',
    },
    ...overrides,
  };
}

function ModalHarness() {
  const { isCompareModalOpen, closeCompareModal } = useCompare();
  return (
    <>
      <ProductCompareButton product={sampleListingA} compact />
      <ProductCompareButton product={sampleListingB} compact />
      <ProductCompareButton product={sampleListingC} compact />
      <ComparisonSelectionBar />
      <CompareListingsModal isOpen={isCompareModalOpen} onClose={closeCompareModal} />
    </>
  );
}

describe('Version 2 Phase 2: Logistics-Aware Two-Listing Comparison UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    buyerApi.getAddresses.mockResolvedValue([
      {
        id: 'addr-pune-1',
        recipientName: 'FreshBasket Pune Hub',
        addressType: 'BUSINESS',
        addressLine1: 'Warehouse 4',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411028',
        latitude: 18.5204,
        longitude: 73.8567,
        isDefault: true,
      },
      {
        id: 'addr-mumbai-2',
        recipientName: 'Mumbai Vashi Yard',
        addressType: 'BUSINESS',
        addressLine1: 'Gate 2 APMC',
        city: 'Mumbai',
        state: 'Maharashtra',
        postalCode: '400703',
        latitude: 19.0771,
        longitude: 72.9986,
        isDefault: false,
      },
    ]);
  });

  it('enforces max 2 listings, blocks 3rd listing with warning message, and requires 2 listings to enable Compare Listings', () => {
    render(
      <BrowserRouter>
        <ToastProvider>
          <CompareProvider>
            <ModalHarness />
          </CompareProvider>
        </ToastProvider>
      </BrowserRouter>
    );

    // Add 1st listing
    fireEvent.click(screen.getByRole('button', { name: 'Compare Tomato' }));
    const compareBtn = screen.getByRole('button', { name: /Compare Listings/i });
    expect(compareBtn).toBeDisabled();
    expect(screen.getByText(/Select 1 more listing/i)).toBeInTheDocument();

    // Add 2nd listing -> becomes enabled at 2/2
    fireEvent.click(screen.getByRole('button', { name: 'Compare Onion (Quintal)' }));
    expect(compareBtn).not.toBeDisabled();
    expect(screen.getByText(/2 listings selected/i)).toBeInTheDocument();

    // Attempt 3rd listing -> rejected with clear warning
    fireEvent.click(screen.getByRole('button', { name: 'Compare Sharbati Wheat' }));
    expect(screen.getAllByText(/You can compare a maximum of 2 listings at a time/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Sharbati Wheat')).not.toBeInTheDocument();
  });

  it('opens CompareListingsModal, displays grade prices, unit conversion, logistics, ML guidance, and neutral summary without order buttons', async () => {
    marketplaceApi.compareListings.mockResolvedValue(makeSuccessResponse());

    render(
      <BrowserRouter>
        <ToastProvider>
          <CompareProvider>
            <ModalHarness />
          </CompareProvider>
        </ToastProvider>
      </BrowserRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Compare Tomato' }));
    fireEvent.click(screen.getByRole('button', { name: 'Compare Onion (Quintal)' }));
    fireEvent.click(screen.getByRole('button', { name: /Compare Listings/i }));

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Compare Agricultural Listings/i })).toBeInTheDocument();
      expect(screen.getByText(/Standardized conversion applied/i)).toBeInTheDocument();
      expect(screen.getAllByText(/47\.3/).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/210 km/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/MH-14-GH-1290/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/Below Mandi Forecast/i)).toBeInTheDocument();
      expect(screen.getByText(/LOW RISK/i)).toBeInTheDocument();
      expect(screen.getAllByText(/₹3,799.4/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/₹6,422/i).length).toBeGreaterThanOrEqual(1);
    });

    // Ensure Grade C missing price on Onion shows "Unavailable" rather than invented 0
    expect(screen.getAllByText('Unavailable').length).toBeGreaterThanOrEqual(1);

    // Ensure V2 Phase 3 Request Order entry point is available while immediate checkout/place-order remains absent
    expect(screen.queryByText(/Place Order/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Checkout/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/Request Order/i).length).toBeGreaterThanOrEqual(2);
  });

  it('validates zero, negative, and over-inventory quantities cleanly', async () => {
    marketplaceApi.compareListings.mockResolvedValue(makeSuccessResponse());

    render(
      <BrowserRouter>
        <ToastProvider>
          <CompareProvider>
            <ModalHarness />
          </CompareProvider>
        </ToastProvider>
      </BrowserRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Compare Tomato' }));
    fireEvent.click(screen.getByRole('button', { name: 'Compare Onion (Quintal)' }));
    fireEvent.click(screen.getByRole('button', { name: /Compare Listings/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/Required Purchase Quantity/i)).toBeInTheDocument();
    });

    const qtyInput = screen.getByLabelText(/Required Purchase Quantity/i);

    // Zero quantity
    fireEvent.change(qtyInput, { target: { value: '0' } });
    await waitFor(() => {
      expect(screen.getByText(/Purchase quantity must be a valid positive number greater than 0/i)).toBeInTheDocument();
    });

    // Negative quantity
    fireEvent.change(qtyInput, { target: { value: '-25' } });
    await waitFor(() => {
      expect(screen.getByText(/Purchase quantity must be a valid positive number greater than 0/i)).toBeInTheDocument();
    });

    // Exceeds max available inventory (2000 kg max across Tomato & Onion)
    fireEvent.change(qtyInput, { target: { value: '5000' } });
    await waitFor(() => {
      expect(screen.getByText(/exceeds the maximum available inventory/i)).toBeInTheDocument();
    });
  });

  it('handles unavailable vehicle, missing route, missing platform fee, and comparison API failure with retry', async () => {
    const incompleteResp = makeSuccessResponse();
    incompleteResp.listings[1].logistics.routing = {
      available: false,
      status: 'MISSING_COORDINATES',
      exactRoadDistanceKm: null,
      message: 'Pickup coordinates unavailable',
    };
    incompleteResp.listings[1].logistics.vehicle = {
      available: false,
      message: 'No suitable vehicle currently available',
    };
    incompleteResp.listings[1].logistics.spoilageRisk = { available: false, category: null };
    incompleteResp.listings[1].costs.logisticsCost = { available: false, cost: null };
    incompleteResp.listings[1].costs.platformFee = { available: false, cost: null, feePct: null };
    incompleteResp.listings[1].costs.totalLandedCost = {
      isComplete: false,
      amount: null,
      incompleteReasons: ['Pickup coordinates unavailable', 'No suitable vehicle currently available', 'Platform fee configuration unavailable'],
    };
    incompleteResp.summary.comparableTotalsComplete = false;
    incompleteResp.summary.lowerTotalLandedCostListingId = null;

    // First reject (API error), then succeed with incomplete response
    marketplaceApi.compareListings
      .mockRejectedValueOnce(new Error('Network Timeout'))
      .mockResolvedValueOnce(incompleteResp);

    render(
      <BrowserRouter>
        <ToastProvider>
          <CompareProvider>
            <ModalHarness />
          </CompareProvider>
        </ToastProvider>
      </BrowserRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Compare Tomato' }));
    fireEvent.click(screen.getByRole('button', { name: 'Compare Onion (Quintal)' }));
    fireEvent.click(screen.getByRole('button', { name: /Compare Listings/i }));

    // Error state appears with Retry button
    await waitFor(() => {
      expect(screen.getByText(/Comparison Request Failed/i)).toBeInTheDocument();
      expect(screen.getByText(/Network Timeout/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Retry Comparison/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/No suitable vehicle currently available/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/Risk information unavailable/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/Incomplete Estimate/i)).toBeInTheDocument();
    });
  });

  it('recalculates comparison when buyer changes delivery location', async () => {
    marketplaceApi.compareListings.mockResolvedValue(makeSuccessResponse());

    render(
      <BrowserRouter>
        <ToastProvider>
          <CompareProvider>
            <ModalHarness />
          </CompareProvider>
        </ToastProvider>
      </BrowserRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Compare Tomato' }));
    fireEvent.click(screen.getByRole('button', { name: 'Compare Onion (Quintal)' }));
    fireEvent.click(screen.getByRole('button', { name: /Compare Listings/i }));

    await waitFor(() => {
      expect(marketplaceApi.compareListings).toHaveBeenCalledTimes(1);
    });

    const addressSelect = screen.getByLabelText(/Buyer Delivery Location/i);
    fireEvent.change(addressSelect, { target: { value: 'addr-mumbai-2' } });

    await waitFor(() => {
      expect(marketplaceApi.compareListings).toHaveBeenLastCalledWith(
        expect.objectContaining({ buyerAddressId: 'addr-mumbai-2' }),
        expect.any(Object)
      );
    });
  });
});
